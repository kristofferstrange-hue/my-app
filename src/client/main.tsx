import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { App } from './App';
import { bindDocumentLanguage, createI18n, detectInitialLocale } from './i18n';
import './styles.css';

const i18n = createI18n({ lng: detectInitialLocale() });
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
