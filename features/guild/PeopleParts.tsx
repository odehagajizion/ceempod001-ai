'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SelectField, TextField, TextareaField } from '@/components/ui/Field';
import { keepFields } from '@/features/pods/keep-fields';
import { REASON_MAX, grantableFor, roleName } from '@/lib/guild-people';
import {
  findMemberAction,
  grantRoleAction,
  revokeRoleAction,
  type PeopleState,
} from './people-actions';
import styles from '../account/settings.module.css';

const IDLE: PeopleState = { status: 'idle' };

function Outcome({ state }: { state: PeopleState }) {
  if (state.status !== 'done' && state.status !== 'error') return null;
  const ok = state.status === 'done';
  return (
    <p
      className={ok ? styles.notice : styles.formError}
      role={ok ? 'status' : 'alert'}
      data-people-result
    >
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** P-2: exact email lookup, then a grant form for that person (P-3: the database refuses what is not allowed). */
export function FindAndGrant() {
  const [found, find, finding] = useActionState(findMemberAction, IDLE);
  const [granted, grant, granting] = useActionState(grantRoleAction, IDLE);
  const member = found.status === 'found' ? found.member : null;
  const options = member ? grantableFor(member) : [];
  return (
    <>
      <form
        action={find}
        onSubmit={keepFields(find)}
        className={styles.form}
        aria-label="Find a person"
        data-find-member
        noValidate
      >
        <Outcome state={found} />
        <TextField
          label="Their email address"
          name="email"
          type="email"
          required
          autoComplete="off"
          hint="The full address they signed up with. There is no partial search. Each lookup is recorded in their access log."
        />
        <Button type="submit" variant="secondary" disabled={finding}>
          Find
        </Button>
      </form>
      {member && (
        <section className={styles.panel} aria-labelledby="found-title" data-found-member>
          <h3 id="found-title" className={styles.panelTitle}>
            {member.name}
            {member.isMe && ' (you)'}
          </h3>
          <ul className={styles.bullets}>
            <li>{member.onboarded ? 'Onboarding finished' : 'Onboarding not finished yet'}</li>
            <li>
              {member.mfaVerified
                ? 'Authenticator app enrolled'
                : 'No authenticator app yet (needed for Guild roles)'}
            </li>
            <li>
              {member.roles.length
                ? `Holds: ${member.roles.map(roleName).join(', ')}`
                : 'Holds no role'}
            </li>
          </ul>
          <form
            key={granted.status === 'done' ? granted.at : 0}
            action={grant}
            onSubmit={keepFields(grant)}
            className={styles.form}
            aria-label={`Grant a role to ${member.name}`}
            data-grant-role
            noValidate
          >
            <input type="hidden" name="member" value={member.memberId} />
            <Outcome state={granted} />
            <SelectField label="Role" name="role" required defaultValue="">
              <option value="" disabled>
                Choose a role
              </option>
              {options.map((o) => (
                <option key={o.value} value={o.value} disabled={!!o.blocked}>
                  {o.blocked ? `${o.label} (${o.blocked})` : o.label}
                </option>
              ))}
            </SelectField>
            <TextareaField
              label="Reason"
              name="reason"
              rows={2}
              required
              maxLength={REASON_MAX}
              hint="10 to 500 characters. Recorded, and shown in their access log."
            />
            <Button type="submit" disabled={granting || member.isMe}>
              Grant role
            </Button>
          </form>
        </section>
      )}
    </>
  );
}

/** P-4: revoke with a reason, after confirming. */
export function RevokeRole({ assignmentId, label }: { assignmentId: string; label: string }) {
  const [state, act, pending] = useActionState(revokeRoleAction, IDLE);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  if (!open)
    return (
      <Button variant="ghost" onClick={() => setOpen(true)} aria-label={`Revoke ${label}`}>
        Revoke
      </Button>
    );
  return (
    <form
      action={act}
      onSubmit={keepFields(act)}
      ref={form}
      className={styles.form}
      aria-label={`Revoke ${label}`}
      data-revoke-role
      noValidate
    >
      <input type="hidden" name="assignment" value={assignmentId} />
      <Outcome state={state} />
      <TextareaField
        label="Reason for revoking"
        name="reason"
        rows={2}
        required
        maxLength={REASON_MAX}
      />
      <div className={styles.saveRow}>
        <Button onClick={() => setConfirming(true)} disabled={pending}>
          Revoke role
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={`Revoke ${label}?`}
        confirmLabel="Revoke"
        tone="danger"
        busy={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          form.current?.requestSubmit();
        }}
      >
        <p>
          They lose the role now. Cases already assigned to them are not moved automatically. It is
          recorded with your reason and appears in their access log.
        </p>
      </ConfirmDialog>
    </form>
  );
}
