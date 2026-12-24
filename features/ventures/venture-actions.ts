'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';
import {
  APPLICATION_STEPS,
  isUuid,
  outcomeToDb,
  proposalPayload,
  validateApplication,
  validateDecision,
  validateNote,
  type ApplicationDraft,
  type DecisionOutcome,
} from '@/lib/ventures';
import { requireViewer } from '@/lib/viewer';

/**
 * Venture actions (E1 + H3). The database checks everything: the applicant from the session, one open application,
 * the daily limit, each value against its list, Guild reviewer or lead at aal2, independence (review_conflict), and
 * that only a Guild lead decides. No proposal, note or feedback text is logged here. Messages are fixed.
 */
export type VentureState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; at: number };

const M = {
  invalid: 'Some answers could not be accepted. Check them and try again.',
  unavailable: 'That could not be sent. Nothing was lost; try again shortly.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  dailyLimit: 'You can send at most 3 applications a day. Try again tomorrow.',
  open: 'You already have an application with the Guild. You can follow it in My applications.',
  forbidden:
    'You don’t have the role for this, or your authenticator step is needed. Reload the page.',
  state: 'This application has changed since the page loaded. Reload the page.',
  setup: 'Finish setting up your account first, then send your application.',
  closing: 'Your account is closing. Cancel the closure in Settings to send an application.',
  declarations: 'Confirm the current policies first. Reload the page to continue.',
} as const;
const fail = (message: string): VentureState => ({ status: 'error', message, at: Date.now() });
const done = (message: string): VentureState => ({ status: 'done', message, at: Date.now() });
const text = (form: FormData, k: string, max = 4000) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};

async function client(userId: string | undefined) {
  const key = `ventures:${userId ?? ''}`;
  if (authThrottle.blocked('venturesPerAccount', key)) return fail(M.limited);
  authThrottle.record('venturesPerAccount', key);
  return (await createAuthClient()) ?? fail(M.unavailable);
}
const isState = (x: unknown): x is VentureState => !!x && typeof x === 'object' && 'status' in x;

function failure(error: { code?: string; message?: string }, submitting = false): VentureState {
  if (error.code === '54000') return fail(submitting ? M.dailyLimit : M.limited);
  if (error.code === '42501') return fail(M.forbidden);
  // private.require_onboarded() uses 55000 too: say which check refused, never the database's words.
  if (submitting && error.code === '55000') {
    if (error.message?.includes('onboarding')) return fail(M.setup);
    if (error.message?.includes('closing')) return fail(M.closing);
    if (error.message?.includes('declarations')) return fail(M.declarations);
  }
  if (error.code === '55000' || (submitting && error.code === '23505'))
    return fail(submitting ? M.open : M.state);
  if (error.code === 'P0002') return fail(M.state);
  if (error.code === '22023' || error.code === '23514' || error.code === '23502')
    return fail(M.invalid);
  return fail(M.unavailable);
}

/** The draft the client sends (untrusted): parsed, then validated with every step's rules. */
function draftFrom(form: FormData): ApplicationDraft | null {
  try {
    const raw = JSON.parse(text(form, 'draft', 12000)) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === 'string' ? v : '');
    const list = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    return {
      name: s(raw.name),
      summary: s(raw.summary),
      areas: list(raw.areas),
      problem: s(raw.problem),
      approach: s(raw.approach),
      stage: s(raw.stage),
      team: s(raw.team),
      support: list(raw.support),
      links: list(raw.links),
      accurate: raw.accurate === true,
      understandsReview: raw.understandsReview === true,
    };
  } catch {
    return null;
  }
}

/** E1: send a new application, or resubmit one the Guild asked to change. */
export async function submitVentureAction(_: VentureState, form: FormData): Promise<VentureState> {
  const viewer = await requireViewer('/ventures/apply');
  const draft = draftFrom(form);
  if (
    !draft ||
    APPLICATION_STEPS.some((s) => Object.keys(validateApplication(s.id, draft)).length > 0)
  )
    return fail(M.invalid);
  const applicationId = form.get('applicationId');
  if (applicationId !== null && applicationId !== '' && !isUuid(applicationId))
    return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = applicationId
    ? await supabase.rpc(
        'resubmit_venture' as never,
        { p_application: applicationId, p_proposal: proposalPayload(draft) } as never,
      )
    : await supabase.rpc(
        'submit_venture' as never,
        { p_proposal: proposalPayload(draft) } as never,
      );
  if (error) return failure(error, true);
  revalidatePath('/ventures/applications');
  redirect('/ventures/applications?sent=1');
}

/** H3: move a submitted application into review. */
export async function startReviewAction(_: VentureState, form: FormData): Promise<VentureState> {
  const id = form.get('applicationId');
  if (!isUuid(id)) return fail(M.invalid);
  const viewer = await requireViewer(`/guild/applications/${id}`);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc(
    'start_venture_review' as never,
    { p_application: id } as never,
  );
  if (error) return failure(error);
  revalidatePath(`/guild/applications/${id}`);
  revalidatePath('/guild');
  return done('Moved into review. The applicant sees “In review”.');
}

/** H3: a confidential note, Guild only (V-7). */
export async function addNoteAction(_: VentureState, form: FormData): Promise<VentureState> {
  const id = form.get('applicationId');
  const note = text(form, 'note', 2000);
  if (!isUuid(id)) return fail(M.invalid);
  const problem = validateNote(note);
  if (problem) return fail(problem);
  const viewer = await requireViewer(`/guild/applications/${id}`);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc(
    'add_venture_note' as never,
    { p_application: id, p_note: note.trim() } as never,
  );
  if (error) return failure(error);
  revalidatePath(`/guild/applications/${id}`);
  return done('Note saved. It stays inside the Guild.');
}

/** H3: a Guild lead's decision with feedback (V-4, V-6). An optional note is saved first, inside the Guild. */
export async function decideAction(_: VentureState, form: FormData): Promise<VentureState> {
  const id = form.get('applicationId');
  const outcome = text(form, 'outcome', 40);
  const feedback = text(form, 'feedback', 2000);
  const note = text(form, 'note', 2000);
  if (!isUuid(id)) return fail(M.invalid);
  const problem = validateDecision(outcome, feedback) || (note.trim() ? validateNote(note) : '');
  if (problem) return fail(problem);
  const viewer = await requireViewer(`/guild/applications/${id}`);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  if (note.trim()) {
    const n = await supabase.rpc(
      'add_venture_note' as never,
      { p_application: id, p_note: note.trim() } as never,
    );
    if (n.error) return failure(n.error);
  }
  const { error } = await supabase.rpc(
    'decide_venture' as never,
    {
      p_application: id,
      p_outcome: outcomeToDb(outcome as DecisionOutcome),
      p_feedback: feedback.trim(),
    } as never,
  );
  if (error) return failure(error);
  revalidatePath(`/guild/applications/${id}`);
  revalidatePath('/guild');
  return done('Decision recorded. The applicant can now see it with your feedback.');
}
