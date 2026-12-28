import 'server-only';
import { isUuid, parseMeetings, parseMissed, parsePodMeetings, type Meeting, type PodMeetings } from './calls';
import { callsConfig } from './calls/config';
import { createAuthClient } from './supabase/server';

/** Call and meeting reads. Off when calls are not configured. Fails closed: errors are "unavailable", never "none". */
export type CallsResult<T> = { kind: 'ready'; data: T } | { kind: 'off' } | { kind: 'not-found' } | { kind: 'unavailable' };
export const callsOn = () => callsConfig() !== null;

async function call<T>(fn: string, args: Record<string, unknown>, parse: (raw: unknown) => T): Promise<CallsResult<T>> {
  if (!callsOn()) return { kind: 'off' };
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return error.code === 'P0002' ? { kind: 'not-found' } : { kind: 'unavailable' };
  return { kind: 'ready', data: parse(data) };
}

export const loadMissedCalls = () => call<Record<string, number>>('get_missed_calls', {}, parseMissed);
/** The last calls (or Pod meetings) in a conversation, newest first. Looking marks missed calls as seen. */
export const loadConversationCalls = (id: string): Promise<CallsResult<Meeting[]>> =>
  isUuid(id) ? call('get_conversation_calls', { p_conversation: id }, parseMeetings) : Promise.resolve({ kind: 'not-found' });
export const loadPodMeetings = (id: string): Promise<CallsResult<PodMeetings>> =>
  isUuid(id) ? call('get_pod_meetings', { p_pod: id }, parsePodMeetings) : Promise.resolve({ kind: 'not-found' });
