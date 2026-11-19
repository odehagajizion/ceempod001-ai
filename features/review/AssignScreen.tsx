'use client';

import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Display';
import { SelectField } from '@/components/ui/Field';
import { skillLabel } from '@/lib/learn';
import { formatInZone } from '@/lib/onboarding';
import { conflictLabel, type QueueItem, type ReviewerOption } from '@/lib/review';
import { assignAction, type ReviewState } from './actions';
import styles from '../account/settings.module.css';

const IDLE: ReviewState = { status: 'idle' };

/** One queue item: choose a reviewer; conflicts are refused, a repeat asks for confirmation (V-2, AP-06). */
function AssignRow({ item, options, timeZone }: { item: QueueItem; options: ReviewerOption[]; timeZone?: string }) {
  const [state, assign, pending] = useActionState(assignAction, IDLE);
  const [reviewer, setReviewer] = useState('');
  const chosen = options.find((o) => o.reviewerId === reviewer);
  return (
    <li className={styles.logRow} data-queue-item={item.evidenceId}>
      <p className={styles.rowTitle}>
        Evidence in {skillLabel(item.skill)}, sent {formatInZone(item.submittedAt, timeZone)}
      </p>
      <form action={assign} className={styles.form} aria-label={`Assign evidence sent ${item.submittedAt}`}>
        <input type="hidden" name="evidence" value={item.evidenceId} />
        <SelectField label="Reviewer" name="reviewer" value={reviewer} onChange={(e) => setReviewer(e.target.value)}>
          <option value="">Choose a reviewer</option>
          {options.map((o) => (
            <option key={o.reviewerId} value={o.reviewerId} disabled={!!o.conflict}>
              {o.name}
              {o.conflict ? ` (${conflictLabel(o.conflict)})` : o.repeat ? ' (reviewed this member recently)' : ''}
            </option>
          ))}
        </SelectField>
        {chosen?.repeat && (
          <p className={styles.muted}>This reviewer reviewed this member in 2 of their last 3 reviews. That is allowed, but choose someone else if you can.</p>
        )}
        {state.status === 'warning' ? (
          <>
            <p className={styles.formError} role="alert">
              <AppIcon name="alert" size={16} />
              <span>{state.message}</span>
            </p>
            <Button type="submit" name="confirmRepeat" value="yes" variant="secondary" disabled={pending}>
              Assign anyway
            </Button>
          </>
        ) : (
          <>
            {state.status !== 'idle' && (
              <p className={state.status === 'done' ? styles.notice : styles.formError} role={state.status === 'done' ? 'status' : 'alert'} data-review-result>
                <AppIcon name={state.status === 'done' ? 'check' : 'alert'} size={16} />
                <span>{state.message}</span>
              </p>
            )}
            <Button type="submit" disabled={pending || !reviewer}>
              Assign
            </Button>
          </>
        )}
      </form>
    </li>
  );
}

/** /guild/assign (D2): completed evidence waiting for a reviewer. No member names or content are shown here. */
export function AssignScreen({
  items,
  timeZone,
}: {
  items: { item: QueueItem; options: ReviewerOption[] }[];
  timeZone?: string;
}) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Assign reviewers</h1>
        <p className={styles.lead}>
          Evidence waiting for a reviewer, oldest first. A reviewer with a conflict cannot be chosen: their own evidence,
          or a declared conflict. Same Pod and shared venture are checked once Pods and ventures exist.
        </p>
      </header>
      <section className={styles.panel} aria-labelledby="queue-title">
        <h2 id="queue-title" className={styles.panelTitle}>
          Waiting for a reviewer
        </h2>
        {items.length === 0 ? (
          <EmptyState icon="check" title="Nothing waiting" headingLevel={3}>
            <p>Completed evidence appears here until it is assigned.</p>
          </EmptyState>
        ) : (
          <ol className={styles.log}>
            {items.map(({ item, options }) => (
              <AssignRow key={item.evidenceId} item={item} options={options} timeZone={timeZone} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
