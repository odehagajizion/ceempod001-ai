'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * R-26b actions: ask the Guild for an interim lead, answer a proposal, step down (members); propose a member (Guild lead).
 * The database checks everything again (roles, MFA, membership) and records each step. Messages are fixed.
 */
export type LeadState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; at: number };

const M = {
  invalid: 'That could not be saved. Check it and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'That could not be saved. Nothing was lost; try again shortly.',
  changed: 'This has changed since the page loaded. Reload the page.',
  guild: 'Only a Guild lead, signed in with their authenticator app, can do this.',
  open: 'This Pod already has an open proposal. It expires after 14 days.',
} as const;
const fail = (message: string): LeadState => ({ status: 'error', message, at: Date.now() });
const done = (message: string): LeadState => ({ status: 'done', message, at: Date.now() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' && UUID.test(v) ? v : null;
};

async function client(userId: string | undefined) {
  const key = `pods:${userId ?? ''}`;
  if (authThrottle.blocked('profilePerAccount', key)) return 'limited' as const;
  authThrottle.record('profilePerAccount', key);
  return (await createAuthClient()) ?? ('unavailable' as const);
}
type Db = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;
async function run(path: string, call: (db: Db) => PromiseLike<{ error: { code?: string } | null }>, ok: string): Promise<LeadState> {
  const viewer = await requireViewer(path);
  const db = await client(viewer.userId);
  if (db === 'limited') return fail(M.limited);
  if (db === 'unavailable') return fail(M.unavailable);
  const { error } = await call(db);
  if (error?.code === '42501') return fail(path.startsWith('/guild') ? M.guild : M.changed);
  if (error?.code === '23505') return fail(M.open);
  if (error?.code === 'P0002' || error?.code === '55000') return fail(M.changed);
  if (error?.code === '22023') return fail(M.invalid);
  if (error) return fail(M.unavailable);
  revalidatePath('/pods', 'layout');
  revalidatePath('/guild/pods');
  return done(ok);
}

export async function requestLeadAction(_: LeadState, form: FormData): Promise<LeadState> {
  const pod = id(form, 'pod');
  if (!pod) return fail(M.invalid);
  return run(`/pods/${pod}`, (db) => db.rpc('request_interim_lead', { p_pod: pod }), 'Sent. A Guild lead will ask one of the members.');
}

export async function respondProposalAction(_: LeadState, form: FormData): Promise<LeadState> {
  const proposal = id(form, 'proposal');
  const accept = form.get('answer') === 'accept';
  if (!proposal) return fail(M.invalid);
  return run('/pods', (db) => db.rpc('respond_to_lead_proposal', { p_proposal: proposal, p_accept: accept }),
    accept ? 'You are now the interim lead of this Pod.' : 'Declined. Nothing has changed.');
}

export async function stepDownAction(_: LeadState, form: FormData): Promise<LeadState> {
  const pod = id(form, 'pod');
  if (!pod) return fail(M.invalid);
  return run(`/pods/${pod}`, (db) => db.rpc('step_down_as_lead', { p_pod: pod }), 'You stepped down. You are still a member.');
}

export async function proposeLeadAction(_: LeadState, form: FormData): Promise<LeadState> {
  const viewer = await requireViewer('/guild/pods');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fpods');
  const pod = id(form, 'pod');
  const member = id(form, 'member');
  const note = form.get('note');
  if (!pod || !member) return fail('Choose a member to ask.');
  return run('/guild/pods', (db) => db.rpc('propose_interim_lead', {
    p_pod: pod, p_member: member, p_note: typeof note === 'string' && note.trim() ? note.slice(0, 500) : undefined,
  }), 'Proposal sent. Nothing changes unless the member accepts.');
}
