'use client';

import { useReducer, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusChip } from '@/components/ui/Display';
import { useAnnounce } from '@/components/ui/LiveRegion';
import { actionReducer, initialActionState } from './consequential-action-state';
import styles from './patterns.module.css';

export interface ConsequentialActionProps {
  /** Shown before the action: what it does and why (always visible, not hidden in the dialog). */
  explanation: ReactNode;
  triggerLabel: string;
  confirmTitle: string;
  /** What will happen, who will see it, whether it can be undone. */
  confirmBody: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  /**
   * Performs the action (later: a Server Action). Resolve with the visible status text
   * ("Notice sent"); throw an Error with a plain-language message on failure.
   * Recording the history entry is the server's job, inside the same operation.
   */
  perform: () => Promise<string>;
}

/**
 * The handoff's consequential-action pattern (§5): explanation before, explicit confirmation,
 * a visible status after (also announced to screen readers), and a history entry (recorded by `perform`).
 * Requires a <LiveRegionProvider> ancestor.
 */
export function ConsequentialAction({
  explanation, triggerLabel, confirmTitle, confirmBody, confirmLabel, tone = 'primary', perform,
}: ConsequentialActionProps) {
  const [state, dispatch] = useReducer(actionReducer, initialActionState);
  const announce = useAnnounce();

  const onConfirm = async () => {
    dispatch({ type: 'confirm' });
    try {
      const status = await perform();
      dispatch({ type: 'succeed', status });
      announce(status);
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : 'The action could not be completed. Nothing was changed.';
      dispatch({ type: 'fail', error: message });
      announce(message, 'assertive');
    }
  };

  return (
    <div className={styles.action}>
      <div className={styles.explanation}>{explanation}</div>
      <div className={styles.actionRow}>
        <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={() => dispatch({ type: 'open' })} disabled={state.phase === 'submitting'}>
          {triggerLabel}
        </Button>
        {state.phase === 'done' && state.status && <StatusChip tone="success">{state.status}</StatusChip>}
        {state.phase === 'failed' && state.error && <StatusChip tone="danger">{state.error}</StatusChip>}
      </div>
      <ConfirmDialog
        open={state.phase === 'confirming' || state.phase === 'submitting'}
        busy={state.phase === 'submitting'}
        onCancel={() => dispatch({ type: 'cancel' })}
        onConfirm={onConfirm}
        title={confirmTitle}
        confirmLabel={confirmLabel}
        tone={tone}
      >
        {confirmBody}
      </ConfirmDialog>
    </div>
  );
}
