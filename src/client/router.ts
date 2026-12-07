/**
 * Client routes (ADR-0001 Amendment 1: React Router since TASK-0007, the first route with a
 * path parameter). The route table itself is in `App.tsx`; this file holds the path constants.
 *
 * Navigate with React Router: `<Link to={HOME_PATH}>`, `<Navigate to={...} replace />` or
 * `const navigate = useNavigate(); navigate(HOME_PATH)`. Only pass app-internal paths (these
 * constants, or `appPath()` of a registered app id), never a value taken from the URL or the
 * API, so navigation cannot become an open redirect.
 */
export const LOGIN_PATH = '/login';
export const HOME_PATH = '/';
/** First admin with a one-time setup code (TASK-0013, ADR-0003). Signed-out only. */
export const SETUP_PATH = '/setup';
/** A kid asks for an account (ENH-0006). Signed-out only. */
export const REQUEST_PATH = '/request';
/** Admin console (ENH-0007). Admins only; everyone else is sent to the home page. */
export const ADMIN_PATH = '/admin';
/** The signed-in user's own settings, e.g. language (ENH-0005). */
export const SETTINGS_PATH = '/settings';
/** The kid's reward track, "My rewards" (ENH-0035). */
export const REWARDS_PATH = '/rewards';

/** A learning app (TASK-0007). The app is looked up in the registry by `appId`. */
export const APP_PATH = '/apps/:appId';

/** `/apps/<id>` for a registered app id. */
export function appPath(appId: string): string {
  return `/apps/${encodeURIComponent(appId)}`;
}
