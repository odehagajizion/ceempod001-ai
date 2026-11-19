'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import {
  evidencePayload,
  validateEvidence,
  validateGoal,
  type EvidenceErrors,
  type EvidenceForm,
  type GoalErrors,
} from '@/lib/learn';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Learn actions (D1 spec v1 §3). The database functions take the member from auth.uid(), enforce one active goal
 * and the evidence lock, and audit every submitted change; nothing about the member or an item's state is
 * trusted from the client. Messages are fixed.
 */
export type LearnState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; goalErrors?: GoalErrors; evidenceErrors?: EvidenceErrors; at: number };

const M = {
  invalid: 'Some answers could not be saved. Check them and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'That could not be saved. Nothing was lost; try again shortly.',
  oneGoal: 'You already have an active goal. Finish it or set it aside first.',
  locked: 'A reviewer has been assigned, so this evidence can no longer change.',
  full: 'This goal already has 30 pieces of evidence.',
  gone: 'That evidence is no longer on your active goal. Reload the page.',
} as const;
const at = () => Date.now();
const fail = (message: string, extra: Partial<Extract<LearnState, { status: 'error' }>> = {}): LearnState => ({
  status: 'error',
  message,
  ...extra,
  at: at(),
});

function failure(code: string | undefined): LearnState {
  if (code === '42501') return fail(M.locked);
  if (code === '55000') redirect('/learn');
  if (code === '23505') return fail(M.oneGoal);
  if (code === '54000') return fail(M.full);
  if (code === '22023' || code === '23514' || code === '23502') return fail(M.invalid);
  return fail(M.unavailable);
}

async function client(userId: string | undefined) {
  const key = `learn:${userId ?? ''}`;
  if (authThrottle.blocked('profilePerAccount', key)) return null;
  authThrottle.record('profilePerAccount', key);
  return createAuthClient();
}

const text = (form: FormData, k: string, max: number) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf = (form: FormData, k = 'id') => {
  const v = form.get(k);
  return typeof v === 'string' && UUID.test(v) ? v : null;
};
function done(message: string): LearnState {
  revalidatePath('/learn');
  return { status: 'done', message, at: at() };
}

export async function createGoalAction(_: LearnState, form: FormData): Promise<LearnState> {
  const viewer = await requireViewer('/learn');
  const g = { title: text(form, 'title', 400), focusSkill: text(form, 'focusSkill', 40), why: text(form, 'why', 1000) };
  const goalErrors = validateGoal(g);
  if (Object.keys(goalErrors).length) return fail(M.invalid, { goalErrors });
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('create_goal', {
    p_title: g.title.trim(),
    p_focus_skill: g.focusSkill,
    p_why: g.why.trim() || undefined,
  });
  return error ? failure(error.code) : done('Goal added.');
}

export async function closeGoalAction(_: LearnState, form: FormData): Promise<LearnState> {
  const viewer = await requireViewer('/learn');
  const id = idOf(form);
  const outcome = form.get('outcome');
  if (!id || (outcome !== 'finished' && outcome !== 'set_aside')) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const { error } = await supabase.rpc('close_goal', { p_goal: id, p_outcome: outcome });
  return error ? failure(error.code) : done(outcome === 'finished' ? 'Goal marked as finished.' : 'Goal set aside.');
}

/** Saves a draft or edits evidence; with intent=submit, also submits it (both checks run first). */
export async function saveEvidenceAction(_: LearnState, form: FormData): Promise<LearnState> {
  const viewer = await requireViewer('/learn');
  const id = idOf(form);
  const submit = form.get('intent') === 'submit';
  const v: EvidenceForm = {
    title: text(form, 'title', 400),
    skill: text(form, 'skill', 40),
    links: form.getAll('links').filter((l): l is string => typeof l === 'string').slice(0, 5).map((l) => l.slice(0, 600)),
    summary: text(form, 'summary', 4000),
  };
  const evidenceErrors = validateEvidence(v, submit);
  if (Object.keys(evidenceErrors).length) return fail(M.invalid, { evidenceErrors });
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const saved = await supabase.rpc('save_evidence', { p_evidence: id ?? undefined, p_fields: evidencePayload(v) });
  if (saved.error || typeof saved.data !== 'string') return failure(saved.error?.code);
  if (submit && form.get('status') !== 'completed') {
    const s = await supabase.rpc('submit_evidence', { p_evidence: saved.data });
    if (s.error) return failure(s.error.code);
    return done('Submitted. It is now completed, review pending.');
  }
  return done(form.get('status') === 'completed' ? 'Changes saved.' : 'Draft saved.');
}

/** Withdraw (completed, unassigned → draft) or delete (draft). */
export async function evidenceStepAction(_: LearnState, form: FormData): Promise<LearnState> {
  const viewer = await requireViewer('/learn');
  const id = idOf(form);
  const step = form.get('step');
  if (!id || (step !== 'withdraw' && step !== 'delete')) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (!supabase) return fail(M.limited);
  const fn = step === 'withdraw' ? 'withdraw_evidence' : 'delete_evidence_draft';
  const { error } = await supabase.rpc(fn, { p_evidence: id });
  if (error) return error.code === '22023' ? fail(M.gone) : failure(error.code);
  return done(step === 'withdraw' ? 'Withdrawn. It is a draft again.' : 'Draft deleted.');
}
