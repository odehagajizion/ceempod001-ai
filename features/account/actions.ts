'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  FAILURE_MESSAGES,
  classifyAuthError,
  hasErrors,
  safeNext,
  validateCredentials,
  validateEmail,
  validateNewPassword,
  type AuthFailure,
  type CredentialErrors,
} from '@/lib/auth/policy';
import { createAuthClient } from '@/lib/supabase/server';

/**
 * Account actions (batch C1). Each one validates on the server (the browser checks are a convenience),
 * talks to the auth service with the publishable key only, and returns a fixed message: the service's own
 * error text, the password and any account detail never reach the page or the logs.
 *
 * Rate limits are the auth service's own (GAP-25 decides Ceempod's thresholds); a 429 shows a plain
 * "too many attempts" message.
 */
export type AuthFormState =
  | { status: 'idle' }
  | { status: 'error'; message?: string; fields?: CredentialErrors; email?: string }
  | { status: 'check-email'; email?: string }
  | { status: 'sent' }
  | { status: 'updated' };

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');
const failed = (f: AuthFailure, email?: string): AuthFormState => ({
  status: 'error',
  message: FAILURE_MESSAGES[f],
  email,
});

/**
 * The link in an email comes back to /auth/callback on this site. The origin is the one the browser sent
 * with this action (Next.js refuses actions whose Origin does not match the host), and the auth service
 * only accepts redirect URLs on its own allow-list.
 */
async function callbackUrl(next: string): Promise<string | undefined> {
  const origin = (await headers()).get('origin');
  if (!origin || !/^https?:\/\/[^/]+$/.test(origin)) return undefined;
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form.get('email')).trim();
  const password = text(form.get('password'));
  const fields = validateCredentials('sign-in', email, password);
  if (hasErrors(fields)) return { status: 'error', fields, email };
  const supabase = await createAuthClient();
  if (!supabase) return failed('not-configured', email);
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return failed(classifyAuthError(error), email);
  redirect(safeNext(form.get('next')));
}

export async function signUpAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form.get('email')).trim();
  const password = text(form.get('password'));
  const fields = validateCredentials('sign-up', email, password);
  if (hasErrors(fields)) return { status: 'error', fields, email };
  const supabase = await createAuthClient();
  if (!supabase) return failed('not-configured', email);
  // No metadata is sent: roles and participation are never set from the sign-up form.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: await callbackUrl('/onboarding') },
  });
  if (error) return failed(classifyAuthError(error), email);
  // With email confirmation on, there is no session yet. The same answer is given whether or not the
  // address already had an account.
  if (!data.session) return { status: 'check-email', email };
  redirect('/onboarding');
}

export async function requestPasswordResetAction(
  _: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const email = text(form.get('email')).trim();
  const emailError = validateEmail(email);
  if (emailError) return { status: 'error', fields: { email: emailError }, email };
  const supabase = await createAuthClient();
  if (!supabase) return failed('not-configured', email);
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: await callbackUrl('/reset-password'),
  });
  // Only a rate limit is reported. Any other outcome looks the same, so this form cannot be used to
  // find out which addresses have accounts.
  if (error && classifyAuthError(error) === 'rate-limited') return failed('rate-limited', email);
  return { status: 'sent' };
}

export async function updatePasswordAction(
  _: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const password = text(form.get('password'));
  const fields = validateNewPassword(password, text(form.get('confirm')));
  if (hasErrors(fields)) return { status: 'error', fields };
  const supabase = await createAuthClient();
  if (!supabase) return failed('not-configured');
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/sign-in?reason=link-expired');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return failed(classifyAuthError(error));
  return { status: 'updated' };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createAuthClient();
  // Ends this device's session with the auth service and clears its cookies.
  if (supabase) await supabase.auth.signOut({ scope: 'local' });
  redirect('/sign-in?reason=signed-out');
}
