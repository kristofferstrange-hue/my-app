import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import type {
  AdminAppProgress,
  AdminProgressResponse,
  AdminUser,
  AdminUsersResponse,
  UpdateUserResponse,
} from '../../shared/admin';
import { api } from '../api';
import { ErrorMessage } from '../components/ErrorMessage';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { AccountRequests } from '../components/admin/AccountRequests';
import { ChildCard, type ChildCardData } from '../components/admin/ChildCard';
import { DeleteUserDialog } from '../components/admin/DeleteUserDialog';
import { EditUserDialog } from '../components/admin/EditUserDialog';
import { NewUserForm } from '../components/admin/NewUserForm';
import { Reports } from '../components/admin/Reports';
import { ReportButton } from '../components/report/ReportButton';
import { UserList, type UserActions } from '../components/admin/UserList';
import type { ProgressView } from '../components/admin/UserProgress';
import '../components/admin/admin.css';
import type { UiErrorCode } from '../i18n';
import { HOME_PATH } from '../router';

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; users: AdminUser[]; loadedAt: Date }
  | { status: 'error'; code: UiErrorCode };

/** The open dialog, if any (ENH-0008). */
type Dialog = { kind: 'edit'; user: AdminUser } | { kind: 'delete'; user: AdminUser } | null;

/** A short polite message under the list heading ("Changes for kari saved."). */
type Notice = { kind: 'saved' | 'unlocked' | 'deleted'; name: string } | { error: UiErrorCode };

const byUsername = (a: AdminUser, b: AdminUser) =>
  a.username < b.username ? -1 : a.username > b.username ? 1 : 0;

/**
 * `/admin` (ENH-0007): the grown-up's console. Lists every user (`GET /api/admin/users`) and
 * has the "New user" form. App.tsx only shows this page to admins; the API checks again
 * (`401` signed out, `403` learners). A `401` means the session ended; the API client handles
 * that for every page (BUG-0009) and the app shows the login page. A `403` sends the browser to
 * the home page.
 *
 * ENH-0008: each user card has Edit (dialog), Unlock (when locked) and Delete (confirmation
 * dialog). Results are announced in a polite live region under the list heading.
 *
 * ENH-0009: "Requests (N)" at the top: approve or reject kids' account requests.
 *
 * ENH-0023: a new account (created or approved) shows the ChildCard, which holds the page's one
 * status region.
 *
 * ENH-0018: each card's "Progress" button shows the games played, level, XP and last played.
 *
 * ENH-0057: "Reports (N)" first: the kids' "Tell us" bug and idea reports, with Done and Copy all.
 */
export function AdminPage() {
  const { t } = useTranslation(['admin', 'common']);
  const navigate = useNavigate();
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [card, setCard] = useState<ChildCardData | null>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const requestsHeadingRef = useRef<HTMLHeadingElement>(null);
  const [progress, setProgress] = useState<ProgressView>({ status: 'loading' });

  // ENH-0018: everyone's games in one request, shown behind each card's "Progress" button.
  // A 403 is left to the users request above (it sends the browser home).
  useEffect(() => {
    let cancelled = false;
    void api<AdminProgressResponse>('/api/admin/progress').then((res) => {
      if (cancelled) return;
      if (!res.ok) return setProgress({ status: 'error', code: res.code });
      const byUser = new Map<number, readonly AdminAppProgress[]>(
        res.data.users.map((u) => [u.userId, u.apps]),
      );
      setProgress({ status: 'ready', byUser, loadedAt: new Date() });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api<AdminUsersResponse>('/api/admin/users').then((res) => {
      if (cancelled) return;
      if (res.ok) {
        return setList({
          status: 'ready',
          users: [...res.data.users].sort(byUsername),
          loadedAt: new Date(),
        });
      }
      if (res.code === 'FORBIDDEN') return navigate(HOME_PATH, { replace: true });
      setList({ status: 'error', code: res.code });
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const updateUsers = useCallback((change: (users: AdminUser[]) => AdminUser[]) => {
    setList((prev) =>
      prev.status === 'ready'
        ? { ...prev, users: change(prev.users).sort(byUsername), loadedAt: new Date() }
        : prev,
    );
  }, []);

  const replaceUser = useCallback(
    (user: AdminUser) => updateUsers((users) => users.map((u) => (u.id === user.id ? user : u))),
    [updateUsers],
  );

  const addUser = useCallback(
    (kind: ChildCardData['kind'], user: AdminUser) => {
      updateUsers((users) => [...users, user]);
      setCard({ kind, user });
    },
    [updateUsers],
  );

  function closeCard() {
    const target = card?.kind === 'approved' ? requestsHeadingRef : usernameRef;
    setCard(null);
    target.current?.focus();
  }

  /** The card is out of date once its user is edited (new name or PIN) or deleted. */
  const dropCardOf = (user: AdminUser) =>
    setCard((prev) => (prev?.user.id === user.id ? null : prev));

  const closeDialog = useCallback(() => setDialog(null), []);

  const actions = useMemo<UserActions>(() => {
    async function unlock(user: AdminUser) {
      const res = await api<UpdateUserResponse>(`/api/admin/users/${user.id}/unlock`, {
        method: 'POST',
      });
      if (!res.ok) return setNotice({ error: res.code });
      replaceUser(res.data.user);
      setNotice({ kind: 'unlocked', name: res.data.user.username });
    }
    return {
      onEdit: (user) => {
        setNotice(null);
        setDialog({ kind: 'edit', user });
      },
      onDelete: (user) => {
        setNotice(null);
        setDialog({ kind: 'delete', user });
      },
      onUnlock: (user) => {
        setNotice(null);
        void unlock(user);
      },
    };
  }, [replaceUser]);

  return (
    <main className="admin">
      <LanguageSwitcher />
      <h1>{t('admin:title')}</h1>
      <p className="admin__intro">{t('admin:intro')}</p>
      <Link to={HOME_PATH} className="button button--secondary admin__back">
        {t('admin:back')}
      </Link>

      {/* ENH-0057: "Tell us" reports first, then ENH-0009's account requests. */}
      <Reports />
      {/* ENH-0009: kids' account requests, above the user list. */}
      <AccountRequests
        onApproved={(user) => addUser('approved', user)}
        headingRef={requestsHeadingRef}
      />
      <ChildCard card={card} onClose={closeCard} />

      <div className="admin__columns">
        <section className="admin__section" aria-labelledby="admin-new-user">
          <h2 id="admin-new-user">{t('admin:form.title')}</h2>
          <NewUserForm onCreated={(user) => addUser('created', user)} usernameRef={usernameRef} />
        </section>

        <section
          className="admin__section"
          aria-labelledby="admin-users"
          aria-busy={list.status === 'loading'}
        >
          <h2 id="admin-users">{t('admin:users.title')}</h2>
          {notice && 'error' in notice ? <ErrorMessage code={notice.error} /> : null}
          {/* Not role="status": the ChildCard owns the page's one status region. */}
          <p className="admin__notice" aria-live="polite">
            {notice && 'kind' in notice
              ? t(`admin:notice.${notice.kind}`, { name: notice.name })
              : ''}
          </p>
          {list.status === 'loading' ? (
            <p>{t('admin:users.loading')}</p>
          ) : list.status === 'error' ? (
            <ErrorMessage code={list.code} />
          ) : (
            <UserList
              users={list.users}
              actions={actions}
              now={list.loadedAt}
              progress={progress}
            />
          )}
        </section>
      </div>

      {dialog?.kind === 'edit' ? (
        <EditUserDialog
          user={dialog.user}
          onClose={closeDialog}
          onSaved={(user) => {
            replaceUser(user);
            dropCardOf(user);
            setDialog(null);
            setNotice({ kind: 'saved', name: user.username });
          }}
        />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <DeleteUserDialog
          user={dialog.user}
          onClose={closeDialog}
          onDeleted={(user) => {
            updateUsers((users) => users.filter((u) => u.id !== user.id));
            dropCardOf(user);
            setDialog(null);
            setNotice({ kind: 'deleted', name: user.username });
          }}
        />
      ) : null}
      <ReportButton />
    </main>
  );
}
