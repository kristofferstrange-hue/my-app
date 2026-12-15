import {
  Component,
  Suspense,
  use,
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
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
import { api } from '../api';
import type { DailyGoalView } from '../../shared/daily-goal';
import type { RoundReward } from '../../shared/rewards';
import { ErrorMessage } from '../components/ErrorMessage';
import { BackToMenu } from '../components/game';
import { DailyGoalNotice } from '../components/home/DailyGoalNotice';
import { RewardNotice, hasRewardNews } from '../components/rewards/RewardNotice';
import { PageTop } from '../components/sound';
import { appNamespace, useLanguage, type UiErrorCode } from '../i18n';
import { HOME_PATH } from '../router';

/**
 * `/apps/:appId` (TASK-0007): runs one learning app. Looks the id up in the registry, loads the
 * user's progress (`GET /api/apps/:appId/progress`) and the app's own chunk (`loadClient`, so a
 * game's code is only downloaded when it is opened), then renders the app with
 * `AppComponentProps`: `locale`, `progress`, `submitResult`, `exit`, `setRoundInProgress`.
 *
 * ENH-0053: a shared "Back to menu" button sits above every game's title. The game says whether a
 * round is in progress (`setRoundInProgress`); if so, the button asks "Leave this round?" first.
 *
 * ENH-0020: on the round that reaches today's goal (`dailyGoal.justMet` from the server) a small
 * notice shows next to the reward notice. Games do not change for it.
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

/** One `loadClient()` per manifest, so the chunk is fetched once and the promise is stable. */
const clientLoads = new WeakMap<AnyAppManifest, Promise<ClientModule>>();
function loadClientOnce(manifest: AnyAppManifest): Promise<ClientModule> {
  let load = clientLoads.get(manifest);
  if (!load) {
    load = manifest.loadClient() as Promise<ClientModule>;
    clientLoads.set(manifest, load);
  }
  return load;
}

/** Suspends until the app chunk is loaded, then renders the app. */
function AppClient({
  manifest,
  ...props
}: AppComponentProps<unknown> & { manifest: AnyAppManifest }) {
  const { default: Client } = use(loadClientOnce(manifest));
  return <Client {...props} />;
}

type ProgressState =
  | { status: 'loading' }
  | { status: 'error'; code: UiErrorCode }
  | { status: 'ready'; progress: AppProgress<unknown> };

function AppRunner({ manifest }: { manifest: AnyAppManifest }) {
  const { t } = useTranslation('apps');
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
    // Fetch the game's chunk while the progress loads (a failure shows in LoadBoundary later).
    loadClientOnce(manifest).catch(() => undefined);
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
  }, [base, manifest]);

  const submitResult = useCallback(
    async (result: unknown): Promise<SubmitResultResponse<unknown>> => {
      const res = await api<SubmitResultResponse>(`${base}/results`, {
        method: 'POST',
        body: result,
      });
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
    </main>
  );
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

/** Shows `fallback` when the app chunk fails to load (offline, new deploy) or the app throws. */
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
