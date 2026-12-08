import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { MeResponse, MeUser } from '../shared/auth';
import type { Locale } from '../shared/i18n/locales';
import { api, onSessionEnded, type ApiResult } from './api';
import { OttoOutfitContext, SetOttoOutfitContext } from './components/mascot/outfit';
import {
  LanguageSaverContext,
  setLanguage,
  type LanguageChangeResult,
  type LanguageSaver,
} from './i18n';

/**
 * Who is signed in (ENH-0002). On start the SPA asks `GET /api/me`: 200 means signed in,
 * anything else means signed out. The session itself is the HttpOnly `sid` cookie, which
 * JavaScript never sees.
 *
 * Language (ENH-0005): whenever a user becomes signed in (start/reload, sign-in, setup) the UI
 * switches to `user.language`, which wins over the `lang` cookie and the browser language. The
 * `lang` cookie is updated too, so the login page after signing out stays in that language.
 * While signed in, every language change through `useLanguage()` (the switchers, the settings
 * picker) is stored with `PATCH /api/me`.
 *
 * Session end (BUG-0009): when any API call answers `401 AUTH_REQUIRED` while signed in, the
 * state becomes `signed-out` with `reason: 'session-ended'`; the router then shows /login with
 * a short "please sign in" message. Only a signed-in state can end this way, so a 401 while
 * loading or already signed out does nothing (no loop).
 */
export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; reason?: 'session-ended' }
  | { status: 'signed-in'; user: MeUser };

export interface SessionApi {
  state: SessionState;
  signIn: (username: string, pin: string) => Promise<ApiResult<MeResponse>>;
  signOut: () => Promise<void>;
  /** Redeems a setup code (`POST /api/setup`, TASK-0013); signs in as the new admin on success. */
  redeemSetupCode: (input: SetupRequest) => Promise<ApiResult<MeResponse>>;
  /** The Otto outfit the signed-in kid wears (ENH-0040), null for none or signed out. */
  outfit: string | null;
  /** After a successful `PATCH /api/me/rewards`: Otto wears `outfit` everywhere at once. */
  setOutfit: (outfit: string | null) => void;
}

export interface SetupRequest {
  code: string;
  username: string;
  pin: string;
  language: Locale;
}

const SessionContext = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  // ENH-0040: from `GET /api/me` or the sign-in answer; only used while signed in.
  const [equipped, setEquipped] = useState<string | null>(null);
  // The latest state for callbacks that run after an await (the language saver).
  const stateRef = useRef<SessionState>(state);
  // Language saves run one after the other, so the last choice is the one that is stored.
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());

  const update = useCallback((next: SessionState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /** Signed in as `user`: their stored language wins (ENH-0005). */
  const becomeSignedIn = useCallback(
    (user: MeUser, outfit?: string | null) => {
      void setLanguage(i18n, user.language);
      setEquipped(outfit ?? null);
      update({ status: 'signed-in', user });
    },
    [i18n, update],
  );

  // An effect event: react-i18next hands out a new `i18n` wrapper on every language change, and
  // that must not re-run the start-up request below (it would undo the change).
  const onStartupAnswer = useEffectEvent((res: ApiResult<MeResponse>) => {
    if (res.ok) becomeSignedIn(res.data.user, res.data.equipped);
    else update({ status: 'signed-out' });
  });

  // BUG-0009: one place notices an ended session, for every API call.
  useEffect(
    () =>
      onSessionEnded(() => {
        if (stateRef.current.status !== 'signed-in') return;
        update({ status: 'signed-out', reason: 'session-ended' });
      }),
    [update],
  );

  useEffect(() => {
    let cancelled = false;
    void api<MeResponse>('/api/me').then((res) => {
      if (!cancelled) onStartupAnswer(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async (username: string, pin: string) => {
      const res = await api<MeResponse>('/api/auth/login', {
        method: 'POST',
        body: { username, pin },
      });
      if (res.ok) becomeSignedIn(res.data.user, res.data.equipped);
      return res;
    },
    [becomeSignedIn],
  );

  const signOut = useCallback(async () => {
    await api<void>('/api/auth/logout', { method: 'POST', body: {} });
    // Signed out locally even if the request failed: the next /api/me call decides anyway.
    update({ status: 'signed-out' });
  }, [update]);

  const redeemSetupCode = useCallback(
    async (input: SetupRequest) => {
      const res = await api<MeResponse>('/api/setup', { method: 'POST', body: input });
      if (res.ok) becomeSignedIn(res.data.user, res.data.equipped);
      return res;
    },
    [becomeSignedIn],
  );

  /** Stores a language choice on the account (`PATCH /api/me`). Signed out: nothing to store. */
  const saveLanguage = useCallback<LanguageSaver>(
    (locale) => {
      const run = async (): Promise<LanguageChangeResult> => {
        const current = stateRef.current;
        if (current.status !== 'signed-in') return { ok: true };
        if (current.user.language === locale) return { ok: true };
        const res = await api<MeResponse>('/api/me', {
          method: 'PATCH',
          body: { language: locale },
        });
        if (res.ok) {
          // Keep the UI language as it is: a newer choice may already be showing.
          if (stateRef.current.status === 'signed-in') {
            update({ status: 'signed-in', user: res.data.user });
          }
          return { ok: true };
        }
        // A `401 AUTH_REQUIRED` has already signed out through `onSessionEnded` (BUG-0009).
        return { ok: false, code: res.code };
      };
      const next = saveQueue.current.then(run, run);
      saveQueue.current = next;
      return next;
    },
    [update],
  );

  // Signed out (also after a session ends): Otto wears no outfit.
  const outfit = state.status === 'signed-in' ? equipped : null;
  const value = useMemo(
    () => ({ state, signIn, signOut, redeemSetupCode, outfit, setOutfit: setEquipped }),
    [state, signIn, signOut, redeemSetupCode, outfit],
  );
  return (
    <SessionContext.Provider value={value}>
      <LanguageSaverContext.Provider value={saveLanguage}>
        <SetOttoOutfitContext.Provider value={setEquipped}>
          <OttoOutfitContext.Provider value={outfit}>{children}</OttoOutfitContext.Provider>
        </SetOttoOutfitContext.Provider>
      </LanguageSaverContext.Provider>
    </SessionContext.Provider>
  );
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
