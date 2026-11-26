import { useTranslation } from 'react-i18next';
import { errorKey } from '../i18n/errors';

/**
 * Shows an error code (from the API or `NETWORK`) as text in the active language, from
 * `common.errors.<CODE>`. Unknown codes show the generic `UNKNOWN` text.
 */
export function ErrorMessage({ code }: { code: unknown }) {
  const { t } = useTranslation();
  return (
    <p className="error-message" role="alert">
      {t(errorKey(code))}
    </p>
  );
}
