import type { Locale } from '../../shared/i18n/locales';
import enAdmin from './en/admin.json';
import enApps from './en/apps.json';
import enAuth from './en/auth.json';
import enCommon from './en/common.json';
import enHome from './en/home.json';
import enMascot from './en/mascot.json';
import enReport from './en/report.json';
import enRewards from './en/rewards.json';
import enSettings from './en/settings.json';
import enSetup from './en/setup.json';
import frAdmin from './fr/admin.json';
import frApps from './fr/apps.json';
import frAuth from './fr/auth.json';
import frCommon from './fr/common.json';
import frHome from './fr/home.json';
import frMascot from './fr/mascot.json';
import frReport from './fr/report.json';
import frRewards from './fr/rewards.json';
import frSettings from './fr/settings.json';
import frSetup from './fr/setup.json';
import nbAdmin from './nb/admin.json';
import nbApps from './nb/apps.json';
import nbAuth from './nb/auth.json';
import nbCommon from './nb/common.json';
import nbHome from './nb/home.json';
import nbMascot from './nb/mascot.json';
import nbReport from './nb/report.json';
import nbRewards from './nb/rewards.json';
import nbSettings from './nb/settings.json';
import nbSetup from './nb/setup.json';

/**
 * Core namespaces, bundled with the SPA. One JSON file per locale per namespace:
 * `src/client/i18n/<locale>/<namespace>.json`.
 *
 * Adding a namespace (e.g. `setup` in TASK-0013, `admin` in ENH-0007):
 * 1. create `en/<ns>.json`, `nb/<ns>.json` and `fr/<ns>.json`,
 * 2. import them below and add them to `coreResources`,
 * 3. `npm test`: the parity test checks the files on disk against this list.
 *
 * Learning-app namespaces (`app.<id>`) are NOT listed here: the card texts come from each app's
 * manifest and the rest loads with the game (see `apps.ts`).
 */
export const coreResources = {
  en: {
    common: enCommon,
    auth: enAuth,
    setup: enSetup,
    admin: enAdmin,
    apps: enApps,
    home: enHome,
    settings: enSettings,
    mascot: enMascot,
    rewards: enRewards,
    report: enReport,
  },
  nb: {
    common: nbCommon as typeof enCommon,
    auth: nbAuth as typeof enAuth,
    setup: nbSetup as typeof enSetup,
    admin: nbAdmin as typeof enAdmin,
    apps: nbApps as typeof enApps,
    home: nbHome as typeof enHome,
    settings: nbSettings as typeof enSettings,
    mascot: nbMascot as typeof enMascot,
    rewards: nbRewards as typeof enRewards,
    report: nbReport as typeof enReport,
  },
  fr: {
    common: frCommon as typeof enCommon,
    auth: frAuth as typeof enAuth,
    setup: frSetup as typeof enSetup,
    admin: frAdmin as typeof enAdmin,
    apps: frApps as typeof enApps,
    home: frHome as typeof enHome,
    settings: frSettings as typeof enSettings,
    mascot: frMascot as typeof enMascot,
    rewards: frRewards as typeof enRewards,
    report: frReport as typeof enReport,
  },
} satisfies Record<Locale, Record<string, unknown>>;

export type CoreNamespace = keyof (typeof coreResources)['en'];

export const CORE_NAMESPACES = Object.keys(coreResources.en) as CoreNamespace[];

export const DEFAULT_NAMESPACE = 'common' satisfies CoreNamespace;
