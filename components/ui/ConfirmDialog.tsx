'use client';

import type { ReactNode } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

/**
 * Explicit confirmation for a consequential action. The confirming button names the action
 * (never just "OK"). Cancel is focused first so Enter cannot confirm by accident.
 */
export function ConfirmDialog({
  open, onCancel, onConfirm, title, children, confirmLabel, cancelLabel = 'Cancel', tone = 'primary', busy = false,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
  /** What will happen, who will see it, and whether it can be undone. */
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onCancel}
      title={title}
      description={children}
      initialFocusSelector="[data-cancel]"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy} data-cancel>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </>
      }
    />
  );
}
