import { type ReactNode, useEffect } from 'react';

export function Modal({
  title,
  subtitle,
  footer,
  onClose,
  children,
  wide,
}: {
  title: string;
  /** Small line under the title (status, dates). */
  subtitle?: ReactNode;
  /** Bar stuck to the bottom of the window, for the actions. */
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal ${wide ? 'wide' : ''} ${footer ? 'has-footer' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div className="modal-title">
            <h2>{title}</h2>
            {subtitle && <div className="modal-subtitle">{subtitle}</div>}
          </div>
          <button className="icon" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </header>
        {children}
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}
