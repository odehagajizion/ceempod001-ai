'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SelectField, TextField, TextareaField } from '@/components/ui/Field';
import { keepFields } from './keep-fields';
import {
  LIMITS,
  TASK_STATUSES,
  type CheckIn,
  type OverviewForm,
  type Task,
  type Workspace,
} from '@/lib/workspace';
import {
  addTaskAction,
  saveCheckInAction,
  saveOverviewAction,
  taskStepAction,
  updateTaskAction,
  type WorkState,
} from './workspace-actions';
import styles from '../account/settings.module.css';

const IDLE: WorkState = { status: 'idle' };

export function WorkOutcome({ state }: { state: WorkState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p
      className={ok ? styles.notice : styles.formError}
      role={ok ? 'status' : 'alert'}
      data-work-result
    >
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}
const errorsOf = (s: WorkState) =>
  (s.status === 'error' ? (s.errors ?? {}) : {}) as Record<string, string | undefined>;

/* ----------------------------------------------------------------------------------------- overview */

const OVERVIEW_FIELDS: { key: keyof OverviewForm; label: string; max: number }[] = [
  { key: 'problem', label: 'The problem', max: LIMITS.problem },
  { key: 'focus', label: 'This stage’s focus', max: LIMITS.focus },
  { key: 'success', label: 'What success looks like', max: LIMITS.success },
  { key: 'howWeWork', label: 'How we work together', max: LIMITS.howWeWork },
];

/** W-2: four short fields; members read them, the Founder edits them. */
export function OverviewPanel({ ws }: { ws: Workspace }) {
  const [state, act, pending] = useActionState(saveOverviewAction, IDLE);
  // Open since `openedAt`; a save after that closes the form again.
  const [openedAt, setOpenedAt] = useState(0);
  const editing = openedAt > 0 && !(state.status === 'done' && state.at > openedAt);
  const setEditing = (on: boolean) => setOpenedAt(on ? Date.now() : 0);
  const errors = errorsOf(state);
  const empty = OVERVIEW_FIELDS.every((f) => !ws.overview[f.key]);
  if (ws.founderIsMe && editing) {
    return (
      <form
        action={act}
        onSubmit={keepFields(act)}
        className={styles.form}
        aria-label="Edit the overview"
        data-overview-form
      >
        <input type="hidden" name="pod" value={ws.podId} />
        <WorkOutcome state={state} />
        {OVERVIEW_FIELDS.map((f) => (
          <TextareaField
            key={f.key}
            label={f.label}
            name={f.key}
            rows={3}
            maxLength={f.max}
            defaultValue={ws.overview[f.key]}
            error={errors[f.key]}
          />
        ))}
        <div className={styles.saveRow}>
          <Button type="submit" disabled={pending}>
            Save overview
          </Button>
          <Button variant="secondary" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div data-overview>
      <WorkOutcome state={state} />
      {empty ? (
        <p className={styles.muted}>
          {ws.founderIsMe
            ? 'Say what the Pod is working on and how you work together.'
            : 'The Founder has not written the overview yet.'}
        </p>
      ) : (
        <dl className={styles.stack}>
          {OVERVIEW_FIELDS.filter((f) => ws.overview[f.key]).map((f) => (
            <div key={f.key}>
              <dt className={styles.rowTitle}>{f.label}</dt>
              <dd>{ws.overview[f.key]}</dd>
            </div>
          ))}
        </dl>
      )}
      {ws.founderIsMe && (
        <Button variant="secondary" onClick={() => setEditing(true)}>
          {empty ? 'Write the overview' : 'Edit the overview'}
        </Button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------- tasks */

function TaskFields({
  ws,
  task,
  errors,
}: {
  ws: Workspace;
  task?: Task;
  errors: Record<string, string | undefined>;
}) {
  return (
    <>
      <TextField
        label="Task"
        name="title"
        required
        maxLength={LIMITS.title}
        defaultValue={task?.title}
        error={errors.title}
      />
      <TextareaField
        label="Details"
        name="description"
        rows={3}
        maxLength={LIMITS.description}
        defaultValue={task?.description}
        error={errors.description}
      />
      <SelectField
        label="Assigned to"
        name="assignee"
        defaultValue={task?.assigneeId ?? ''}
        error={errors.assignee}
        hideRequirement
      >
        <option value="">Nobody yet</option>
        {ws.members.map((m) => (
          <option key={m.memberId} value={m.memberId}>
            {m.isMe ? `${m.name} (you)` : m.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Due date"
        name="due"
        type="date"
        defaultValue={task?.dueOn}
        error={errors.due}
      />
    </>
  );
}

/** W-3: any member adds a task. */
export function AddTask({ ws }: { ws: Workspace }) {
  const [state, act, pending] = useActionState(addTaskAction, IDLE);
  const [open, setOpen] = useState(false);
  const formKey = state.status === 'done' ? state.at : 0;
  if (!open)
    return (
      <div>
        <WorkOutcome state={state} />
        <Button onClick={() => setOpen(true)}>Add task</Button>
      </div>
    );
  return (
    <form
      key={formKey}
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label="Add a task"
      data-add-task
    >
      <input type="hidden" name="pod" value={ws.podId} />
      <WorkOutcome state={state} />
      <TaskFields ws={ws} errors={errorsOf(state)} />
      <div className={styles.saveRow}>
        <Button type="submit" disabled={pending}>
          Add task
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
    </form>
  );
}

/** One task: move by menu (no drag, W-3), take it, and for its creator or the Founder edit, archive or delete. */
export function TaskCard({ ws, task }: { ws: Workspace; task: Task }) {
  const [state, act, pending] = useActionState(taskStepAction, IDLE);
  const [editState, edit, saving] = useActionState(updateTaskAction, IDLE);
  const [openedAt, setOpenedAt] = useState(0);
  const editing = openedAt > 0 && !(editState.status === 'done' && editState.at > openedAt);
  const [confirming, setConfirming] = useState(false);
  const del = useRef<HTMLFormElement>(null);
  const others = TASK_STATUSES.filter((s) => s.value !== task.status);
  return (
    <li className={styles.logRow} data-task={task.status} aria-label={task.title}>
      <p className={styles.rowTitle}>{task.title}</p>
      {task.description && <p>{task.description}</p>}
      <p className={styles.muted}>
        {task.assignee
          ? `Assigned to ${task.assignedToMe ? 'you' : task.assignee}`
          : 'Not assigned'}
        {task.dueOn && ` · due ${task.dueOn}`} · added by {task.createdBy}
      </p>
      <WorkOutcome state={state} />
      {!task.archived && (
        <form action={act} className={styles.saveRow} aria-label={`Move ${task.title}`}>
          <input type="hidden" name="pod" value={ws.podId} />
          <input type="hidden" name="task" value={task.taskId} />
          <input type="hidden" name="do" value="move" />
          <SelectField
            label="Move to"
            name="status"
            defaultValue={others[0]?.value}
            hideRequirement
          >
            {others.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary" disabled={pending}>
            Move
          </Button>
        </form>
      )}
      {!task.archived && !task.assignedToMe && (
        <form action={act}>
          <input type="hidden" name="pod" value={ws.podId} />
          <input type="hidden" name="task" value={task.taskId} />
          <input type="hidden" name="do" value="take" />
          <Button type="submit" variant="ghost" disabled={pending}>
            Assign to me
          </Button>
        </form>
      )}
      {task.canEdit && !task.archived && (
        <div className={styles.saveRow}>
          <Button
            variant="ghost"
            onClick={() => setOpenedAt(editing ? 0 : Date.now())}
            aria-expanded={editing}
          >
            Edit
          </Button>
          <form action={act}>
            <input type="hidden" name="pod" value={ws.podId} />
            <input type="hidden" name="task" value={task.taskId} />
            <input type="hidden" name="do" value="archive" />
            <Button type="submit" variant="ghost" disabled={pending}>
              Archive
            </Button>
          </form>
          {task.status === 'todo' && (
            <form action={act} ref={del}>
              <input type="hidden" name="pod" value={ws.podId} />
              <input type="hidden" name="task" value={task.taskId} />
              <input type="hidden" name="do" value="delete" />
              <Button variant="ghost" onClick={() => setConfirming(true)} disabled={pending}>
                Delete
              </Button>
              <ConfirmDialog
                open={confirming}
                title="Delete this task?"
                confirmLabel="Delete task"
                tone="danger"
                busy={pending}
                onCancel={() => setConfirming(false)}
                onConfirm={() => {
                  setConfirming(false);
                  del.current?.requestSubmit();
                }}
              >
                <p>
                  The task is removed for everyone in the Pod. This cannot be undone. Your access
                  log records that a task was deleted, not its title.
                </p>
              </ConfirmDialog>
            </form>
          )}
        </div>
      )}
      {editing && (
        <form
          action={edit}
          onSubmit={keepFields(edit)}
          className={styles.form}
          aria-label={`Edit ${task.title}`}
        >
          <input type="hidden" name="pod" value={ws.podId} />
          <input type="hidden" name="task" value={task.taskId} />
          <WorkOutcome state={editState} />
          <TaskFields ws={ws} task={task} errors={errorsOf(editState)} />
          <Button type="submit" disabled={saving}>
            Save task
          </Button>
        </form>
      )}
    </li>
  );
}

/* ---------------------------------------------------------------------------------------- check-ins */

/** W-6: this week's check-in; one per member per week, editable while the week lasts. */
export function CheckInFormPanel({ ws, mine }: { ws: Workspace; mine?: CheckIn }) {
  const [state, act, pending] = useActionState(saveCheckInAction, IDLE);
  const errors = errorsOf(state);
  return (
    <form
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label="Your check-in this week"
      data-check-in-form
    >
      <input type="hidden" name="pod" value={ws.podId} />
      <WorkOutcome state={state} />
      <TextareaField
        label="Moved"
        name="moved"
        rows={2}
        maxLength={LIMITS.checkIn}
        hint="What moved forward."
        defaultValue={mine?.moved}
        error={errors.moved}
      />
      <TextareaField
        label="Blocked"
        name="blocked"
        rows={2}
        maxLength={LIMITS.checkIn}
        hint="What is in your way, if anything."
        defaultValue={mine?.blocked}
        error={errors.blocked}
      />
      <TextareaField
        label="Next"
        name="next"
        rows={2}
        maxLength={LIMITS.checkIn}
        hint="What you will do next."
        defaultValue={mine?.next}
        error={errors.next}
      />
      <p className={styles.muted}>
        Your check-in is visible to Pod members only. You can change it until the week ends.
      </p>
      <Button type="submit" disabled={pending}>
        {mine ? 'Update check-in' : 'Post check-in'}
      </Button>
    </form>
  );
}
