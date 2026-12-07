import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdminUser } from '../../../shared/admin';
import { api } from '../../api';
import type { UiErrorCode } from '../../i18n';
import { ErrorMessage } from '../ErrorMessage';
import { AdminDialog } from './AdminDialog';

export interface DeleteUserDialogProps {
  user: AdminUser;
  onDeleted: (user: AdminUser) => void;
  onClose: () => void;
}

/**
 * "Delete kari?" confirmation (ENH-0008). Names the user and says their progress will be lost.
 * Cancel (or Escape) changes nothing. "Yes, delete" sends `DELETE /api/admin/users/:id`;
 * `409 CANNOT_DELETE_SELF` / `409 LAST_ADMIN` and other errors are shown as translated text
 * inside the dialog. Cancel has the first focus, so Enter right away never deletes.
 */
export function DeleteUserDialog({ user, onDeleted, onClose }: DeleteUserDialogProps) {
  const { t } = useTranslation('admin');
  const [error, setError] = useState<UiErrorCode | null>(null);
  const busy = useRef(false);

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    const res = await api<unknown>(`/api/admin/users/${user.id}`, { method: 'DELETE' });
    busy.current = false;
    if (res.ok) return onDeleted(user);
    if (res.code === 'NOT_FOUND') return onDeleted(user); // already gone: same end result
    setError(res.code);
  }

  return (
    <AdminDialog title={t('delete.title', { name: user.username })} onClose={onClose}>
      <p className="admin-dialog__text">{t('delete.body', { name: user.username })}</p>
      {error ? <ErrorMessage code={error} /> : null}
      <div className="admin-dialog__buttons">
        {/* autoFocus: the safe choice gets the first focus in the modal. */}
        <button type="button" className="button button--outline" onClick={onClose} autoFocus>
          {t('delete.cancel')}
        </button>
        <button type="button" className="button button--danger" onClick={() => void confirm()}>
          {t('delete.confirm')}
        </button>
      </div>
    </AdminDialog>
  );
}
