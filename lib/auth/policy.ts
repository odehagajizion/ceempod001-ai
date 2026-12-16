/**
 * Authentication rules shared by the proxy, the server actions and the forms (batch C1).
 * Pure functions only: no network, no cookies, no environment. Unit-tested in tests/unit/auth.test.ts.
 */
import { ROUTES } from '../routes.ts';

export type AuthMode = 'sign-in' | 'sign-up';

/** Ceempod's own minimum; stricter than the auth service's floor. */
export const MIN_PASSWORD = 12;
/** Supabase Auth hashes passwords with bcrypt, which ignores bytes after 72. Refuse rather than truncate. */
export const MAX_PASSWORD_BYTES = 72;
export const MAX_EMAIL = 254;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CredentialErrors {
  email?: string;
  password?: string;
  confirm?: string;
}

export function validateEmail(email: string): string | undefined {
  const e = email.trim();
  if (!EMAIL.test(e) || e.length > MAX_EMAIL) return 'Enter an email address like name@example.com.';
  return undefined;
}

function newPasswordError(password: string): string | undefined {
  if (password === '') return 'Enter a password.';
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES)
    return 'Use a shorter password (at most 72 characters).';
  return undefined;
}

export function validateCredentials(mode: AuthMode, email: string, password: string): CredentialErrors {
  const errors: CredentialErrors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (mode === 'sign-up') {
    const p = newPasswordError(password);
    if (p) errors.password = p;
  } else if (password === '') errors.password = 'Enter your password.';
  return errors;
}

export function validateNewPassword(password: string, confirm: string): CredentialErrors {
  const errors: CredentialErrors = {};
  const p = newPasswordError(password);
  if (p) errors.password = p;
  else if (confirm !== password) errors.confirm = 'The two passwords do not match.';
  return errors;
}

export const hasErrors = (e: CredentialErrors) => Object.keys(e).length > 0;

/** Fixed notice codes for the sign-in page. Anything else shows nothing and is never echoed. */
export const NOTICE_REASONS = ['expired', 'signed-out', 'link-expired', 'google-failed'] as const;
export type NoticeReason = (typeof NOTICE_REASONS)[number];
export function noticeReason(value: unknown): NoticeReason | null {
  return typeof value === 'string' && (NOTICE_REASONS as readonly string[]).includes(value)
    ? (value as NoticeReason)
    : null;
}

/** Pages a signed-in person has no reason to see; they go to Home (or `next`) instead. */
export const AUTH_ONLY_PATHS = ['/sign-in', '/sign-up', '/forgot-password'] as const;

/**
 * Top-level paths that need a session: every app, account, Guild and onboarding route in the route map.
 * Deeper paths (/pods/abc/project) are covered by their first segment.
 */
const PROTECTED_AREAS = new Set(['member', 'account', 'guild', 'reviewer', 'onboarding']);
export const PROTECTED_PREFIXES: readonly string[] = [
  ...new Set(
    Object.values(ROUTES)
      .filter((r) => PROTECTED_AREAS.has(r.area))
      .map((r) => '/' + r.href.split('/')[1]),
  ),
].sort();

const under = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + '/');

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => under(pathname, p));
}

export function isAuthOnlyPath(pathname: string): boolean {
  return (AUTH_ONLY_PATHS as readonly string[]).includes(pathname);
}

/**
 * Where to go after signing in. Only same-site paths are accepted: no other origins, no protocol-relative
 * (`//x`) or backslash tricks, no control characters, nothing that leads back into the auth pages.
 */
export function safeNext(value: unknown, fallback = '/home'): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  // Control characters and backslashes, raw or percent-encoded, have no place in a Ceempod path.
  if (/[\u0000-\u001f\u007f\\]|%5c|%[01][0-9a-f]|%7f/i.test(value)) return fallback;
  let u: URL;
  try {
    u = new URL(value, 'http://ceempod.invalid');
  } catch {
    return fallback;
  }
  if (u.origin !== 'http://ceempod.invalid') return fallback;
  if (isAuthOnlyPath(u.pathname) || under(u.pathname, '/auth')) return fallback;
  return u.pathname + u.search;
}

/**
 * What went wrong, in categories the person can act on. Messages are deliberately generic: they never say
 * whether an email address has an account, and never pass through the auth service's own text.
 */
export type AuthFailure =
  | 'invalid-credentials'
  | 'email-not-confirmed'
  | 'rate-limited'
  | 'weak-password'
  | 'account-exists'
  | 'same-password'
  | 'captcha'
  | 'not-configured'
  | 'unavailable';

export const FAILURE_MESSAGES: Record<AuthFailure, string> = {
  'invalid-credentials': 'That email address and password do not match an account. Check them and try again.',
  'email-not-confirmed': 'Confirm your email address first, using the link we sent you. Then sign in.',
  'rate-limited': 'Too many attempts. Wait a few minutes, then try again.',
  'weak-password': 'Choose a stronger password: longer, and not one that is widely used.',
  // Never shown on the sign-up form: an address that already has an account gets the same "check your
  // email" answer as a new one (features/account/actions.ts), so sign-up cannot reveal who has an account.
  'account-exists':
    'We could not create an account with those details. If you already have one, sign in or reset your password.',
  'same-password': 'Choose a password you have not used for this account before.',
  captcha: 'We could not confirm that you are not a robot. Complete the check again, then retry.',
  'not-configured': 'Accounts are not open yet. Nothing you entered was sent.',
  unavailable: 'We could not do that just now. Try again in a few minutes.',
};

export function classifyAuthError(error: { code?: unknown; status?: unknown } | null | undefined): AuthFailure {
  const code = typeof error?.code === 'string' ? error.code : '';
  const status = typeof error?.status === 'number' ? error.status : 0;
  if (code === 'invalid_credentials') return 'invalid-credentials';
  if (code === 'email_not_confirmed') return 'email-not-confirmed';
  if (code.startsWith('over_') || status === 429) return 'rate-limited';
  if (code === 'captcha_failed') return 'captcha';
  if (code === 'weak_password') return 'weak-password';
  if (code === 'user_already_exists' || code === 'email_exists') return 'account-exists';
  if (code === 'same_password') return 'same-password';
  return 'unavailable';
}

/**
 * The shortest time a failed sign-in takes, so a wrong password for a real account and an unknown address
 * answer in the same time (C1 check V16). Chosen above the auth service's slowest normal answer.
 */
export const FAILED_SIGN_IN_MIN_MS = 600;

/** How long after opening a reset link the password can be changed. */
export const RECOVERY_WINDOW_SECONDS = 15 * 60;

/**
 * True only for a session that was started by a password-reset link in the last RECOVERY_WINDOW_SECONDS.
 * `amr` is the session's sign-in record from the auth service's verified token claims, where a reset link
 * is recorded as method "recovery". An ordinary signed-in session can never change the password this way.
 */
export function isFreshRecovery(amr: unknown, nowSeconds: number): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((entry: unknown) => {
    const { method, timestamp } = (entry ?? {}) as { method?: unknown; timestamp?: unknown };
    return (
      method === 'recovery' &&
      typeof timestamp === 'number' &&
      timestamp <= nowSeconds + 60 &&
      nowSeconds - timestamp <= RECOVERY_WINDOW_SECONDS
    );
  });
}
