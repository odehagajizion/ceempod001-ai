'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REMOVAL_NOTE_MAX } from '@/lib/closure';
import { passwordMatches } from '@/lib/supabase/password-check';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * L3a actions: ask to close the account (password checked again first; the database also requires MFA when the member
 * has an authenticator app), cancel within 14 days, and, for a Guild lead, carry out a closure. Messages are fixed.
 */
export type ClosureState =
  | { status: 'idle' }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; at: number };

const M = {
  password: 'That password is not right. Nothing has changed.',
  captcha: 'We could not confirm that you are not a robot. Complete the check again. Nothing has changed.',
  limited: 'Too many attempts. Wait a while, then try again.',
  unavailable: 'That could not be done just now. Nothing has changed; try again shortly.',
  confirm: 'Tick the box to confirm you understand what happens.',
  mfa: 'Confirm with your authenticator app first, then try again.',
  changed: 'This has changed since the page loaded. Reload the page.',
  guild: 'Only a Guild lead, signed in with their authenticator app, can do this.',
  early: 'The 14 days have not passed yet; the member can still cancel.',
  own: 'Another Guild lead must carry out your own closure.',
} as const;
const fail = (message: string): ClosureState => ({ status: 'error', message, at: Date.now() });

export async function requestClosureAction(_: ClosureState, form: FormData): Promise<ClosureState> {
  const viewer = await requireViewer('/settings/close-account');
  if (form.get('understand') !== 'yes') return fail(M.confirm);
  const password = form.get('password');
  const note = form.get('removal');
  const supabase = await createAuthClient();
  if (!supabase || typeof password !== 'string') return fail(M.unavailable);
  const { data: user } = await supabase.auth.getUser();
  const email = user.user?.email ?? '';
  const captcha = form.get('cf-turnstile-response');
  const check = await passwordMatches(email, password, typeof captcha === 'string' && captcha ? captcha : undefined);
  if (check === 'captcha') return fail(M.captcha);
  if (check === 'wrong') return fail(M.password);
  if (check === 'limited') return fail(M.limited);
  if (check !== 'ok') return fail(M.unavailable);
  const { error } = await supabase.rpc('request_account_closure', {
    p_removal_note: typeof note === 'string' && note.trim() ? note.slice(0, REMOVAL_NOTE_MAX) : undefined,
  });
  if (error?.code === '42501') {
    if (viewer.signedIn) redirect('/auth/mfa?next=%2Fsettings%2Fclose-account');
    return fail(M.mfa);
  }
  if (error?.code === '55000') return fail(M.changed);
  if (error) return fail(M.unavailable);
  revalidatePath('/', 'layout');
  return { status: 'done', message: 'Your account will close in 14 days. You can cancel until then.', at: Date.now() };
}

export async function cancelClosureAction(): Promise<ClosureState> {
  await requireViewer('/settings/close-account');
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc('cancel_account_closure');
  if (error?.code === '55000') return fail(M.changed);
  if (error) return fail(M.unavailable);
  revalidatePath('/', 'layout');
  return { status: 'done', message: 'Closure cancelled. Your account is open again, with what you had shared.', at: Date.now() };
}

export async function carryOutClosureAction(_: ClosureState, form: FormData): Promise<ClosureState> {
  const viewer = await requireViewer('/guild/closures');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fclosures');
  const request = form.get('request');
  const note = form.get('note');
  if (typeof request !== 'string' || !/^[0-9a-f-]{36}$/i.test(request)) return fail(M.changed);
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc('carry_out_closure', {
    p_request: request,
    p_note: typeof note === 'string' && note.trim() ? note.slice(0, 1000) : undefined,
  });
  if (error?.code === '42501') return fail(error.message?.includes('another Guild lead') ? M.own : M.guild);
  if (error?.code === '55000') return fail(M.early);
  if (error?.code === 'P0002') return fail(M.changed);
  if (error) return fail(M.unavailable);
  revalidatePath('/guild/closures');
  return { status: 'done', message: 'Done. The account is closed and the record keeps only dates and counts.', at: Date.now() };
}
