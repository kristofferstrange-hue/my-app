import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './game.css';

export interface BackToMenuProps {
  /** A round is in progress (answers given, not sent yet): ask before leaving. */
  inProgress: boolean;
  /** Goes to the menu (the host's `exit`). Never sends anything. */
  onLeave: () => void;
}

/**
 * ENH-0053: the "Back to menu" button the game host shows above every game's title. With no
 * round in progress it goes straight to the menu; with one, it first asks "Leave this round?".
 * An abandoned round saves nothing (games send a round once, after the last question).
 * Strings come from the shared `apps` namespace (`leave.*`).
 */
export function BackToMenu({ inProgress, onLeave }: BackToMenuProps) {
  const { t } = useTranslation('apps');
  const [asking, setAsking] = useState(false);

  return (
    <>
      <button
        type="button"
        className="button button--secondary game-back"
        data-testid="back-to-menu"
        onClick={() => (inProgress ? setAsking(true) : onLeave())}
      >
        <svg className="game-back__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M14.5 5.5L8 12l6.5 6.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>{t('leave.button')}</span>
      </button>
      {/* If the round stops being in progress meanwhile, there is nothing to lose: no dialog. */}
      {asking && inProgress ? (
        <LeaveDialog
          title={t('leave.title')}
          text={t('leave.text')}
          stay={t('leave.stay')}
          confirm={t('leave.confirm')}
          onStay={() => setAsking(false)}
          onConfirm={onLeave}
        />
      ) : null}
    </>
  );
}

interface LeaveDialogProps {
  title: string;
  text: string;
  stay: string;
  confirm: string;
  onStay: () => void;
  onConfirm: () => void;
}

/**
 * Native `<dialog>` opened with `showModal()` (like `AdminDialog`): the browser makes the page
 * behind it inert and keeps Tab inside it; Escape fires `cancel`, which we turn into "Keep
 * playing". Mount to open, unmount to close; focus then goes back to the opener ("Back to menu").
 */
function LeaveDialog({ title, text, stay, confirm, onStay, onConfirm }: LeaveDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const textId = useId();
  const onStayRef = useRef(onStay);
  useEffect(() => {
    onStayRef.current = onStay;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    // jsdom has no showModal(); the attribute is enough for unit tests.
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    // The safe choice has focus first, so Enter right away keeps the round.
    stayRef.current?.focus();
    const onCancel = (event: Event) => {
      event.preventDefault();
      onStayRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="game-leave"
      aria-labelledby={titleId}
      aria-describedby={textId}
      data-testid="leave-dialog"
    >
      <h2 id={titleId} className="game-leave__title">
        {title}
      </h2>
      <p id={textId} className="game-leave__text">
        {text}
      </p>
      <div className="game-leave__buttons">
        <button ref={stayRef} type="button" className="button button--primary" onClick={onStay}>
          {stay}
        </button>
        <button type="button" className="button button--secondary" onClick={onConfirm}>
          {confirm}
        </button>
      </div>
    </dialog>
  );
}
