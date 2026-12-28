'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { isUuid, readPlan, type PlanErrors } from '@/lib/calls';
import { callsOn } from '@/lib/calls-data';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';
import { validateTask } from '@/lib/workspace';

/**
 * Planning Pod meetings, answering invitations, and follow-up tasks. The database takes the member from auth.uid() and
 * decides who may do what; nothing about roles comes from the client. Messages are fixed.
 */
export type MeetingState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; errors?: PlanErrors & { assignee?: string; due?: string }; at: number };

const M = {
  invalid: 'That could not be saved. Check it and try again.',
  limited: 'Too many changes in a short time. Wait a minute, then try again.',
  unavailable: 'That could not be saved. Nothing was lost; try again shortly.',
  forbidden: 'Only the person who set up this meeting, or the Founder, can do that.',
  state: 'This has changed since the page loaded. Reload the page.',
  full: 'A Pod can have at most 10 planned meetings, and 300 tasks.',
  left: 'Someone you chose has left the Pod. Reload the page and choose again.',
} as const;
const fail = (message: string, errors?: (MeetingState & { status: 'error' })['errors']): MeetingState => ({ status: 'error', message, errors, at: Date.now() });
const text = (form: FormData, k: string, max: number) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};

async function save(pod: string, userId: string | undefined, fn: string, args: Record<string, unknown>, ok: string): Promise<MeetingState> {
  const key = `podwork:${userId ?? ''}`;
  if (authThrottle.blocked('podWorkPerAccount', key)) return fail(M.limited);
  authThrottle.record('podWorkPerAccount', key);
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc(fn, args);
  if (error) {
    if (error.code === 'P0002') notFound();
    if (error.code === '42501') return fail(M.forbidden);
    if (error.code === '54000') return fail(M.full);
    if (error.code === '55000') return fail(M.state);
    if (error.code === '22023') return fail(error.message.includes('current members') ? M.left : M.invalid);
    return fail(error.code === '23514' ? M.invalid : M.unavailable);
  }
  revalidatePath(`/pods/${pod}`);
  return { status: 'done', message: ok, at: Date.now() };
}

export async function planMeetingAction(_: MeetingState, form: FormData): Promise<MeetingState> {
  const pod = form.get('pod');
  if (!isUuid(pod) || !callsOn()) return fail(M.invalid);
  const viewer = await requireViewer(`/pods/${pod}?tab=meetings`);
  const f = {
    title: text(form, 'title', 300),
    description: text(form, 'description', 2000),
    date: text(form, 'date', 20),
    time: text(form, 'time', 10),
    minutes: Number(form.get('minutes')),
    media: text(form, 'media', 10),
  };
  const { errors, at } = readPlan(f, viewer.timeZone);
  if (!at || Object.keys(errors).length) return fail(M.invalid, errors);
  const invite = form.getAll('invite').filter(isUuid).slice(0, 20);
  return save(pod, viewer.userId, 'schedule_pod_meeting', {
    p_pod: pod, p_title: f.title, p_description: f.description || null, p_at: at.toISOString(), p_minutes: f.minutes, p_media: f.media, p_invite: invite,
  }, 'Meeting planned. Everyone you invited sees it here, and Ceempod tells them when it is about to start.');
}

/** Cancel a planned meeting, or say whether you are coming: one form with a `do` field. */
export async function meetingStepAction(_: MeetingState, form: FormData): Promise<MeetingState> {
  const pod = form.get('pod');
  const meeting = form.get('meeting');
  const step = form.get('do');
  if (!isUuid(pod) || !isUuid(meeting) || !callsOn()) return fail(M.invalid);
  const viewer = await requireViewer(`/pods/${pod}?tab=meetings`);
  if (step === 'cancel') return save(pod, viewer.userId, 'end_meeting', { p_meeting: meeting }, 'Meeting cancelled.');
  if (step === 'accept' || step === 'decline')
    return save(pod, viewer.userId, 'respond_to_meeting', { p_meeting: meeting, p_accept: step === 'accept' }, 'Your answer is saved.');
  return fail(M.invalid);
}

/** A follow-up is an ordinary Pod task that remembers its meeting. */
export async function addFollowUpAction(_: MeetingState, form: FormData): Promise<MeetingState> {
  const pod = form.get('pod');
  const meeting = form.get('meeting');
  if (!isUuid(pod) || !isUuid(meeting) || !callsOn()) return fail(M.invalid);
  const viewer = await requireViewer(`/pods/${pod}?tab=meetings`);
  const f = { title: text(form, 'title', 500), description: '', assignee: text(form, 'assignee', 64), due: text(form, 'due', 20) };
  const errors = validateTask(f);
  if (Object.keys(errors).length) return fail(M.invalid, errors);
  return save(pod, viewer.userId, 'add_meeting_task', { p_meeting: meeting, p_title: f.title, p_assignee: f.assignee || null, p_due: f.due || null },
    'Task added. It is on the Tasks tab too.');
}
