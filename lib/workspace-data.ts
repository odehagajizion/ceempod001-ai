import 'server-only';
import { isUuid, parseCheckIns, parseWorkspace, type CheckIn, type Workspace } from './workspace';
import { createAuthClient } from './supabase/server';

/**
 * Workspace reads (E2b). The database answers "not found" to anyone who is not a current member of the open Pod,
 * the same as for no Pod at all (E2a E-3). Fails closed: errors are "unavailable", never empty boards.
 */
export type WorkspaceResult<T> =
  { kind: 'ready'; data: T } | { kind: 'not-found' } | { kind: 'unavailable' };

export async function loadWorkspace(
  podId: string,
  archived = false,
): Promise<WorkspaceResult<Workspace>> {
  if (!isUuid(podId)) return { kind: 'not-found' };
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(
    'get_workspace' as never,
    { p_pod: podId, p_archived: archived } as never,
  );
  if (error) return error.code === 'P0002' ? { kind: 'not-found' } : { kind: 'unavailable' };
  const ws = parseWorkspace(data);
  return ws ? { kind: 'ready', data: ws } : { kind: 'unavailable' };
}

/** The 8 weeks of check-ins before a Monday (W-6). */
export async function loadOlderCheckIns(
  podId: string,
  before: string,
): Promise<WorkspaceResult<CheckIn[]>> {
  if (!isUuid(podId) || !/^\d{4}-\d{2}-\d{2}$/.test(before)) return { kind: 'not-found' };
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(
    'get_check_ins' as never,
    { p_pod: podId, p_before: before } as never,
  );
  if (error) return error.code === 'P0002' ? { kind: 'not-found' } : { kind: 'unavailable' };
  return { kind: 'ready', data: parseCheckIns(data) };
}
