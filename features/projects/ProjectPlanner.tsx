'use client';

import { useState, type FormEvent } from 'react';
import { createSessionDraft } from '@/components/patterns/useSessionDraft';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { StatusChip } from '@/components/ui/Display';
import { SelectField, TextField } from '@/components/ui/Field';
import { useAnnounce } from '@/components/ui/LiveRegion';
import {
  EMPTY_PLAN,
  LIMITS,
  TASK_STATUSES,
  addEvidence,
  addMilestone,
  addTask,
  boardColumns,
  milestoneProgress,
  moveTask,
  parsePlan,
  removeEvidence,
  removeMilestone,
  removeTask,
  setBasics,
  statusLabel,
  type ProjectPlan,
  type Result,
  type TaskStatus,
} from '@/lib/projects';
import { Collaboration, MilestoneList, Objectives, Section } from './ProjectParts';
import styles from './projects.module.css';

const usePlan = createSessionDraft<ProjectPlan>('ceempod:project-plan:v1', parsePlan);

function FormError({ id, error }: { id: string; error: string }) {
  if (!error) return null;
  return (
    <p id={id} className={styles.formError} role="alert">
      <AppIcon name="alert" size={16} />
      <span>{error}</span>
    </p>
  );
}

/* ---------------------------------------------------------------- step 1: name and objectives */

function SetupForm({ onCreate }: { onCreate: (r: Result) => string }) {
  const [name, setName] = useState('');
  const [objectives, setObjectives] = useState<string[]>(['']);
  const [error, setError] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    setError(onCreate(setBasics(EMPTY_PLAN, name, objectives)));
  }
  return (
    <form
      className={styles.setup}
      onSubmit={submit}
      noValidate
      aria-describedby={error ? 'setup-error' : undefined}
    >
      <TextField
        label="Project name"
        required
        maxLength={LIMITS.name[1]}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>
          Objectives <span className={styles.req}>(at least one)</span>
        </legend>
        <p className={styles.hint}>
          What should the project achieve? Up to {LIMITS.objectives}. Clear objectives make reviews
          fair.
        </p>
        {objectives.map((o, i) => (
          <div key={i} className={styles.objectiveRow}>
            <TextField
              label={`Objective ${i + 1}`}
              maxLength={LIMITS.objective[1]}
              value={o}
              onChange={(e) =>
                setObjectives(objectives.map((x, j) => (j === i ? e.target.value : x)))
              }
            />
            {objectives.length > 1 && (
              <Button
                variant="ghost"
                onClick={() => setObjectives(objectives.filter((_, j) => j !== i))}
              >
                Remove<span className="cp-visually-hidden"> objective {i + 1}</span>
              </Button>
            )}
          </div>
        ))}
        {objectives.length < LIMITS.objectives && (
          <Button variant="secondary" onClick={() => setObjectives([...objectives, ''])}>
            Add another objective
          </Button>
        )}
      </fieldset>
      <FormError id="setup-error" error={error} />
      <Button type="submit">Create plan</Button>
    </form>
  );
}

/* ---------------------------------------------------------------- the planner */

/**
 * Plan a project (UI-1C): objectives, milestones and a work board with evidence. The plan is the person's
 * own and lives in this browser tab only; nothing is sent. Comments, check-ins, reviews and repository
 * activity need other people and linked tools, so they show "not connected" states, never examples.
 */
export function ProjectPlanner() {
  const [plan, save, clear, hasDraft] = usePlan(EMPTY_PLAN);
  const announce = useAnnounce();
  const [msTitle, setMsTitle] = useState('');
  const [msDue, setMsDue] = useState('');
  const [msError, setMsError] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskMs, setTaskMs] = useState('');
  const [taskError, setTaskError] = useState('');
  const [filter, setFilter] = useState('');
  const [boardError, setBoardError] = useState('');
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evUrl, setEvUrl] = useState('');
  const [evError, setEvError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  /** Applies a model result: saves on success, returns the error text otherwise. */
  function apply(r: Result, done?: string): string {
    if (!r.ok) return r.error;
    save(r.plan);
    if (done) announce(done);
    return '';
  }

  const started = hasDraft && plan.name !== '';
  const milestoneId = taskMs || plan.milestones[0]?.id || '';
  const task = plan.tasks.find((t) => t.id === openTask) ?? null;
  const msName = (id: string) => plan.milestones.find((m) => m.id === id)?.title ?? '';

  const notice = (
    <p className={styles.notice} data-backend-notice>
      <AppIcon name="info" size={18} />
      <span>
        Projects cannot be shared with a Pod yet. This plan stays in this browser tab, is not sent
        anywhere and disappears when you close the tab.
      </span>
    </p>
  );

  if (!started) {
    return (
      <div className={styles.page}>
        <header className={styles.head}>
          <h1 className={styles.title}>Plan a project</h1>
          <p className={styles.lead}>
            Start with what the project should achieve. Then break it into milestones and tasks your
            Pod can work through on a shared board.
          </p>
          {notice}
        </header>
        <SetupForm onCreate={(r) => apply(r, 'Plan created.')} />
      </div>
    );
  }

  const columns = boardColumns(plan, filter);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <p className={styles.kicker}>Project plan</p>
        <h1 className={styles.title}>{plan.name}</h1>
        {notice}
        <Objectives objectives={plan.objectives} />
        <div>
          <Button variant="ghost" onClick={() => setConfirmReset(true)}>
            Start over
          </Button>
        </div>
      </header>

      <Section id="milestones-title" title="Milestones">
        {plan.milestones.length === 0 ? (
          <p className={styles.muted}>
            Add the first milestone: a point where something useful is finished.
          </p>
        ) : (
          <MilestoneList
            progress={milestoneProgress(plan)}
            action={(id, hasTasks) =>
              !hasTasks && (
                <Button
                  variant="ghost"
                  onClick={() => setMsError(apply(removeMilestone(plan, id), 'Milestone removed.'))}
                >
                  Remove<span className="cp-visually-hidden"> milestone {msName(id)}</span>
                </Button>
              )
            }
          />
        )}
        <form
          className={styles.inlineForm}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const err = apply(
              addMilestone(plan, msTitle, msDue),
              `Milestone ${msTitle.trim()} added.`,
            );
            setMsError(err);
            if (!err) {
              setMsTitle('');
              setMsDue('');
            }
          }}
        >
          <TextField
            label="Milestone"
            maxLength={LIMITS.milestoneTitle[1]}
            value={msTitle}
            onChange={(e) => setMsTitle(e.target.value)}
          />
          <TextField
            label="Target date"
            type="date"
            value={msDue}
            onChange={(e) => setMsDue(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            Add milestone
          </Button>
        </form>
        <FormError id="ms-error" error={msError} />
      </Section>

      <Section
        id="board-title"
        title="Work board"
        actions={
          plan.milestones.length > 0 && (
            <div className={styles.filter}>
              <SelectField label="Show" value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="">All milestones</option>
                {plan.milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </SelectField>
            </div>
          )
        }
      >
        {plan.milestones.length === 0 ? (
          <p className={styles.muted}>
            Tasks belong to a milestone. Add a milestone above to start the board.
          </p>
        ) : (
          <form
            className={styles.inlineForm}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const err = apply(addTask(plan, taskTitle, milestoneId), `Task added to To do.`);
              setTaskError(err);
              if (!err) setTaskTitle('');
            }}
          >
            <TextField
              label="New task"
              maxLength={LIMITS.taskTitle[1]}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
            />
            <SelectField
              label="Milestone"
              value={milestoneId}
              onChange={(e) => setTaskMs(e.target.value)}
            >
              {plan.milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </SelectField>
            <Button type="submit" variant="secondary">
              Add task
            </Button>
          </form>
        )}
        <FormError id="task-error" error={taskError} />
        <FormError id="board-error" error={boardError} />

        <div className={styles.board}>
          {columns.map((c) => (
            <section key={c.status} className={styles.column} aria-labelledby={`col-${c.status}`}>
              <h3 id={`col-${c.status}`} className={styles.columnTitle}>
                {c.label} <span className={styles.count}>{c.tasks.length}</span>
              </h3>
              {c.tasks.length === 0 ? (
                <p className={styles.columnEmpty}>No tasks</p>
              ) : (
                <ul className={styles.cards}>
                  {c.tasks.map((t) => (
                    <li key={t.id} className={styles.card}>
                      <p className={styles.cardTitle}>{t.title}</p>
                      <p className={styles.meta}>
                        {msName(t.milestoneId)} · {t.evidence.length}{' '}
                        {t.evidence.length === 1 ? 'piece' : 'pieces'} of evidence
                      </p>
                      <div className={styles.cardActions}>
                        <SelectField
                          label="Move to"
                          aria-label={`Move “${t.title}” to`}
                          value={t.status}
                          onChange={(e) => {
                            const to = e.target.value as TaskStatus;
                            const err = apply(
                              moveTask(plan, t.id, to),
                              `“${t.title}” moved to ${statusLabel(to)}.`,
                            );
                            setBoardError(err);
                            if (err) announce(err, 'assertive');
                          }}
                        >
                          {TASK_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </SelectField>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEvError('');
                            setOpenTask(t.id);
                          }}
                        >
                          Details<span className="cp-visually-hidden"> for “{t.title}”</span>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </Section>

      <Section id="collab-title" title="With your Pod">
        <Collaboration checkIns={null} reviews={null} repoActivity={null} />
      </Section>

      <Dialog
        open={task !== null}
        onClose={() => setOpenTask(null)}
        title={task?.title ?? 'Task'}
        variant="sheet"
        description={task ? `${statusLabel(task.status)} · ${msName(task.milestoneId)}` : undefined}
        footer={
          task && (
            <>
              <Button
                variant="danger"
                onClick={() => {
                  apply(removeTask(plan, task.id), `Task removed.`);
                  setOpenTask(null);
                }}
              >
                Remove task
              </Button>
              <Button variant="secondary" onClick={() => setOpenTask(null)}>
                Close
              </Button>
            </>
          )
        }
      >
        {task && (
          <div className={styles.sheet}>
            <h3 className={styles.panelTitle}>Evidence</h3>
            <p className={styles.hint}>
              Links to work people can open: a document, design, pull request or demo. A task needs
              evidence before it can be done.
            </p>
            {task.evidence.length === 0 ? (
              <p className={styles.muted}>No evidence yet.</p>
            ) : (
              <ul className={styles.evidence}>
                {task.evidence.map((e) => (
                  <li key={e.id}>
                    <a href={e.url} target="_blank" rel="noopener noreferrer nofollow">
                      {e.title}
                      <span className="cp-visually-hidden"> (opens in a new tab)</span>
                    </a>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        apply(removeEvidence(plan, task.id, e.id), 'Evidence removed.')
                      }
                    >
                      Remove<span className="cp-visually-hidden"> {e.title}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className={styles.evidenceForm}
              noValidate
              onSubmit={(ev) => {
                ev.preventDefault();
                const err = apply(addEvidence(plan, task.id, evTitle, evUrl), 'Evidence added.');
                setEvError(err);
                if (!err) {
                  setEvTitle('');
                  setEvUrl('');
                }
              }}
            >
              <TextField
                label="What it shows"
                maxLength={LIMITS.evidenceTitle[1]}
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
              />
              <TextField
                label="Link (https)"
                type="url"
                inputMode="url"
                placeholder="https://"
                value={evUrl}
                onChange={(e) => setEvUrl(e.target.value)}
              />
              <FormError id="ev-error" error={evError} />
              <Button type="submit" variant="secondary">
                Add evidence
              </Button>
            </form>
            <h3 className={styles.panelTitle}>Comments</h3>
            <p className={styles.muted}>
              <StatusChip tone="neutral" icon={null}>
                Not connected
              </StatusChip>{' '}
              Comments open when your Pod is connected, so your teammates can reply.
            </p>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmReset}
        title="Start over?"
        confirmLabel="Delete this plan"
        tone="danger"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          clear();
          setConfirmReset(false);
          setFilter('');
          announce('Plan deleted.');
        }}
      >
        This deletes the plan from this browser tab, including its milestones, tasks and evidence
        links. It cannot be undone.
      </ConfirmDialog>
    </div>
  );
}
