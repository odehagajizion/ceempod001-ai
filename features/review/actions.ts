'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { CRITERIA, textError, validateReview, type ReviewErrors } from '@/lib/review';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Review actions (D2 spec v1 §2). The database functions decide who may do what (Guild lead at aal2 assigns;
 * the assigned reviewer reviews; the member replies and revises), run the conflict check and repeat warning, and
 * refuse incomplete reviews. Nothing about roles, assignment or state is trusted from the client.
 */
export type ReviewState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'warning'; message: string; at: number }
  | { status: 'error'; message: string; errors?: ReviewErrors & { text?: string }; at: number };

const M = {
  invalid: 'That could not be saved. Check it and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'That could not be saved. Nothing was lost; try again shortly.',
  forbidden: 'You cannot do that here.',
  state: 'This review has moved on. Reload the page.',
  conflict: 'That reviewer has a conflict with this member and cannot be assigned.',
  repeat: 'This reviewer reviewed this member in 2 of their last 3 reviews. Assign anyway only if no one else can.',
  wait: 'Wait for the member’s reply before sending a decision.',
} as const;
const at = () => Date.now();
const fail = (message: string, errors?: ReviewErrors & { text?: string }): ReviewState => ({ status: 'error', message, errors, at: at() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' && UUID.test(v) ? v : null;
};
const text = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, 4000) : '';
};

async function client(userId: string | undefined) {
  const key = `review:${userId ?? ''}`;
  if (authThrottle.blocked('profilePerAccount', key)) return null;
  authThrottle.record('profilePerAccount', key);
  return createAuthClient();
}

function failure(error: { code?: string; message?: string }): ReviewState {
  if (error.code === 'CEC01') return fail(M.conflict);
  if (error.code === 'CEW01') return { status: 'warning', message: M.repeat, at: at() };
  if (error.code === '42501') return fail(M.forbidden);
  if (error.code === '55000') return fail(error.message?.includes('reply') ? M.wait : M.state);
  if (error.code === '22023' || error.code === '23514' || error.code === '23502') return fail(M.invalid);
  return fail(M.unavailable);
}
function done(message: string, ...paths: string[]): ReviewState {
  for (const p of paths) revalidatePath(p);
  return { status: 'done', message, at: at() };
}

/* ------------------------------------------------------------------------------------------- Guild lead */

export async function assignAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const viewer = await requireViewer('/guild/assign');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fassign');
  const evidence = id(form, 'evidence');
  const reviewer = id(form, 'reviewer');
  if (!evidence || !reviewer) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('assign_review' as never, {
    p_evidence: evidence,
    p_reviewer: reviewer,
    p_confirm_repeat: form.get('confirmRepeat') === 'yes',
  } as never);
  return error ? failure(error) : done('Assigned. The reviewer can open it now.', '/guild/assign');
}

/* --------------------------------------------------------------------------------------------- reviewer */

async function reviewerCall(form: FormData, fn: string, args: (a: string) => Record<string, unknown>, message: string) {
  const viewer = await requireViewer('/review');
  const assignment = id(form, 'assignment');
  if (!assignment) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc(fn as never, args(assignment) as never);
  return error ? failure(error) : done(message, '/review', `/review/${assignment}`);
}

export async function sendReviewAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const ratings = CRITERIA.map((_c, i) => text(form, `rating_${i + 1}`));
  const r = { ratings, decision: text(form, 'decision'), feedback: text(form, 'feedback') };
  const errors = validateReview(r);
  if (Object.keys(errors).length) return fail(M.invalid, errors);
  return reviewerCall(form, 'send_review', (a) => ({ p_assignment: a, p_ratings: r.ratings, p_decision: r.decision, p_feedback: r.feedback.trim() }),
    'Sent. The member sees your feedback and decision now.');
}

export async function askAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const q = text(form, 'question');
  const e = textError(q, 'your question');
  if (e) return fail(M.invalid, { text: e });
  return reviewerCall(form, 'ask_for_more_information', (a) => ({ p_assignment: a, p_question: q.trim() }),
    'Question sent. The review stays open until the member replies.');
}

export async function correctionAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const c = text(form, 'correction');
  const e = textError(c, 'the correction');
  if (e) return fail(M.invalid, { text: e });
  return reviewerCall(form, 'add_correction', (a) => ({ p_assignment: a, p_body: c.trim() }), 'Correction added below the review.');
}

export async function declineAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const conflict = form.get('kind') === 'conflict';
  const result = await reviewerCall(form, conflict ? 'declare_conflict' : 'decline_review', (a) => ({ p_assignment: a }),
    conflict ? 'Conflict declared. You will not be assigned this member again.' : 'Declined. It goes back to the queue.');
  if (result.status === 'done') redirect('/review');
  return result;
}

/* ----------------------------------------------------------------------------------------------- member */

export async function replyAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const viewer = await requireViewer('/learn');
  const assignment = id(form, 'assignment');
  const reply = text(form, 'reply');
  const e = textError(reply, 'your reply');
  if (!assignment) return fail(M.invalid);
  if (e) return fail(M.invalid, { text: e });
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('reply_to_reviewer' as never, { p_assignment: assignment, p_reply: reply.trim() } as never);
  return error ? failure(error) : done('Reply sent to your reviewer.', '/learn');
}

export async function startRevisionAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const viewer = await requireViewer('/learn');
  const evidence = id(form, 'evidence');
  if (!evidence) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('start_revision' as never, { p_evidence: evidence } as never);
  return error ? failure(error) : done('A revised draft was added to your evidence. Edit it, then submit it.', '/learn');
}

/* ---------------------------------------------------------------------------------------- appeals (D4) */

/** A-1 to A-3: the member appeals a "Not yet" decision within 14 days, once, with a reason. */
export async function fileAppealAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const viewer = await requireViewer('/learn');
  const assignment = id(form, 'assignment');
  const reason = text(form, 'reason');
  const e = textError(reason, 'why it should be looked at again');
  if (!assignment) return fail(M.invalid);
  if (e) return fail(M.invalid, { text: e });
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('file_appeal' as never, { p_assignment: assignment, p_reason: reason.trim() } as never);
  if (error?.code === '23505') return fail('This review has already been appealed.');
  if (error?.code === '55000') return fail('The 14 days to appeal this review have passed.');
  return error ? failure(error) : done('Appeal sent. An independent reviewer will decide. Your level will not go down.', '/learn');
}

/** A-4: the Guild lead (aal2) assigns an independent decider; conflicts are refused by the database. */
export async function assignAppealAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const viewer = await requireViewer('/guild/assign');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fassign');
  const appeal = id(form, 'appeal');
  const decider = id(form, 'decider');
  if (!appeal || !decider) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('assign_appeal' as never, { p_appeal: appeal, p_decider: decider } as never);
  if (error?.code === 'CEC01') return fail('That person is not independent of this review and cannot decide it.');
  return error ? failure(error) : done('Assigned. The decider can open the appeal now.', '/guild/assign');
}

/** A-5: the decider upholds or not, with reasoning; upheld raises the level one step (D3). */
export async function decideAppealAction(_: ReviewState, form: FormData): Promise<ReviewState> {
  const viewer = await requireViewer('/review');
  const appeal = id(form, 'appeal');
  const outcome = text(form, 'outcome');
  const reasoning = text(form, 'reasoning');
  if (!appeal) return fail(M.invalid);
  if (outcome !== 'upheld' && outcome !== 'not_upheld') return fail(M.invalid, { decision: 'Choose an outcome.' });
  const e = textError(reasoning, 'your reasoning');
  if (e) return fail(M.invalid, { text: e });
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('decide_appeal' as never, { p_appeal: appeal, p_outcome: outcome, p_reasoning: reasoning.trim() } as never);
  return error ? failure(error) : done('Decision sent. The member sees it now.', '/review', `/review/appeal/${appeal}`);
}
