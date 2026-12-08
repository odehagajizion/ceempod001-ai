import 'server-only';
import { createAuthClient } from './supabase/server';
import {
  guildCan,
  isUuid,
  parseGuildApplication,
  parseMyVentures,
  parseQueue,
  type ApplicantApplication,
  type GuildApplication,
  type GuildLoaded,
  type QueueItem,
} from './ventures';
import type { Viewer } from './viewer';

/**
 * Venture reads on the server (E1 + H3). The database decides: an applicant sees their own applications without
 * notes; a Guild reviewer or lead at aal2 sees the queue and the applications they are independent of. Opening an
 * application is logged in the applicant's access log by the database (R-06). Fails closed.
 */
async function call<T>(
  fn: string,
  args: Record<string, unknown>,
  parse: (raw: unknown) => T,
): Promise<GuildLoaded<T>> {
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

export async function getMyApplications(
  viewer: Viewer,
): Promise<GuildLoaded<ApplicantApplication[]>> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  return call('get_my_ventures', {}, parseMyVentures);
}

/** The Guild queue. The interface check is only a shortcut; the database refuses anyone else. */
export async function getGuildQueue(viewer: Viewer): Promise<GuildLoaded<QueueItem[]>> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  if (!guildCan(viewer.roles, 'view-applications')) return { kind: 'forbidden' };
  return call('get_venture_queue', {}, parseQueue);
}

export async function getGuildApplication(
  viewer: Viewer,
  id: string,
): Promise<GuildLoaded<GuildApplication>> {
  if (!isUuid(id)) return { kind: 'not-found' };
  if (!viewer.signedIn) return { kind: 'signed-out' };
  if (!guildCan(viewer.roles, 'view-applications')) return { kind: 'forbidden' };
  const r = await call('get_venture_application', { p_application: id }, parseGuildApplication);
  if (r.kind !== 'ready') return r;
  return r.data ? { kind: 'ready', data: r.data } : { kind: 'unavailable' };
}
