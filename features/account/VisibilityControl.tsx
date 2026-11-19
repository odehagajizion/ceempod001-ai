'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SelectField } from '@/components/ui/Field';
import { AUDIENCES, widenQuestion, widens, type Audience, type RowId } from '@/lib/profile';
import styles from './settings.module.css';

/**
 * "Who can see this" for one profile row (C3). R-10: a change that lets MORE people see the row asks first,
 * saying exactly who will see it; narrowing applies at once. The database records every change (P-7).
 */
export function VisibilityControl({
  row,
  label,
  value,
  disabled,
  onChange,
}: {
  row: RowId;
  label: string;
  value: Audience;
  disabled?: boolean;
  onChange: (next: Audience) => void;
}) {
  const [pending, setPending] = useState<Audience | null>(null);
  const question = pending ? widenQuestion(row, pending) : null;
  return (
    <div className={styles.visibility}>
      <SelectField
        label={`Who can see your ${label.toLowerCase()}?`}
        hideRequirement
        value={pending ?? value}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value as Audience;
          if (next === value) return;
          if (widens(value, next)) setPending(next);
          else onChange(next);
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
        title={question?.title ?? ''}
        confirmLabel={question?.confirm ?? ''}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) onChange(pending);
          setPending(null);
        }}
      >
        {question?.body}
      </ConfirmDialog>
    </div>
  );
}

/** R-08 (approved): the three audiences, and that everything starts private. */
export function AudiencesNote() {
  return (
    <ul className={styles.bullets}>
      {AUDIENCES.map((a) => (
        <li key={a.value}>
          <strong>{a.label}:</strong> {a.hint}
        </li>
      ))}
      <li>Everything starts as Only me. Nothing is shared until you choose.</li>
    </ul>
  );
}
