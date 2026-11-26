import type { User } from './db/users';

/** Options for building the Hono app. Tests inject a fixed clock. */
export interface AppOptions {
  /** Current time; defaults to `new Date()`. Used for sessions and rate limits. */
  now?: () => Date;
}

/** Hono environment of the API: bindings plus per-request variables set by middleware. */
export interface AppEnv {
  Bindings: Env;
  Variables: {
    now: () => Date;
    /**
     * The signed-in user from the session cookie (full row, including `pinHash`), or null.
     * Never send it as is: always map it through `toPublicUser`.
     */
    user: User | null;
    /** sha256(token) of the current session, or null when not signed in. */
    sessionTokenHash: string | null;
  };
}
