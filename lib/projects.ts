import type { Viewer } from './viewer';
// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import type { Loaded } from './pods.ts';

/**
 * Projects (UI-1C): a Pod's shared project, its plan (objectives, milestones, work board, evidence) and
 * collaboration records (check-ins, reviews, repository activity). Pure apart from the async loader.
 *
 * There is no data source yet (accounts: C1; database: B1, blocked). getProject never returns a project,
 * and collaboration records (comments, check-ins, reviews, repository activity) are never invented: they
 * exist only when other people are connected. The planner works on a local plan the person writes
 * themselves, kept in their browser tab.
 */

export const TASK_STATUSES = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number]['value'];
const STATUS_SET = new Set<string>(TASK_STATUSES.map((s) => s.value));
export const statusLabel = (s: TaskStatus) => TASK_STATUSES.find((x) => x.value === s)?.label ?? s;

export interface Evidence {
  id: string;
  title: string;
  url: string;
}
export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  milestoneId: string;
  evidence: Evidence[];
}
export interface Milestone {
  id: string;
  title: string;
  /** Target date, YYYY-MM-DD, optional. */
  due?: string;
}
export interface ProjectPlan {
  name: string;
  objectives: string[];
  milestones: Milestone[];
  tasks: Task[];
}

/** Collaboration records. They come only from a real data source, never from the planner. */
export interface CheckIn {
  id: string;
  at: string;
  author: string;
  summary: string;
}
export interface Review {
  id: string;
  at: string;
  reviewer: string;
  taskTitle: string;
  outcome: 'accepted' | 'changes-requested';
}
export interface RepoEvent {
  id: string;
  at: string;
  summary: string;
}
export interface Project extends ProjectPlan {
  id: string;
  podId: string;
  checkIns: CheckIn[];
  reviews: Review[];
  repoActivity: RepoEvent[];
}

const POD_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** A Pod's project. Members only once data exists; never returns invented data. */
export async function getProject(viewer: Viewer, podId: string): Promise<Loaded<Project>> {
  if (!POD_ID.test(podId)) return { kind: 'not-found' };
  if (!viewer.signedIn) return { kind: 'signed-out' };
  return { kind: 'not-connected' };
}

/* ------------------------------------------------------------------ limits */

export const LIMITS = {
  name: [3, 80],
  objective: [5, 160],
  objectives: 5,
  milestoneTitle: [3, 80],
  milestones: 8,
  taskTitle: [3, 120],
  tasks: 60,
  evidenceTitle: [3, 80],
  evidenceUrl: 500,
  evidencePerTask: 10,
} as const;

export const EMPTY_PLAN: ProjectPlan = { name: '', objectives: [], milestones: [], tasks: [] };

export type Result = { ok: true; plan: ProjectPlan } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });
const ok = (plan: ProjectPlan): Result => ({ ok: true, plan });

const within = (s: string, [min, max]: readonly [number, number]) =>
  s.length >= min && s.length <= max;

/** Next id with a prefix, unique within the plan (t1, t2, …). Deterministic, so it can be tested. */
export function nextId(plan: ProjectPlan, prefix: 'm' | 't' | 'e'): string {
  const used = new Set<string>([
    ...plan.milestones.map((m) => m.id),
    ...plan.tasks.map((t) => t.id),
    ...plan.tasks.flatMap((t) => t.evidence.map((e) => e.id)),
  ]);
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/* ------------------------------------------------------------------ plan edits */

export function setBasics(plan: ProjectPlan, name: string, objectives: string[]): Result {
  const n = name.trim();
  if (!within(n, LIMITS.name))
    return fail(`Give the project a name of ${LIMITS.name[0]} to ${LIMITS.name[1]} characters.`);
  const objs = objectives.map((o) => o.trim()).filter(Boolean);
  if (objs.length === 0)
    return fail('Add at least one objective: what the project should achieve.');
  if (objs.length > LIMITS.objectives) return fail(`Use up to ${LIMITS.objectives} objectives.`);
  if (objs.some((o) => !within(o, LIMITS.objective)))
    return fail(
      `Each objective needs ${LIMITS.objective[0]} to ${LIMITS.objective[1]} characters.`,
    );
  return ok({ ...plan, name: n, objectives: objs });
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isValidDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function addMilestone(plan: ProjectPlan, title: string, due = ''): Result {
  const t = title.trim();
  if (!within(t, LIMITS.milestoneTitle))
    return fail(
      `Name the milestone in ${LIMITS.milestoneTitle[0]} to ${LIMITS.milestoneTitle[1]} characters.`,
    );
  if (plan.milestones.length >= LIMITS.milestones)
    return fail(`A project can have up to ${LIMITS.milestones} milestones.`);
  if (plan.milestones.some((m) => m.title.toLowerCase() === t.toLowerCase()))
    return fail('There is already a milestone with that name.');
  if (due !== '' && !isValidDate(due)) return fail('Enter the target date as a real date.');
  const m: Milestone = { id: nextId(plan, 'm'), title: t, ...(due ? { due } : {}) };
  return ok({ ...plan, milestones: [...plan.milestones, m] });
}

export function removeMilestone(plan: ProjectPlan, id: string): Result {
  if (plan.tasks.some((t) => t.milestoneId === id))
    return fail('Move or remove this milestone’s tasks first.');
  return ok({ ...plan, milestones: plan.milestones.filter((m) => m.id !== id) });
}

export function addTask(plan: ProjectPlan, title: string, milestoneId: string): Result {
  const t = title.trim();
  if (!within(t, LIMITS.taskTitle))
    return fail(
      `Describe the task in ${LIMITS.taskTitle[0]} to ${LIMITS.taskTitle[1]} characters.`,
    );
  if (!plan.milestones.some((m) => m.id === milestoneId))
    return fail('Choose the milestone this task belongs to.');
  if (plan.tasks.length >= LIMITS.tasks)
    return fail(`The board can hold up to ${LIMITS.tasks} tasks.`);
  const task: Task = { id: nextId(plan, 't'), title: t, status: 'todo', milestoneId, evidence: [] };
  return ok({ ...plan, tasks: [...plan.tasks, task] });
}

export function removeTask(plan: ProjectPlan, id: string): Result {
  return ok({ ...plan, tasks: plan.tasks.filter((t) => t.id !== id) });
}

/** Moves a task. Done needs evidence: a task is finished when there is something to show for it. */
export function moveTask(plan: ProjectPlan, id: string, to: TaskStatus): Result {
  const task = plan.tasks.find((t) => t.id === id);
  if (!task) return fail('That task no longer exists.');
  if (!STATUS_SET.has(to)) return fail('Unknown column.');
  if (to === 'done' && task.evidence.length === 0)
    return fail('Add evidence before marking this task done.');
  return ok({ ...plan, tasks: plan.tasks.map((t) => (t.id === id ? { ...t, status: to } : t)) });
}

/** Evidence must be a public https link: work people can open, not a file path or script. */
export function validEvidenceUrl(raw: string): boolean {
  const s = raw.trim();
  if (s.length === 0 || s.length > LIMITS.evidenceUrl || /\s/.test(s)) return false;
  try {
    const u = new URL(s);
    return (
      u.protocol === 'https:' && u.hostname.includes('.') && u.username === '' && u.password === ''
    );
  } catch {
    return false;
  }
}

export function addEvidence(plan: ProjectPlan, taskId: string, title: string, url: string): Result {
  const task = plan.tasks.find((t) => t.id === taskId);
  if (!task) return fail('That task no longer exists.');
  const t = title.trim();
  if (!within(t, LIMITS.evidenceTitle))
    return fail(
      `Describe the evidence in ${LIMITS.evidenceTitle[0]} to ${LIMITS.evidenceTitle[1]} characters.`,
    );
  if (!validEvidenceUrl(url))
    return fail('Use a full https:// link, for example https://github.com/your-pod/project.');
  if (task.evidence.length >= LIMITS.evidencePerTask)
    return fail(`A task can have up to ${LIMITS.evidencePerTask} pieces of evidence.`);
  const e: Evidence = { id: nextId(plan, 'e'), title: t, url: url.trim() };
  return ok({
    ...plan,
    tasks: plan.tasks.map((x) => (x.id === taskId ? { ...x, evidence: [...x.evidence, e] } : x)),
  });
}

/** Removing evidence from a done task moves it back to review: done always has evidence. */
export function removeEvidence(plan: ProjectPlan, taskId: string, evidenceId: string): Result {
  return ok({
    ...plan,
    tasks: plan.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const evidence = t.evidence.filter((e) => e.id !== evidenceId);
      return {
        ...t,
        evidence,
        status: t.status === 'done' && evidence.length === 0 ? 'review' : t.status,
      };
    }),
  });
}

/* ------------------------------------------------------------------ views */

export function boardColumns(plan: ProjectPlan, milestoneId = '') {
  const tasks = milestoneId ? plan.tasks.filter((t) => t.milestoneId === milestoneId) : plan.tasks;
  return TASK_STATUSES.map((s) => ({
    status: s.value,
    label: s.label,
    tasks: tasks.filter((t) => t.status === s.value),
  }));
}

/** Progress per milestone, from real tasks only. A milestone with no tasks is 0 of 0. */
export function milestoneProgress(plan: ProjectPlan) {
  return plan.milestones.map((m) => {
    const tasks = plan.tasks.filter((t) => t.milestoneId === m.id);
    const done = tasks.filter((t) => t.status === 'done').length;
    return {
      ...m,
      done,
      total: tasks.length,
      percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    };
  });
}

/* ------------------------------------------------------------------ untrusted drafts */

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const ID = /^[mte][0-9]{1,4}$/;

/** Parses a stored plan. Storage is untrusted: shapes are checked, limits applied, broken links dropped. */
export function parsePlan(raw: unknown): ProjectPlan | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 200_000) return null;
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const objectives = Array.isArray(o.objectives)
    ? o.objectives
        .map((x) => str(x, LIMITS.objective[1]))
        .filter(Boolean)
        .slice(0, LIMITS.objectives)
    : [];
  const milestones: Milestone[] = (Array.isArray(o.milestones) ? o.milestones : [])
    .filter(
      (m): m is Record<string, unknown> =>
        !!m &&
        typeof m === 'object' &&
        typeof (m as { id?: unknown }).id === 'string' &&
        ID.test((m as { id: string }).id),
    )
    .slice(0, LIMITS.milestones)
    .map((m) => {
      const due = str(m.due, 10);
      return {
        id: m.id as string,
        title: str(m.title, LIMITS.milestoneTitle[1]),
        ...(isValidDate(due) ? { due } : {}),
      };
    })
    .filter((m) => m.title !== '');
  const mids = new Set(milestones.map((m) => m.id));
  const tasks: Task[] = (Array.isArray(o.tasks) ? o.tasks : [])
    .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
    .slice(0, LIMITS.tasks)
    .map((t) => {
      const evidence = (Array.isArray(t.evidence) ? t.evidence : [])
        .filter((e): e is Record<string, unknown> => !!e && typeof e === 'object')
        .map((e) => ({
          id: str(e.id, 8),
          title: str(e.title, LIMITS.evidenceTitle[1]),
          url: str(e.url, LIMITS.evidenceUrl),
        }))
        .filter((e) => ID.test(e.id) && e.title !== '' && validEvidenceUrl(e.url))
        .slice(0, LIMITS.evidencePerTask);
      const status =
        typeof t.status === 'string' && STATUS_SET.has(t.status)
          ? (t.status as TaskStatus)
          : 'todo';
      return {
        id: str(t.id, 8),
        title: str(t.title, LIMITS.taskTitle[1]),
        milestoneId: str(t.milestoneId, 8),
        evidence,
        status: status === 'done' && evidence.length === 0 ? 'review' : status,
      };
    })
    .filter((t) => ID.test(t.id) && t.title !== '' && mids.has(t.milestoneId));
  return { name: str(o.name, LIMITS.name[1]), objectives, milestones, tasks };
}
