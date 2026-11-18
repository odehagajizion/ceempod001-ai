'use client';

import { useState, type FormEvent } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { RadioGroup, TextareaField } from '@/components/ui/Field';
import {
  APPLICATION_STATUSES,
  DECISION_LIMITS,
  validateDecision,
  validateNote,
  type ConfidentialNote,
  type DecisionOutcome,
} from '@/lib/ventures';
import { fmtDate } from '../projects/ProjectParts';
import styles from '../ventures/ventures.module.css';

const OUTCOMES: { value: DecisionOutcome; label: string; hint: string }[] = [
  {
    value: 'accepted',
    label: 'Accept',
    hint: 'The venture goes ahead; the applicant can form or grow its Pod.',
  },
  {
    value: 'changes-requested',
    label: 'Request changes',
    hint: 'The applicant updates the application and it comes back for review.',
  },
  {
    value: 'declined',
    label: 'Decline',
    hint: 'Not this time. The feedback must explain why and what would change it.',
  },
];

/** Confidential notes: Guild only, never part of the applicant's view. Cannot be saved yet. */
export function ConfidentialNotes({
  notes,
  canWrite,
}: {
  notes: ConfidentialNote[];
  canWrite: boolean;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  function submit(e: FormEvent) {
    e.preventDefault();
    const err = validateNote(text);
    setError(err);
    setTried(!err);
  }
  return (
    <section className={styles.panel} aria-labelledby="notes-title">
      <h2 id="notes-title" className={styles.panelTitle}>
        <AppIcon name="lock" size={18} /> Confidential notes
      </h2>
      <p className={styles.muted}>Visible to the Guild only. Never shown to the applicant.</p>
      {notes.length === 0 ? (
        <p className={styles.muted}>No notes yet.</p>
      ) : (
        <ul className={styles.notes}>
          {notes.map((n) => (
            <li key={n.id}>
              <p>{n.text}</p>
              <p className={styles.muted}>
                {n.author} · <time dateTime={n.at}>{fmtDate(n.at)}</time>
              </p>
            </li>
          ))}
        </ul>
      )}
      {canWrite ? (
        <form className={styles.form} onSubmit={submit} noValidate>
          <TextareaField
            label="Add a confidential note"
            rows={3}
            maxLength={DECISION_LIMITS.note[1]}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTried(false);
            }}
            error={error || undefined}
          />
          <Button type="submit" variant="secondary">
            Add note
          </Button>
          {tried && (
            <p className={styles.notice} role="status" data-backend-notice>
              <AppIcon name="info" size={18} />
              <span>
                Notes cannot be saved yet because applications are not connected. Nothing was
                stored.
              </span>
            </p>
          )}
        </form>
      ) : (
        <p className={styles.muted}>Your Guild role can read notes but not add them.</p>
      )}
    </section>
  );
}

/** Record a decision: outcome, feedback the applicant sees, and an optional confidential note. */
export function DecisionPanel({ applicationName }: { applicationName: string }) {
  const [outcome, setOutcome] = useState('');
  const [feedback, setFeedback] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState(false);

  function review(e: FormEvent) {
    e.preventDefault();
    const err = validateDecision(outcome, feedback) || (note.trim() && validateNote(note)) || '';
    setError(err);
    if (!err) setConfirm(true);
  }
  const chosen = OUTCOMES.find((x) => x.value === outcome);

  return (
    <section className={styles.panel} aria-labelledby="decision-title">
      <h2 id="decision-title" className={styles.panelTitle}>
        Decision
      </h2>
      <form className={styles.form} onSubmit={review} noValidate>
        <RadioGroup
          legend="Outcome"
          name="outcome"
          required
          options={OUTCOMES.map((x) => ({ value: x.value, label: x.label, hint: x.hint }))}
          value={outcome}
          onChange={(v) => {
            setOutcome(v);
            setResult(false);
          }}
        />
        <TextareaField
          label="Feedback for the applicant"
          hint="The applicant sees this with the decision. Explain the reason and what would change it."
          required
          rows={5}
          maxLength={DECISION_LIMITS.feedback[1]}
          value={feedback}
          onChange={(e) => {
            setFeedback(e.target.value);
            setResult(false);
          }}
        />
        <TextareaField
          label="Confidential note"
          hint="Optional. Stays inside the Guild; never shown to the applicant."
          rows={3}
          maxLength={DECISION_LIMITS.note[1]}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && (
          <p className={styles.formError} role="alert">
            <AppIcon name="alert" size={16} />
            <span>{error}</span>
          </p>
        )}
        <Button type="submit">Review decision</Button>
      </form>
      {result && (
        <p className={styles.notice} role="status" data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Decisions cannot be recorded yet because applications are not connected. Nothing was
            sent to the applicant.
          </span>
        </p>
      )}
      <ConfirmDialog
        open={confirm}
        title={`${chosen?.label ?? 'Record decision'}: ${applicationName}?`}
        confirmLabel={`Record “${chosen?.label ?? ''}”`}
        tone={outcome === 'declined' ? 'danger' : 'primary'}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          setResult(true);
        }}
      >
        The applicant will see the decision “
        {chosen ? APPLICATION_STATUSES[chosen.value].label : ''}” and your feedback.{' '}
        {note.trim() ? 'Your confidential note stays inside the Guild. ' : ''}A recorded decision
        cannot be edited; a change is made as a new, separate decision.
      </ConfirmDialog>
    </section>
  );
}
