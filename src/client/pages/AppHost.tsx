import {
  Component,
  Suspense,
  use,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import type { i18n as I18n } from 'i18next';
import { I18nContext, getI18n, useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { APP_MANIFESTS } from '../../apps/client';
import { findApp } from '../../apps/registry';
import {
  AppResultError,
  type AnyAppManifest,
  type AppComponentProps,
  type AppProgress,
  type ProgressResponse,
  type SubmitResultResponse,
} from '../../apps/types';
import { api, type ApiResult } from '../api';
import type { DailyGoalView } from '../../shared/daily-goal';
import type { RoundReward } from '../../shared/rewards';
import { ErrorMessage } from '../components/ErrorMessage';
import { BackToMenu } from '../components/game';
import { DailyGoalNotice } from '../components/home/DailyGoalNotice';
import { ReportButton } from '../components/report/ReportButton';
import { RewardNotice, hasRewardNews } from '../components/rewards/RewardNotice';
import { PageTop } from '../components/sound';
import { appNamespace, registerAppNamespaces, useLanguage, type UiErrorCode } from '../i18n';
import { errorCodeFromBody } from '../i18n/errors';
import { HOME_PATH } from '../router';

/**
 * `/apps/:appId` (TASK-0007): runs one learning app. Looks the id up in the registry, loads the
 * user's progress (`GET /api/apps/:appId/progress`) and the app's own code and texts
 * (`loadClient`, `loadTexts`: only downloaded when a game is opened, ADR-0007), then renders the
 * app with `AppComponentProps`: `locale`, `progress`, `submitResult`, `exit`, `setRoundInProgress`.
 *
 * ENH-0053: a shared "Back to menu" button sits above every game's title. The game says whether a
 * round is in progress (`setRoundInProgress`); if so, the button asks "Leave this round?" first.
 *
 * ENH-0020: on the round that reaches today's goal (`dailyGoal.justMet` from the server) a small
 * notice shows next to the reward notice. Games do not change for it.
 *
 * BUG-0044: every result is sent with an `Idempotency-Key` header, so a round whose answer was
 * lost is stored once when the kid presses "Try again" (see `submitResult` and `postResult`).
 *
 * `apps` is injectable for tests (the fixture app); the default is the real registry.
 */
export function AppHost({ apps = APP_MANIFESTS }: { apps?: readonly AnyAppManifest[] }) {
  const { appId = '' } = useParams();
  const manifest = findApp(apps, appId);
  if (!manifest) return <HostMessage code="APP_NOT_FOUND" />;
  return <AppRunner key={manifest.id} manifest={manifest} />;
}

type ClientModule = { default: ComponentType<AppComponentProps<unknown>> };

/**
 * Code and texts of a game, side by side. Resolves only when both are here and the texts of every
 * language are registered, so the game's first render never shows a raw key or a flash of
 * English, and a later language switch needs no network. One failing part fails the whole load.
 */
async function loadClient(manifest: AnyAppManifest, i18n: I18n): Promise<ClientModule> {
  const [client, texts] = await Promise.all([manifest.loadClient(), manifest.loadTexts()]);
  registerAppNamespaces(i18n, [{ id: manifest.id, i18n: texts }]);
  return client as ClientModule;
}

/** One load per i18n instance and manifest: fetched once, and the promise is stable. */
const clientLoads = new WeakMap<I18n, WeakMap<AnyAppManifest, Promise<ClientModule>>>();
function loadClientOnce(manifest: AnyAppManifest, i18n: I18n): Promise<ClientModule> {
  let loads = clientLoads.get(i18n);
  if (!loads) clientLoads.set(i18n, (loads = new WeakMap()));
  let load = loads.get(manifest);
  if (!load) loads.set(manifest, (load = loadClient(manifest, i18n)));
  return load;
}

/**
 * The i18n instance itself. `useTranslation().i18n` is a new wrapper object on every language
 * change: as a key it would load the game again and lose the round in progress.
 */
function useI18nInstance(): I18n {
  return useContext(I18nContext)?.i18n ?? getI18n();
}

/** Suspends until the app's code and texts are loaded, then renders the app. */
function AppClient({
  manifest,
  ...props
}: AppComponentProps<unknown> & { manifest: AnyAppManifest }) {
  const i18n = useI18nInstance();
  const { default: Client } = use(loadClientOnce(manifest, i18n));
  return <Client {...props} />;
}

type ProgressState =
  | { status: 'loading' }
  | { status: 'error'; code: UiErrorCode }
  | { status: 'ready'; progress: AppProgress<unknown> };

function AppRunner({ manifest }: { manifest: AnyAppManifest }) {
  const { t } = useTranslation('apps');
  const i18n = useI18nInstance();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [state, setState] = useState<ProgressState>({ status: 'loading' });
  // ENH-0035: what the last round did on the reward track, shown above the game's result.
  const [reward, setReward] = useState<{ reward: RoundReward; xpAwarded: number } | null>(null);
  // ENH-0020: the daily goal after the round that reached it; cleared by the next round.
  const [goalMet, setGoalMet] = useState<DailyGoalView | null>(null);
  // ENH-0053: set by the game; starts `false` and is fresh per game (`AppRunner` is keyed by id).
  const [roundInProgress, setRoundInProgressState] = useState(false);
  const setRoundInProgress = useCallback((active: boolean) => {
    setRoundInProgressState(Boolean(active));
  }, []);
  const base = `/api/apps/${encodeURIComponent(manifest.id)}`;

  useEffect(() => {
    let cancelled = false;
    // Fetch the game's code and texts while the progress loads (LoadBoundary shows a failure).
    loadClientOnce(manifest, i18n).catch(() => undefined);
    void api<ProgressResponse>(`${base}/progress`).then((res) => {
      if (cancelled) return;
      setState(
        res.ok
          ? { status: 'ready', progress: res.data.progress }
          : { status: 'error', code: res.code },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [base, manifest, i18n]);

  // BUG-0044: the last submission that failed (its exact body and key). Lives as long as this
  // game is open: `AppRunner` is keyed by app id, so leaving or switching games clears it.
  const failed = useRef<{ body: string; key: string | null } | null>(null);

  const submitResult = useCallback(
    async (result: unknown): Promise<SubmitResultResponse<unknown>> => {
      // A new key per submission. The same body resent after a failure ("Try again") reuses
      // the failed key, so the server answers a replay if the first try was in fact stored.
      // Two rounds with the same answers are still two rounds: a success clears the key.
      const body = JSON.stringify(result ?? {});
      const key = failed.current?.body === body ? failed.current.key : newRoundKey();
      const res = await postResult(`${base}/results`, body, key);
      failed.current = res.ok ? null : { body, key };
      if (!res.ok) throw new AppResultError(res.code, res.details);
      setState({ status: 'ready', progress: res.data.progress });
      const { reward: news, xpAwarded } = res.data;
      setReward(hasRewardNews(news, xpAwarded) ? { reward: news, xpAwarded } : null);
      setGoalMet(res.data.dailyGoal?.justMet ? res.data.dailyGoal.view : null);
      return res.data;
    },
    [base],
  );

  const exit = useCallback(() => navigate(HOME_PATH), [navigate]);

  const title = t(manifest.titleKey as never, { ns: appNamespace(manifest.id) as never }) as string;
  const loading = <p aria-busy="true">{t('loading')}</p>;

  if (state.status === 'error') return <HostMessage code={state.code} />;

  return (
    <main className="hello app-host" data-app-id={manifest.id}>
      {/* Switching language here switches the running game too (ENH-0005). */}
      <PageTop />
      <BackToMenu inProgress={roundInProgress} onLeave={exit} />
      <h1>{title}</h1>
      {reward && (
        <RewardNotice
          reward={reward.reward}
          xpAwarded={reward.xpAwarded}
          onClose={() => setReward(null)}
        />
      )}
      {goalMet && <DailyGoalNotice view={goalMet} />}
      {state.status === 'loading' ? (
        loading
      ) : (
        <LoadBoundary fallback={<HostMessage text={t('loadFailed')} inline />}>
          <Suspense fallback={loading}>
            <AppClient
              manifest={manifest}
              locale={language}
              progress={state.progress}
              submitResult={submitResult}
              exit={exit}
              setRoundInProgress={setRoundInProgress}
            />
          </Suspense>
        </LoadBoundary>
      )}
      <ReportButton />
    </main>
  );
}

/** A UUID for `Idempotency-Key`, or null where the browser has none (then no header, as before). */
function newRoundKey(): string | null {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : null;
}

/**
 * BUG-0044: `POST /api/apps/:appId/results` with the `Idempotency-Key` header. Same request and
 * answer handling as `api()` (src/client/api.ts), which cannot send extra headers. A
 * `401 AUTH_REQUIRED` is passed on to the shared session-ended handling (BUG-0009) by asking
 * `api()` for `/api/me`, which then answers 401 too and reports it.
 */
async function postResult(
  path: string,
  body: string,
  key: string | null,
): Promise<ApiResult<SubmitResultResponse>> {
  const headers: Record<string, string> = {
    accept: 'application/json',
    'content-type': 'application/json',
  };
  if (key) headers['idempotency-key'] = key;
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers, body });
  } catch {
    return { ok: false, status: 0, code: 'NETWORK' };
  }
  const json: unknown = await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, status: res.status, data: json as SubmitResultResponse };
  const details =
    json && typeof json === 'object' && 'error' in json
      ? (json as { error: { details?: unknown } }).error?.details
      : undefined;
  const code = errorCodeFromBody(json);
  if (res.status === 401 && code === 'AUTH_REQUIRED') void api('/api/me');
  return { ok: false, status: res.status, code, details };
}

/** "Not found" or another error, with a way back home. */
function HostMessage({ code, text, inline }: { code?: unknown; text?: string; inline?: boolean }) {
  const { t } = useTranslation(['apps', 'common']);
  const body = (
    <>
      {text ? (
        <p className="error-message" role="alert">
          {text}
        </p>
      ) : (
        <ErrorMessage code={code} />
      )}
      <Link className="button button--secondary" to={HOME_PATH}>
        {t('apps:back')}
      </Link>
    </>
  );
  if (inline) return body;
  return (
    <main className="hello app-host">
      <h1>{t('common:app.name')}</h1>
      {body}
    </main>
  );
}

/** Shows `fallback` when code or texts fail to load (offline, new deploy) or the app throws. */
class LoadBoundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('learning app failed', error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
