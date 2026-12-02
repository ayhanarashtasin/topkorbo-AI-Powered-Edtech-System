import { useEffect, useRef } from 'react';
import './ModalDialog.css';

export default function ModalDialog({ children, className = '', onClose, returnFocusRef, ...props }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    const opener = returnFocusRef?.current || document.activeElement;
    dialog.showModal();
    dialog.querySelector('[data-initial-focus]')?.focus();
    return () => {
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
