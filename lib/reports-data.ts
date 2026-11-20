import 'server-only';
import {
  isUuid,
  parseAssigned,
  parseMyReports,
  parseNotices,
  parseQueue,
  parseReviewers,
  type AssignedReport,
} from './reports';
import { createAuthClient } from './supabase/server';

/**
 * Report reads (Fb). The database decides who may see what: members their own reports and notices; a Guild lead at
 * aal2 the queue (category and age only); the assigned safety reviewer at aal2 exactly one message. Fails closed.
 */
export type ReportResult<T> =
  | { kind: 'ready'; data: T }
  | { kind: 'forbidden' }
  | { kind: 'not-found' }
  | { kind: 'unavailable' };

async function call<T>(
  fn: string,
  args: Record<string, unknown>,
  parse: (raw: unknown) => T,
): Promise<ReportResult<T>> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error)
    return error.code === '42501'
      ? { kind: 'forbidden' }
      : error.code === 'P0002'
        ? { kind: 'not-found' }
        : { kind: 'unavailable' };
  return { kind: 'ready', data: parse(data) };
}

export const loadMyReports = () => call('get_my_reports', {}, parseMyReports);
export const loadNotices = () => call('get_my_notices', {}, parseNotices);
export const loadReportQueue = () => call('get_report_queue', {}, parseQueue);
export const loadSafetyReviewers = (reportId: string) =>
  call('get_safety_reviewers', { p_report: reportId }, parseReviewers);
export const loadMySafetyCases = () => call('get_my_safety_cases', {}, parseQueue);

export async function loadAssignedReport(reportId: string): Promise<ReportResult<AssignedReport>> {
  if (!isUuid(reportId)) return { kind: 'not-found' };
  const r = await call('get_assigned_report', { p_report: reportId }, parseAssigned);
  if (r.kind !== 'ready') return r;
  return r.data ? { kind: 'ready', data: r.data } : { kind: 'unavailable' };
}
