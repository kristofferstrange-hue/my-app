import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APPS, findApp } from '../../../apps/registry';
import { LOCALE_NAMES } from '../../../shared/i18n/locales';
import type { AdminReport } from '../../../shared/reports';
import { deleteReport, listReports } from '../../api';
import { appNamespace, useLanguage, type UiErrorCode } from '../../i18n';
import { ErrorMessage } from '../ErrorMessage';
import '../report/report.css';

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; reports: AdminReport[] }
  | { status: 'error'; code: UiErrorCode };

type Notice = { kind: 'copied' } | { kind: 'copyFailed' } | { kind: 'error'; code: UiErrorCode };

/** "Dec 17, 2026, 2:03 PM" in the admin's language and the browser's time zone. */
export function formatWhen(iso: string, locale: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}

/**
 * "Copy all" (ENH-0057): every open report as plain text for the parent to paste to the team in
 * chat. Fixed English labels and UTC times, whatever the admin's language, so the team reads
 * every paste the same way. The kid's text follows on its own lines, indented.
 */
export function reportsAsText(reports: readonly AdminReport[]): string {
  const blocks = reports.map((r, i) => {
    const when = r.createdAt.slice(0, 16).replace('T', ' ');
    const where = r.appId ? `${r.path} (game ${r.appId})` : r.path;
    return [
      `${i + 1}. ${r.kind === 'bug' ? 'BUG' : 'IDEA'} from ${r.username}, ${when} UTC`,
      `   Where: ${where}; language ${r.lang}; version ${r.version}; screen ${r.screen}; text ${r.textScale}%`,
      ...r.message.split('\n').map((line) => `   > ${line}`),
    ].join('\n');
  });
  return [`SkillQuest reports (${reports.length})`, ...blocks].join('\n\n') + '\n';
}

/** The game's translated title, or its id for a game this build no longer has. */
function useGameTitle() {
  const { t, i18n } = useTranslation('admin');
  return (appId: string): string => {
    const app = findApp(APPS, appId);
    const ns = appNamespace(appId) as never;
    if (!app || !i18n.exists(app.titleKey, { ns })) return appId;
    return t(app.titleKey as never, { ns }) as string;
  };
}

/**
 * "Reports (N)" at the top of `/admin` (ENH-0057): the "Tell us" bug and idea reports from
 * `GET /api/admin/reports`, newest first: who, bug or idea, the text (plain text with its line
 * breaks, never HTML), where (game name or page path), language, version, screen, text size and
 * when. "Done" deletes one (`DELETE /api/admin/reports/:id`); focus then moves to the next report,
 * or to the heading when none is left. "Copy all" puts every open report on the clipboard as
 * plain text and says "Copied".
 */
export function Reports() {
  const { t } = useTranslation(['admin', 'report', 'common']);
  const { language } = useLanguage();
  const gameTitle = useGameTitle();
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Where focus goes once the list has re-rendered after "Done". */
  const focusAfter = useRef<number | 'heading' | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const items = useRef(new Map<number, HTMLLIElement>());
  const busy = useRef(false);

  const load = useCallback(async () => {
    const res = await listReports();
    setList(
      res.ok ? { status: 'ready', reports: res.data.reports } : { status: 'error', code: res.code },
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listReports().then((res) => {
      if (cancelled) return;
      setList(
        res.ok
          ? { status: 'ready', reports: res.data.reports }
          : { status: 'error', code: res.code },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const after = focusAfter.current;
    if (after === null) return;
    focusAfter.current = null;
    const target = after === 'heading' ? headingRef.current : items.current.get(after);
    (target ?? headingRef.current)?.focus();
  }, [list]);

  async function done(report: AdminReport) {
    if (busy.current || list.status !== 'ready') return;
    busy.current = true;
    setNotice(null);
    const reports = list.reports;
    const index = reports.findIndex((r) => r.id === report.id);
    const next = reports[index + 1] ?? reports[index - 1];
    const res = await deleteReport(report.id);
    busy.current = false;
    if (res.ok || res.code === 'NOT_FOUND') {
      focusAfter.current = next ? next.id : 'heading';
      setList((prev) =>
        prev.status === 'ready'
          ? { ...prev, reports: prev.reports.filter((r) => r.id !== report.id) }
          : prev,
      );
      // Someone else already handled it: show the list as it is now.
      if (!res.ok) await load();
      return;
    }
    setNotice({ kind: 'error', code: res.code });
  }

  async function copyAll() {
    if (list.status !== 'ready') return;
    setNotice(null);
    try {
      await navigator.clipboard.writeText(reportsAsText(list.reports));
      setNotice({ kind: 'copied' });
    } catch {
      setNotice({ kind: 'copyFailed' });
    }
  }

  return (
    <section
      className="admin__section admin-reports"
      aria-labelledby="admin-reports"
      aria-busy={list.status === 'loading'}
    >
      <h2 id="admin-reports" ref={headingRef} tabIndex={-1}>
        {/* BUG-0048: no number until the list has loaded. */}
        {list.status === 'ready'
          ? t('admin:reports.title', { count: list.reports.length })
          : t('admin:reports.heading')}
      </h2>
      <p className="admin-reports__intro">{t('admin:reports.intro')}</p>
      {notice?.kind === 'error' ? <ErrorMessage code={notice.code} /> : null}
      {notice?.kind === 'copyFailed' ? (
        <p className="error-message" role="alert">
          {t('admin:reports.copyFailed')}
        </p>
      ) : null}
      {list.status === 'ready' && list.reports.length > 0 ? (
        <div className="admin-reports__copy">
          <button
            type="button"
            className="button button--small button--outline"
            onClick={() => void copyAll()}
          >
            {t('admin:reports.copyAll')}
          </button>
        </div>
      ) : null}
      <p className="admin-reports__notice" aria-live="polite">
        {notice?.kind === 'copied' ? t('admin:reports.copied') : ''}
      </p>

      {list.status === 'loading' ? (
        <p>{t('admin:reports.loading')}</p>
      ) : list.status === 'error' ? (
        <ErrorMessage code={list.code} />
      ) : list.reports.length === 0 ? (
        <p className="admin-reports__empty">{t('admin:reports.empty')}</p>
      ) : (
        <ul className="user-list admin-reports__list">
          {list.reports.map((report) => (
            <li
              key={report.id}
              className="user-card admin-report"
              data-kind={report.kind}
              tabIndex={-1}
              ref={(el) => {
                if (el) items.current.set(report.id, el);
                else items.current.delete(report.id);
              }}
            >
              <p className="user-card__name">{report.username}</p>
              <p className="admin-report__kind">{t(`report:kind.${report.kind}`)}</p>
              {/* Plain text: React escapes it; CSS keeps the kid's line breaks. */}
              <p className="admin-report__text" data-testid="admin-report-text">
                {report.message}
              </p>
              <dl className="user-card__facts">
                <div>
                  <dt>{t('admin:reports.where')}</dt>
                  <dd>{report.appId ? gameTitle(report.appId) : report.path}</dd>
                </div>
                <div>
                  <dt>{t('admin:reports.language')}</dt>
                  <dd lang={report.lang}>{LOCALE_NAMES[report.lang] ?? report.lang}</dd>
                </div>
                <div>
                  <dt>{t('admin:reports.version')}</dt>
                  <dd>{report.version}</dd>
                </div>
                <div>
                  <dt>{t('admin:reports.screen')}</dt>
                  <dd>{report.screen.replace('x', ' × ')}</dd>
                </div>
                <div>
                  <dt>{t('admin:reports.textSize')}</dt>
                  <dd>{report.textScale} %</dd>
                </div>
                <div>
                  <dt>{t('admin:reports.when')}</dt>
                  <dd>
                    <time dateTime={report.createdAt}>
                      {formatWhen(report.createdAt, language)}
                    </time>
                  </dd>
                </div>
              </dl>
              <div className="user-card__actions">
                <button
                  type="button"
                  className="button button--small button--primary"
                  aria-label={t('admin:reports.doneLabel', { name: report.username })}
                  onClick={() => void done(report)}
                >
                  {t('admin:reports.done')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
