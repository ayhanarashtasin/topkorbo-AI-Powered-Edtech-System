import { useId } from 'react';
import ModalDialog from './ModalDialog';

/**
 * Confirmation for an uncommon action that can't be undone (alerts.md): the title names the
 * object, the body says what is lost, and the confirm button says the verb. Focus starts on the
 * title, so Return doesn't trigger either button; Escape and the scrim cancel unless `busy`.
 * A failure is shown inside the dialog: toasts render below the top layer a modal dialog uses.
 */
export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busyLabel,
  cancelLabel = 'Cancel',
  busy = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  const id = useId();

  return (
    <ModalDialog
      className="tp-modal"
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      onClose={() => {
        if (busy) return false;
        onCancel();
        return undefined;
      }}
    >
      <h2 className="tp-modal__title" id={`${id}-title`} tabIndex={-1} data-initial-focus>
        {title}
      </h2>
      <div className="tp-modal__body" id={`${id}-body`}>
        {children}
      </div>
      {error ? (
        <p className="tp-modal__error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="tp-modal__actions">
        <button type="button" className="tp-btn tp-btn--secondary" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="tp-btn tp-btn--danger-solid" disabled={busy} onClick={onConfirm}>
          {busy && busyLabel ? busyLabel : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
