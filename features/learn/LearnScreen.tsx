'use client';

import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, StatusChip } from '@/components/ui/Display';
import { SelectField, TextField, TextareaField } from '@/components/ui/Field';
import {
  LEVEL_LABEL,
  LEVELS,
  LIMITS,
  SKILLS,
  evidenceActions,
  evidenceState,
  goalOutcomeLabel,
  skillLabel,
  type Evidence,
  type EvidenceErrors,
  type Goal,
  type SkillLevel,
} from '@/lib/learn';
import { formatInZone } from '@/lib/onboarding';
import { memberTag, type ReviewThread } from '@/lib/review';
import { MemberReviewPanel } from '../review/MemberReviewPanel';
import {
  closeGoalAction,
  createGoalAction,
  evidenceStepAction,
  saveEvidenceAction,
  type LearnState,
} from './actions';
import styles from '../account/settings.module.css';

const IDLE: LearnState = { status: 'idle' };

function Result({ state }: { state: LearnState }) {
  if (state.status === 'done')
    return (
      <p className={styles.notice} role="status" data-learn-result>
        <AppIcon name="check" size={18} />
        <span>{state.message}</span>
      </p>
    );
  if (state.status === 'error')
    return (
      <p className={styles.formError} role="alert" data-learn-result>
        <AppIcon name="alert" size={16} />
        <span>{state.message}</span>
      </p>
    );
  return null;
}

/** Add a goal (G-1): what to learn, the focus skill, and an optional why. */
function GoalForm() {
  const [state, create, pending] = useActionState(createGoalAction, IDLE);
  const errors = state.status === 'error' ? (state.goalErrors ?? {}) : {};
  return (
    <form action={create} className={styles.form} aria-label="Add a learning goal" noValidate>
      <Result state={state} />
      <TextField
        label="What do you want to learn?"
        name="title"
        required
        maxLength={LIMITS.goalTitle}
        hint="One goal at a time, for example “Run a user interview on my own”."
        error={errors.title}
      />
      <SelectField label="Which skill is it about?" name="focusSkill" required defaultValue="" error={errors.focusSkill}>
        <option value="" disabled>
          Choose a skill
        </option>
        {SKILLS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </SelectField>
      <TextField label="Why does it matter to you? (optional)" name="why" maxLength={LIMITS.why} error={errors.why} />
      <div className={styles.saveRow}>
        <Button type="submit" disabled={pending}>
          {pending ? 'Adding…' : 'Add goal'}
        </Button>
      </div>
    </form>
  );
}

/** Add or edit one piece of evidence (G-4): a draft needs a title; submitting needs links and the summary. */
function EvidenceForm({ goal, item, onDone }: { goal: Goal; item?: Evidence; onDone?: () => void }) {
  const [state, save, pending] = useActionState(saveEvidenceAction, IDLE);
  const [links, setLinks] = useState<string[]>(item?.links.length ? item.links : ['']);
  const errors: EvidenceErrors = state.status === 'error' ? (state.evidenceErrors ?? {}) : {};
  // Close the edit form after a successful save (adjusting state from the action's new result, during render).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.status === 'done') onDone?.();
  }
  const completed = item?.status === 'completed';
  return (
    <form action={save} className={styles.form} aria-label={item ? `Edit ${item.title}` : 'Add evidence'} noValidate>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="status" value={item?.status ?? 'draft'} />
      <Result state={state} />
      <TextField
        label="Title"
        name="title"
        required
        maxLength={LIMITS.evidenceTitle}
        defaultValue={item?.title}
        error={errors.title}
      />
      <SelectField label="Which skill does it show?" name="skill" required defaultValue={item?.skill || goal.focusSkill} error={errors.skill}>
        {SKILLS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </SelectField>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Links to your work (1 to {LIMITS.links}, https only)</legend>
        {links.map((l, i) => (
          <TextField
            key={i}
            label={`Link ${i + 1}`}
            name="links"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={l}
            onChange={(e) => setLinks(links.map((x, j) => (j === i ? e.target.value : x)))}
          />
        ))}
        {links.length < LIMITS.links && (
          <Button type="button" variant="ghost" onClick={() => setLinks([...links, ''])}>
            Add a link
          </Button>
        )}
        {errors.links && (
          <p className={styles.formError}>
            <AppIcon name="alert" size={16} />
            <span>{errors.links}</span>
          </p>
        )}
      </fieldset>
      <TextareaField
        label="What you did and what you learned"
        name="summary"
        rows={5}
        maxLength={LIMITS.summary}
        defaultValue={item?.summary}
        hint="Reviewers read this with your links. Files cannot be attached."
        error={errors.summary}
      />
      <div className={styles.saveRow}>
        {completed ? (
          <Button type="submit" name="intent" value="save" disabled={pending}>
            {pending ? 'Saving…' : 'Save changes'}
          </Button>
        ) : (
          <>
            <Button type="submit" name="intent" value="submit" disabled={pending}>
              {pending ? 'Sending…' : 'Submit for review'}
            </Button>
            <Button type="submit" name="intent" value="draft" variant="secondary" disabled={pending}>
              Save as draft
            </Button>
          </>
        )}
        {onDone && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** One evidence item with only the actions its state allows (G-6, G-7). */
function EvidenceItem({
  goal,
  item,
  timeZone,
  threads = [],
}: {
  goal: Goal;
  item: Evidence;
  timeZone?: string;
  threads?: ReviewThread[];
}) {
  const latest = threads[threads.length - 1];
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [state, step, pending] = useActionState(evidenceStepAction, IDLE);
  const can = evidenceActions(item, goal.status === 'active');
  if (editing) return <EvidenceForm goal={goal} item={item} onDone={() => setEditing(false)} />;
  return (
    <li className={styles.logRow} data-evidence={item.status}>
      <p className={styles.rowTitle}>
        {item.title}{' '}
        <StatusChip tone={item.status === 'draft' ? 'neutral' : 'info'}>{memberTag(latest) || evidenceState(item)}</StatusChip>
      </p>
      <p className={styles.muted}>
        {skillLabel(item.skill)}
        {item.submittedAt && ` · sent ${formatInZone(item.submittedAt, timeZone)}`}
      </p>
      {item.links.length > 0 && (
        <ul className={styles.bullets}>
          {item.links.map((l) => (
            <li key={l}>
              <a href={l} rel="nofollow ugc noopener" target="_blank">
                {l}
              </a>
            </li>
          ))}
        </ul>
      )}
      {item.summary && <p>{item.summary}</p>}
      <Result state={state} />
      <div className={styles.saveRow}>
        {can.edit && (
          <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
        {can.withdraw && (
          <form action={step}>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="step" value="withdraw" />
            <Button type="submit" variant="ghost" disabled={pending}>
              Withdraw
            </Button>
          </form>
        )}
        {can.delete && (
          <>
            <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
              Delete draft
            </Button>
            <form action={step} id={`delete-${item.id}`}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="step" value="delete" />
            </form>
          </>
        )}
      </div>
      {!can.edit && item.assigned && (
        <p className={styles.muted}>A reviewer has been assigned, so this can no longer change.</p>
      )}
      {latest && (
        <MemberReviewPanel evidenceId={item.id} latest={latest} goalActive={goal.status === 'active'} timeZone={timeZone} />
      )}
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this draft?"
        confirmLabel="Delete draft"
        tone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          (document.getElementById(`delete-${item.id}`) as HTMLFormElement | null)?.requestSubmit();
          setConfirmDelete(false);
        }}
      >
        The draft “{item.title}” will be deleted. This cannot be undone.
      </ConfirmDialog>
    </li>
  );
}

/** /learn (D1): one active goal, its evidence, and past goals. Placeholder styling until NEW-33. */
export function LearnScreen({
  active,
  evidence,
  past,
  timeZone,
  threads = {},
  levels = [],
}: {
  active: Goal | null;
  evidence: Evidence[];
  past: { goal: Goal; evidence: Evidence[] }[];
  timeZone?: string;
  /** D2: the member's review threads per evidence id (reviewer never named). */
  threads?: Record<string, ReviewThread[]>;
  /** D3: the member's reviewed levels; empty when unavailable. */
  levels?: SkillLevel[];
}) {
  const [adding, setAdding] = useState(false);
  const [closeState, close, closing] = useActionState(closeGoalAction, IDLE);
  const drafts = evidence.filter((e) => e.status === 'draft');
  const sent = evidence.filter((e) => e.status === 'completed');
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Learn</h1>
        <p className={styles.lead}>
          Work on one goal at a time. Show what you did with links and a short write-up; a reviewer looks at it
          next.
        </p>
      </header>

      {!active ? (
        <section className={styles.panel} aria-labelledby="goal-new">
          <h2 id="goal-new" className={styles.panelTitle}>
            Add a learning goal
          </h2>
          <GoalForm />
        </section>
      ) : (
        <>
          <section className={styles.panel} aria-labelledby="goal-active" data-goal-active>
            <h2 id="goal-active" className={styles.panelTitle}>
              Your goal: {active.title}
            </h2>
            <p className={styles.muted}>
              Skill: {skillLabel(active.focusSkill)}
              {active.why && ` · ${active.why}`}
            </p>
            <Result state={closeState} />
            <form action={close} className={styles.saveRow}>
              <input type="hidden" name="id" value={active.id} />
              <Button type="submit" name="outcome" value="finished" variant="secondary" disabled={closing}>
                I finished this goal
              </Button>
              <Button type="submit" name="outcome" value="set_aside" variant="ghost" disabled={closing}>
                Set it aside
              </Button>
            </form>
            <p className={styles.muted}>You can have one active goal. Closing it keeps its evidence.</p>
          </section>

          <section className={styles.panel} aria-labelledby="evidence-title">
            <h2 id="evidence-title" className={styles.panelTitle}>
              Evidence
            </h2>
            {evidence.length === 0 && !adding && (
              <EmptyState icon="list" title="No evidence yet" headingLevel={3}>
                <p>Add a link to something you made or did for this goal, and say what you learned.</p>
              </EmptyState>
            )}
            {sent.length > 0 && (
              <>
                <h3 className={styles.rowTitle}>Completed, review pending</h3>
                <ol className={styles.log}>
                  {sent.map((e) => (
                    <EvidenceItem key={e.id} goal={active} item={e} timeZone={timeZone} threads={threads[e.id]} />
                  ))}
                </ol>
              </>
            )}
            {drafts.length > 0 && (
              <>
                <h3 className={styles.rowTitle}>Drafts</h3>
                <ol className={styles.log}>
                  {drafts.map((e) => (
                    <EvidenceItem key={e.id} goal={active} item={e} timeZone={timeZone} threads={threads[e.id]} />
                  ))}
                </ol>
              </>
            )}
            {adding ? (
              <EvidenceForm goal={active} onDone={() => setAdding(false)} />
            ) : evidence.length < LIMITS.perGoal ? (
              <Button onClick={() => setAdding(true)}>Add evidence</Button>
            ) : (
              <p className={styles.muted}>This goal has the most evidence it can hold ({LIMITS.perGoal}).</p>
            )}
          </section>
        </>
      )}

      <section className={styles.panel} aria-labelledby="levels-title">
        <h2 id="levels-title" className={styles.panelTitle}>
          Skills and levels
        </h2>
        <p className={styles.muted}>
          Levels are {LEVELS.join(', ')}. A level rises one step when a review of your evidence “meets” the standard,
          and never goes down. Self-declared skills on your profile are separate.
        </p>
        {levels.length > 0 && (
          <dl className={styles.previewList} data-levels>
            {levels.map((l) => (
              <div key={l.skill} data-skill={l.skill}>
                <dt>{skillLabel(l.skill)}</dt>
                <dd>
                  {LEVEL_LABEL[l.level]}
                  {l.basis.length > 0 && (
                    <span className={styles.muted}>
                      {' '}
                      · Basis: reviewed evidence ({l.basis.map((b) => `“${b.title}”, ${formatInZone(b.at, timeZone, 'date')}`).join('; ')})
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {past.length > 0 && (
        <section className={styles.panel} aria-labelledby="past-goals">
          <h2 id="past-goals" className={styles.panelTitle}>
            Past goals
          </h2>
          <ul className={styles.log}>
            {past.map(({ goal, evidence: ev }) => (
              <li key={goal.id} className={styles.logRow}>
                <p className={styles.rowTitle}>
                  {goal.title} <StatusChip tone="neutral">{goalOutcomeLabel(goal.status)}</StatusChip>
                </p>
                <p className={styles.muted}>
                  {skillLabel(goal.focusSkill)} · {ev.filter((e) => e.status === 'completed').length} completed,{' '}
                  {ev.filter((e) => e.status === 'draft').length} drafts
                  {goal.closedAt && ` · closed ${formatInZone(goal.closedAt, timeZone, 'date')}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
