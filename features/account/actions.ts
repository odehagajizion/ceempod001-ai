'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authConfig, clientIpHeader } from '@/lib/auth/config';
import {
  FAILED_SIGN_IN_MIN_MS,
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
import { accountClientKey, accountKey, authThrottle, clientAddress } from '@/lib/auth/throttle';
import {
  SIGN_UP_CLOSED,
  openDeclarations,
  readDeclarations,
  type DeclarationErrors,
} from '@/lib/legal/declarations';
import { createAuthClient } from '@/lib/supabase/server';
import { hasFreshRecovery } from '@/lib/viewer';

/**
 * Account actions (batch C1). Each one validates on the server (the browser checks are a convenience),
 * talks to the auth service with the publishable key only, and returns a fixed message: the service's own
 * error text, the password and any account detail never reach the page or the logs.
 *
 * Rate limits: Ceempod's own limits (lib/auth/throttle.ts, pilot thresholds approved under GAP-25) are
 * checked first; the auth service's own limits still apply behind them. Either shows "too many attempts".
 */
export type AuthFormState =
  | { status: 'idle' }
  | {
      status: 'error';
      message?: string;
      fields?: CredentialErrors & DeclarationErrors;
      email?: string;
      /** The declaration boxes that were ticked, so a refused form keeps them (L2). */
      ticked?: string[];
    }
  | { status: 'check-email'; email?: string }
  | { status: 'sent' }
  | { status: 'updated' };

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');
const failed = (f: AuthFailure, email?: string): AuthFormState => ({
  status: 'error',
  message: FAILURE_MESSAGES[f],
  email,
});

/** The visitor's address, only from the header the host is trusted to set (null when none is configured). */
async function visitor(): Promise<string | null> {
  const h = await headers();
  return clientAddress(clientIpHeader(), (name) => h.get(name));
}

/**
 * The link in an email comes back to /auth/callback on this site. The origin is SITE_URL from the server's
 * settings, never the request's Origin or Host headers, which a direct request can set to anything.
 * authConfig() is null without SITE_URL, so no email is ever sent with a link built from the request.
 */
function callbackUrl(siteUrl: string, next: string): string {
  return `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form.get('email')).trim();
  const password = text(form.get('password'));
  const fields = validateCredentials('sign-in', email, password);
  if (hasErrors(fields)) return { status: 'error', fields, email };
  const supabase = await createAuthClient();
  if (!supabase) return failed('not-configured', email);
  const account = accountKey(email);
  const client = await visitor();
  const accountFromClient = accountClientKey(account, client);
  // The attempt is counted as a failure BEFORE the auth service is asked, atomically across the three
  // limits, so simultaneous attempts cannot all slip past the limit before any failure is recorded.
  const reservation = authThrottle.reserve([
    ['signInPerAccountClient', accountFromClient],
    ['signInPerAccount', account],
    ['signInPerClient', client],
  ]);
  if (!reservation) return failed('rate-limited', email);
  let failure: AuthFailure | null = null;
  const started = Date.now();
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) failure = classifyAuthError(error);
  } finally {
    // Only a wrong email or password stays counted (confirmed). A success, the service's own rate limit or an
    // outage is given back (released), exactly as these were never counted before.
    if (failure === 'invalid-credentials') authThrottle.confirm(reservation);
    else authThrottle.release(reservation);
  }
  if (failure) {
    // The auth service answers a wrong password for a real account more slowly than an unknown address
    // (it only hashes for real accounts; measured on the local stack: about 60 ms against 2 ms, C1 check
    // V16). Every failed sign-in therefore takes at least FAILED_SIGN_IN_MIN_MS, so timing does not reveal
    // which addresses have accounts.
    await new Promise((r) =>
      setTimeout(r, Math.max(0, started + FAILED_SIGN_IN_MIN_MS - Date.now())),
    );
    return failed(failure, email);
  }
  // Only this address's completed failures are cleared: attempts still in flight stay counted, and failures
  // from elsewhere still count toward the account-wide limit.
  authThrottle.clear('signInPerAccountClient', accountFromClient);
  redirect(safeNext(form.get('next')));
}

/** The auth service's minimum interval between emails to one existing account (max_frequency). */
const isEmailInterval = (error: { code?: unknown } | null) =>
  error?.code === 'over_email_send_rate_limit';

/** Counts one account email (sign-up or reset); false when the address or the visitor has used them up. */
async function allowEmail(email: string): Promise<boolean> {
  const account = accountKey(email);
  const client = await visitor();
  if (
    authThrottle.blocked('emailPerAccount', account) ||
    authThrottle.blocked('emailPerClient', client)
  )
    return false;
  authThrottle.record('emailPerAccount', account);
  authThrottle.record('emailPerClient', client);
  return true;
}

export async function signUpAction(_: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form.get('email')).trim();
  const password = text(form.get('password'));
  // L2: no account without the three declarations, and none at all while the required policies are not published.
  // Checked here, on the server, so a direct request to this action cannot skip them. They are recorded after the
  // email address is confirmed (onboarding's last step), against the same versions.
  const declarations = openDeclarations();
  if (!declarations) return { status: 'error', message: SIGN_UP_CLOSED, email };
  const ticked = declarations.map((d) => d.field).filter((f) => form.get(f) === 'yes');
  const declared = readDeclarations(form, declarations);
  const fields = {
    ...validateCredentials('sign-up', email, password),
    ...(declared.ok ? {} : declared.errors),
  };
  if (hasErrors(fields)) return { status: 'error', fields, email, ticked };
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase) return failed('not-configured', email);
  if (!(await allowEmail(email))) return failed('rate-limited', email);
  // No metadata is sent: roles and participation are never set from the sign-up form.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: callbackUrl(config.siteUrl, '/onboarding') },
  });
  if (error) {
    const failure = classifyAuthError(error);
    // An address that already has an account gets exactly the answer a new address gets. (With email
    // confirmation on, the auth service itself answers that way; this covers it being switched off.)
    if (failure === 'account-exists') return { status: 'check-email', email };
    // The service's per-address email interval only applies to addresses that already have an account, so
    // reporting it would reveal them (C1 check V7). It gets the neutral answer too.
    if (isEmailInterval(error)) return { status: 'check-email', email };
    return failed(failure, email);
  }
  // With email confirmation on (required for launch), there is no session until the link is opened.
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
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase) return failed('not-configured', email);
  if (!(await allowEmail(email))) return failed('rate-limited', email);
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: callbackUrl(config.siteUrl, '/reset-password'),
  });
  // Only a rate limit that does not depend on the address is reported (the service's per-IP limit; Ceempod's
  // own address-count limit is checked above). Any other outcome, including the service's per-address email
  // interval, which only applies to existing accounts (C1 check V7), looks the same, so this form cannot be
  // used to find out which addresses have accounts.
  if (error && !isEmailInterval(error) && classifyAuthError(error) === 'rate-limited')
    return failed('rate-limited', email);
  return { status: 'sent' };
}

/**
 * Sets a new password. Only a session opened from a reset link in the last few minutes may do this
 * (hasFreshRecovery): being signed in is not enough, so a borrowed or stolen session cannot be turned
 * into a permanent takeover. Afterwards every other session of the account is signed out.
 */
export async function updatePasswordAction(
  _: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const password = text(form.get('password'));
  const fields = validateNewPassword(password, text(form.get('confirm')));
  if (hasErrors(fields)) return { status: 'error', fields };
  const supabase = await createAuthClient();
  if (!supabase) return failed('not-configured');
  if (!(await hasFreshRecovery())) redirect('/sign-in?reason=link-expired');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return failed(classifyAuthError(error));
  // The password is already changed; a failure here only leaves other devices signed in until they expire.
  await supabase.auth.signOut({ scope: 'others' });
  return { status: 'updated' };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createAuthClient();
  // Ends this device's session with the auth service and clears its cookies.
  if (supabase) await supabase.auth.signOut({ scope: 'local' });
  redirect('/sign-in?reason=signed-out');
}
