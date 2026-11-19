import 'server-only';
import {
  GUILD_ACTORS,
  PAGE_SIZE,
  ROLE_ACTIONS,
  encodeCursor,
  parseEntry,
  type FilterId,
  type LogEntry,
} from './access-log';
import { createAuthClient } from './supabase/server';
import type { Viewer } from './viewer';

/**
 * One page of the member's own access log (C4). The view itself limits rows to events about the signed-in
 * member (auth.uid()); filters and paging only narrow that further. Newest first, PAGE_SIZE at a time, with a
 * keyset cursor on (occurred_at, id). Fails closed: any error is "unavailable", never an empty log.
 */
export type AccessLogResult =
  | { kind: 'signed-out' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; entries: LogEntry[]; older: string | null };

export async function loadAccessLog(
  viewer: Viewer,
  filter: FilterId,
  before: { at: string; id: string } | null,
): Promise<AccessLogResult> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  let q = supabase
    .from('access_log_entries')
    .select('id, occurred_at, action, actor, reason, corrects_event_id, details')
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (filter === 'mine') q = q.eq('actor', 'you');
  if (filter === 'guild') q = q.in('actor', [...GUILD_ACTORS]).eq('action', 'profile.viewed');
  if (filter === 'roles') q = q.in('action', [...ROLE_ACTIONS]);
  if (before)
    q = q.or(`occurred_at.lt.${before.at},and(occurred_at.eq.${before.at},id.lt.${before.id})`);
  const { data, error } = await q;
  if (error || !Array.isArray(data)) return { kind: 'unavailable' };
  const entries = data.map(parseEntry).filter((e): e is LogEntry => e !== null);
  const page = entries.slice(0, PAGE_SIZE);
  const last = page[page.length - 1];
  return { kind: 'ready', entries: page, older: entries.length > PAGE_SIZE && last ? encodeCursor(last) : null };
}
