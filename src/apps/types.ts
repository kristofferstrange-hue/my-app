import type { ComponentType } from 'react';
import type { ZodType } from '../shared/zod';
import type { AppCatalogs, Locale } from '../shared/i18n/locales';
import type { RoundDailyGoal } from '../shared/daily-goal';
import type { RoundReward } from '../shared/rewards';

/**
 * The learning-app plug-in contract (docs/architecture.md section 4, TASK-0007).
 *
 * An app is one folder `src/apps/<appId>/` plus one line in `src/apps/registry.ts`:
 *
 *   manifest.ts      `defineApp({...})`: id, version, card texts, server part.
 *                    Server-safe (no React, no DOM): the Worker imports it through the registry.
 *   server.ts        `resultSchema` (Zod) + `initialProgress` + `applyResult`. Pure.
 *   client/App.tsx   default export: the game, a component taking `AppComponentProps`.
 *                    Found by convention and lazy-loaded as its own chunk (`src/apps/client.ts`).
 *   icon.svg         found by convention, bundled.
 *   i18n/card.json   `{en: {title, description}, nb: {...}, fr: {...}}`: what home and admin show.
 *                    In the main bundle, through the manifest (ADR-0007).
 *   i18n/en.json, i18n/nb.json, i18n/fr.json   every other text of the game. Found by convention
 *                    and loaded with the game, all languages together. NEVER import them outside
 *                    tests: a static import puts them back in the main bundle.
 *                    Both parts share the namespace `app.<id>`; every OFFERED language is
 *                    required (`appCatalogLocales`).
 *
 * The client joins the definition with its client part into the documented `AppManifest`.
 */
export type { Locale };

/** One set of texts per language; every offered language is checked by the tests. */
export type AppTexts = AppCatalogs<Record<string, unknown>>;

export interface AppManifest<Result = unknown, Data = unknown> {
  /** kebab-case, stable forever (used in the DB and in URLs). */
  id: string;
  /** Bump when the shape of progress `data` changes (and add `server.migrate`). */
  version: number;
  /** Key in `card` (and so in the app's own i18n namespace `app.<id>`). */
  titleKey: string;
  descriptionKey: string;
  /** URL of the bundled SVG (`src/apps/<id>/icon.svg`). */
  icon: string;
  /** `i18n/card.json`: title and description, always loaded. */
  card: AppTexts;
  /** The rest of the game's texts, every language at once (ADR-0007). */
  loadTexts: () => Promise<AppTexts>;
  loadClient: () => Promise<{ default: ComponentType<AppComponentProps<Data>> }>;
  server: AppServer<Result, Data>;
}

export interface AppServer<Result, Data> {
  /** Validates the body of `POST /api/apps/:id/results`. Bound every array and number. */
  resultSchema: ZodType<Result>;
  initialProgress: () => AppProgress<Data>;
  /**
   * Pure reducer: server-authoritative scoring. Must bound XP per round (the host also refuses
   * anything above `MAX_XP_PER_ROUND`). `xpAwarded`, `xp` and `level` are whole numbers >= 0.
   */
  applyResult: (
    prev: AppProgress<Data>,
    result: Result,
    now: Date,
  ) => { next: AppProgress<Data>; xpAwarded: number };
  /** Optional: migrate stored data from an older manifest version. */
  migrate?: (fromVersion: number, data: unknown) => Data;
}

export interface AppProgress<Data> {
  xp: number;
  level: number;
  data: Data;
}

export interface AppComponentProps<Data> {
  locale: Locale;
  progress: AppProgress<Data>;
  /**
   * Posts to `/api/apps/:id/results`. Resolves with the updated progress and the XP awarded.
   * Rejects with an `AppResultError` (`code` is an API error code such as `VALIDATION`).
   */
  submitResult: (result: unknown) => Promise<SubmitResultResponse<Data>>;
  /** Back to the landing page. */
  exit: () => void;
  /**
   * ENH-0053: tells the host whether a round is in progress, so its shared "Back to menu" button
   * asks "Leave this round?" before leaving. Always passed; calling it is optional (a game that
   * never calls it still gets the button, without the question). Call it from one `useEffect`:
   *
   *   useEffect(() => {
   *     setRoundInProgress(answers.length > 0 && (phase.name === 'play' || phase.name === 'error'));
   *   }, [answers.length, phase.name, setRoundInProgress]);
   *
   * In progress = at least one answer given and the round not sent yet (including the "could
   * not save, try again" screen). Saving and the result screen are not in progress: leaving then
   * loses nothing. The host resets it to `false` when the game is left or changed.
   */
  setRoundInProgress: (active: boolean) => void;
}

/**
 * What `src/apps/<id>/manifest.ts` exports: the server-safe part of the manifest. `icon`,
 * `loadClient` and `loadTexts` are added on the client by convention (`src/apps/client.ts`), so
 * the Worker never bundles React, game UI or game texts.
 */
export type AppDefinition<Result = unknown, Data = unknown> = Omit<
  AppManifest<Result, Data>,
  'icon' | 'loadClient' | 'loadTexts'
>;

// Lists of apps mix Result/Data types; `applyResult` takes Result as a parameter, so a
// specific app is only assignable to a list element typed with `any`.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type AnyAppDefinition = AppDefinition<any, any>;
export type AnyAppManifest = AppManifest<any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Identity helper so `Result` and `Data` are inferred from `server`. */
export function defineApp<Result, Data>(
  definition: AppDefinition<Result, Data>,
): AppDefinition<Result, Data> {
  return definition;
}

/**
 * `submitResult` rejects with this when the API refuses a result: `code` is the API error code
 * (`VALIDATION`, `AUTH_REQUIRED`, ...), or `NETWORK` / `UNKNOWN` from the client.
 */
export class AppResultError extends Error {
  readonly code: string;
  readonly details: unknown;
  constructor(code: string, details?: unknown) {
    super(`submitResult failed: ${code}`);
    this.name = 'AppResultError';
    this.code = code;
    this.details = details;
  }
}

/** Host-level ceiling on `xpAwarded` per round, whatever an app's reducer returns. */
export const MAX_XP_PER_ROUND = 1000;

/** App ids: kebab-case, 2 to 40 characters, starting with a letter. */
export const APP_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const APP_ID_MAX_LENGTH = 40;

// ---- API shapes (shared by the Worker routes and the SPA) ----

/** `GET /api/apps/:appId/progress` */
export interface ProgressResponse<Data = unknown> {
  progress: AppProgress<Data>;
}

/** `POST /api/apps/:appId/results` */
export interface SubmitResultResponse<Data = unknown> {
  progress: AppProgress<Data>;
  xpAwarded: number;
  /** ENH-0035: what the round added to the reward track (server-computed). */
  reward?: RoundReward;
  /**
   * ENH-0020: the daily goal after this round. Only present when the round counted
   * (xpAwarded > 0). Games ignore it; the host shows a notice when `justMet`.
   */
  dailyGoal?: RoundDailyGoal;
}

/** `GET /api/apps`: installed apps with the user's summary (progress `data` is left out). */
export interface AppsListResponse {
  apps: AppSummaryEntry[];
}

/** One app in `GET /api/apps`. */
export interface AppSummaryEntry {
  id: string;
  version: number;
  xp: number;
  level: number;
  /** ENH-0026: the user has finished at least one round (even one that scored 0 XP). */
  played: boolean;
  /** ENH-0026: when the last round was saved (ISO 8601 UTC), or `null` if never played. */
  lastPlayedAt: string | null;
}
