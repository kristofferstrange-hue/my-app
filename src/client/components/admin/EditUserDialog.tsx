import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ROLES,
  validateUpdateUser,
  type AdminUser,
  type Role,
  type UpdateUserInput,
  type UpdateUserResponse,
} from '../../../shared/admin';
import { PIN_MAX_LENGTH, USERNAME_MAX_LENGTH } from '../../../shared/auth';
import { LOCALE_NAMES, pickerLocales, type Locale } from '../../../shared/i18n/locales';
import { api } from '../../api';
import type { UiErrorCode } from '../../i18n';
import { ErrorMessage } from '../ErrorMessage';
import { AdminDialog } from './AdminDialog';

type TextField = 'username' | 'pin' | 'pinConfirm';
type Problem = 'invalid' | 'taken' | 'mismatch';

const FIELD_ORDER: readonly TextField[] = ['username', 'pin', 'pinConfirm'];
const FIELD_IDS: Record<TextField, string> = {
  username: 'edit-user-username',
  pin: 'edit-user-pin',
  pinConfirm: 'edit-user-pin-confirm',
};

export interface EditUserDialogProps {
  user: AdminUser;
  onSaved: (user: AdminUser) => void;
  onClose: () => void;
}

/**
 * "Edit kari" (ENH-0008): username, role, language and an optional new PIN (typed twice).
 * Only changed fields are sent (`PATCH /api/admin/users/:id`). Promoting a kid to grown-up
 * always needs a new 6 to 8 digit PIN (shared rule `validateUpdateUser`). The language choices
 * are the OFFERED languages plus the user's current one (`pickerLocales`, ENH-0036): a hidden
 * language such as French is never handed to someone new, but a user who already has it keeps
 * it when the dialog is saved.
 */
export function EditUserDialog({ user, onSaved, onClose }: EditUserDialogProps) {
  const { t } = useTranslation('admin');
  const [text, setText] = useState<Record<TextField, string>>({
    username: user.username,
    pin: '',
    pinConfirm: '',
  });
  const [role, setRole] = useState<Role>(user.role);
  const [language, setLanguage] = useState<Locale>(user.language);
  const [problems, setProblems] = useState<Partial<Record<TextField, Problem>>>({});
  const [error, setError] = useState<UiErrorCode | null>(null);
  const busy = useRef(false);
  const refs: Record<TextField, RefObject<HTMLInputElement | null>> = {
    username: useRef<HTMLInputElement>(null),
    pin: useRef<HTMLInputElement>(null),
    pinConfirm: useRef<HTMLInputElement>(null),
  };
  const promotion = role === 'admin' && user.role !== 'admin';

  function showProblems(next: Partial<Record<TextField, Problem>>) {
    setProblems(next);
    const first = FIELD_ORDER.find((f) => next[f]);
    if (first) refs[first].current?.focus();
  }

  /** The edit body: only what differs from the stored user. */
  function changes(): Record<string, string> {
    const body: Record<string, string> = {};
    const username = text.username.trim();
    if (username.toLowerCase() !== user.username) body.username = username;
    if (role !== user.role) body.role = role;
    if (language !== user.language) body.language = language;
    if (text.pin !== '') body.pin = text.pin;
    return body;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError(null);

    const body = changes();
    const input = validateUpdateUser(body, user.role);
    const found: Partial<Record<TextField, Problem>> = {};
    if (!input.ok) {
      if (input.fields.includes('username')) found.username = 'invalid';
      if (input.fields.includes('pin')) found.pin = 'invalid';
    }
    if (!found.pin && text.pinConfirm !== text.pin) found.pinConfirm = 'mismatch';
    if (Object.keys(found).length > 0) return showProblems(found);
    if (!input.ok) return setError('VALIDATION');
    setProblems({});
    if (Object.keys(input.value).length === 0) return onClose();

    busy.current = true;
    const res = await api<UpdateUserResponse>(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      body: input.value satisfies UpdateUserInput,
    });
    busy.current = false;

    if (res.ok) return onSaved(res.data.user);
    if (res.code === 'USERNAME_TAKEN') return showProblems({ username: 'taken' });
    if (res.code === 'VALIDATION') {
      const fields = (res.details as { fields?: unknown } | undefined)?.fields;
      const list: unknown[] = Array.isArray(fields) ? fields : [];
      const next: Partial<Record<TextField, Problem>> = {};
      if (list.includes('username')) next.username = 'invalid';
      if (list.includes('pin')) next.pin = 'invalid';
      if (Object.keys(next).length > 0) return showProblems(next);
    }
    setError(res.code);
  }

  const name = user.username;
  const pinHint = promotion ? t('edit.pinHintPromote') : t('edit.pinHint', { name });
  const problemText: Record<TextField, Record<Problem, string>> = {
    username: {
      invalid: t('form.usernameInvalid'),
      taken: t('form.usernameTaken'),
      mismatch: t('form.usernameInvalid'),
    },
    pin: {
      invalid: role === 'admin' ? t('form.pinInvalidAdmin') : t('form.pinInvalidLearner'),
      taken: '',
      mismatch: t('form.pinMismatch'),
    },
    pinConfirm: { invalid: '', taken: '', mismatch: t('form.pinMismatch') },
  };
  const labels: Record<TextField, [label: string, hint: string]> = {
    username: [t('form.username'), t('form.usernameHint')],
    pin: [t('edit.pin'), pinHint],
    pinConfirm: [t('edit.pinConfirm'), t('form.pinConfirmHint')],
  };

  function textField(field: TextField) {
    const id = FIELD_IDS[field];
    const problem = problems[field];
    const [label, hint] = labels[field];
    const isPin = field !== 'username';
    return (
      <div className="field" key={field}>
        <label htmlFor={id}>{label}</label>
        <input
          ref={refs[field]}
          id={id}
          name={field}
          value={text[field]}
          onChange={(e) => setText((v) => ({ ...v, [field]: e.target.value }))}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-error` : `${id}-hint`}
          {...(isPin
            ? {
                type: 'password',
                inputMode: 'numeric',
                pattern: '[0-9]*',
                autoComplete: 'new-password',
                maxLength: PIN_MAX_LENGTH,
              }
            : {
                type: 'text',
                autoComplete: 'off',
                autoCapitalize: 'none',
                autoCorrect: 'off',
                spellCheck: false,
                maxLength: USERNAME_MAX_LENGTH,
              })}
        />
        {problem ? (
          <p id={`${id}-error`} className="field__error">
            {problemText[field][problem]}
          </p>
        ) : (
          <p id={`${id}-hint`} className="field__hint">
            {hint}
          </p>
        )}
      </div>
    );
  }

  return (
    <AdminDialog title={t('edit.title', { name })} onClose={onClose}>
      <form className="admin-form" noValidate onSubmit={(e) => void onSubmit(e)}>
        <p className="admin-form__intro">{t('edit.intro')}</p>
        {textField('username')}

        <fieldset className="choice">
          <legend>{t('form.role')}</legend>
          {ROLES.map((r) => (
            <label key={r} className="choice__option">
              <input
                type="radio"
                name="edit-role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
              />
              <span>{t(`roles.${r}`)}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="choice">
          <legend>{t('form.language')}</legend>
          {pickerLocales(user.language).map((l) => (
            <label key={l} className="choice__option">
              <input
                type="radio"
                name="edit-language"
                value={l}
                checked={language === l}
                onChange={() => setLanguage(l)}
              />
              <span lang={l}>{LOCALE_NAMES[l]}</span>
            </label>
          ))}
        </fieldset>

        {textField('pin')}
        {textField('pinConfirm')}

        {error ? <ErrorMessage code={error} /> : null}

        <div className="admin-dialog__buttons">
          <button type="button" className="button button--outline" onClick={onClose}>
            {t('edit.cancel')}
          </button>
          <button type="submit" className="button button--primary">
            {t('edit.save')}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
