import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import {
  PIN_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  validateLogin,
  type LoginField,
} from '../../shared/auth';
import { ErrorMessage } from '../components/ErrorMessage';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { MascotGreeting } from '../components/mascot';
import type { UiErrorCode } from '../i18n';
import { REQUEST_PATH } from '../router';
import { useSession } from '../session';

/** `details.retryAfter` (seconds) of a 429, rounded up to whole minutes; null if absent. */
export function minutesToWait(details: unknown): number | null {
  const seconds =
    details && typeof details === 'object'
      ? (details as { retryAfter?: unknown }).retryAfter
      : null;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.max(1, Math.ceil(seconds / 60));
}

/**
 * BUG-0038: a wait longer than this many minutes comes from a daily lock (24 h). Instead of
 * "wait 1440 minutes" the kid is told to try again tomorrow or ask a grown-up.
 */
export const LONG_WAIT_MINUTES = 60;

/**
 * Sign-in page (ENH-0002): the front page for signed-out users. Built for kids on tablets:
 * big fields and button (at least 44 px), a number keypad for the PIN, visible labels and
 * hints, and plain error messages in the active language. Works with the keyboard only.
 *
 * Otto (ENH-0028) waves next to the heading; after a wrong PIN or any other error he switches
 * to his kind "help" mood. The picture is decorative: his line is normal text.
 */
export function LoginPage() {
  const { t } = useTranslation(['auth', 'common', 'mascot']);
  const { signIn } = useSession();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [invalid, setInvalid] = useState<LoginField[]>([]);
  const [error, setError] = useState<UiErrorCode | null>(null);
  /** Whole minutes to wait after `429 RATE_LIMITED` (ENH-0003), from `details.retryAfter`. */
  const [waitMinutes, setWaitMinutes] = useState<number | null>(null);
  const busy = useRef(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const pinRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError(null);

    const input = validateLogin({ username: username.trim(), pin });
    if (!input.ok) {
      setInvalid(input.fields);
      (input.fields[0] === 'username' ? usernameRef : pinRef).current?.focus();
      return;
    }
    setInvalid([]);

    busy.current = true;
    const res = await signIn(input.value.username, input.value.pin);
    busy.current = false;
    if (res.ok) return; // The app switches to the signed-in home page.

    setError(res.code);
    setWaitMinutes(res.code === 'RATE_LIMITED' ? minutesToWait(res.details) : null);
    if (res.code === 'VALIDATION') {
      setInvalid(['username', 'pin']);
    } else {
      setPin('');
      pinRef.current?.focus();
    }
  }

  const usernameInvalid = invalid.includes('username');
  const pinInvalid = invalid.includes('pin');
  const mascotMood = error || invalid.length > 0 ? 'help' : 'wave';

  return (
    <main className="login">
      <LanguageSwitcher />
      <h1>{t('common:app.name')}</h1>
      <MascotGreeting mood={mascotMood}>{t('mascot:greeting.login')}</MascotGreeting>
      <p className="login__intro">{t('login.intro')}</p>

      <form className="login__form" noValidate onSubmit={(e) => void onSubmit(e)}>
        <div className="field">
          <label htmlFor="login-username">{t('login.username')}</label>
          <input
            ref={usernameRef}
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={USERNAME_MAX_LENGTH}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            aria-invalid={usernameInvalid || undefined}
            aria-describedby={usernameInvalid ? 'login-username-error' : 'login-username-hint'}
          />
          {usernameInvalid ? (
            <p id="login-username-error" className="field__error">
              {t('login.usernameInvalid')}
            </p>
          ) : (
            <p id="login-username-hint" className="field__hint">
              {t('login.usernameHint')}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="login-pin">{t('login.pin')}</label>
          <input
            ref={pinRef}
            id="login-pin"
            name="pin"
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="current-password"
            maxLength={PIN_MAX_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            aria-invalid={pinInvalid || undefined}
            aria-describedby={pinInvalid ? 'login-pin-error' : 'login-pin-hint'}
          />
          {pinInvalid ? (
            <p id="login-pin-error" className="field__error">
              {t('login.pinInvalid')}
            </p>
          ) : (
            <p id="login-pin-hint" className="field__hint">
              {t('login.pinHint')}
            </p>
          )}
        </div>

        {error === 'RATE_LIMITED' && waitMinutes !== null ? (
          <p className="error-message" role="alert">
            {waitMinutes > LONG_WAIT_MINUTES
              ? t('login.lockedToday')
              : t('login.tooManyTries', { count: waitMinutes })}
          </p>
        ) : error && error !== 'VALIDATION' ? (
          <ErrorMessage code={error} />
        ) : null}

        <button type="submit" className="button button--primary">
          {t('login.submit')}
        </button>
      </form>

      {/* ENH-0006: no account yet? Ask a grown-up for one. */}
      <Link to={REQUEST_PATH} className="button button--secondary">
        {t('login.askAccount')}
      </Link>
    </main>
  );
}
