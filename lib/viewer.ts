import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { isFreshRecovery, safeNext } from '@/lib/auth/policy';
import { createAuthClient } from '@/lib/supabase/server';
import { hasVerifiedTotp } from '@/lib/auth/mfa';
import { effectiveRoles, needsGuildStepUp } from './roles';
import { parseCategory, type AccountCategory } from './registration';
import type { Role } from './routes';

/**
 * The person viewing the app: the data access layer's session check (batch C1) and roles (batch B2).
 *
 * The session is confirmed with the auth service (getUser), never read from the cookie alone. Roles come
 * from the viewer's own active rows in `role_assignments`, read as the viewer (RLS applies), and Guild
 * roles count only when the verified token says the session passed MFA (aal2, R-04). They are NEVER taken
 * from user or app metadata, the request or the client, so nobody can grant themselves a role.
 *
 * Read once per request (React `cache`), never cached across requests: a revoked role stops counting on
 * the next request. The database (RLS and authz.has_role) stays the enforcement point; this only decides
 * what the interface offers.
 */
export interface Viewer {
  signedIn: boolean;
  roles: readonly Role[];
  /** The account id. Present only when signed in. */
  userId?: string;
  /** Shown to the account holder only (account menu). */
  email?: string;
  /** The member has a verified TOTP factor (from the Auth service, MFA spec v3). */
  verifiedTotp?: boolean;
  /** Holds an active Guild assignment but this session has not passed MFA: Guild routes ask for step-up. */
  stepUpRequired?: boolean;
  /** The member's own time zone (members.time_zone, C2); undefined when unknown or unreadable. */
  timeZone?: string;
  /** Onboarding finished (members.onboarding_completed_at, C2); undefined when unreadable. */
  onboardingComplete?: boolean;
  /** R1: registration is complete (a category is set, or onboarding finished before R1); undefined when unreadable. */
  registered?: boolean;
  /** R1: how they said they were joining; undefined when not chosen or unreadable. Grants nothing. */
  category?: AccountCategory;
  /** L3a: when the member asked to close their account (members.closing_at); undefined when not closing. */
  closingAt?: string;
}

const SIGNED_OUT: Viewer = { signedIn: false, roles: [] };

export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createAuthClient();
  if (!supabase) return SIGNED_OUT;
  const { data, error } = await supabase.auth.getUser();
  // R1: an identity whose email address is not confirmed is not a signed-in person, whatever its cookie says.
  if (error || !data.user?.email_confirmed_at) return SIGNED_OUT;
  const userId = data.user.id;
  // Factor state from the Auth service's answer to getUser (fresh on every request), never from the token.
  const verifiedTotp = hasVerifiedTotp(data.user.factors);
  const [access, member] = await Promise.all([
    readRoles(supabase, userId, verifiedTotp),
    readMember(supabase, userId),
  ]);
  return {
    signedIn: true,
    roles: access.roles,
    userId,
    email: data.user.email ?? undefined,
    verifiedTotp,
    stepUpRequired: access.stepUpRequired,
    ...member,
  };
});

type AuthClient = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;

/** The member's own settings row (RLS: own row only). On any error, nothing: callers treat it as unknown. */
async function readMember(
  supabase: AuthClient,
  userId: string,
): Promise<Pick<Viewer, 'timeZone' | 'onboardingComplete' | 'registered' | 'category' | 'closingAt'>> {
  const { data, error } = await supabase
    .from('members')
    .select('time_zone, onboarding_completed_at, closing_at, account_category')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return {};
  return {
    timeZone: typeof data.time_zone === 'string' && data.time_zone ? data.time_zone : undefined,
    onboardingComplete: data.onboarding_completed_at !== null,
    registered: data.account_category !== null || data.onboarding_completed_at !== null,
    category: parseCategory(data.account_category) ?? undefined,
    closingAt: typeof data.closing_at === 'string' ? data.closing_at : undefined,
  };
}

/** The viewer's roles; on any error, none (fail closed: the interface offers less, never more). */
async function readRoles(
  supabase: AuthClient,
  userId: string,
  verifiedTotp: boolean,
): Promise<{ roles: Role[]; stepUpRequired: boolean }> {
  const none = { roles: [], stepUpRequired: false };
  const [rows, claims] = await Promise.all([
    supabase.from('role_assignments').select('role').eq('member_id', userId).is('revoked_at', null),
    supabase.auth.getClaims(),
  ]);
  if (rows.error || !rows.data || claims.error || !claims.data) return none;
  if (claims.data.claims.sub !== userId) return none;
  const active = rows.data.map((r: { role: unknown }) => r.role);
  return {
    roles: effectiveRoles(active, claims.data.claims.aal, verifiedTotp),
    stepUpRequired: needsGuildStepUp(active, claims.data.claims.aal),
  };
}

/** The session's assurance level from the verified token ('aal1' when unknown: fail closed). */
export async function currentAal(): Promise<'aal1' | 'aal2'> {
  const supabase = await createAuthClient();
  if (!supabase) return 'aal1';
  const { data, error } = await supabase.auth.getClaims();
  return !error && data?.claims.aal === 'aal2' ? 'aal2' : 'aal1';
}

/**
 * True only when this session was opened from a password-reset link in the last few minutes. Read from
 * the session's verified token claims (getClaims checks the token with the auth service or its signing
 * keys), never from the cookie alone. Used by /reset-password and the action that changes the password.
 */
export async function hasFreshRecovery(): Promise<boolean> {
  const supabase = await createAuthClient();
  if (!supabase) return false;
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return false;
  return isFreshRecovery(data.claims.amr, Math.floor(Date.now() / 1000));
}

/** For layouts, pages and actions that need a session: redirects to sign-in without one. */
export async function requireViewer(next?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer.signedIn) {
    redirect(next ? `/sign-in?next=${encodeURIComponent(safeNext(next))}` : '/sign-in');
  }
  return viewer;
}
