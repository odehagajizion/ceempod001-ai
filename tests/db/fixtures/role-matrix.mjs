// B2 role matrix: the single list both layers are tested against.
//   - Database: supabase/tests/database/060_role_matrix.test.sql repeats these rows in its `expect` table
//     and asserts RLS and authz.has_role() for each one.
//   - Data access layer: tests/db/guards/role-matrix.test.mjs checks lib/roles.ts (used by getViewer) gives
//     the same roles for each row, and that the SQL file's rows equal these.
// Personas are the local fixture accounts (scripts/db/seed-test-users.mjs, fixed ids). Roles are assigned
// only inside the pgTAP transaction (rolled back): B2 has no grant path (build control, 18 November 2026).
const id = (n) => `b1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const PERSONAS = [
  { name: 'amara', id: id(1), active: [], revoked: [] },
  { name: 'tunde', id: id(2), active: ['reviewer'], revoked: [] },
  { name: 'ife', id: id(3), active: ['guild_reviewer'], revoked: [] },
  { name: 'kojo', id: id(4), active: ['guild_safety_reviewer'], revoked: [] },
  { name: 'halima', id: id(5), active: ['guild_lead'], revoked: [] },
  { name: 'nwosu', id: id(6), active: ['reviewer', 'guild_reviewer'], revoked: [] },
  { name: 'eze', id: id(7), active: [], revoked: ['reviewer'] },
];

/** Expected effective roles (sorted, comma-joined) and whether the persona reads every role assignment. */
export const EXPECTED = [
  ['amara', 'aal1', '', false],
  ['amara', 'aal2', '', false],
  ['tunde', 'aal1', 'reviewer', false],
  ['tunde', 'aal2', 'reviewer', false],
  ['ife', 'aal1', '', false],
  ['ife', 'aal2', 'guild_reviewer', false],
  ['kojo', 'aal1', '', false],
  ['kojo', 'aal2', 'guild_safety_reviewer', false],
  ['halima', 'aal1', '', false],
  ['halima', 'aal2', 'guild_lead', true],
  ['nwosu', 'aal1', 'reviewer', false],
  ['nwosu', 'aal2', 'guild_reviewer,reviewer', false],
  ['eze', 'aal1', '', false],
  ['eze', 'aal2', '', false],
];
