'use client';

import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { RadioGroup, SelectField, TextareaField } from '@/components/ui/Field';
import { keepFields } from '@/features/pods/keep-fields';
import { CATEGORIES, NOTE_MAX, OUTCOMES, conflictName, type SafetyReviewer } from '@/lib/reports';
import {
  addReportNoteAction,
  assignReportAction,
  closeReportAction,
  reportMessageAction,
  type ReportState,
} from './report-actions';
import styles from '../account/settings.module.css';

const IDLE: ReportState = { status: 'idle' };
const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c.value, label: c.label }));

export function ReportOutcome({ state }: { state: ReportState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p
      className={ok ? styles.notice : styles.formError}
      role={ok ? 'status' : 'alert'}
      data-report-result
    >
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** M-9: report one message. What the Guild sees and what happens next are said before sending. */
export function ReportMessage({
  messageId,
  conversationId,
  sender,
}: {
  messageId: string;
  conversationId: string;
  sender: string;
}) {
  const [state, act, pending] = useActionState(reportMessageAction, IDLE);
  const [open, setOpen] = useState(false);
  if (state.status === 'done') return <ReportOutcome state={state} />;
  if (!open)
    return (
      <Button
        variant="ghost"
        onClick={() => setOpen(true)}
        aria-label={`Report this message from ${sender}`}
      >
        Report
      </Button>
    );
  return (
    <form
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label={`Report a message from ${sender}`}
      data-report-form
    >
      <input type="hidden" name="message" value={messageId} />
      <input type="hidden" name="conversation" value={conversationId} />
      <ReportOutcome state={state} />
      <RadioGroup
        legend="What is the concern?"
        name="category"
        required
        options={CATEGORY_OPTIONS}
      />
      <TextareaField
        label="Anything else the reviewer should know"
        name="note"
        rows={3}
        maxLength={NOTE_MAX}
      />
      <p className={styles.muted}>
        What the Guild sees: this one message, who sent it and when. Nothing before or after it, and
        none of your other conversations. You can add to the report later but cannot take it back.
        When it is closed, the sender is told a message was reported, the rule and the outcome, not
        who reported it.
      </p>
      <div className={styles.saveRow}>
        <Button type="submit" disabled={pending}>
          Send report
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function AddReportNote({ reportId, refLabel }: { reportId: string; refLabel: string }) {
  const [state, act, pending] = useActionState(addReportNoteAction, IDLE);
  const key = state.status === 'done' ? state.at : 0;
  return (
    <form
      key={key}
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label={`Add to report ${refLabel}`}
    >
      <input type="hidden" name="report" value={reportId} />
      <ReportOutcome state={state} />
      <TextareaField
        label={`Add to report ${refLabel}`}
        name="note"
        rows={2}
        maxLength={NOTE_MAX}
        required
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        Add to report
      </Button>
    </form>
  );
}

/** M-10: the Guild lead chooses an independent safety reviewer; conflicted ones cannot be chosen. */
export function AssignReport({
  reportId,
  refLabel,
  reviewers,
}: {
  reportId: string;
  refLabel: string;
  reviewers: SafetyReviewer[];
}) {
  const [state, act, pending] = useActionState(assignReportAction, IDLE);
  if (reviewers.length === 0)
    return (
      <p className={styles.muted}>
        No safety reviewer exists yet. The report waits until one is set up.
      </p>
    );
  return (
    <form
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label={`Assign report ${refLabel}`}
      data-assign-report
    >
      <input type="hidden" name="report" value={reportId} />
      <ReportOutcome state={state} />
      <SelectField label="Safety reviewer" name="reviewer" required defaultValue="">
        <option value="" disabled>
          Choose a reviewer
        </option>
        {reviewers.map((r) => (
          <option key={r.reviewerId} value={r.reviewerId} disabled={!!r.conflict}>
            {r.conflict ? `${r.name} (${conflictName(r.conflict)})` : r.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" disabled={pending}>
        Assign
      </Button>
    </form>
  );
}

/** M-11: the assigned reviewer closes with an outcome. */
export function CloseReport({ reportId }: { reportId: string }) {
  const [state, act, pending] = useActionState(closeReportAction, IDLE);
  if (state.status === 'done') return <ReportOutcome state={state} />;
  return (
    <form
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label="Close this report"
      data-close-report
    >
      <ReportOutcome state={state} />
      <input type="hidden" name="report" value={reportId} />
      <RadioGroup
        legend="Outcome"
        name="outcome"
        required
        options={OUTCOMES.map((o) => ({ value: o.value, label: o.label }))}
      />
      <TextareaField
        label="Note for the Guild record"
        name="note"
        rows={3}
        maxLength={NOTE_MAX}
        hint="Not shown to the members."
      />
      <Button type="submit" disabled={pending}>
        Close report
      </Button>
    </form>
  );
}
