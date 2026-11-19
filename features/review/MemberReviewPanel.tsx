'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextareaField } from '@/components/ui/Field';
import { FEEDBACK_MAX, type ReviewThread } from '@/lib/review';
import { replyAction, startRevisionAction, type ReviewState } from './actions';
import { MemberAppeal } from './AppealParts';
import { Outcome, SentReviewView } from './ReviewCase';
import styles from '../account/settings.module.css';

const IDLE: ReviewState = { status: 'idle' };

/**
 * The member's view of a review (D2 V-9, V-10): the reviewer is "your reviewer", never named. A question can be
 * answered once; after "Not yet" a revised version can be started; an appeal arrives in D4.
 */
export function MemberReviewPanel({
  evidenceId,
  latest,
  goalActive,
  timeZone,
}: {
  evidenceId: string;
  latest: ReviewThread;
  goalActive: boolean;
  timeZone?: string;
}) {
  const [replyState, reply, replying] = useActionState(replyAction, IDLE);
  const [revState, revise, revising] = useActionState(startRevisionAction, IDLE);
  return (
    <div className={styles.panel} data-member-review>
      {latest.question && (
        <>
          <p className={styles.rowTitle}>Question from your reviewer</p>
          <p>{latest.question.question}</p>
          {latest.question.reply ? (
            <p className={styles.muted}>Your reply: {latest.question.reply}</p>
          ) : (
            <form action={reply} className={styles.form} aria-label="Reply to your reviewer">
              <input type="hidden" name="assignment" value={latest.assignmentId} />
              <Outcome state={replyState} />
              <TextareaField
                label="Your reply"
                name="reply"
                rows={3}
                maxLength={FEEDBACK_MAX}
                error={replyState.status === 'error' ? replyState.errors?.text : undefined}
              />
              <Button type="submit" variant="secondary" disabled={replying}>
                Send reply to reviewer
              </Button>
            </form>
          )}
        </>
      )}
      {latest.review ? (
        <>
          <p className={styles.rowTitle}>Your reviewer’s decision</p>
          <SentReviewView review={latest.review} corrections={latest.corrections} timeZone={timeZone} />
          {latest.review.decision === 'not_yet' && goalActive && (
            <form action={revise}>
              <input type="hidden" name="evidence" value={evidenceId} />
              <Outcome state={revState} />
              <Button type="submit" disabled={revising}>
                Start a revised version
              </Button>
            </form>
          )}
          <MemberAppeal latest={latest} timeZone={timeZone} />
          <p className={styles.muted}>No skill level is ever reduced by a review or an appeal.</p>
        </>
      ) : (
        !latest.question && <p className={styles.muted}>A reviewer has this now.</p>
      )}
    </div>
  );
}
