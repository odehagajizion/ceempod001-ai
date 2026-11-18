import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { isFreshRecovery, safeNext } from '@/lib/auth/policy';
import { createAuthClient } from '@/lib/supabase/server';
import type { Role } from './routes';

/**
 * The person viewing the app: the data access layer's session check (batch C1).
 *
 * The session is confirmed with the auth service (getUser), never read from the cookie alone. Roles stay
 * empty until batch B2 reads them from role assignments on the server. They are NEVER taken from user or
 * app metadata, the request or the client, so nobody can grant themselves a role.
 */
export interface Viewer {
  signedIn: boolean;
  roles: readonly Role[];
  /** The account id. Present only when signed in. */
  userId?: string;
  /** Shown to the account holder only (account menu). */
  email?: string;
}

const SIGNED_OUT: Viewer = { signedIn: false, roles: [] };

export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createAuthClient();
  if (!supabase) return SIGNED_OUT;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return SIGNED_OUT;
  return { signedIn: true, roles: [], userId: data.user.id, email: data.user.email ?? undefined };
});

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
