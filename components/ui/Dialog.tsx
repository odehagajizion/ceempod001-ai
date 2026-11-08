'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AppIcon } from './AppIcon';
import styles from './Dialog.module.css';

export interface DialogProps {
  open: boolean;
  /** Called on Escape, the close button, or (if allowed) a backdrop click. */
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Action buttons, rendered in the footer. */
  footer?: ReactNode;
  /** 'dialog' is centred; 'sheet' slides from the right on wide screens and from the bottom on phones. */
  variant?: 'dialog' | 'sheet';
  /** Backdrop click closes. Off by default for dialogs that ask for a decision. */
  dismissOnBackdrop?: boolean;
  /** Element to focus first; defaults to the first focusable control in the body or footer. */
  initialFocusSelector?: string;
}

/**
 * Modal dialog built on the native <dialog> element (showModal): the rest of the page is inert,
 * Escape closes, focus is trapped. Focus returns to the element that opened it.
 */
export function Dialog({
  open, onClose, title, description, children, footer, variant = 'dialog', dismissOnBackdrop = false, initialFocusSelector,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      const target = (initialFocusSelector && el.querySelector<HTMLElement>(initialFocusSelector))
        || el.querySelector<HTMLElement>('[data-autofocus]')
        || el.querySelector<HTMLElement>(`.${styles.body} :is(input, select, textarea, button, a[href]), .${styles.footer} :is(button, a[href])`);
      target?.focus();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open, initialFocusSelector]);

  // Return focus after closing, whichever way it closed.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onClosed = () => { returnTo.current?.focus(); returnTo.current = null; };
    el.addEventListener('close', onClosed);
    return () => el.removeEventListener('close', onClosed);
  }, []);

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${variant === 'sheet' ? styles.sheet : ''}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (dismissOnBackdrop && e.target === ref.current) onClose(); }}
    >
      <div className={styles.panel}>
        <div className={styles.head}>
          <h2 id={titleId} className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <AppIcon name="close" />
          </button>
        </div>
        {description && <div id={descId} className={styles.desc}>{description}</div>}
        {children && <div className={styles.body}>{children}</div>}
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </dialog>
  );
}
