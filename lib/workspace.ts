// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Pod workspace (batch E2b; E2b spec v1, approved 19 Nov 2026: W-1 to W-12). Pure.
 *
 * The database is the authority (migration 20261130120000): members only ("not found" otherwise), who may edit,
 * reassign, archive or delete a task, one check-in per member per UTC week, names by each member's profile rule.
 * This module checks forms before sending and reads the functions' JSON defensively. No per-member counts (W-7).
 */

export const TASK_STATUSES = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number]['value'];
const STATUS = new Set<string>(TASK_STATUSES.map((s) => s.value));
export const statusName = (s: string) => TASK_STATUSES.find((x) => x.value === s)?.label ?? '';
export const isStatus = (s: unknown): s is TaskStatus => typeof s === 'string' && STATUS.has(s);

export const LIMITS = {
  title: 120,
  description: 1000,
  problem: 400,
  focus: 200,
  success: 400,
  howWeWork: 400,
  checkIn: 500,
} as const;
export const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'check-ins', label: 'Check-ins' },
  /** Shown only when calls are configured (lib/calls/config.ts). */
  { value: 'meetings', label: 'Meetings' },
] as const;
export type Tab = (typeof TABS)[number]['value'];
export const tabOf = (v: unknown): Tab =>
  TABS.some((t) => t.value === v) ? (v as Tab) : 'overview';

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

const textError = (v: string, max: number, oneLine = false) => {
  if (v.trim().length > max) return `Use ${max} characters or fewer.`;
  if (CONTROL.test(v) || (oneLine && /[\n\t]/.test(v)))
    return oneLine ? 'Use one line without special characters.' : 'Remove the special characters.';
  return undefined;
};

/* -------------------------------------------------------------------------------------------- forms */

export interface TaskForm {
  title: string;
  description: string;
  assignee: string;
  due: string;
}
export type TaskErrors = Partial<Record<keyof TaskForm, string>>;
/** W-3: title required (one line, 120); description 1,000; assignee a member id or empty; due a date or empty. */
export function validateTask(f: TaskForm): TaskErrors {
  const e: TaskErrors = {};
  if (!f.title.trim()) e.title = 'Give the task a title.';
  else {
    const t = textError(f.title, LIMITS.title, true);
    if (t) e.title = t;
  }
  const d = textError(f.description, LIMITS.description);
  if (d) e.description = d;
  if (f.assignee && !isUuid(f.assignee)) e.assignee = 'Choose a member of this Pod.';
  if (f.due && (!DATE.test(f.due) || Number.isNaN(Date.parse(`${f.due}T00:00:00Z`))))
    e.due = 'Use a valid date.';
  return e;
}

export interface OverviewForm {
  problem: string;
  focus: string;
  success: string;
  howWeWork: string;
}
export type OverviewErrors = Partial<Record<keyof OverviewForm, string>>;
export function validateOverview(f: OverviewForm): OverviewErrors {
  const e: OverviewErrors = {};
  for (const [k, max] of [
    ['problem', LIMITS.problem],
    ['focus', LIMITS.focus],
    ['success', LIMITS.success],
    ['howWeWork', LIMITS.howWeWork],
  ] as const) {
    const m = textError(f[k], max);
    if (m) e[k] = m;
  }
  return e;
}

export interface CheckInForm {
  moved: string;
  blocked: string;
  next: string;
}
export type CheckInErrors = Partial<Record<keyof CheckInForm | 'form', string>>;
/** W-6: at least one answer; 500 characters each. */
export function validateCheckIn(f: CheckInForm): CheckInErrors {
  const e: CheckInErrors = {};
  for (const k of ['moved', 'blocked', 'next'] as const) {
    const m = textError(f[k], LIMITS.checkIn);
    if (m) e[k] = m;
  }
  if (!f.moved.trim() && !f.blocked.trim() && !f.next.trim())
    e.form = 'Fill in at least one of Moved, Blocked or Next.';
  return e;
}

/* ----------------------------------------------------------------------------------------- reading */

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 1000) => (typeof v === 'string' ? v.slice(0, max) : '');
const date = (v: unknown) =>
  typeof v === 'string' && DATE.test(v.slice(0, 10)) ? v.slice(0, 10) : '';

export interface Task {
  taskId: string;
  title: string;
  description: string;
  status: TaskStatus;
  dueOn: string;
  assigneeId: string;
  assignee: string;
  assignedToMe: boolean;
  createdBy: string;
  canEdit: boolean;
  archived: boolean;
}
export interface CheckIn {
  checkInId: string;
  weekStart: string;
  name: string;
  isMe: boolean;
  moved: string;
  blocked: string;
  next: string;
}
export interface Workspace {
  podId: string;
  founderIsMe: boolean;
  thisWeek: string;
  overview: OverviewForm;
  members: { memberId: string; name: string; isMe: boolean }[];
  tasks: Task[];
  checkIns: CheckIn[];
}

export function parseTask(raw: unknown): Task | null {
  const t = obj(raw);
  if (!isUuid(t.task_id) || !isStatus(t.status)) return null;
  return {
    taskId: t.task_id,
    title: str(t.title, LIMITS.title),
    description: str(t.description, LIMITS.description),
    status: t.status,
    dueOn: date(t.due_on),
    assigneeId: isUuid(t.assignee_id) ? t.assignee_id : '',
    assignee: isUuid(t.assignee_id) ? str(t.assignee, 50) || 'A Ceempod member' : '',
    assignedToMe: t.assigned_to_me === true,
    createdBy: str(t.created_by, 50) || 'A former member',
    canEdit: t.can_edit === true,
    archived: t.archived === true,
  };
}

export function parseCheckIns(raw: unknown): CheckIn[] {
  return (Array.isArray(raw) ? raw : []).map(obj).flatMap((c) =>
    isUuid(c.check_in_id) && date(c.week_start)
      ? [
          {
            checkInId: c.check_in_id,
            weekStart: date(c.week_start),
            name: str(c.name, 50) || 'A Ceempod member',
            isMe: c.is_me === true,
            moved: str(c.moved, LIMITS.checkIn),
            blocked: str(c.blocked, LIMITS.checkIn),
            next: str(c.next, LIMITS.checkIn),
          },
        ]
      : [],
  );
}

export function parseWorkspace(raw: unknown): Workspace | null {
  const o = obj(raw);
  if (!isUuid(o.pod_id)) return null;
  const ov = obj(o.overview);
  return {
    podId: o.pod_id,
    founderIsMe: o.founder_is_me === true,
    thisWeek: date(o.this_week),
    overview: {
      problem: str(ov.problem, LIMITS.problem),
      focus: str(ov.focus, LIMITS.focus),
      success: str(ov.success, LIMITS.success),
      howWeWork: str(ov.how_we_work, LIMITS.howWeWork),
    },
    members: (Array.isArray(o.members) ? o.members : [])
      .map(obj)
      .flatMap((m) =>
        isUuid(m.member_id)
          ? [
              {
                memberId: m.member_id,
                name: str(m.name, 50) || 'A Ceempod member',
                isMe: m.is_me === true,
              },
            ]
          : [],
      ),
    tasks: (Array.isArray(o.tasks) ? o.tasks : []).map(parseTask).filter((t): t is Task => !!t),
    checkIns: parseCheckIns(o.check_ins),
  };
}

/** Tasks shown in one column, optionally only the viewer's (W-3: All and Mine). */
export const tasksIn = (tasks: readonly Task[], status: TaskStatus, mine: boolean) =>
  tasks.filter((t) => t.status === status && !t.archived && (!mine || t.assignedToMe));

/** "Week of 16 Nov 2026": the week's dates are stated because weeks are UTC (spec §5). */
export function weekLabel(weekStart: string): string {
  if (!DATE.test(weekStart)) return '';
  const start = new Date(`${weekStart}T00:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86400000);
  const f = (d: Date) =>
    d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return `${f(start)} to ${f(end)}`;
}
