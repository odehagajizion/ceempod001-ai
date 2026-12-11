'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { RadioGroup, TextareaField } from '@/components/ui/Field';
import { skillLabel } from '@/lib/learn';
import { formatInZone } from '@/lib/onboarding';
import { CRITERIA, DECISIONS, FEEDBACK_MAX, RATINGS, SKILL_GUIDANCE, decisionLabel, ratingLabel, type ReviewCase } from '@/lib/review';
import { askAction, correctionAction, declineAction, sendReviewAction, type ReviewState } from './actions';
import styles from '../account/settings.module.css';

const IDLE: ReviewState = { status: 'idle' };

export function Outcome({ state }: { state: ReviewState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p className={ok ? styles.notice : styles.formError} role={ok ? 'status' : 'alert'} data-review-result>
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** The sent review, read-only, with its corrections (V-7). Used by the reviewer and, without names, the member. */
export function SentReviewView({ review, corrections, timeZone }: { review: NonNullable<ReviewCase['review']>; corrections: ReviewCase['corrections']; timeZone?: string }) {
  return (
    <div data-sent-review>
      <p className={styles.rowTitle}>{decisionLabel(review.decision)}</p>
      <dl className={styles.previewList}>
        {CRITERIA.map((c, i) => (
          <div key={c}>
            <dt>{c}</dt>
            <dd>{ratingLabel(review.ratings[i] ?? '')}</dd>
          </div>
        ))}
      </dl>
      <p>{review.feedback}</p>
      <p className={styles.muted}>Sent {formatInZone(review.sentAt, timeZone)}. Reviews are never edited.</p>
      {corrections.length > 0 && (
        <ul className={styles.log} aria-label="Corrections">
          {corrections.map((c, i) => (
            <li key={i} className={styles.logRow}>
              <p className={styles.rowTitle}>Correction</p>
              <p>{c.body}</p>
              <p className={styles.muted}>{formatInZone(c.addedAt, timeZone)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** /review/[id] (D2): the case record (V-10), the rubric and decision (V-4 to V-6), questions, decline, corrections. */
export function ReviewCaseScreen({ data, timeZone }: { data: ReviewCase; timeZone?: string }) {
  const [sendState, send, sending] = useActionState(sendReviewAction, IDLE);
  const [askState, ask, asking] = useActionState(askAction, IDLE);
  const [corrState, correct, correcting] = useActionState(correctionAction, IDLE);
  const [declineState, decline] = useActionState(declineAction, IDLE);
  const [confirmSend, setConfirmSend] = useState(false);
  const [confirmDecline, setConfirmDecline] = useState<'decline' | 'conflict' | null>(null);
  const [ratings, setRatings] = useState<string[]>(['', '', '', '']);
  const [decision, setDecision] = useState('');
  const sendForm = useRef<HTMLFormElement>(null);
  const errors = sendState.status === 'error' ? (sendState.errors ?? {}) : {};
  const waiting = data.question !== null && !data.question.reply;
  const open = data.status === 'open';

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Review: {data.title}</h1>
        <p className={styles.lead}>
          For {data.memberName} · goal “{data.goalTitle}” · {skillLabel(data.skill)} · sent {formatInZone(data.submittedAt, timeZone)}
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="case-evidence">
        <h2 id="case-evidence" className={styles.panelTitle}>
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

      {data.question && (
        <section className={styles.panel} aria-labelledby="case-question">
          <h2 id="case-question" className={styles.panelTitle}>
            Your question
          </h2>
          <p>{data.question.question}</p>
          <p className={styles.muted}>
            {data.question.reply ? `Reply from ${data.memberName}: ${data.question.reply}` : 'Waiting for the member’s reply.'}
          </p>
        </section>
      )}

      {data.review ? (
        <section className={styles.panel} aria-labelledby="case-sent">
          <h2 id="case-sent" className={styles.panelTitle}>
            Your review
          </h2>
          <SentReviewView review={data.review} corrections={data.corrections} timeZone={timeZone} />
          {data.appealOutcome && (
            <p className={styles.muted} data-appeal-outcome>
              The member appealed. An independent reviewer decided: {data.appealOutcome === 'upheld' ? 'upheld' : 'not upheld'}.
            </p>
          )}
          <form action={correct} className={styles.form} aria-label="Add a correction">
            <input type="hidden" name="assignment" value={data.assignmentId} />
            <Outcome state={corrState} />
            <TextareaField
              label="Add a correction"
              name="correction"
              rows={3}
              maxLength={FEEDBACK_MAX}
              hint="Added below your review. The review itself never changes."
              error={corrState.status === 'error' ? corrState.errors?.text : undefined}
            />
            <Button type="submit" variant="secondary" disabled={correcting}>
              Add correction
            </Button>
          </form>
        </section>
      ) : (
        open && (
          <section className={styles.panel} aria-labelledby="case-rubric">
            <h2 id="case-rubric" className={styles.panelTitle}>
              Rubric and decision
            </h2>
            <form ref={sendForm} action={send} className={styles.form} aria-label="Send review" noValidate>
              <input type="hidden" name="assignment" value={data.assignmentId} />
              <Outcome state={sendState} />
              {SKILL_GUIDANCE[data.skill] && (
                <p className={styles.muted} data-skill-guidance>
                  <strong>Evidence of {skillLabel(data.skill)}:</strong> {SKILL_GUIDANCE[data.skill]}
                </p>
              )}
              {CRITERIA.map((c, i) => (
                <RadioGroup
                  key={c}
                  legend={`${i + 1}. ${c}`}
                  name={`rating_${i + 1}`}
                  options={RATINGS.map((r) => ({ value: r.value, label: r.label }))}
                  value={ratings[i] ?? ''}
                  onChange={(v) => setRatings(ratings.map((x, j) => (j === i ? v : x)))}
                  error={i === 0 ? errors.ratings : undefined}
                />
              ))}
              <p className={styles.muted}>“Strong” records quality only; it does not raise a level faster.</p>
              <RadioGroup
                legend="Decision"
                name="decision"
                options={DECISIONS.map((d) => ({ value: d.value, label: d.label, hint: d.hint }))}
                value={decision}
                onChange={setDecision}
                error={errors.decision}
              />
              <TextareaField
                label="Feedback"
                name="feedback"
                rows={5}
                maxLength={FEEDBACK_MAX}
                hint="The member sees this. Write it to help them improve, not to rank them."
                error={errors.feedback}
              />
              <Button type="button" disabled={sending || waiting} onClick={() => setConfirmSend(true)}>
                {waiting ? 'Waiting for the member’s reply' : 'Send review'}
              </Button>
            </form>
            <ConfirmDialog
              open={confirmSend}
              title="Send this review?"
              confirmLabel="Send review"
              onCancel={() => setConfirmSend(false)}
              onConfirm={() => {
                setConfirmSend(false);
                sendForm.current?.requestSubmit();
              }}
            >
              The member sees your feedback and decision straight away. You cannot edit it afterwards; you can add a correction.
            </ConfirmDialog>
          </section>
        )
      )}

      {open && !data.question && !data.review && (
        <section className={styles.panel} aria-labelledby="case-more">
          <h2 id="case-more" className={styles.panelTitle}>
            I need more information
          </h2>
          <form action={ask} className={styles.form} aria-label="Ask the member a question">
            <input type="hidden" name="assignment" value={data.assignmentId} />
            <Outcome state={askState} />
            <TextareaField
              label="Your question"
              name="question"
              rows={3}
              maxLength={FEEDBACK_MAX}
              hint="The review stays open until the member replies. Then you send your decision."
              error={askState.status === 'error' ? askState.errors?.text : undefined}
            />
            <Button type="submit" variant="secondary" disabled={asking}>
              Ask the member
            </Button>
          </form>
        </section>
      )}

      {open && !data.review && (
        <section className={styles.panel} aria-labelledby="case-decline">
          <h2 id="case-decline" className={styles.panelTitle}>
            Can’t review this?
          </h2>
          <Outcome state={declineState} />
          <form action={decline} id="decline-form">
            <input type="hidden" name="assignment" value={data.assignmentId} />
            <input type="hidden" name="kind" value={confirmDecline ?? 'decline'} />
          </form>
          <div className={styles.saveRow}>
            <Button type="button" variant="secondary" onClick={() => setConfirmDecline('decline')}>
              Decline this review
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmDecline('conflict')}>
              Declare a conflict
            </Button>
          </div>
          <ConfirmDialog
            open={confirmDecline !== null}
            title={confirmDecline === 'conflict' ? 'Declare a conflict with this member?' : 'Decline this review?'}
            confirmLabel={confirmDecline === 'conflict' ? 'Declare a conflict' : 'Decline'}
            onCancel={() => setConfirmDecline(null)}
            onConfirm={() => {
              (document.getElementById('decline-form') as HTMLFormElement | null)?.requestSubmit();
              setConfirmDecline(null);
            }}
          >
            {confirmDecline === 'conflict'
              ? 'The review goes back to the queue, and you will not be assigned this member again. No reason is needed.'
              : 'The review goes back to the queue for someone else. No reason is needed.'}
          </ConfirmDialog>
        </section>
      )}
    </div>
  );
}
