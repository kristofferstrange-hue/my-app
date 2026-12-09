import {
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PIN_MAX_LENGTH, USERNAME_MAX_LENGTH } from '../../shared/auth';
import {
  DEFAULT_LOCALE,
  LOCALE_NAMES,
  OFFERED_LOCALES,
  type Locale,
} from '../../shared/i18n/locales';
import { validateAccountRequest } from '../../shared/requests';
import { api } from '../api';
import { ErrorMessage } from '../components/ErrorMessage';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
// The language choice reuses the admin form's big radio cards (`.choice`).
import '../components/admin/admin.css';
import { useLanguage, type UiErrorCode } from '../i18n';
import { LOGIN_PATH } from '../router';
import { LONG_WAIT_MINUTES, minutesToWait } from './LoginPage';

type Field = 'username' | 'pin' | 'pinConfirm';
type FieldProblem = 'invalid' | 'taken' | 'mismatch';
const FIELD_ORDER: readonly Field[] = ['username', 'pin', 'pinConfirm'];

/**
 * `/request` (ENH-0006): a kid without an account asks for one. Nickname, PIN typed twice and
 * language (preselected to the page language). Sends `POST /api/auth/requests`; a grown-up
 * approves it on `/admin` (ENH-0009) before the kid can sign in. Same layout and rules as the
 * sign-in page: big fields and buttons (at least 44 px), number keypad for the PIN, visible
 * labels and hints, translated errors next to the field, keyboard-only use.
 */
export function RequestPage() {
  const { t } = useTranslation(['auth', 'common']);
  const { language: pageLanguage } = useLanguage();
  const [values, setValues] = useState<Record<Field, string>>({
    username: '',
    pin: '',
    pinConfirm: '',
  });
  const [language, setLanguage] = useState<Locale>(
    OFFERED_LOCALES.includes(pageLanguage) ? pageLanguage : DEFAULT_LOCALE,
  );
  const [problems, setProblems] = useState<Partial<Record<Field, FieldProblem>>>({});
  const [error, setError] = useState<UiErrorCode | null>(null);
  const [waitMinutes, setWaitMinutes] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const busy = useRef(false);
  const refs: Record<Field, RefObject<HTMLInputElement | null>> = {
    username: useRef<HTMLInputElement>(null),
    pin: useRef<HTMLInputElement>(null),
    pinConfirm: useRef<HTMLInputElement>(null),
  };

  function showProblems(next: Partial<Record<Field, FieldProblem>>) {
    setProblems(next);
    const first = FIELD_ORDER.find((f) => next[f]);
    if (first) refs[first].current?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError(null);

    const input = validateAccountRequest({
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
    const res = await api<unknown>('/api/auth/requests', { method: 'POST', body: input.value });
    busy.current = false;
    if (res.ok) return setSent(true);

    setWaitMinutes(res.code === 'RATE_LIMITED' ? minutesToWait(res.details) : null);
    if (res.code === 'USERNAME_TAKEN') return showProblems({ username: 'taken' });
    if (res.code === 'VALIDATION') return showProblems({ username: 'invalid', pin: 'invalid' });
    setError(res.code);
  }

  if (sent) {
    return (
      <main className="login request">
        <LanguageSwitcher />
        <h1>{t('common:app.name')}</h1>
        <p className="login__intro" role="status">
          {t('request.sent')}
        </p>
        <Link to={LOGIN_PATH} className="button button--secondary">
          {t('request.back')}
        </Link>
      </main>
    );
  }

  function field(
    name: Field,
    label: string,
    hint: string,
    problemText: Record<FieldProblem, string>,
    input: Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>,
  ): ReactNode {
    const id = `request-${name === 'pinConfirm' ? 'pin-confirm' : name}`;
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
          onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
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
    invalid: t('request.pinInvalid'),
    taken: t('request.pinInvalid'),
    mismatch: t('request.pinMismatch'),
  };

  return (
    <main className="login request">
      <LanguageSwitcher />
      <h1>{t('common:app.name')}</h1>
      <h2 className="setup__title">{t('request.title')}</h2>
      <p className="login__intro">{t('request.intro')}</p>

      <form className="login__form" noValidate onSubmit={(e) => void onSubmit(e)}>
        {field(
          'username',
          t('request.username'),
          t('request.usernameHint'),
          {
            invalid: t('request.usernameInvalid'),
            taken: t('request.usernameTaken'),
            mismatch: t('request.usernameInvalid'),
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
        {field('pin', t('request.pin'), t('request.pinHint'), pinProblems, pinInput)}
        {field(
          'pinConfirm',
          t('request.pinConfirm'),
          t('request.pinConfirmHint'),
          pinProblems,
          pinInput,
        )}

        <fieldset className="choice">
          <legend>{t('request.language')}</legend>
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

        {error === 'RATE_LIMITED' && waitMinutes !== null ? (
          <p className="error-message" role="alert">
            {waitMinutes > LONG_WAIT_MINUTES
              ? t('request.restingToday')
              : t('request.tooMany', { count: waitMinutes })}
          </p>
        ) : error ? (
          <ErrorMessage code={error} />
        ) : null}

        <button type="submit" className="button button--primary">
          {t('request.submit')}
        </button>
      </form>
      <Link to={LOGIN_PATH} className="button button--secondary">
        {t('request.back')}
      </Link>
    </main>
  );
}
