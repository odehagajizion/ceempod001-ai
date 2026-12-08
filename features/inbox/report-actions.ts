'use server';

import { revalidatePath } from 'next/cache';
import { authThrottle } from '@/lib/auth/throttle';
import { isCategory, isOutcome, isUuid, validateNote } from '@/lib/reports';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Report actions (Fb). The database checks everything: participation, not your own message, one report per message
 * per member, the Guild lead (aal2) for assignment and independence, the assigned safety reviewer (aal2) for closing.
 * No message or note text is logged here (8.6-7). Messages are fixed.
 */
export type ReportState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; field?: string; at: number };

const M = {
  invalid: 'That could not be sent. Check it and try again.',
  unavailable: 'That could not be sent. Nothing was lost; try again shortly.',
  limited: 'Too many reports in a short time. Wait, then try again.',
  already: 'You already reported this message. You can add to your report from your Inbox.',
  forbidden:
    'You don’t have the role for this, or your authenticator step is needed. Reload the page.',
  conflict: 'That reviewer is not independent of this report. Choose another.',
  state: 'This report has changed since the page loaded. Reload the page.',
} as const;
const at = () => Date.now();
const fail = (message: string, field?: string): ReportState => ({
  status: 'error',
  message,
  field,
  at: at(),
});
const isState = (x: unknown): x is ReportState => !!x && typeof x === 'object' && 'status' in x;
const text = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, 2000) : '';
};

async function client(userId: string | undefined) {
  const key = `messaging:${userId ?? ''}`;
  if (authThrottle.blocked('messagingPerAccount', key)) return fail(M.limited);
  authThrottle.record('messagingPerAccount', key);
  return (await createAuthClient()) ?? fail(M.unavailable);
}
function failure(error: { code?: string }): ReportState {
  if (error.code === '23505') return fail(M.already);
  if (error.code === '54000') return fail(M.limited);
  if (error.code === '42501') return fail(M.forbidden);
  if (error.code === 'CEC01') return fail(M.conflict);
  if (error.code === '55000' || error.code === 'P0002') return fail(M.state);
  if (error.code === '22023' || error.code === '23514' || error.code === '23502')
    return fail(M.invalid);
  return fail(M.unavailable);
}

/** M-9: report one message; it cannot be taken back. */
export async function reportMessageAction(_: ReportState, form: FormData): Promise<ReportState> {
  const message = form.get('message');
  const conversation = form.get('conversation');
  const category = form.get('category');
  const note = text(form, 'note');
  if (!isUuid(message) || !isUuid(conversation)) return fail(M.invalid);
  if (!isCategory(category))
    return fail('Choose what the concern is.', 'Choose what the concern is.');
  const problem = validateNote(note);
  if (problem) return fail(problem, problem);
  const viewer = await requireViewer(`/inbox/${conversation}`);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc(
    'report_message' as never,
    { p_message: message, p_category: category, p_note: note.trim() || null } as never,
  );
  if (error) return failure(error);
  revalidatePath(`/inbox/${conversation}`);
  revalidatePath('/inbox');
  return {
    status: 'done',
    message:
      'Report received. A Guild safety reviewer will read this one message. We will tell you when it is closed.',
    at: at(),
  };
}

export async function addReportNoteAction(_: ReportState, form: FormData): Promise<ReportState> {
  const report = form.get('report');
  const note = text(form, 'note');
  if (!isUuid(report)) return fail(M.invalid);
  const problem = validateNote(note, true);
  if (problem) return fail(problem, problem);
  const viewer = await requireViewer('/inbox');
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc(
    'add_report_note' as never,
    { p_report: report, p_note: note.trim() } as never,
  );
  if (error) return failure(error);
  revalidatePath('/inbox');
  return { status: 'done', message: 'Added to your report.', at: at() };
}

/** M-10: a Guild lead (aal2) assigns an independent safety reviewer. */
export async function assignReportAction(_: ReportState, form: FormData): Promise<ReportState> {
  const report = form.get('report');
  const reviewer = form.get('reviewer');
  if (!isUuid(report) || !isUuid(reviewer)) return fail('Choose a safety reviewer.');
  await requireViewer('/guild/safety');
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc(
    'assign_report' as never,
    { p_report: report, p_reviewer: reviewer } as never,
  );
  if (error) return failure(error);
  revalidatePath('/guild/safety');
  return { status: 'done', message: 'Assigned.', at: at() };
}

/** M-11: the assigned reviewer (aal2) closes the report; the reporter and the reported member are told. */
export async function closeReportAction(_: ReportState, form: FormData): Promise<ReportState> {
  const report = form.get('report');
  const outcome = form.get('outcome');
  const note = text(form, 'note');
  if (!isUuid(report)) return fail(M.invalid);
  if (!isOutcome(outcome)) return fail('Choose an outcome.', 'Choose an outcome.');
  const problem = validateNote(note);
  if (problem) return fail(problem, problem);
  await requireViewer(`/guild/safety/${report}`);
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc(
    'close_report' as never,
    { p_report: report, p_outcome: outcome, p_note: note.trim() || null } as never,
  );
  if (error) return failure(error);
  revalidatePath(`/guild/safety/${report}`);
  revalidatePath('/guild/safety');
  return {
    status: 'done',
    message: 'Closed. The reporter and the reported member have been told the outcome.',
    at: at(),
  };
}
