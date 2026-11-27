import { useCallback, useEffect, useState } from 'react';
import type { AppsListResponse } from '../../../apps/types';
import { api } from '../../api';
import type { UiErrorCode } from '../../i18n';
import type { AppSummary } from './apps';

export type AppSummariesState =
  | { status: 'loading' }
  | { status: 'error'; code: UiErrorCode }
  | { status: 'ready'; apps: AppSummary[] };

/**
 * `GET /api/apps` for the home page. Fetched every time the page mounts, so coming back from a
 * game (`exit()`) shows the new level and XP. `reload()` asks again (the "Try again" button).
 */
export function useAppSummaries(): { state: AppSummariesState; reload: () => void } {
  const [state, setState] = useState<AppSummariesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void api<AppsListResponse>('/api/apps').then((res) => {
      if (cancelled) return;
      setState(
        res.ok && Array.isArray(res.data?.apps)
          ? { status: 'ready', apps: res.data.apps }
          : { status: 'error', code: res.ok ? 'UNKNOWN' : res.code },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, reload };
}
