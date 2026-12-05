import { useEffect, useRef } from 'react';
import './ModalDialog.css';

/**
 * Native modal <dialog>: Escape, focus containment, inert page and focus return come from the
 * platform. `onClose` runs for Escape, a click on the scrim, and a close the browser forces
 * (a repeated Escape can't be cancelled). Return `false` from it to keep the dialog open, for
 * example while a request is running or when closing would lose unsaved work.
 */
export default function ModalDialog({ children, className = '', onClose, returnFocusRef, ...props }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    const opener = returnFocusRef?.current || document.activeElement;
    const handleForcedClose = () => {
      // `close` fires in a later task: a stale one from an earlier close() (an effect re-run)
      // can land after showModal() reopened the dialog, so only act while it is really closed.
      if (dialog.open) return;
      if (onCloseRef.current?.() === false && dialog.isConnected) dialog.showModal();
    };
    dialog.showModal();
    dialog.addEventListener('close', handleForcedClose);
    dialog.querySelector('[data-initial-focus]')?.focus();
    return () => {
      dialog.removeEventListener('close', handleForcedClose);
      dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [returnFocusRef]);

  return (
    <dialog
      {...props}
      ref={ref}
      className={`app-dialog ${className}`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
