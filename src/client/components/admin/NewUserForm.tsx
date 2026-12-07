import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ROLES,
  validateCreateUser,
  type CreateUserResponse,
  type AdminUser,
  type Role,
} from '../../../shared/admin';
import { PIN_MAX_LENGTH, USERNAME_MAX_LENGTH } from '../../../shared/auth';
import {
  DEFAULT_LOCALE,
  LOCALE_NAMES,
  OFFERED_LOCALES,
  type Locale,
} from '../../../shared/i18n/locales';
import { api } from '../../api';
import { ErrorMessage } from '../ErrorMessage';
import { useLanguage, type UiErrorCode } from '../../i18n';

type TextField = 'username' | 'pin' | 'pinConfirm';
type Problem = 'invalid' | 'taken' | 'mismatch';

const FIELD_ORDER: readonly TextField[] = ['username', 'pin', 'pinConfirm'];
const FIELD_IDS: Record<TextField, string> = {
  username: 'new-user-username',
  pin: 'new-user-pin',
  pinConfirm: 'new-user-pin-confirm',
};

export interface NewUserFormProps {
  /** Called with the new user after `201`. */
  onCreated: (user: AdminUser) => void;
}

/**
 * "New user" form (ENH-0007): username, PIN typed twice, role (Kid / Grown-up) and language.
 * Checks the input with the shared rules before sending (a grown-up's PIN is 6 to 8 digits,
 * a kid's 4 to 8), then `POST /api/admin/users`. The first problem field gets the focus.
 * On success the form empties and announces "User <name> created." (polite live region).
 */
export function NewUserForm({ onCreated }: NewUserFormProps) {
  const { t } = useTranslation('admin');
  const { language: uiLanguage } = useLanguage();
  const [text, setText] = useState<Record<TextField, string>>({
    username: '',
    pin: '',
    pinConfirm: '',
  });
  const [role, setRole] = useState<Role>('learner');
  // Only OFFERED languages (ENH-0036): French must not reach a kid before ENH-0041 + TASK-0046,
  // so an admin cannot pick it here yet, even when the admin's own UI is French.
  const [language, setLanguage] = useState<Locale>(
    OFFERED_LOCALES.includes(uiLanguage) ? uiLanguage : DEFAULT_LOCALE,
  );
  const [problems, setProblems] = useState<Partial<Record<TextField, Problem>>>({});
  const [error, setError] = useState<UiErrorCode | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const busy = useRef(false);
  const refs: Record<TextField, RefObject<HTMLInputElement | null>> = {
    username: useRef<HTMLInputElement>(null),
    pin: useRef<HTMLInputElement>(null),
    pinConfirm: useRef<HTMLInputElement>(null),
  };

  function showProblems(next: Partial<Record<TextField, Problem>>) {
    setProblems(next);
    const first = FIELD_ORDER.find((f) => next[f]);
    if (first) refs[first].current?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError(null);
    setCreated(null);

    const input = validateCreateUser({
      username: text.username.trim(),
      pin: text.pin,
      role,
      language,
    });
    const found: Partial<Record<TextField, Problem>> = {};
    if (!input.ok) {
      if (input.fields.includes('username')) found.username = 'invalid';
      if (input.fields.includes('pin')) found.pin = 'invalid';
    }
    if (!found.pin && text.pinConfirm !== text.pin) found.pinConfirm = 'mismatch';
    if (Object.keys(found).length > 0) return showProblems(found);
    if (!input.ok) return setError('VALIDATION');
    setProblems({});

    busy.current = true;
    const res = await api<CreateUserResponse>('/api/admin/users', {
      method: 'POST',
      body: input.value,
    });
    busy.current = false;

    if (res.ok) {
      setText({ username: '', pin: '', pinConfirm: '' });
      setCreated(res.data.user.username);
      onCreated(res.data.user);
      return;
    }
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

  const pinHint = role === 'admin' ? t('form.pinHintAdmin') : t('form.pinHintLearner');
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
    pin: [t('form.pin'), pinHint],
    pinConfirm: [t('form.pinConfirm'), t('form.pinConfirmHint')],
  };

  function textField(name: TextField) {
    const id = FIELD_IDS[name];
    const problem = problems[name];
    const [label, hint] = labels[name];
    const isPin = name !== 'username';
    return (
      <div className="field" key={name}>
        <label htmlFor={id}>{label}</label>
        <input
          ref={refs[name]}
          id={id}
          name={name}
          value={text[name]}
          onChange={(e) => setText((v) => ({ ...v, [name]: e.target.value }))}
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
            {problemText[name][problem]}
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
    <form className="admin-form" noValidate onSubmit={(e) => void onSubmit(e)}>
      <p className="admin-form__intro">{t('form.intro')}</p>
      {textField('username')}

      <fieldset className="choice">
        <legend>{t('form.role')}</legend>
        {ROLES.map((r) => (
          <label key={r} className="choice__option">
            <input
              type="radio"
              name="role"
              value={r}
              checked={role === r}
              onChange={() => setRole(r)}
            />
            <span>{t(`roles.${r}`)}</span>
          </label>
        ))}
      </fieldset>

      {textField('pin')}
      {textField('pinConfirm')}

      <fieldset className="choice">
        <legend>{t('form.language')}</legend>
        {OFFERED_LOCALES.map((l) => (
          <label key={l} className="choice__option">
            <input
              type="radio"
              name="language"
              value={l}
              checked={language === l}
              onChange={() => setLanguage(l)}
            />
            <span lang={l}>{LOCALE_NAMES[l]}</span>
          </label>
        ))}
      </fieldset>

      {error ? <ErrorMessage code={error} /> : null}
      <p className="admin-form__status" role="status">
        {created ? t('form.created', { name: created }) : ''}
      </p>

      <button type="submit" className="button button--primary">
        {t('form.submit')}
      </button>
    </form>
  );
}
