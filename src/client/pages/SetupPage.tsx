import {
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { PIN_MAX_LENGTH, USERNAME_MAX_LENGTH } from '../../shared/auth';
import { validateSetup } from '../../shared/setup';
import { ErrorMessage } from '../components/ErrorMessage';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useLanguage, type UiErrorCode } from '../i18n';
import { useSession } from '../session';
import { minutesToWait } from './LoginPage';

type Field = 'code' | 'username' | 'pin' | 'pinConfirm';
type FieldProblem = 'invalid' | 'taken' | 'mismatch';

const FIELD_ORDER: readonly Field[] = ['code', 'username', 'pin', 'pinConfirm'];

/**
 * `/setup` (TASK-0013, TASK-0010, ADR-0003): the parent types the one-time setup code and picks a
 * username and an admin PIN (6 to 8 digits, typed twice). On success the session switches to
 * signed in and the app moves to the home page.
 *
 * The same form redeems a recovery code (forgotten PIN): the parent types their existing
 * username and a new PIN. The page does not know or show which kind of code it is.
 *
 * Whatever happens, the page never says whether an account exists: a wrong, used or expired
 * code, "an admin already exists" and a recovery code with a kid's username all show the same
 * message (the API answers `SETUP_INVALID`).
 * Same layout and rules as the login page: big fields and button (at least 44 px), a number
 * keypad for the PIN, visible labels and hints, keyboard-only use.
 */
export function SetupPage() {
  const { t } = useTranslation(['setup', 'auth', 'common']);
  const { redeemSetupCode } = useSession();
  const { language } = useLanguage();
  const [values, setValues] = useState<Record<Field, string>>({
    code: '',
    username: '',
    pin: '',
    pinConfirm: '',
  });
  const [problems, setProblems] = useState<Partial<Record<Field, FieldProblem>>>({});
  const [error, setError] = useState<UiErrorCode | null>(null);
  const [waitMinutes, setWaitMinutes] = useState<number | null>(null);
  const busy = useRef(false);
  const refs: Record<Field, RefObject<HTMLInputElement | null>> = {
    code: useRef<HTMLInputElement>(null),
    username: useRef<HTMLInputElement>(null),
    pin: useRef<HTMLInputElement>(null),
    pinConfirm: useRef<HTMLInputElement>(null),
  };

  const set = (field: Field) => (value: string) => setValues((v) => ({ ...v, [field]: value }));

  function showProblems(next: Partial<Record<Field, FieldProblem>>) {
    setProblems(next);
    const first = FIELD_ORDER.find((f) => next[f]);
    if (first) refs[first].current?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError(null);

    const input = validateSetup({
      code: values.code,
      username: values.username.trim(),
      pin: values.pin,
      language,
    });
    const found: Partial<Record<Field, FieldProblem>> = {};
    if (!input.ok) {
      for (const f of input.fields) if (f !== 'language') found[f] = 'invalid';
    }
    if (!found.pin && values.pinConfirm !== values.pin) found.pinConfirm = 'mismatch';
    if (!input.ok || Object.keys(found).length > 0) return showProblems(found);
    setProblems({});

    busy.current = true;
    const res = await redeemSetupCode({ ...input.value, language });
    busy.current = false;
    if (res.ok) return; // The app switches to the signed-in home page.

    setWaitMinutes(res.code === 'RATE_LIMITED' ? minutesToWait(res.details) : null);
    if (res.code === 'USERNAME_TAKEN') return showProblems({ username: 'taken' });
    if (res.code === 'VALIDATION') {
      const fields = (res.details as { fields?: unknown } | undefined)?.fields;
      const list = Array.isArray(fields) ? fields : FIELD_ORDER;
      const next: Partial<Record<Field, FieldProblem>> = {};
      for (const f of FIELD_ORDER) if (list.includes(f)) next[f] = 'invalid';
      return showProblems(next);
    }
    setError(res.code);
    if (res.code === 'SETUP_INVALID') refs.code.current?.focus();
  }

  function field(
    name: Field,
    label: string,
    hint: string,
    problemText: Record<FieldProblem, string>,
    input: Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>,
  ): ReactNode {
    const id = `setup-${name === 'pinConfirm' ? 'pin-confirm' : name}`;
    const problem = problems[name];
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          ref={refs[name]}
          id={id}
          name={name}
          {...input}
          value={values[name]}
          onChange={(e) => set(name)(e.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-error` : `${id}-hint`}
        />
        {problem ? (
          <p id={`${id}-error`} className="field__error">
            {problemText[problem]}
          </p>
        ) : (
          <p id={`${id}-hint`} className="field__hint">
            {hint}
          </p>
        )}
      </div>
    );
  }

  const pinInput = {
    type: 'password',
    inputMode: 'numeric',
    pattern: '[0-9]*',
    autoComplete: 'new-password',
    maxLength: PIN_MAX_LENGTH,
  } as const;
  const pinProblems = {
    invalid: t('pinInvalid'),
    taken: t('pinInvalid'),
    mismatch: t('pinMismatch'),
  };

  return (
    <main className="login setup">
      <LanguageSwitcher />
      <h1>{t('common:app.name')}</h1>
      <h2 className="setup__title">{t('title')}</h2>
      <p className="login__intro">{t('intro')}</p>
      <p className="login__intro setup__recover">{t('recover')}</p>

      <form className="login__form" noValidate onSubmit={(e) => void onSubmit(e)}>
        {field(
          'code',
          t('code'),
          t('codeHint'),
          { invalid: t('codeInvalid'), taken: t('codeInvalid'), mismatch: t('codeInvalid') },
          {
            type: 'text',
            autoComplete: 'one-time-code',
            autoCapitalize: 'characters',
            autoCorrect: 'off',
            spellCheck: false,
            maxLength: 20,
          },
        )}
        {field(
          'username',
          t('username'),
          t('usernameHint'),
          {
            invalid: t('usernameInvalid'),
            taken: t('common:errors.USERNAME_TAKEN'),
            mismatch: t('usernameInvalid'),
          },
          {
            type: 'text',
            autoComplete: 'username',
            autoCapitalize: 'none',
            autoCorrect: 'off',
            spellCheck: false,
            maxLength: USERNAME_MAX_LENGTH,
          },
        )}
        {field('pin', t('pin'), t('pinHint'), pinProblems, pinInput)}
        {field('pinConfirm', t('pinConfirm'), t('pinConfirmHint'), pinProblems, pinInput)}

        {error === 'RATE_LIMITED' && waitMinutes !== null ? (
          <p className="error-message" role="alert">
            {t('auth:login.tooManyTries', { count: waitMinutes })}
          </p>
        ) : error ? (
          <ErrorMessage code={error} />
        ) : null}

        <button type="submit" className="button button--primary">
          {t('submit')}
        </button>
      </form>
    </main>
  );
}
