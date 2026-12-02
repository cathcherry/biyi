// Accessible dialog on top of the native <dialog> element: focus trap, Esc to close,
// focus returns to the trigger, internal scrolling, bottom sheet on small screens.

import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** ask before closing when there is unsaved input */
  dirty?: boolean;
  confirmText?: string;
}

export function Modal({ open, onClose, title, children, footer, wide, dirty, confirmText }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
      (opener.current as HTMLElement | null)?.focus?.();
    }
  }, [open]);
  const tryClose = () => {
    if (dirty && !confirm(confirmText || 'Descartar as alterações?')) return;
    onClose();
  };
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''}`}
      aria-labelledby="modal-title"
      onCancel={(e) => { e.preventDefault(); tryClose(); }}
      onClick={(e) => { if (e.target === ref.current) tryClose(); }}
    >
      <div className="modal-inner">
        <header className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button className="btn ghost icon" aria-label="Fechar" onClick={tryClose}>✕</button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
