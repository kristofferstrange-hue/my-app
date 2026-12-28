import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { APP_MANIFESTS } from '../apps/client';
import { App } from './App';
import { bindDocumentLanguage, createI18n, detectInitialLocale } from './i18n';
import './styles.css';

// Name and description of each installed learning app (`app.<id>`); a game's other texts load
// when it is opened (ADR-0007).
const i18n = createI18n({ lng: detectInitialLocale(), apps: APP_MANIFESTS });
bindDocumentLanguage(i18n);

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing from index.html');
createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>
  </StrictMode>,
);
