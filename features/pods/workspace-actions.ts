'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';
import {
  isStatus,
  isUuid,
  validateCheckIn,
  validateOverview,
  validateTask,
  type CheckInErrors,
  type OverviewErrors,
  type TaskErrors,
} from '@/lib/workspace';

/**
 * Pod workspace actions (E2b spec v1 §3). The database takes the member from auth.uid(), answers "not found" to
 * non-members, and decides who may edit, reassign, archive or delete (W-4). Nothing about roles comes from the
 * client. Messages are fixed.
 */
export type WorkState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; errors?: FieldErrors; at: number };
type FieldErrors = TaskErrors | OverviewErrors | CheckInErrors;

const M = {
  invalid: 'That could not be saved. Check it and try again.',
  limited: 'Too many changes in a short time. Wait a minute, then try again.',
  unavailable: 'That could not be saved. Nothing was lost; try again shortly.',
  forbidden: 'Only the person who added this task, or the Founder, can do that.',
  founder: 'Only the Founder edits the overview.',
  state: 'This has changed since the page loaded. Reload the page.',
  full: 'This Pod has 300 tasks. Archive some before adding more.',
} as const;
const at = () => Date.now();
const fail = (message: string, errors?: FieldErrors): WorkState => ({
  status: 'error',
  message,
  errors,
  at: at(),
});
const text = (form: FormData, k: string, max: number) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};
const idOf = (form: FormData, k: string) => {
  const v = form.get(k);
  return isUuid(v) ? v : null;
};
const isState = (x: unknown): x is WorkState => !!x && typeof x === 'object' && 'status' in x;

async function client(userId: string | undefined) {
  const key = `podwork:${userId ?? ''}`;
  if (authThrottle.blocked('podWorkPerAccount', key)) return fail(M.limited);
  authThrottle.record('podWorkPerAccount', key);
  return (await createAuthClient()) ?? fail(M.unavailable);
}

function failure(
  error: { code?: string; message?: string },
  forbidden: string = M.forbidden,
): WorkState {
  if (error.code === 'P0002') notFound();
  if (error.code === '42501') return fail(forbidden);
  if (error.code === '54000') return fail(M.full);
  if (error.code === '55000') return fail(M.state);
  if (error.code === '22023' || error.code === '23514' || error.code === '23502')
    return fail(M.invalid);
  return fail(M.unavailable);
}
function done(pod: string, message: string): WorkState {
  revalidatePath(`/pods/${pod}`);
  return { status: 'done', message, at: at() };
}

async function rpc(
  fn: string,
  args: Record<string, unknown>,
  pod: string,
  ok: string,
  forbidden?: string,
): Promise<WorkState> {
  const viewer = await requireViewer(`/pods/${pod}`);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc(fn as never, args as never);
  return error ? failure(error, forbidden) : done(pod, ok);
}

export async function saveOverviewAction(_: WorkState, form: FormData): Promise<WorkState> {
  const pod = idOf(form, 'pod');
  if (!pod) return fail(M.invalid);
  const f = {
    problem: text(form, 'problem', 2000),
    focus: text(form, 'focus', 2000),
    success: text(form, 'success', 2000),
    howWeWork: text(form, 'howWeWork', 2000),
  };
  const errors = validateOverview(f);
  if (Object.keys(errors).length) return fail(M.invalid, errors);
  return rpc(
    'save_overview',
    {
      p_pod: pod,
      p_problem: f.problem,
      p_focus: f.focus,
      p_success: f.success,
      p_how_we_work: f.howWeWork,
    },
    pod,
    'Overview saved.',
    M.founder,
  );
}

export async function addTaskAction(_: WorkState, form: FormData): Promise<WorkState> {
  const pod = idOf(form, 'pod');
  if (!pod) return fail(M.invalid);
  const f = {
    title: text(form, 'title', 500),
    description: text(form, 'description', 3000),
    assignee: text(form, 'assignee', 64),
    due: text(form, 'due', 20),
  };
  const errors = validateTask(f);
  if (Object.keys(errors).length) return fail(M.invalid, errors);
  return rpc(
    'add_task',
    {
      p_pod: pod,
      p_title: f.title,
      p_description: f.description || null,
      p_assignee: f.assignee || null,
      p_due: f.due || null,
    },
    pod,
    'Task added.',
  );
}

export async function updateTaskAction(_: WorkState, form: FormData): Promise<WorkState> {
  const pod = idOf(form, 'pod');
  const task = idOf(form, 'task');
  if (!pod || !task) return fail(M.invalid);
  const f = {
    title: text(form, 'title', 500),
    description: text(form, 'description', 3000),
    assignee: text(form, 'assignee', 64),
    due: text(form, 'due', 20),
  };
  const errors = validateTask(f);
  if (Object.keys(errors).length) return fail(M.invalid, errors);
  return rpc(
    'update_task',
    {
      p_task: task,
      p_title: f.title,
      p_description: f.description || null,
      p_assignee: f.assignee || null,
      p_due: f.due || null,
    },
    pod,
    'Task saved.',
  );
}

/** Move (any member), take, archive or delete: one form with a `do` field. */
export async function taskStepAction(_: WorkState, form: FormData): Promise<WorkState> {
  const pod = idOf(form, 'pod');
  const task = idOf(form, 'task');
  const step = form.get('do');
  if (!pod || !task) return fail(M.invalid);
  if (step === 'move') {
    const status = form.get('status');
    if (!isStatus(status)) return fail(M.invalid);
    return rpc('move_task', { p_task: task, p_status: status }, pod, 'Task moved.');
  }
  if (step === 'take') return rpc('assign_task_to_me', { p_task: task }, pod, 'The task is yours.');
  if (step === 'archive') return rpc('archive_task', { p_task: task }, pod, 'Task archived.');
  if (step === 'delete') return rpc('delete_task', { p_task: task }, pod, 'Task deleted.');
  return fail(M.invalid);
}

export async function saveCheckInAction(_: WorkState, form: FormData): Promise<WorkState> {
  const pod = idOf(form, 'pod');
  if (!pod) return fail(M.invalid);
  const f = {
    moved: text(form, 'moved', 2000),
    blocked: text(form, 'blocked', 2000),
    next: text(form, 'next', 2000),
  };
  const errors = validateCheckIn(f);
  if (Object.keys(errors).length) return fail(errors.form ?? M.invalid, errors);
  return rpc(
    'save_check_in',
    { p_pod: pod, p_moved: f.moved, p_blocked: f.blocked, p_next: f.next },
    pod,
    'Check-in saved. Pod members can see it.',
  );
}
