'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { LIMITS, interestsOk, validatePod, type PodErrors, type PodForm } from '@/lib/pod';
import { tidyRooms } from '@/lib/calls/rooms';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Pod actions (E2a spec v1 §3). The database functions take the member from auth.uid(), enforce seats, limits,
 * Founder-only decisions and no removal (R-23), and audit every step. Nothing about roles or state comes from the
 * client. Messages are fixed.
 */
export type PodState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; errors?: PodErrors; at: number };

const M = {
  invalid: 'That could not be saved. Check it and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'That could not be saved. Nothing was lost; try again shortly.',
  limit: 'Pilot limits: at most 2 Pods and 3 pending requests each.',
  full: 'This Pod has no open seats.',
  state: 'This has changed since the page loaded. Reload the page.',
  already: 'You already asked to join this Pod.',
  founder: 'As Founder, you cannot leave while the Pod has members. You can close it when you are the only one.',
} as const;
const at = () => Date.now();
const fail = (message: string, errors?: PodErrors): PodState => ({ status: 'error', message, errors, at: at() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' && UUID.test(v) ? v : null;
};
const text = (form: FormData, k: string, max = 1000) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};

/** The member's database client, or the fixed message to show instead (rate-limited, or no data source). */
async function client(userId: string | undefined): Promise<NonNullable<Awaited<ReturnType<typeof createAuthClient>>> | PodState> {
  const key = `pods:${userId ?? ''}`;
  if (authThrottle.blocked('profilePerAccount', key)) return fail(M.limited);
  authThrottle.record('profilePerAccount', key);
  return (await createAuthClient()) ?? fail(M.unavailable);
}
const isState = (x: unknown): x is PodState => !!x && typeof x === 'object' && 'status' in x;

function failure(error: { code?: string; message?: string }): PodState {
  if (error.code === 'P0002') redirect('/pods');
  if (error.code === '54000') return fail(M.limit);
  if (error.code === '23505') return fail(M.already);
  if (error.code === '55000') {
    if (error.message?.includes('seats')) return fail(M.full);
    if (error.message?.includes('Founder') || error.message?.includes('cannot be closed')) return fail(M.founder);
    return fail(M.state);
  }
  if (error.code === '42501') return fail(M.state);
  if (error.code === '22023' || error.code === '23514' || error.code === '23502') return fail(M.invalid);
  return fail(M.unavailable);
}
const done = (message: string, ...paths: string[]): PodState => {
  for (const p of paths) revalidatePath(p);
  return { status: 'done', message, at: at() };
};

export async function createPodAction(_: PodState, form: FormData): Promise<PodState> {
  const viewer = await requireViewer('/pods/new');
  const f: PodForm = {
    name: text(form, 'name', 200),
    purpose: text(form, 'purpose', 1000),
    focusSkills: form.getAll('focusSkills').filter((s): s is string => typeof s === 'string').slice(0, 10),
    seats: Number(form.get('seats')),
    weeklyTime: text(form, 'weeklyTime', 10),
    rhythm: text(form, 'rhythm', 10),
    label: text(form, 'label', 10),
  };
  const errors = validatePod(f);
  if (Object.keys(errors).length) return fail(M.invalid, errors);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { data, error } = await supabase.rpc('create_pod' as never, {
    p_name: f.name.trim(),
    p_purpose: f.purpose.trim(),
    p_focus_skills: f.focusSkills,
    p_seats: f.seats,
    p_weekly_time: f.weeklyTime,
    p_rhythm: f.rhythm,
    p_label: f.label,
  } as never);
  if (error?.code === '55000') redirect('/onboarding');
  if (error || typeof data !== 'string') return failure(error ?? {});
  revalidatePath('/pods');
  revalidatePath('/discover');
  redirect(`/pods/${data}`);
}

export async function requestJoinAction(_: PodState, form: FormData): Promise<PodState> {
  const viewer = await requireViewer('/discover');
  const pod = id(form, 'pod');
  const label = text(form, 'label', 10);
  const note = text(form, 'note', LIMITS.note * 2).trim();
  if (!pod || (label !== 'learner' && label !== 'builder') || note.length > LIMITS.note) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc('request_to_join' as never, { p_pod: pod, p_note: note || null, p_label: label } as never);
  if (error?.code === '55000' && error.message?.includes('already')) return fail('You are already in this Pod.');
  return error ? failure(error) : done('Request sent. The Founder decides who joins.', '/discover', '/pods');
}

export async function withdrawRequestAction(_: PodState, form: FormData): Promise<PodState> {
  const viewer = await requireViewer('/pods');
  const request = id(form, 'request');
  if (!request) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc('withdraw_request' as never, { p_request: request } as never);
  return error ? failure(error) : done('Request withdrawn.', '/pods', '/discover');
}

export async function decideRequestAction(_: PodState, form: FormData): Promise<PodState> {
  const viewer = await requireViewer('/pods');
  const request = id(form, 'request');
  const pod = id(form, 'pod');
  const accept = form.get('decision') === 'accept';
  if (!request || !pod) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc('decide_request' as never, { p_request: request, p_accept: accept, p_reason: null } as never);
  return error ? failure(error) : done(accept ? 'Accepted. They are now a member.' : 'Declined.', `/pods/${pod}`, '/pods');
}

export async function leavePodAction(_: PodState, form: FormData): Promise<PodState> {
  const viewer = await requireViewer('/pods');
  const pod = id(form, 'pod');
  if (!pod) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const kind = form.get('kind') === 'close' ? 'close_pod' : 'leave_pod';
  const { error } = await supabase.rpc(kind as never, { p_pod: pod } as never);
  if (error) return failure(error);
  await tidyRooms(supabase); // out of the Pod's meeting at the provider too
  revalidatePath('/pods');
  revalidatePath('/discover');
  redirect('/pods');
}

/**
 * E3a (PE-4, PE-6): the Founder's "Open to suggested members" setting and the Pod's interests, saved together from one
 * form. The database checks the Founder, the list and the limit again, and audits only what changed.
 */
export async function savePodSuggestionSettingsAction(_: PodState, form: FormData): Promise<PodState> {
  const viewer = await requireViewer('/pods');
  const pod = id(form, 'pod');
  const open = form.get('openToSuggestions') === 'on';
  const interests = form.getAll('interests').filter((s): s is string => typeof s === 'string').slice(0, 10);
  if (!pod) return fail(M.invalid);
  if (!interestsOk(interests)) return fail(`Choose up to ${LIMITS.interests} interests from the list.`);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const first = await supabase.rpc('set_pod_suggestions' as never, { p_pod: pod, p_open: open } as never);
  if (first.error) {
    if (first.error.code === '55000' && first.error.message?.includes('onboarding')) redirect('/onboarding');
    return failure(first.error);
  }
  const second = await supabase.rpc('set_pod_interests' as never, { p_pod: pod, p_interests: interests } as never);
  if (second.error) return failure(second.error);
  return done('Saved.', `/pods/${pod}`, '/pods', '/discover');
}
