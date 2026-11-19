/**
 * Which roles a signed-in person holds right now (batch B2). Pure, so the data access layer and the
 * database role matrix can be checked against the same rule (tests/db/fixtures/role-matrix.mjs).
 *
 * The rule mirrors `authz.has_role()` in the database (migrations 20261118120000, 20261121120000):
 *   - a role counts only while its assignment is not revoked (the caller passes active rows only);
 *   - Guild roles count only on a session that passed MFA (`aal2` in the verified token, R-04) AND while
 *     the member has a verified TOTP factor (MFA spec v3, M-1/M-5);
 *   - unknown values are ignored: roles are never taken from user input, metadata or the client.
 * The database is stricter still: it counts only the factors bound to the assignment when it was granted
 * (M-10), which this layer cannot see. The database stays the source of truth; this only shapes the interface.
 */
import { GUILD_ROLES, type Role } from './routes.ts';

export const ASSIGNABLE_ROLES: readonly Role[] = ['reviewer', ...GUILD_ROLES];
const KNOWN = new Set<string>(ASSIGNABLE_ROLES);
const GUILD = new Set<string>(GUILD_ROLES);

export function effectiveRoles(activeRoles: readonly unknown[], aal: unknown, verifiedTotp: boolean): Role[] {
  const mfa = aal === 'aal2' && verifiedTotp === true;
  const out = new Set<Role>();
  for (const r of activeRoles) {
    if (typeof r !== 'string' || !KNOWN.has(r)) continue;
    if (GUILD.has(r) && !mfa) continue;
    out.add(r as Role);
  }
  return [...out].sort();
}

/**
 * True when the member holds an active Guild assignment but this session has not passed MFA: Guild routes
 * send them to the step-up page (M-4). Without a verified factor the step-up page explains what to do.
 */
export function needsGuildStepUp(activeRoles: readonly unknown[], aal: unknown): boolean {
  return aal !== 'aal2' && activeRoles.some((r) => typeof r === 'string' && GUILD.has(r));
}
