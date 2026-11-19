import 'server-only';
import {
  parseAssignments,
  parseCase,
  parseOptions,
  parseQueue,
  parseThreads,
  type AssignmentRow,
  type QueueItem,
  type ReviewCase,
  type ReviewerOption,
  type ReviewThread,
} from './review';
import { createAuthClient } from './supabase/server';

/**
 * Review reads (D2). Every read goes through a database function that decides what this person may see
 * (reviewer: own assignments and case records; Guild lead at aal2: the queue and reviewer options; member: their
 * own review threads, reviewer never named). Fails closed: errors are "unavailable", never empty lists.
 */
type Result<T> = { kind: 'ready'; data: T } | { kind: 'forbidden' } | { kind: 'unavailable' };

async function call<T>(fn: string, args: Record<string, unknown>, parse: (raw: unknown) => T): Promise<Result<T>> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) return error.code === '42501' ? { kind: 'forbidden' } : { kind: 'unavailable' };
  return { kind: 'ready', data: parse(data) };
}

export const loadMyAssignments = () => call<AssignmentRow[]>('get_my_assignments', {}, parseAssignments);
export const loadCase = (assignmentId: string) =>
  call<ReviewCase | null>('get_review_case', { p_assignment: assignmentId }, parseCase);
export const loadQueue = () => call<QueueItem[]>('get_assignment_queue', {}, parseQueue);
export const loadReviewerOptions = (evidenceId: string) =>
  call<ReviewerOption[]>('get_reviewer_options', { p_evidence: evidenceId }, parseOptions);

/** The member's review threads for each of their completed evidence items (keyed by evidence id). */
export async function loadThreads(evidenceIds: string[]): Promise<Record<string, ReviewThread[]> | null> {
  const supabase = await createAuthClient();
  if (!supabase) return null;
  const results = await Promise.all(evidenceIds.map((id) => supabase.rpc('get_evidence_reviews' as never, { p_evidence: id } as never)));
  if (results.some((r) => r.error)) return null;
  return Object.fromEntries(evidenceIds.map((id, i) => [id, parseThreads(results[i]?.data)]));
}

/* --------------------------------------------------------------------------------------- appeals (D4) */
import { parseAppealCase, parseAppealCases, parseAppealQueue, type AppealCase, type AppealCaseRow, type AppealQueueItem } from './review';

export const loadAppealQueue = () => call<AppealQueueItem[]>('get_appeal_queue', {}, parseAppealQueue);
export const loadMyAppealCases = () => call<AppealCaseRow[]>('get_my_appeal_cases', {}, parseAppealCases);
export const loadAppealCase = (appealId: string) =>
  call<AppealCase | null>('get_appeal_case', { p_appeal: appealId }, parseAppealCase);
