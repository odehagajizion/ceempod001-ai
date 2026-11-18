/**
 * MFA rules shared by the server actions, pages and tests (MFA spec v3). Pure: no network, no secrets.
 *
 * Only TOTP counts (M-1). Factor state always comes from the Auth service (`getUser().user.factors` or
 * `mfa.listFactors()`), never from the form or the client. Messages are fixed: the Auth service's own error
 * text never reaches the page.
 */

/** A factor as the Auth service returns it (only the fields used here). */
export interface FactorLike {
  id: unknown;
  factor_type: unknown;
  status: unknown;
}

/** Exactly six digits (TOTP codes; spec §3). */
export const TOTP_CODE = /^\d{6}$/;
export const isTotpCode = (value: unknown): value is string =>
  typeof value === 'string' && TOTP_CODE.test(value);

export const isVerifiedTotp = (f: FactorLike) => f.factor_type === 'totp' && f.status === 'verified';

/** Whether any verified TOTP factor exists. Unknown or malformed input counts as none (fail closed). */
export function hasVerifiedTotp(factors: unknown): boolean {
  return Array.isArray(factors) && factors.some((f) => !!f && typeof f === 'object' && isVerifiedTotp(f as FactorLike));
}

/** The member's own factor with this id, if any (a factor id from the form is never trusted alone). */
export function ownFactor<T extends FactorLike>(factors: readonly T[] | null | undefined, id: unknown): T | null {
  if (typeof id !== 'string' || !factors) return null;
  return factors.find((f) => f.id === id) ?? null;
}

export type MfaFailure =
  | 'bad-code'
  | 'rate-limited'
  | 'not-configured'
  | 'unavailable'
  | 'already-enrolled'
  | 'no-factor'
  | 'step-up-required'
  | 'not-found';

/** Fixed, plain-language messages (placeholder copy until a design board exists, NEW-33). */
export const MFA_MESSAGES: Record<MfaFailure, string> = {
  'bad-code': 'That code didn’t work. Codes change every 30 seconds; enter the current one.',
  'rate-limited': 'Too many attempts. Wait a few minutes, then try again.',
  'not-configured': 'Security settings are not available on this server.',
  unavailable: 'Security settings could not be reached. Try again shortly.',
  'already-enrolled': 'You already have an authenticator app. Remove it first to add a new one.',
  'no-factor': 'Add an authenticator app first.',
  'step-up-required': 'Confirm it’s you with your authenticator app first.',
  'not-found': 'That authenticator app was not found on your account.',
};
