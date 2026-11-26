import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { MeResponse, MeUser } from '../shared/auth';
import type { Locale } from '../shared/i18n/locales';
import { api, type ApiResult } from './api';

/**
 * Who is signed in (ENH-0002). On start the SPA asks `GET /api/me`: 200 means signed in,
 * anything else means signed out. The session itself is the HttpOnly `sid` cookie, which
 * JavaScript never sees.
 */
export type SessionState =
  { status: 'loading' } | { status: 'signed-out' } | { status: 'signed-in'; user: MeUser };

export interface SessionApi {
  state: SessionState;
  signIn: (username: string, pin: string) => Promise<ApiResult<MeResponse>>;
  signOut: () => Promise<void>;
  /** Redeems a setup code (`POST /api/setup`, TASK-0013); signs in as the new admin on success. */
  redeemSetupCode: (input: SetupRequest) => Promise<ApiResult<MeResponse>>;
}

export interface SetupRequest {
  code: string;
  username: string;
  pin: string;
  language: Locale;
}

const SessionContext = createContext<SessionApi | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    void api<MeResponse>('/api/me').then((res) => {
      if (cancelled) return;
      setState(res.ok ? { status: 'signed-in', user: res.data.user } : { status: 'signed-out' });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (username: string, pin: string) => {
    const res = await api<MeResponse>('/api/auth/login', {
      method: 'POST',
      body: { username, pin },
    });
    if (res.ok) setState({ status: 'signed-in', user: res.data.user });
    return res;
  }, []);

  const signOut = useCallback(async () => {
    await api<void>('/api/auth/logout', { method: 'POST', body: {} });
    // Signed out locally even if the request failed: the next /api/me call decides anyway.
    setState({ status: 'signed-out' });
  }, []);

  const redeemSetupCode = useCallback(async (input: SetupRequest) => {
    const res = await api<MeResponse>('/api/setup', { method: 'POST', body: input });
    if (res.ok) setState({ status: 'signed-in', user: res.data.user });
    return res;
  }, []);

  const value = useMemo(
    () => ({ state, signIn, signOut, redeemSetupCode }),
    [state, signIn, signOut, redeemSetupCode],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
