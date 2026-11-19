'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/Display';
import { RadioGroup, SelectField, TextareaField } from '@/components/ui/Field';
import { skillLabel } from '@/lib/learn';
import { formatInZone } from '@/lib/onboarding';
import {
  FEEDBACK_MAX,
  appealOutcomeLabel,
  canAppeal,
  deciderConflictLabel,
  type AppealCase,
  type AppealQueueItem,
  type ReviewThread,
} from '@/lib/review';
import { assignAppealAction, decideAppealAction, fileAppealAction, type ReviewState } from './actions';
import { Outcome, SentReviewView } from './ReviewCase';
import styles from '../account/settings.module.css';

const IDLE: ReviewState = { status: 'idle' };

/** The member's appeal (A-1 to A-3, A-9): offered within 14 days of a "Not yet"; the decider is never named. */
export function MemberAppeal({ latest, timeZone }: { latest: ReviewThread; timeZone?: string }) {
  const [state, file, filing] = useActionState(fileAppealAction, IDLE);
  const [confirm, setConfirm] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  if (latest.appeal)
    return (
      <div data-appeal={latest.appeal.status}>
        <p className={styles.rowTitle}>
          {latest.appeal.status === 'decided' ? appealOutcomeLabel(latest.appeal.outcome) : 'Under appeal: an independent reviewer will decide'}
        </p>
        {latest.appeal.status === 'decided' && <p>{latest.appeal.reasoning}</p>}
        <p className={styles.muted}>
          You appealed {formatInZone(latest.appeal.filedAt, timeZone)}. The original review above never changes, and no level
          goes down.
        </p>
      </div>
    );
  if (!canAppeal(latest)) return null;
  return (
    <form ref={form} action={file} className={styles.form} aria-label="Appeal this decision">
      <input type="hidden" name="assignment" value={latest.assignmentId} />
      <Outcome state={state} />
      <TextareaField
        label="Why should this be looked at again?"
        name="reason"
        rows={3}
        maxLength={FEEDBACK_MAX}
        hint={`You can appeal until ${formatInZone(latest.appealUntil, timeZone)}.`}
        error={state.status === 'error' ? state.errors?.text : undefined}
      />
      <Button type="button" variant="secondary" disabled={filing} onClick={() => setConfirm(true)}>
        Appeal this decision
      </Button>
      <ConfirmDialog
        open={confirm}
        title="Appeal this decision?"
        confirmLabel="Send appeal"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          form.current?.requestSubmit();
        }}
      >
        An independent reviewer, who did not write this review and has no link with you, will decide. The original review
        stays as it is. No skill level is reduced while an appeal is open. You can appeal each review once.
      </ConfirmDialog>
    </form>
  );
}

/** The decider's screen (A-5, A-9): the evidence, the original review, the member's reason, and the decision. */
export function AppealCaseScreen({ data, timeZone }: { data: AppealCase; timeZone?: string }) {
  const [state, decide, deciding] = useActionState(decideAppealAction, IDLE);
  const [outcome, setOutcome] = useState('');
  const [confirm, setConfirm] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Appeal: {data.title}</h1>
        <p className={styles.lead}>
          For {data.memberName} · goal “{data.goalTitle}” · {skillLabel(data.skill)}. You did not write the original review.
        </p>
      </header>
      <section className={styles.panel} aria-labelledby="ap-evidence">
        <h2 id="ap-evidence" className={styles.panelTitle}>
          The evidence
        </h2>
        <ul className={styles.bullets}>
          {data.links.map((l) => (
            <li key={l}>
              <a href={l} rel="nofollow ugc noopener" target="_blank">
                {l}
              </a>
            </li>
          ))}
        </ul>
        <p>{data.summary}</p>
      </section>
      {data.review && (
        <section className={styles.panel} aria-labelledby="ap-review">
          <h2 id="ap-review" className={styles.panelTitle}>
            The original review
          </h2>
          <SentReviewView review={data.review} corrections={data.corrections} timeZone={timeZone} />
        </section>
      )}
      <section className={styles.panel} aria-labelledby="ap-reason">
        <h2 id="ap-reason" className={styles.panelTitle}>
          Why the member appealed
        </h2>
        <p>{data.reason}</p>
      </section>
      <section className={styles.panel} aria-labelledby="ap-decision">
        <h2 id="ap-decision" className={styles.panelTitle}>
          Your decision
        </h2>
        {data.status === 'decided' ? (
          <div data-appeal-decided>
            <p className={styles.rowTitle}>{appealOutcomeLabel(data.outcome)}</p>
            <p>{data.reasoning}</p>
            <p className={styles.muted}>Decisions are never edited.</p>
          </div>
        ) : (
          <form ref={form} action={decide} className={styles.form} aria-label="Decide the appeal" noValidate>
            <input type="hidden" name="appeal" value={data.appealId} />
            <Outcome state={state} />
            <RadioGroup
              legend="Outcome"
              name="outcome"
              options={[
                { value: 'upheld', label: 'Uphold: the evidence meets the standard', hint: 'The skill level rises one step.' },
                { value: 'not_upheld', label: 'Do not uphold: the review stands', hint: 'Nothing changes.' },
              ]}
              value={outcome}
              onChange={setOutcome}
              error={state.status === 'error' ? state.errors?.decision : undefined}
            />
            <TextareaField
              label="Your reasoning"
              name="reasoning"
              rows={4}
              maxLength={FEEDBACK_MAX}
              hint="The member sees this. You are shown to them as “an independent reviewer”."
              error={state.status === 'error' ? state.errors?.text : undefined}
            />
            <Button type="button" disabled={deciding} onClick={() => setConfirm(true)}>
              Send decision
            </Button>
            <ConfirmDialog
              open={confirm}
              title="Send this decision?"
              confirmLabel="Send decision"
              onCancel={() => setConfirm(false)}
              onConfirm={() => {
                setConfirm(false);
                form.current?.requestSubmit();
              }}
            >
              The member sees your decision and reasoning straight away. It cannot be edited afterwards.
            </ConfirmDialog>
          </form>
        )}
      </section>
    </div>
  );
}

/** One appeal in the Guild lead's queue (A-4): only independent deciders can be chosen. */
function AppealRow({ item, timeZone }: { item: AppealQueueItem; timeZone?: string }) {
  const [state, assign, pending] = useActionState(assignAppealAction, IDLE);
  const [decider, setDecider] = useState('');
  return (
    <li className={styles.logRow} data-appeal-item={item.appealId}>
      <p className={styles.rowTitle}>
        Appeal in {skillLabel(item.skill)}, filed {formatInZone(item.filedAt, timeZone)}
      </p>
      <form action={assign} className={styles.form} aria-label={`Assign appeal filed ${item.filedAt}`}>
        <input type="hidden" name="appeal" value={item.appealId} />
        <SelectField label="Independent decider" name="decider" value={decider} onChange={(e) => setDecider(e.target.value)}>
          <option value="">Choose a reviewer</option>
          {item.options.map((o) => (
            <option key={o.reviewerId} value={o.reviewerId} disabled={!!o.conflict}>
              {o.name}
              {o.conflict ? ` (${deciderConflictLabel(o.conflict)})` : ''}
            </option>
          ))}
        </SelectField>
        <Outcome state={state} />
        <Button type="submit" disabled={pending || !decider}>
          Assign decider
        </Button>
      </form>
    </li>
  );
}

export function AppealQueue({ items, timeZone }: { items: AppealQueueItem[]; timeZone?: string }) {
  return (
    <section className={styles.panel} aria-labelledby="appeals-title">
      <h2 id="appeals-title" className={styles.panelTitle}>
        Appeals waiting
      </h2>
      {items.length === 0 ? (
        <EmptyState icon="check" title="No appeals waiting" headingLevel={3}>
          <p>Appeals appear here until a decider is assigned.</p>
        </EmptyState>
      ) : (
        <ol className={styles.log}>
          {items.map((i) => (
            <AppealRow key={i.appealId} item={i} timeZone={timeZone} />
          ))}
        </ol>
      )}
      <p className={styles.muted}>
        <AppIcon name="shield" size={16} /> The original reviewer, the member, and anyone linked to the member cannot decide.
      </p>
    </section>
  );
}
