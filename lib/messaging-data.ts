import 'server-only';
import {
  isUuid,
  parseBlocks,
  parseConversation,
  parseInbox,
  parsePeople,
  type Conversation,
  type ConversationRow,
  type Person,
} from './messaging';
import { createAuthClient } from './supabase/server';

/**
 * Messaging reads (Fa). The database lets only participants read a conversation; anyone else, and any malformed id,
 * gets "not found" (M-8). Fails closed: errors are "unavailable", never an empty inbox.
 */
export type MessagingResult<T> =
  { kind: 'ready'; data: T } | { kind: 'not-found' } | { kind: 'unavailable' };

async function call<T>(
  fn: string,
  args: Record<string, unknown>,
  parse: (raw: unknown) => T,
): Promise<MessagingResult<T>> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) return error.code === 'P0002' ? { kind: 'not-found' } : { kind: 'unavailable' };
  return { kind: 'ready', data: parse(data) };
}

export const loadInbox = () => call<ConversationRow[]>('get_inbox', {}, parseInbox);
export const loadPeople = () => call<Person[]>('get_messageable_members', {}, parsePeople);
export const loadBlocks = () => call('get_my_blocks', {}, parseBlocks);

export async function loadConversation(
  id: string,
  before?: number,
): Promise<MessagingResult<Conversation>> {
  if (!isUuid(id)) return { kind: 'not-found' };
  const r = await call(
    'get_conversation',
    { p_conversation: id, p_before: before && before > 0 ? before : null },
    parseConversation,
  );
  if (r.kind !== 'ready') return r;
  return r.data ? { kind: 'ready', data: r.data } : { kind: 'unavailable' };
}
