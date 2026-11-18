/**
 * Which roles a signed-in person holds right now (batch B2). Pure, so the data access layer and the
 * database role matrix can be checked against the same rule (tests/db/fixtures/role-matrix.mjs).
 *
 * The rule matches `authz.has_role()` in the database (migration 20261118120000):
 *   - a role counts only while its assignment is not revoked (the caller passes active rows only);
 *   - Guild roles count only on a session that passed MFA (`aal2` in the verified token, R-04);
 *   - unknown values are ignored: roles are never taken from user input, metadata or the client.
 * The database stays the source of truth (RLS); this only shapes what the interface offers.
 */
import { GUILD_ROLES, type Role } from './routes.ts';

export const ASSIGNABLE_ROLES: readonly Role[] = ['reviewer', ...GUILD_ROLES];
const KNOWN = new Set<string>(ASSIGNABLE_ROLES);
const GUILD = new Set<string>(GUILD_ROLES);

export function effectiveRoles(activeRoles: readonly unknown[], aal: unknown): Role[] {
  const mfa = aal === 'aal2';
  const out = new Set<Role>();
  for (const r of activeRoles) {
    if (typeof r !== 'string' || !KNOWN.has(r)) continue;
    if (GUILD.has(r) && !mfa) continue;
    out.add(r as Role);
  }
  return [...out].sort();
}
