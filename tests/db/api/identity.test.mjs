// B2 through the real API path (PostgREST and real local sessions, not impersonation): each member reads
// only their own identity rows, nobody can write, and anonymous visitors read nothing. Real sessions are
// password sessions (aal1), and no role exists outside the pgTAP transaction (B2 has no grant path), so
// role-specific cells, including Guild with MFA, are proven in pgTAP 060.
import { describe, expect, test } from 'vitest';
import { API, PUBLISHABLE, fixtureSession } from './setup.mjs';

const AMARA = 'b1000000-0000-4000-8000-000000000001';
const TUNDE = 'b1000000-0000-4000-8000-000000000002';
const TABLES = [
  'members',
  'profiles',
  'role_assignments',
  'declared_links',
  'access_log_entries',
  'organisation_registrations',
];

const rest = (path, token, init = {}) =>
  fetch(`${API}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: PUBLISHABLE,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

describe('B2 identity through the API', () => {
  test('a member reads exactly their own member and profile rows', async () => {
    for (const [email, id] of [
      ['amara.member@example.test', AMARA],
      ['tunde.founder@example.test', TUNDE],
    ]) {
      const token = await fixtureSession(email);
      const members = await (await rest('members?select=id', token)).json();
      expect(members).toEqual([{ id }]);
      const profiles = await (await rest('profiles?select=member_id', token)).json();
      expect(profiles).toEqual([{ member_id: id }]);
    }
  });

  test('asking for another member by id returns nothing (RLS), not an error', async () => {
    const token = await fixtureSession('amara.member@example.test');
    const res = await rest(`members?select=id&id=eq.${TUNDE}`, token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  test('a member with no role sees no role assignments and no declared links', async () => {
    const token = await fixtureSession('amara.member@example.test');
    expect(await (await rest('role_assignments?select=id', token)).json()).toEqual([]);
    expect(await (await rest('declared_links?select=id', token)).json()).toEqual([]);
  });

  test('a member cannot grant themselves a role, or change their member or profile row', async () => {
    const token = await fixtureSession('amara.member@example.test');
    const grant = await rest('role_assignments', token, {
      method: 'POST',
      body: JSON.stringify({ member_id: AMARA, role: 'guild_lead' }),
    });
    expect([401, 403]).toContain(grant.status);
    const change = await rest(`profiles?member_id=eq.${AMARA}`, token, {
      method: 'PATCH',
      body: JSON.stringify({ display_name: 'x' }),
    });
    expect([401, 403]).toContain(change.status);
    const remove = await rest(`members?id=eq.${AMARA}`, token, { method: 'DELETE' });
    expect([401, 403]).toContain(remove.status);
  });

  test('B3: a member reads their own access log (empty for a new account), and cannot grant roles', async () => {
    const token = await fixtureSession('amara.member@example.test');
    const log = await rest('access_log_entries?select=id,actor', token);
    expect(log.status).toBe(200);
    expect(await log.json()).toEqual([]);
    const grant = await rest('rpc/grant_role', token, {
      method: 'POST',
      body: JSON.stringify({
        p_member: TUNDE,
        p_role: 'reviewer',
        p_reason: 'a member trying to grant',
      }),
    });
    expect([401, 403]).toContain(grant.status);
    expect((await grant.json()).code).toBe('42501');
  });

  test('anonymous visitors cannot read any identity table', async () => {
    for (const t of TABLES) {
      const res = await rest(`${t}?select=*`, null);
      expect([401, 403], t).toContain(res.status);
    }
  });
});
