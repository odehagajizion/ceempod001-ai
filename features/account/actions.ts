'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authConfig, clientIpHeader, turnstileSiteKey } from '@/lib/auth/config';
import { logAuthEvent } from '@/lib/auth/events';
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
  readDeclarations,
  type DeclarationErrors,
} from '@/lib/legal/declarations';
import { signUpDeclarations } from '@/lib/legal/sign-up';
import {
  parseCategory,
  readRegistration,
  validateRegistration,
  type RegistrationDetails,
  type RegistrationErrors,
} from '@/lib/registration';
import { keepDraft } from '@/lib/registration-data';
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
      fields?: CredentialErrors & DeclarationErrors & RegistrationErrors;
      email?: string;
      /** The declaration boxes that were ticked, so a refused form keeps them (L2). */
      ticked?: string[];
      /** What was typed at sign-up, so a refused form keeps it (R1). Never the password. */
      values?: RegistrationDetails;
    }
  | { status: 'check-email'; email?: string }
  | { status: 'sent' }
  | { status: 'updated' };

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');
const failed = (f: AuthFailure, email?: string): AuthFormState => {
  if (f === 'rate-limited') logAuthEvent('rate-limited');
  if (f === 'captcha') logAuthEvent('captcha-refused');
  return { status: 'error', message: FAILURE_MESSAGES[f], email };
};

/**
 * The CAPTCHA token from the form (R1). Supabase Auth checks it with the provider; this only refuses a form that has
 * none, before anything is sent or counted. With no site key configured there is no CAPTCHA: token undefined.
 */
function captcha(form: FormData): { ok: boolean; token?: string } {
  if (!turnstileSiteKey()) return { ok: true };
  const token = text(form.get('cf-turnstile-response'));
  return token && token.length <= 2048 ? { ok: true, token } : { ok: false };
}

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
  const challenge = captcha(form);
  if (!challenge.ok) return failed('captcha', email);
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
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: challenge.token },
    });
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
  // R1: only the two known categories. It is what the person says they are, and gives no access.
  const category = parseCategory(form.get('category')) ?? 'individual';
  const values = { ...readRegistration(form, category), orgEmail: category === 'organisation' ? email.toLowerCase() : '' };
  // L2: no account without the three declarations, and none at all while sign-up is closed.
  // Checked here, on the server, so a direct request to this action cannot skip them. They are recorded after the
  // email address is confirmed (onboarding's last step), against the same versions.
  const declarations = signUpDeclarations();
  if (!declarations) return { status: 'error', message: SIGN_UP_CLOSED, email, values };
  const ticked = declarations.map((d) => d.field).filter((f) => form.get(f) === 'yes');
  const declared = readDeclarations(form, declarations);
  const fields = {
    // With email sign-up the organisation's official address is the sign-in address: one field, one message.
    ...{ ...validateRegistration(values), orgEmail: undefined },
    ...validateCredentials('sign-up', email, password),
    ...(declared.ok ? {} : declared.errors),
  };
  if (!declared.ok || Object.values(fields).some(Boolean))
    return { status: 'error', fields, email, ticked, values };
  const refuse = (f: AuthFailure): AuthFormState => ({ ...failed(f, email), ticked, values }) as AuthFormState;
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase) return refuse('not-configured');
  const challenge = captcha(form);
  if (!challenge.ok) return refuse('captcha');
  if (!(await allowEmail(email))) return refuse('rate-limited');
  // Kept in this browser only, for every address alike, so the answer does not show whether it has an account.
  await keepDraft({ via: 'email', email, details: values, versions: declared.versions });
  // No metadata is sent: the category, roles and participation are never read from it.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: callbackUrl(config.siteUrl, '/onboarding'),
      captchaToken: challenge.token,
    },
  });
  if (error) {
    const failure = classifyAuthError(error);
    // An address that already has an account gets exactly the answer a new address gets. (With email
    // confirmation on, the auth service itself answers that way; this covers it being switched off.)
    if (failure === 'account-exists') return { status: 'check-email', email };
    // The service's per-address email interval only applies to addresses that already have an account, so
    // reporting it would reveal them (C1 check V7). It gets the neutral answer too.
    if (isEmailInterval(error)) return { status: 'check-email', email };
    return refuse(failure);
  }
  // With email confirmation on there is no session until the link is opened. A session here means confirmation is
  // switched off in the Supabase project: nobody has proved the address is theirs, so the session is refused (R1).
  if (data.session) {
    logAuthEvent('confirmation-switched-off');
    await supabase.auth.signOut({ scope: 'local' });
    return refuse('unavailable');
  }
  return { status: 'check-email', email };
}

export type ResendState = { status: 'idle' } | { status: 'sent' } | { status: 'error'; message: string };

/**
 * Sends the confirmation email again (R1). Counted with the sign-up and reset emails for the address, so it cannot be
 * used to flood someone. Every outcome that depends on the address gets the same answer.
 */
export async function resendConfirmationAction(_: ResendState, form: FormData): Promise<ResendState> {
  const refuse = (f: AuthFailure): ResendState => {
    failed(f);
    return { status: 'error', message: FAILURE_MESSAGES[f] };
  };
  const email = text(form.get('email')).trim();
  if (validateEmail(email)) return refuse('unavailable');
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase) return refuse('not-configured');
  const challenge = captcha(form);
  if (!challenge.ok) return refuse('captcha');
  if (!(await allowEmail(email))) return refuse('rate-limited');
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo: callbackUrl(config.siteUrl, '/onboarding'),
      captchaToken: challenge.token,
    },
  });
  if (error && !isEmailInterval(error)) {
    const failure = classifyAuthError(error);
    if (failure === 'rate-limited' || failure === 'captcha') return refuse(failure);
  }
  return { status: 'sent' };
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
  const challenge = captcha(form);
  if (!challenge.ok) return failed('captcha', email);
  if (!(await allowEmail(email))) return failed('rate-limited', email);
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: callbackUrl(config.siteUrl, '/reset-password'),
    captchaToken: challenge.token,
  });
  // Only a rate limit that does not depend on the address is reported (the service's per-IP limit; Ceempod's
  // own address-count limit is checked above). Any other outcome, including the service's per-address email
  // interval, which only applies to existing accounts (C1 check V7), looks the same, so this form cannot be
  // used to find out which addresses have accounts.
  if (error && !isEmailInterval(error) && classifyAuthError(error) === 'rate-limited')
    return failed('rate-limited', email);
  // The CAPTCHA answer does not depend on the address either.
  if (error && classifyAuthError(error) === 'captcha') return failed('captcha', email);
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
