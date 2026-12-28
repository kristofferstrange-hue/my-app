import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { CreateUserResponse, AdminUser } from '../../../shared/admin';
import { LOCALE_NAMES } from '../../../shared/i18n/locales';
import type { PendingRequest, PendingRequestsResponse } from '../../../shared/requests';
import { api } from '../../api';
import type { UiErrorCode } from '../../i18n';
import { ErrorMessage } from '../ErrorMessage';
import { AdminDialog } from './AdminDialog';
import { daysAgo, daysAgoKey } from './UserProgress';

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; requests: PendingRequest[]; loadedAt: Date }
  | { status: 'error'; code: UiErrorCode };

type Notice =
  | { kind: 'rejected' | 'taken'; name: string }
  | { kind: 'gone' }
  | { kind: 'error'; code: UiErrorCode };

export interface AccountRequestsProps {
  /** A request was approved: the new learner, for the user list and the card (ENH-0023). */
  onApproved: (user: AdminUser) => void;
  /** The "Requests" heading, so the page can move the focus there. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
}

/**
 * "Requests (N)" on `/admin` (ENH-0009): kids who asked for an account on `/request`
 * (ENH-0006), oldest first, with nickname, language and "asked N days ago". The API only
 * returns requests younger than 30 days.
 *
 * Approve creates the learner from the stored name, PIN hash and language; the page then shows
 * the ChildCard (ENH-0023), so nothing is announced here. Reject asks first in
 * an AdminDialog (focus trap, Esc = Cancel, Cancel has the first focus). A request that someone
 * already handled (other tab, `404`) refreshes the list. `409 USERNAME_TAKEN` keeps the request
 * and says so, so it can be rejected.
 */
export function AccountRequests({ onApproved, headingRef }: AccountRequestsProps) {
  const { t } = useTranslation(['admin', 'common']);
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [rejecting, setRejecting] = useState<PendingRequest | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const res = await api<PendingRequestsResponse>('/api/admin/requests');
    if (res.ok) {
      setList({ status: 'ready', requests: res.data.requests, loadedAt: new Date() });
    } else {
      setList({ status: 'error', code: res.code });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api<PendingRequestsResponse>('/api/admin/requests').then((res) => {
      if (cancelled) return;
      setList(
        res.ok
          ? { status: 'ready', requests: res.data.requests, loadedAt: new Date() }
          : { status: 'error', code: res.code },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const remove = (id: number) =>
    setList((prev) =>
      prev.status === 'ready'
        ? { ...prev, requests: prev.requests.filter((r) => r.id !== id) }
        : prev,
    );

  async function approve(request: PendingRequest) {
    if (busy.current) return;
    busy.current = true;
    setNotice(null);
    const res = await api<CreateUserResponse>(`/api/admin/requests/${request.id}/approve`, {
      method: 'POST',
    });
    busy.current = false;
    if (res.ok) {
      remove(request.id);
      return onApproved(res.data.user);
    }
    if (res.code === 'USERNAME_TAKEN') return setNotice({ kind: 'taken', name: request.username });
    if (res.code === 'NOT_FOUND') {
      setNotice({ kind: 'gone' });
      return load();
    }
    setNotice({ kind: 'error', code: res.code });
  }

  async function reject(request: PendingRequest): Promise<UiErrorCode | null> {
    const res = await api<unknown>(`/api/admin/requests/${request.id}/reject`, {
      method: 'POST',
    });
    if (res.ok) {
      remove(request.id);
      setNotice({ kind: 'rejected', name: request.username });
      return null;
    }
    if (res.code === 'NOT_FOUND') {
      setNotice({ kind: 'gone' });
      await load();
      return null;
    }
    return res.code;
  }

  return (
    <section
      className="admin__section admin-requests"
      aria-labelledby="admin-requests"
      aria-busy={list.status === 'loading'}
    >
      <h2 id="admin-requests" ref={headingRef} tabIndex={-1}>
        {/* BUG-0048: no number until the list has loaded. */}
        {list.status === 'ready'
          ? t('requests.title', { count: list.requests.length })
          : t('requests.heading')}
      </h2>
      <p className="admin-requests__intro">{t('requests.intro')}</p>
      {notice?.kind === 'error' ? <ErrorMessage code={notice.code} /> : null}
      {notice?.kind === 'taken' ? (
        <p className="error-message" role="alert">
          {t('requests.taken', { name: notice.name })}
        </p>
      ) : null}
      <p className="admin-requests__notice" aria-live="polite">
        {notice?.kind === 'rejected'
          ? t('requests.rejected', { name: notice.name })
          : notice?.kind === 'gone'
            ? t('requests.gone')
            : ''}
      </p>

      {list.status === 'loading' ? (
        <p>{t('requests.loading')}</p>
      ) : list.status === 'error' ? (
        <ErrorMessage code={list.code} />
      ) : list.requests.length === 0 ? (
        <p className="admin-requests__empty">{t('requests.empty')}</p>
      ) : (
        <ul className="user-list admin-requests__list">
          {list.requests.map((request) => {
            const days = daysAgo(request.createdAt, list.loadedAt);
            return (
              <li key={request.id} className="user-card admin-request">
                <p className="user-card__name">{request.username}</p>
                <dl className="user-card__facts">
                  <div>
                    <dt>{t('requests.language')}</dt>
                    <dd lang={request.language}>{LOCALE_NAMES[request.language]}</dd>
                  </div>
                  {days !== null ? (
                    <div>
                      <dt>{t('requests.asked')}</dt>
                      <dd>{t(daysAgoKey(days), { count: days })}</dd>
                    </div>
                  ) : null}
                </dl>
                <div
                  className="user-card__actions"
                  role="group"
                  aria-label={t('users.actions', { name: request.username })}
                >
                  <button
                    type="button"
                    className="button button--small button--primary"
                    aria-label={t('requests.approveLabel', { name: request.username })}
                    onClick={() => void approve(request)}
                  >
                    {t('requests.approve')}
                  </button>
                  <button
                    type="button"
                    className="button button--small button--danger-outline"
                    aria-label={t('requests.rejectLabel', { name: request.username })}
                    onClick={() => {
                      setNotice(null);
                      setRejecting(request);
                    }}
                  >
                    {t('requests.reject')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {rejecting ? (
        <RejectRequestDialog
          request={rejecting}
          onClose={() => setRejecting(null)}
          onConfirm={async () => {
            const code = await reject(rejecting);
            if (!code) setRejecting(null);
            return code;
          }}
        />
      ) : null}
    </section>
  );
}

function RejectRequestDialog({
  request,
  onClose,
  onConfirm,
}: {
  request: PendingRequest;
  onClose: () => void;
  onConfirm: () => Promise<UiErrorCode | null>;
}) {
  const { t } = useTranslation('admin');
  const [error, setError] = useState<UiErrorCode | null>(null);
  const busy = useRef(false);

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    const code = await onConfirm();
    busy.current = false;
    if (code) setError(code);
  }

  return (
    <AdminDialog title={t('requests.rejectTitle', { name: request.username })} onClose={onClose}>
      <p className="admin-dialog__text">{t('requests.rejectBody', { name: request.username })}</p>
      {error ? <ErrorMessage code={error} /> : null}
      <div className="admin-dialog__buttons">
        {/* autoFocus: the safe choice gets the first focus in the modal. */}
        <button type="button" className="button button--outline" onClick={onClose} autoFocus>
          {t('requests.rejectCancel')}
        </button>
        <button type="button" className="button button--danger" onClick={() => void confirm()}>
          {t('requests.rejectConfirm')}
        </button>
      </div>
    </AdminDialog>
  );
}
