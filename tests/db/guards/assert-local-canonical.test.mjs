// R-5 (Stage 3): canonical-form URL validation. Every refusal must also not leak the value.
import { describe, expect, test } from 'vitest';
import {
  checkAll,
  checkUrl,
  parsersAgree,
  parseStrict,
} from '../../../scripts/db/assert-local.mjs';
import { readLocalConfig } from '../../../scripts/db/local-config.mjs';

const config = readLocalConfig();
const { api, db, studio, mail } = config.ports;
const API = { cls: 'api', service: 'api' };
const ANY = { cls: 'api', service: 'any' };
const DB = { cls: 'database', service: 'db' };
const SECRET = 'pw-r5-only-91c2';

const refuseWith = (expected, name) => (value, why) =>
  test(`refuses: ${why}`, () => {
    const r = checkUrl(name, value, expected, config);
    expect(r.ok).toBe(false);
    const serialised = JSON.stringify(r);
    expect(serialised).not.toContain(SECRET);
    if (value.length > 12) expect(serialised).not.toContain(value);
  });

describe('API-class: non-canonical forms are refused', () => {
  const refuse = refuseWith(API, 'NEXT_PUBLIC_SUPABASE_URL');
  refuse(`http://2130706433:${api}`, 'decimal IPv4');
  refuse(`http://0x7f.1:${api}`, 'hex IPv4');
  refuse(`http://0177.0.0.1:${api}`, 'octal IPv4');
  refuse(`http://127.1:${api}`, 'short IPv4');
  refuse(`http://127.000.0.1:${api}`, 'IPv4 with leading zeros');
  refuse(`http://0.0.0.0:${api}`, 'unspecified address');
  refuse(`http://[::ffff:127.0.0.1]:${api}`, 'IPv4-mapped IPv6');
  refuse(`http://[0:0:0:0:0:0:0:1]:${api}`, 'long-form IPv6 loopback');
  refuse(`http://[::1%25lo]:${api}`, 'IPv6 zone id');
  refuse(`http://LOCALHOST:${api}`, 'upper-case host');
  refuse(`http://Localhost:${api}`, 'mixed-case host');
  refuse(`http://localhost.:${api}`, 'trailing dot');
  refuse(`http://localhost.localdomain:${api}`, 'localhost.localdomain');
  refuse(`http://a.localhost:${api}`, 'localhost subdomain');
  refuse(`http://xn--lcalhost-9za:${api}`, 'punycode look-alike');
  refuse(`http://%6c%6f%63%61%6c%68%6f%73%74:${api}`, 'percent-encoded host');
  refuse(`http://127.0.0.1:${api}\\@evil.example`, 'backslash before @');
  refuse(`http://127.0.0.1\\:${api}`, 'backslash in authority');
  refuse(`http://127.0.0.1:${api}/a\\b`, 'backslash in path');
  refuse(`http://u@127.0.0.1:${api}`, 'user name in API URL');
  refuse(`http://u:${SECRET}@127.0.0.1:${api}`, 'user and password in API URL');
  refuse(`http://127.0.0.1:${api}@evil.example:${api}`, 'user-info confusion');
  refuse(`http://127.0.0.1:${api}/#frag`, 'fragment');
  refuse(`http://127.0.0.1:${api}#`, 'empty fragment');
  refuse(`HTTP://127.0.0.1:${api}`, 'upper-case scheme');
  refuse(`http:/127.0.0.1:${api}`, 'single slash');
  refuse(`http:127.0.0.1:${api}`, 'no slashes');
  refuse(`ftp://127.0.0.1:${api}`, 'ftp scheme');
  refuse(`file://127.0.0.1:${api}/x`, 'file scheme');
  refuse(`ws://127.0.0.1:${api}`, 'websocket scheme');
  refuse('http://127.0.0.1:0', 'port 0');
  refuse('http://127.0.0.1:65536', 'port 65536');
  refuse(`http://127.0.0.1:0${api}`, 'leading-zero port');
  refuse(`http://127.0.0.1:+${api}`, 'signed port');
  refuse('http://127.0.0.1:', 'empty port');
  refuse(`http://127.0.0.1:${api}/rest/v1`, 'path on the base API URL');
  refuse(`http://127.0.0.1:${api}?x=1`, 'query string');
  refuse(`http://127.0.0.1:${api}/\tx`, 'tab character');
  refuse(`http://127.0.0.1:${api}/é`, 'non-ASCII character');
});

describe('API-class service URLs (status variables)', () => {
  test('a plain service path on a configured service port is accepted', () => {
    expect(checkUrl('GRAPHQL_URL', `http://127.0.0.1:${api}/graphql/v1`, ANY, config).ok).toBe(
      true,
    );
  });
  const refuse = refuseWith(ANY, 'GRAPHQL_URL');
  refuse(`http://127.0.0.1:${api}/graphql/../admin`, 'dot-dot segment');
  refuse(`http://127.0.0.1:${api}/./x`, 'dot segment');
  refuse(`http://127.0.0.1:${api}/graph%2fql`, 'encoded slash in path');
  refuse(`http://127.0.0.1:${db}/graphql/v1`, 'database port for an HTTP service');
});

describe('Database-class: non-canonical and ambiguous forms are refused', () => {
  const refuse = refuseWith(DB, 'DB_URL');
  refuse(`postgresql://postgres:${SECRET}@2130706433:${db}/postgres`, 'decimal IPv4');
  refuse(`postgresql://postgres:${SECRET}@LOCALHOST:${db}/postgres`, 'upper-case host');
  refuse(`postgresql://postgres:${SECRET}@[::ffff:127.0.0.1]:${db}/postgres`, 'IPv4-mapped IPv6');
  refuse(`postgresql://postgres:${SECRET}@127.0.0.1:0${db}/postgres`, 'leading-zero port');
  refuse(`postgresql://a@b:${SECRET}@127.0.0.1:${db}/postgres`, 'two @ signs');
  refuse(`postgresql://pos tgres:${SECRET}@127.0.0.1:${db}/postgres`, 'space in user-info');
  refuse(`postgresql://po"stgres:${SECRET}@127.0.0.1:${db}/postgres`, 'quote in user-info');
  refuse(`postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres#x`, 'fragment');
  refuse(`postgresql://postgres:${SECRET}@127.0.0.1:${db}/%70ostgres`, 'encoded database name');
  refuse(
    `postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres/`,
    'trailing slash on database name',
  );
  refuse(
    `postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres?sslmode=require`,
    'sslmode=require',
  );
  refuse(
    `postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres?sslmode=disable&sslmode=disable`,
    'repeated sslmode',
  );
  refuse(
    `postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres?sslmode=disable=x`,
    'malformed parameter',
  );
  refuse(
    `postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres?options=-c%20x`,
    'options parameter',
  );
  refuse(
    `postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres?passfile=x`,
    'passfile parameter',
  );
  refuse(`postgresql://postgres:${SECRET}@127.0.0.1:${db}/postgres?service=x`, 'service parameter');
  refuse(`POSTGRESQL://postgres:${SECRET}@127.0.0.1:${db}/postgres`, 'upper-case scheme');
  refuse(`postgresql:postgres:${SECRET}@127.0.0.1:${db}/postgres`, 'missing slashes');
  refuse(`postgresql://postgres:${SECRET}@127.0.0.1:${db}\\@evil.example/postgres`, 'backslash');
  refuse(`https://127.0.0.1:${db}/postgres`, 'HTTP scheme in a database variable');
});

describe('Canonical forms are accepted', () => {
  test('API: 127.0.0.1, localhost, [::1], with and without trailing slash', () => {
    for (const v of [
      `http://127.0.0.1:${api}`,
      `http://localhost:${api}/`,
      `http://[::1]:${api}`,
      `https://127.0.0.1:${api}`,
    ])
      expect(checkUrl('NEXT_PUBLIC_SUPABASE_URL', v, API, config).ok, v).toBe(true);
  });
  test('Studio and mail on their own ports', () => {
    expect(checkAll([{ name: 'STUDIO_URL', value: `http://127.0.0.1:${studio}` }], config).ok).toBe(
      true,
    );
    expect(checkAll([{ name: 'MAILPIT_URL', value: `http://127.0.0.1:${mail}` }], config).ok).toBe(
      true,
    );
  });
  test('Database: credentials only with canonical host and configured port', () => {
    for (const v of [
      `postgresql://postgres:postgres@127.0.0.1:${db}/postgres`,
      `postgres://postgres@localhost:${db}/postgres?sslmode=disable`,
      `postgresql://postgres:${SECRET}@[::1]:${db}/postgres`,
      `postgresql://127.0.0.1:${db}/postgres`,
    ])
      expect(checkUrl('DB_URL', v, DB, config).ok, 'canonical database URL').toBe(true);
  });
});

describe('Parser agreement fails closed', () => {
  test('a strict parse that disagrees with WHATWG is refused', () => {
    const value = `http://127.0.0.1:${api}`;
    const strict = parseStrict(value, 'api');
    expect(strict.ok).toBe(true);
    expect(parsersAgree(value, strict)).toBe(true);
    expect(parsersAgree(value, { ...strict, host: 'localhost' })).toBe(false);
    expect(parsersAgree(value, { ...strict, portText: '54320' })).toBe(false);
    expect(parsersAgree(value, { ...strict, scheme: 'https' })).toBe(false);
  });
  test('a value WHATWG cannot parse is treated as disagreement', () => {
    expect(
      parsersAgree('not a url', {
        scheme: 'http',
        host: '127.0.0.1',
        portText: '1',
        userinfo: null,
        path: '',
        query: '',
      }),
    ).toBe(false);
  });
});
