import 'i18next';
import type { coreResources } from './resources';

// Typed `t()` keys (ADR-0001): `t('hello.title')` compiles, `t('hello.titel')` does not.
// English is the source of truth for the key set; the parity test keeps `nb` in step.
//
// Learning apps add their own namespace types by augmenting `ResourceNamespaceMap`
// (not `resources`), e.g. in `src/apps/tell-time/i18n/i18next.d.ts`:
//
//   declare module 'i18next' {
//     interface ResourceNamespaceMap { 'app.tell-time': typeof import('./en.json') }
//   }
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: (typeof coreResources)['en'];
  }
}
