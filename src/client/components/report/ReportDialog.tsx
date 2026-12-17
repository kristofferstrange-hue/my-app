import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { APP_MANIFESTS } from '../../../apps/client';
import {
  REPORT_KINDS,
  REPORT_MAX_LENGTH,
  isReportsFull,
  type ReportKind,
} from '../../../shared/reports';
import { sendReport } from '../../api';
import { useLanguage, type UiErrorCode } from '../../i18n';
import { ErrorMessage } from '../ErrorMessage';
import { CLIENT_VERSION, buildReportContext, contextLine, type ReportContext } from './context';

type Problem = 'hint' | 'rateLimited' | 'full' | { code: UiErrorCode };

export interface ReportDialogProps {
  onClose: () => void;
}

const APP_IDS = APP_MANIFESTS.map((m) => m.id);

function currentContext(pathname: string, language: ReportContext['lang']): ReportContext {
  return buildReportContext({
    pathname,
    language,
    version: CLIENT_VERSION,
    appIds: APP_IDS,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    rootFontPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
  });
}

/**
 * ENH-0057: the "Tell us" dialog. Native `<dialog>` opened with `showModal()` (like
 * `AdminDialog` and the game's "Leave this round?"): the browser keeps focus inside and makes
 * the page behind it inert; Escape fires `cancel`, which closes it. Mount to open, unmount to
 * close; focus then goes back to the opener ("Tell us"). The first choice has focus on open.
 *
 * Two big choices (bug / idea), one text box of at most 500 characters with "N characters
 * left", the context line, Send and Cancel. With no choice or only spaces, Send shows a hint
 * and sends nothing. After sending: the thanks message and Close (which then has focus).
 *
 * PRIVACY: the text goes to `POST /api/reports` only. Never log it.
 */
export function ReportDialog({ onClose }: ReportDialogProps) {
  const { t } = useTranslation(['report', 'common']);
  const { pathname } = useLocation();
  const { language } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();
  const leftId = useId();
  const contextId = useId();
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [status, setStatus] = useState<'editing' | 'sending' | 'sent'>('editing');
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const context = useMemo(() => currentContext(pathname, language), [pathname, language]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    // jsdom has no showModal(); the attribute is enough for unit tests.
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    firstChoice.current?.focus();
    const onCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    if (status === 'sent') closeRef.current?.focus();
  }, [status]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (status !== 'editing') return;
    if (!kind || message.trim() === '') return setProblem('hint');
    setProblem(null);
    setStatus('sending');
    // Measured again now: the kid may have turned the phone while writing.
    const res = await sendReport({ kind, message, ...currentContext(pathname, language) });
    if (res.ok) return setStatus('sent');
    setStatus('editing');
    if (res.code === 'RATE_LIMITED')
      return setProblem(isReportsFull(res.details) ? 'full' : 'rateLimited');
    setProblem({ code: res.code });
  }

  const left = REPORT_MAX_LENGTH - message.length;

  return (
    <dialog
      ref={ref}
      className="report-dialog"
      aria-labelledby={titleId}
      data-testid="report-dialog"
    >
      <h2 id={titleId} className="report-dialog__title">
        {t('title')}
      </h2>
      {status === 'sent' ? (
        <>
          <p className="report-dialog__thanks" role="status">
            {t('thanks')}
          </p>
          <div className="report-dialog__buttons">
            <button
              ref={closeRef}
              type="button"
              className="button button--primary"
              onClick={onClose}
            >
              {t('close')}
            </button>
          </div>
        </>
      ) : (
        <form className="report-dialog__form" noValidate onSubmit={(e) => void send(e)}>
          <fieldset className="report-dialog__kinds" aria-labelledby={titleId}>
            {REPORT_KINDS.map((k, i) => (
              <label key={k} className="report-kind" data-kind={k}>
                <input
                  ref={i === 0 ? firstChoice : undefined}
                  type="radio"
                  name="report-kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                    if (problem === 'hint') setProblem(null);
                  }}
                />
                <span>{t(`kind.${k}`)}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor={messageId} className="report-dialog__label">
            {t('message')}
          </label>
          <textarea
            id={messageId}
            className="report-dialog__message"
            rows={4}
            maxLength={REPORT_MAX_LENGTH}
            value={message}
            aria-describedby={`${leftId} ${contextId}`}
            onChange={(e) => {
              setMessage(e.target.value);
              if (problem === 'hint') setProblem(null);
            }}
          />
          <p id={leftId} className="report-dialog__left" data-testid="report-left">
            {t('left', { count: left })}
          </p>
          <div id={contextId} className="report-dialog__context">
            <p className="report-dialog__small">{t('context')}</p>
            <p className="report-dialog__small" data-testid="report-context" translate="no">
              {contextLine(context)}
            </p>
          </div>
          {problem === null ? null : typeof problem === 'string' ? (
            <p className="error-message report-dialog__problem" role="alert">
              {t(problem)}
            </p>
          ) : (
            <ErrorMessage code={problem.code} />
          )}
          <div className="report-dialog__buttons">
            <button
              type="submit"
              className="button button--primary"
              disabled={status === 'sending'}
            >
              {t('send')}
            </button>
            <button type="button" className="button button--secondary" onClick={onClose}>
              {t('cancel')}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
