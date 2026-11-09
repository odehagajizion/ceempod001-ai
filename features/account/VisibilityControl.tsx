'use client';

import { useState } from 'react';
import { PolicyPlaceholder } from '@/components/patterns/PolicyPlaceholder';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SelectField } from '@/components/ui/Field';
import { AUDIENCES, audienceLabel, type Audience } from '@/lib/profile';
import styles from './settings.module.css';

/**
 * "Who can see this": every change is confirmed before it applies (readiness plan §C3), and the confirmation
 * says exactly who will be able to see the field.
 */
export function VisibilityControl({
  field,
  value,
  onConfirm,
}: {
  field: string;
  value: Audience;
  onConfirm: (next: Audience) => void;
}) {
  const [pending, setPending] = useState<Audience | null>(null);
  return (
    <div className={styles.visibility}>
      <SelectField
        label={`Who can see your ${field.toLowerCase()}?`}
        hideRequirement
        value={pending ?? value}
        onChange={(e) => {
          const next = e.target.value as Audience;
          if (next !== value) setPending(next);
        }}
      >
        {AUDIENCES.map((a) => (
          <option key={a.value} value={a.value}>
            {a.label}
          </option>
        ))}
      </SelectField>
      <ConfirmDialog
        open={pending !== null}
        title={
          pending === 'private'
            ? `Make your ${field.toLowerCase()} private?`
            : `Share your ${field.toLowerCase()}?`
        }
        confirmLabel={
          pending === 'private'
            ? 'Make private'
            : `Share with ${pending ? audienceLabel(pending).toLowerCase() : ''}`
        }
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) onConfirm(pending);
          setPending(null);
        }}
      >
        {pending === 'private'
          ? `Only you will be able to see your ${field.toLowerCase()}.`
          : `${pending ? AUDIENCES.find((a) => a.value === pending)?.hint : ''} They will be able to see your ${field.toLowerCase()}. You can make it private again at any time.`}
      </ConfirmDialog>
    </div>
  );
}

/** The audiences are provisional until GAP-21 is decided; shown once per page that changes visibility. */
export function AudiencesNote() {
  return (
    <PolicyPlaceholder
      kind="unresolved"
      topic="Exact visibility options"
      reference="Phase 2B readiness plan, GAP-21"
    >
      <p>
        “Only me”, “My Pod members” and “Signed-in members” follow the plan’s example and may
        change. Everything stays private unless you change it.
      </p>
    </PolicyPlaceholder>
  );
}
