import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './components/LanguageSwitcher';

/** Hello page of the walking skeleton (TASK-0002). Replaced by the login page in ENH-0002. */
export function App() {
  const { t } = useTranslation();
  return (
    <main className="hello">
      <LanguageSwitcher />
      <h1>{t('app.name')}</h1>
      <p className="hello__title">{t('hello.title')}</p>
      <p>{t('hello.body')}</p>
    </main>
  );
}
