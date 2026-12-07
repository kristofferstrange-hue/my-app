import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface AdminDialogProps {
  title: string;
  /** Called on Escape, on the Cancel button and after a successful action. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * A modal for the admin console (ENH-0008), built on the native `<dialog>` opened with
 * `showModal()`: the browser traps focus inside it, makes the page behind it inert, and closes
 * it with Escape (the `cancel` event, which we turn into `onClose`). Mount it to open it,
 * unmount it to close it. Focus goes back to whatever had it before (the card's button).
 *
 * `aria-labelledby` points at the title, so screen readers announce "Delete kari?" on open.
 */
export function AdminDialog({ title, onClose, children }: AdminDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    // jsdom has no showModal(); the attribute is enough for unit tests.
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    const onCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className="admin-dialog" aria-labelledby={titleId}>
      <h2 id={titleId} className="admin-dialog__title">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
