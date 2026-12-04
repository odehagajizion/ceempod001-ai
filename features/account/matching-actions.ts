'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { parseConsent } from '@/lib/matching';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Consent for Pod suggestions (E3a, PE-3). The database takes the member from auth.uid(), records the change in the
 * consent history and the audit trail, and is the authority. Turning it on is confirmed in the interface first;
 * turning it off applies at once. Messages are fixed.
 */
export type ConsentState =
  | { status: 'idle' }
  | { status: 'saved'; on: boolean; at: number }
  | { status: 'error'; message: string; at: number };

const MESSAGES = {
  invalid: 'That could not be saved. Reload the page and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'Your choice could not be saved. Nothing changed; try again shortly.',
} as const;
const at = () => Date.now();

export async function setMatchingConsentAction(_: ConsentState, form: FormData): Promise<ConsentState> {
  const viewer = await requireViewer('/settings/privacy');
  const choice = form.get('consent');
  if (choice !== 'on' && choice !== 'off') return { status: 'error', message: MESSAGES.invalid, at: at() };
  const key = `profile:${viewer.userId ?? ''}`;
  if (authThrottle.blocked('profilePerAccount', key)) return { status: 'error', message: MESSAGES.limited, at: at() };
  authThrottle.record('profilePerAccount', key);
  const supabase = await createAuthClient();
  if (!supabase) return { status: 'error', message: MESSAGES.unavailable, at: at() };
  const { data, error } = await supabase.rpc('set_matching_consent' as never, { p_on: choice === 'on' } as never);
  if (error) {
    if (error.code === '42501') redirect('/sign-in?next=%2Fsettings%2Fprivacy');
    if (error.code === '55000') redirect('/onboarding');
    return { status: 'error', message: error.code === '22023' ? MESSAGES.invalid : MESSAGES.unavailable, at: at() };
  }
  revalidatePath('/settings/privacy');
  return { status: 'saved', on: parseConsent(data).on, at: at() };
}
