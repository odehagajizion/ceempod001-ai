import 'server-only';
import { parseCleanup } from '@/lib/calls';
import { createAuthClient } from '@/lib/supabase/server';
import { callProvider, type CallProvider } from './provider';

type Client = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;

/** Provider work that must not fail the request. Logs the step only: no ids, no names, no provider message. */
export async function quietly(step: string, work: Promise<unknown>[]) {
  const results = await Promise.allSettled(work);
  if (results.some((r) => r.status === 'rejected')) console.warn(`calls: the provider did not confirm: ${step}`);
}

/**
 * After anything that can end a call or take away someone's right to be in it (hanging up, leaving a Pod, blocking):
 * makes the provider agree with the database. Someone already connected is not put out by a token running out, so this
 * matters. If it fails, every remaining participant's next heartbeat does it again.
 */
export async function tidyRooms(supabase: Client, provider: CallProvider | null = callProvider()) {
  if (!provider) return;
  const { data, error } = await supabase.rpc('get_room_cleanup');
  if (error) return;
  const { close, remove } = parseCleanup(data);
  await quietly('close or remove', [
    ...close.map((room) => provider.closeRoom(room)),
    ...remove.map((r) => provider.removePerson(r.meetingId, r.participantId)),
  ]);
}
