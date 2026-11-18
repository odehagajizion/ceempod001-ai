'use server';

import { redirect } from 'next/navigation';
import { MFA_MESSAGES, isTotpCode, isVerifiedTotp, ownFactor, type MfaFailure } from '@/lib/auth/mfa';
import { safeNext } from '@/lib/auth/policy';
import { authThrottle } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';
import { currentAal, requireViewer } from '@/lib/viewer';

/**
 * MFA actions (MFA spec v3 §3). Every call runs on the server with the session in the HTTP-only cookies;
 * Supabase writes the new session cookies (aal2 after a verification) through the server client.
 *
 * Only three things are read from the form: a 6-digit code, a factor id (always checked against the
 * member's OWN factors from the Auth service) and `next` (checked by safeNext). Assurance level and factor
 * status are never taken from the form or the client. Messages are fixed; the Auth service's error text
 * never reaches the page. Authorization itself is enforced by the database (authz.has_role, migration
 * 20261121120000); these actions only make enrolment, step-up and removal possible.
 */
export type MfaFormState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  | { status: 'enrolling'; factorId: string; qr: string; secret: string; message?: string };

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.trim() : '');
const fail = (f: MfaFailure): MfaFormState => ({ status: 'error', message: MFA_MESSAGES[f] });
const throttleKey = (userId: string) => `mfa:${userId}`;

/** Maps an Auth service error to a fixed failure: 429 is a rate limit, other 4xx a bad code. */
function codeFailure(error: { status?: number } | null): MfaFailure {
  if (!error) return 'unavailable';
  if (error.status === 429) return 'rate-limited';
  if (typeof error.status === 'number' && error.status >= 400 && error.status < 500) return 'bad-code';
  return 'unavailable';
}

/** Starts adding an authenticator app: refuses if one is already verified; clears unfinished ones. */
export async function startEnrolmentAction(): Promise<MfaFormState> {
  await requireViewer('/settings/security');
  const supabase = await createAuthClient();
  if (!supabase) return fail('not-configured');
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error || !listed.data) return fail('unavailable');
  if (listed.data.all.some(isVerifiedTotp)) return fail('already-enrolled');
  for (const f of listed.data.all) {
    if (f.factor_type === 'totp' && f.status === 'unverified') {
      const removed = await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (removed.error) return fail('unavailable');
    }
  }
  const enrolled = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Authenticator app',
    issuer: 'Ceempod',
  });
  if (enrolled.error || !enrolled.data) return fail('unavailable');
  // Shown once, for display only: never stored, logged or put in a URL.
  return {
    status: 'enrolling',
    factorId: enrolled.data.id,
    qr: enrolled.data.totp.qr_code,
    secret: enrolled.data.totp.secret,
  };
}

/** Confirms a new authenticator app with its first code; the session becomes aal2. */
export async function confirmEnrolmentAction(prev: MfaFormState, form: FormData): Promise<MfaFormState> {
  const viewer = await requireViewer('/settings/security');
  if (prev.status !== 'enrolling') return fail('not-found');
  const again = (f: MfaFailure): MfaFormState => ({ ...prev, message: MFA_MESSAGES[f] });
  const code = text(form.get('code'));
  if (!isTotpCode(code)) return again('bad-code');
  const key = throttleKey(viewer.userId ?? '');
  if (authThrottle.blocked('mfaPerAccount', key)) return again('rate-limited');
  const supabase = await createAuthClient();
  if (!supabase) return fail('not-configured');
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error || !listed.data) return again('unavailable');
  const factor = ownFactor(listed.data.all, prev.factorId);
  if (!factor || factor.factor_type !== 'totp' || factor.status !== 'unverified') return fail('not-found');
  const verified = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (verified.error) {
    const failure = codeFailure(verified.error);
    if (failure === 'bad-code') authThrottle.record('mfaPerAccount', key);
    return again(failure);
  }
  authThrottle.clear('mfaPerAccount', key);
  redirect('/settings/security?added=1');
}

/** Abandons an unfinished enrolment (the factor is still unverified and grants nothing). */
export async function cancelEnrolmentAction(form: FormData): Promise<void> {
  await requireViewer('/settings/security');
  const supabase = await createAuthClient();
  if (supabase) {
    const listed = await supabase.auth.mfa.listFactors();
    const factor = listed.data ? ownFactor(listed.data.all, form.get('factorId')) : null;
    if (factor && factor.factor_type === 'totp' && factor.status === 'unverified') {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }
  redirect('/settings/security');
}

/** Step-up: a code from the verified authenticator app raises this session to aal2, then continues. */
export async function stepUpAction(_: MfaFormState, form: FormData): Promise<MfaFormState> {
  const next = safeNext(form.get('next'));
  const viewer = await requireViewer('/auth/mfa');
  const code = text(form.get('code'));
  if (!isTotpCode(code)) return fail('bad-code');
  const key = throttleKey(viewer.userId ?? '');
  if (authThrottle.blocked('mfaPerAccount', key)) return fail('rate-limited');
  const supabase = await createAuthClient();
  if (!supabase) return fail('not-configured');
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error || !listed.data) return fail('unavailable');
  const factor = listed.data.all.find(isVerifiedTotp);
  if (!factor) return fail('no-factor');
  const verified = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (verified.error) {
    const failure = codeFailure(verified.error);
    if (failure === 'bad-code') authThrottle.record('mfaPerAccount', key);
    return fail(failure);
  }
  authThrottle.clear('mfaPerAccount', key);
  redirect(next);
}

/**
 * Removes an authenticator app. Supabase requires an aal2 session; without one the member steps up first.
 * The session is refreshed straight away so the token drops to aal1; the database already denies Guild
 * access the moment no bound verified factor remains, whether or not this refresh succeeds.
 */
export async function removeFactorAction(_: MfaFormState, form: FormData): Promise<MfaFormState> {
  await requireViewer('/settings/security');
  if ((await currentAal()) !== 'aal2') redirect('/auth/mfa?next=%2Fsettings%2Fsecurity');
  const supabase = await createAuthClient();
  if (!supabase) return fail('not-configured');
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error || !listed.data) return fail('unavailable');
  const factor = ownFactor(listed.data.all, form.get('factorId'));
  if (!factor) return fail('not-found');
  const removed = await supabase.auth.mfa.unenroll({ factorId: factor.id });
  if (removed.error) return fail(removed.error.status === 403 ? 'step-up-required' : 'unavailable');
  await supabase.auth.refreshSession();
  redirect('/settings/security?removed=1');
}
