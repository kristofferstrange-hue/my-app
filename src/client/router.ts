import { useSyncExternalStore } from 'react';

/**
 * Minimal client-side routing on the History API (two pages so far: `/login` and the signed-in
 * home). Swap for React Router when the app grows (ADR-0001 lists it as the target).
 */
export const LOGIN_PATH = '/login';
export const HOME_PATH = '/';
/** First admin with a one-time setup code (TASK-0013, ADR-0003). Signed-out only. */
export const SETUP_PATH = '/setup';
/** Admin console (ENH-0007). Admins only; everyone else is sent to the home page. */
export const ADMIN_PATH = '/admin';

const EVENT = 'skillquest:navigate';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

const getPath = () => window.location.pathname;

/** The current path; re-renders on `navigate()` and on back/forward. */
export function usePath(): string {
  return useSyncExternalStore(subscribe, getPath, getPath);
}

export function navigate(path: string, { replace = false }: { replace?: boolean } = {}): void {
  if (window.location.pathname === path) return;
  if (replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(EVENT));
}
