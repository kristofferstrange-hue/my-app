import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReportDialog } from './ReportDialog';
import './report.css';

/**
 * ENH-0057: the small "Tell us" button at the bottom of every signed-in page (home, every game,
 * My rewards, settings, admin). It opens the report dialog over the page: nothing navigates and
 * a round in progress stays as it is. Closing the dialog puts focus back on this button.
 */
export function ReportButton() {
  const { t } = useTranslation('report');
  const [open, setOpen] = useState(false);
  return (
    <div className="report-bar">
      <button
        type="button"
        className="button button--secondary report-button"
        data-testid="report-button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {t('button')}
      </button>
      {open ? <ReportDialog onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
