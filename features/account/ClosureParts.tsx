'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Checkbox, TextField, TextareaField } from '@/components/ui/Field';
import { REMOVAL_NOTE_MAX } from '@/lib/closure';
import { cancelClosureAction, carryOutClosureAction, requestClosureAction, type ClosureState } from './closure-actions';
import { Turnstile } from './Turnstile';
import styles from './settings.module.css';

const IDLE: ClosureState = { status: 'idle' };

function Outcome({ state }: { state: ClosureState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p className={ok ? styles.notice : styles.formError} role={ok ? 'status' : 'alert'} data-closure-result>
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** L3-2, L3-3, L3-7: ask to close the account, after re-entering the password and confirming. */
export function CloseAccountForm({
  mfaRequired,
  captchaSiteKey = null,
}: {
  mfaRequired: boolean;
  captchaSiteKey?: string | null;
}) {
  const [state, act, pending] = useActionState(requestClosureAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form action={act} ref={form} className={styles.form} aria-label="Close your account" data-close-account noValidate>
      <TextareaField
        label="Anything else you want removed? (optional)"
        name="removal"
        rows={3}
        maxLength={REMOVAL_NOTE_MAX}
        hint="For example a task title or a check-in that mentions you. A Guild lead looks at each item by hand."
      />
      <TextField label="Your password" name="password" type="password" autoComplete="current-password" required
        hint={mfaRequired ? 'You will also be asked for a code from your authenticator app.' : undefined} />
      <Checkbox name="understand" value="yes" label="I understand what is erased, what is kept for others, and that my account closes after 14 days." />
      <Turnstile siteKey={captchaSiteKey} resetOn={state} />
      <Outcome state={state} />
      <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending}>
        Close my account
      </Button>
      <ConfirmDialog
        open={confirming}
        title="Close your account?"
        confirmLabel="Close my account"
        tone="danger"
        busy={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          form.current?.requestSubmit();
        }}
      >
        <p>Your account will be hidden now and closed after 14 days. You can cancel until then by signing in.</p>
      </ConfirmDialog>
    </form>
  );
}

/** L3-5: cancel within the 14 days. */
export function CancelClosure() {
  const [state, act, pending] = useActionState(cancelClosureAction, IDLE);
  return (
    <form action={act} data-cancel-closure>
      <Outcome state={state} />
      <Button type="submit" disabled={pending}>
        Cancel closure
      </Button>
    </form>
  );
}

/** Guild lead (L3-5, L3-7): carry out a closure after the 14 days, with a note on any removal handled by hand. */
export function CarryOutClosure({ requestId, name }: { requestId: string; name: string }) {
  const [state, act, pending] = useActionState(carryOutClosureAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form action={act} ref={form} className={styles.form} aria-label={`Carry out the closure for ${name}`} data-carry-out>
      <input type="hidden" name="request" value={requestId} />
      <TextareaField label="Note on what you handled by hand (optional)" name="note" rows={2} maxLength={1000} />
      <Outcome state={state} />
      <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending}>
        Carry out closure
      </Button>
      <ConfirmDialog
        open={confirming}
        title={`Close the account of ${name}?`}
        confirmLabel="Carry out closure"
        tone="danger"
        busy={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          form.current?.requestSubmit();
        }}
      >
        <p>Their personal data is erased and shared work is kept for others (R-26). This cannot be undone.</p>
      </ConfirmDialog>
    </form>
  );
}
