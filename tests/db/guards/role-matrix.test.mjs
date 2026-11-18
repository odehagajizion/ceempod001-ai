// B2: the data access layer and the database agree on roles, for every row of the role matrix.
//   - lib/roles.ts (used by getViewer) gives the expected roles for each persona and MFA level;
//   - supabase/tests/database/060_role_matrix.test.sql asserts the same rows against RLS and has_role,
//     and its rows must equal tests/db/fixtures/role-matrix.mjs exactly (no drift between the layers).
// No database needed: the database side runs in CI (pgTAP run 1).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { effectiveRoles } from '../../../lib/roles.ts';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { EXPECTED, PERSONAS } from '../fixtures/role-matrix.mjs';

const SQL = readFileSync(join(ROOT, 'supabase/tests/database/060_role_matrix.test.sql'), 'utf8');

describe('B2 role matrix: data access layer', () => {
  for (const [name, aal, roles] of EXPECTED) {
    test(`${name}@${aal} -> [${roles}]`, () => {
      const p = PERSONAS.find((x) => x.name === name);
      // Guild personas have a verified TOTP factor (060 sets it up), as the MFA batch requires.
      expect(effectiveRoles(p.active, aal, true).join(',')).toBe(roles);
    });
  }
  test('revoked, unknown and client-supplied values never count', () => {
    expect(effectiveRoles(['founder', 'admin', 42, null, 'guild_lead'], 'aal1', true)).toEqual([]);
    expect(effectiveRoles(['guild_lead'], 'AAL2', true)).toEqual([]);
    expect(effectiveRoles(['guild_lead'], undefined, true)).toEqual([]);
    // MFA batch: aal2 without a verified TOTP factor gives no Guild role; reviewer is unaffected.
    expect(effectiveRoles(['guild_lead', 'reviewer'], 'aal2', false)).toEqual(['reviewer']);
    expect(effectiveRoles(['reviewer', 'reviewer'], 'aal1', false)).toEqual(['reviewer']);
  });
});

describe('B2 role matrix: the SQL test uses the same rows', () => {
  test('personas match', () => {
    const rows = [
      ...SQL.matchAll(/\('(\w+)', '([0-9a-f-]{36})', '\{([a-z_,]*)\}', '\{([a-z_,]*)\}'\)/g),
    ].map((m) => ({
      name: m[1],
      id: m[2],
      active: m[3] ? m[3].split(',') : [],
      revoked: m[4] ? m[4].split(',') : [],
    }));
    expect(rows).toEqual(PERSONAS);
  });
  test('expectations match', () => {
    const rows = [...SQL.matchAll(/\('(\w+)', '(aal[12])', '([a-z_,]*)', (true|false)\)/g)].map(
      (m) => [m[1], m[2], m[3], m[4] === 'true'],
    );
    expect(rows).toEqual(EXPECTED);
  });
  test('every expectation row is asserted (persona_checks runs over the whole table)', () => {
    expect(SQL).toMatch(/select pg_temp\.persona_checks\(name, aal\) from expect/);
  });
});
