// V6 (B1 handoff rev 8 §6.4, §7.6): the CI export script rejects a status output with any non-local or
// malformed URL, produces nothing to write, and names fields only, never values. No database needed.
import { describe, expect, test } from 'vitest';
import {
  exportPlan,
  nonLocalUrlFields,
  serviceKeyFrom,
} from '../../../scripts/db/export-local-env.mjs';

const MARK = 'leakmarkerv6';
const good = () => ({
  API_URL: 'http://127.0.0.1:54321',
  STUDIO_URL: 'http://127.0.0.1:54323',
  MAILPIT_URL: 'http://127.0.0.1:54324',
  DB_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  PUBLISHABLE_KEY: 'sb_publishable_abcdefghijk',
  SECRET_KEY: 'sb_secret_abcdefghijklmn',
});

describe('V6 export-local-env', () => {
  test('a local status output produces the mapped lines and masks both keys', () => {
    const r = exportPlan(good());
    expect(r.error).toBeUndefined();
    expect(r.masks).toEqual(['sb_publishable_abcdefghijk', 'sb_secret_abcdefghijklmn']);
    expect(r.lines.map((l) => l.split('=')[0])).toEqual([
      'CEEMPOD_LOCAL_API_URL',
      'CEEMPOD_LOCAL_MAIL_URL',
      'CEEMPOD_LOCAL_PUBLISHABLE_KEY',
      'CEEMPOD_LOCAL_SERVICE_ROLE_KEY',
      'C1_LOCAL_AUTH_URL',
      'C1_LOCAL_MAIL_URL',
      'C1_LOCAL_AUTH_KEY',
    ]);
    expect(r.summary).not.toMatch(/sb_(publishable|secret)_/);
  });

  const bad = [
    ['API_URL', `https://${MARK}.example.com`],
    ['API_URL', `http://localhost.${MARK}.com:54321`],
    ['STUDIO_URL', `http://${MARK}:x@127.0.0.1:54323`],
    ['MAILPIT_URL', 'http://127.0.0.1:0099'],
    ['DB_URL', `postgresql://postgres:${MARK}@db.${MARK}.example.com:5432/postgres`],
    ['API_URL', `postgresql://127.0.0.1:54321/${MARK}`],
    ['API_URL', ''],
    ['SOMETHING_NEW_URL', `http://127.0.0.1:1/${MARK}`],
  ];
  for (const [field, value] of bad) {
    test(`refuses ${field} = (non-local or malformed) and names the field only`, () => {
      const status = { ...good(), [field]: value };
      expect(nonLocalUrlFields(status)).toContain(field);
      const r = exportPlan(status);
      expect(r.lines).toBeUndefined();
      expect(r.error).toContain(field);
      expect(r.error).not.toContain(MARK);
    });
  }

  test('no service key: refused, nothing to write', () => {
    const { SECRET_KEY: _s, ...rest } = good();
    const r = exportPlan(rest);
    expect(r.lines).toBeUndefined();
    expect(r.error).toMatch(/no secret or service-role key/);
  });
  test('a legacy key is accepted as the service key only if its role is service_role', () => {
    const jwt = (role) =>
      [
        'eyJhbGciOiJIUzI1NiJ9',
        Buffer.from(JSON.stringify({ role })).toString('base64url'),
        'c2lnbmF0dXJlLXZhbHVl',
      ].join('.');
    expect(serviceKeyFrom({ SERVICE_ROLE_KEY: jwt('service_role') })).toBe(jwt('service_role'));
    expect(serviceKeyFrom({ SERVICE_ROLE_KEY: jwt('anon') })).toBeNull();
    expect(serviceKeyFrom({ SECRET_KEY: 'sb_publishable_abcdefghijk' })).toBeNull();
  });
});
