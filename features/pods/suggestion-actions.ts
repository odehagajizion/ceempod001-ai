'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * E3b actions: "Ask to join" from a suggestion (an ordinary request the Founder decides, PE-9) and "Not for me" (hides the
 * Pod's suggestion for 90 days). The database checks everything again. Messages are fixed.
 */
export type SuggestionState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; at: number };

const M = {
  invalid: 'That could not be sent. Check it and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'That could not be sent. Nothing was lost; try again shortly.',
  gone: 'This suggestion is no longer available. The page has been refreshed.',
  limit: 'Pilot limits: at most 2 Pods and 3 pending requests each.',
  off: 'Pod suggestions are off for you. Nothing was sent.',
} as const;
const fail = (message: string): SuggestionState => ({ status: 'error', message, at: Date.now() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const value = (form: FormData, k: string, max = 600) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};

async function client(userId: string | undefined) {
  const key = `pods:${userId ?? ''}`;
  if (authThrottle.blocked('profilePerAccount', key)) return 'limited' as const;
  authThrottle.record('profilePerAccount', key);
  return (await createAuthClient()) ?? ('unavailable' as const);
}

export async function askFromSuggestionAction(_: SuggestionState, form: FormData): Promise<SuggestionState> {
  const viewer = await requireViewer('/pods');
  const pod = value(form, 'pod', 64);
  const label = value(form, 'label', 16);
  const note = value(form, 'note', 500);
  if (!UUID.test(pod) || (label !== 'learner' && label !== 'builder')) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (supabase === 'limited') return fail(M.limited);
  if (supabase === 'unavailable') return fail(M.unavailable);
  const { error } = await supabase.rpc('request_to_join_from_suggestion', { p_pod: pod, p_note: note, p_label: label });
  if (error?.code === '42501') redirect('/sign-in?next=%2Fpods');
  if (error?.code === '54000') return fail(M.limit);
  if (error?.code === 'P0002' || error?.code === '23505') {
    revalidatePath('/pods');
    return fail(M.gone);
  }
  if (error?.code === '55000') return fail(error.message?.includes('suggestions') ? M.off : M.gone);
  if (error) return fail(M.unavailable);
  revalidatePath('/pods');
  return { status: 'done', message: 'Request sent. The Founder decides.', at: Date.now() };
}

export async function hideSuggestionAction(_: SuggestionState, form: FormData): Promise<SuggestionState> {
  const viewer = await requireViewer('/pods');
  const pod = value(form, 'pod', 64);
  const reason = value(form, 'reason', 16);
  if (!UUID.test(pod) || !['', 'time', 'goal', 'team_size', 'other'].includes(reason)) return fail(M.invalid);
  const supabase = await client(viewer.userId);
  if (supabase === 'limited') return fail(M.limited);
  if (supabase === 'unavailable') return fail(M.unavailable);
  const { error } = await supabase.rpc('hide_pod_suggestion', { p_pod: pod, p_reason: reason || undefined });
  if (error) return fail(M.unavailable);
  revalidatePath('/pods');
  return { status: 'done', message: 'Hidden. We will not suggest this Pod for 90 days.', at: Date.now() };
}
