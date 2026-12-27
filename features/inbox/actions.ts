'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { isUuid, validateMessage } from '@/lib/messaging';
import { tidyRooms } from '@/lib/calls/rooms';
import { createAuthClient } from '@/lib/supabase/server';
import { getViewer, requireViewer } from '@/lib/viewer';

/**
 * Messaging actions (Fa). The database takes the member from auth.uid() and decides everything: participation,
 * the shared-Pod rule, blocks and limits. Message text is never logged here (8.6-7): errors carry codes only, and
 * nothing in this file writes to the console. Messages are fixed.
 */
export type InboxState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; field?: string; at: number };

const M = {
  invalid: 'That could not be sent. Check it and try again.',
  limited: 'You are sending messages very quickly. Wait a minute, then try again.',
  limit: 'You have reached the message limit (20 a minute, 300 a day). Wait, then try again.',
  unavailable: 'That could not be sent. Nothing was lost; try again shortly.',
  cannot: 'You can’t send messages in this conversation.',
  notShared: 'You can message only people who share a Pod with you.',
} as const;
const at = () => Date.now();
const fail = (message: string, field?: string): InboxState => ({
  status: 'error',
  message,
  field,
  at: at(),
});
const isState = (x: unknown): x is InboxState => !!x && typeof x === 'object' && 'status' in x;

async function client(userId: string | undefined) {
  const key = `messaging:${userId ?? ''}`;
  if (authThrottle.blocked('messagingPerAccount', key)) return fail(M.limited);
  authThrottle.record('messagingPerAccount', key);
  return (await createAuthClient()) ?? fail(M.unavailable);
}

export async function sendMessageAction(_: InboxState, form: FormData): Promise<InboxState> {
  const id = form.get('conversation');
  const raw = form.get('body');
  if (!isUuid(id) || typeof raw !== 'string') return fail(M.invalid);
  const viewer = await requireViewer(`/inbox/${id}`);
  const problem = validateMessage(raw.slice(0, 4000));
  if (problem) return fail(problem, problem);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc(
    'send_message' as never,
    { p_conversation: id, p_body: raw.trim() } as never,
  );
  if (error) {
    if (error.code === 'P0002') notFound();
    if (error.code === '42501') return fail(M.cannot);
    if (error.code === '54000') return fail(M.limit);
    if (error.code === '23514' || error.code === '23502') return fail(M.invalid);
    return fail(M.unavailable);
  }
  revalidatePath(`/inbox/${id}`);
  revalidatePath('/inbox');
  return { status: 'done', message: 'Sent.', at: at() };
}

export async function startDirectAction(_: InboxState, form: FormData): Promise<InboxState> {
  const member = form.get('member');
  if (!isUuid(member)) return fail('Choose someone you share a Pod with.');
  const viewer = await requireViewer('/inbox');
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { data, error } = await supabase.rpc(
    'start_direct' as never,
    { p_member: member } as never,
  );
  if (error) {
    if (error.code === '42501') return fail(M.notShared);
    if (error.code === '54000') return fail('You can start at most 10 new conversations a day.');
    return fail(M.unavailable);
  }
  if (!isUuid(data)) return fail(M.unavailable);
  revalidatePath('/inbox');
  redirect(`/inbox/${data}`);
}

export async function markReadAction(conversation: string, seq: number): Promise<void> {
  if (!isUuid(conversation) || !Number.isInteger(seq) || seq < 1) return;
  // K security review: signed-in members only, with its own limit (fire-and-forget: no redirect, no message).
  const viewer = await getViewer();
  if (!viewer.signedIn) return;
  const key = `read:${viewer.userId ?? ''}`;
  if (authThrottle.blocked('readMarksPerAccount', key)) return;
  authThrottle.record('readMarksPerAccount', key);
  const supabase = await createAuthClient();
  if (!supabase) return;
  await supabase.rpc('mark_read' as never, { p_conversation: conversation, p_seq: seq } as never);
}

/** M-6: block or unblock someone the member knows; the database records it in the blocker's access log only. */
export async function blockAction(_: InboxState, form: FormData): Promise<InboxState> {
  const member = form.get('member');
  const back = form.get('back');
  if (!isUuid(member)) return fail(M.invalid);
  const viewer = await requireViewer('/inbox');
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const block = form.get('do') !== 'unblock';
  const { error } = await supabase.rpc(
    (block ? 'block_member' : 'unblock_member') as never,
    { p_member: member } as never,
  );
  if (error) return fail(error.code === 'P0002' ? M.invalid : M.unavailable);
  if (block) await tidyRooms(supabase); // a call between them has ended in the database: end it at the provider
  revalidatePath('/inbox');
  if (typeof back === 'string' && /^\/inbox\/[0-9a-f-]{36}$/i.test(back)) revalidatePath(back);
  return {
    status: 'done',
    message: block ? 'Blocked. Neither of you can send direct messages now.' : 'Unblocked.',
    at: at(),
  };
}

/** R-26b DC-4: the remaining member deletes a conversation with someone who left Ceempod (their own messages too). */
export async function deleteDepartedAction(_: InboxState, form: FormData): Promise<InboxState> {
  const viewer = await requireViewer('/inbox');
  const conversation = form.get('conversation');
  if (!isUuid(conversation)) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (isState(supabase)) return supabase;
  const { error } = await supabase.rpc('delete_departed_conversation', { p_conversation: conversation });
  if (error?.code === 'P0002') notFound();
  if (error) return fail(M.unavailable);
  revalidatePath('/inbox');
  redirect('/inbox');
}
