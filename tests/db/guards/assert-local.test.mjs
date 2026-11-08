// V4: the local URL guard (handoff rev 3 §5.2 item 1). No database needed.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { checkAll, checkUrl, classify } from '../../../scripts/db/assert-local.mjs';
import {
  LocalConfigError,
  parsePorts,
  readLocalConfig,
  ROOT,
} from '../../../scripts/db/local-config.mjs';
import { samples } from '../helpers/hosted-samples.mjs';

const config = readLocalConfig();
const { api, db, studio, mail } = config.ports;
const API = { cls: 'api', service: 'api' };
const DB = { cls: 'database', service: 'db' };
const PASSWORD = 'pw-local-only-7f3a';

describe('local-config reads the verified ports and fails closed', () => {
  test('reads all four ports from supabase/config.toml', () => {
    for (const p of [api, db, studio, mail]) expect(Number.isInteger(p)).toBe(true);
  });
  test('missing section, non-integer and duplicate ports throw', () => {
    expect(() => parsePorts('[api]\nport = 54321\n')).toThrow(LocalConfigError);
    expect(() =>
      parsePorts('[api]\nport = "54321"\n[db]\nport=1\n[studio]\nport=2\n[local_smtp]\nport=3'),
    ).toThrow(LocalConfigError);
    expect(() =>
      parsePorts('[api]\nport = 1\nport = 2\n[db]\nport=1\n[studio]\nport=2\n[local_smtp]\nport=3'),
    ).toThrow(LocalConfigError);
  });
});

describe('API-class URLs', () => {
  const refuse = (value, why) =>
    test(`refuses: ${why}`, () => {
      const r = checkUrl('NEXT_PUBLIC_SUPABASE_URL', value, API, config);
      expect(r.ok).toBe(false);
      if (value.trim()) expect(JSON.stringify(r)).not.toContain(value.trim());
    });
  refuse(samples.hostedApiUrl(), 'hosted domain');
  refuse('http://localhost.evil.example:54321', 'look-alike host');
  refuse(`http://localhost.:${api}`, 'trailing-dot host');
  refuse(`http://user:${PASSWORD}@127.0.0.1:${api}`, 'embedded credentials');
  refuse(`http://127.0.0.1:${api + 1}`, 'wrong port');
  refuse('http://127.0.0.1', 'missing port');
  refuse(`http://127.0.0.1:${api}/?redirect=x`, 'query string');
  refuse(`http://%31%32%37.0.0.1:${api}`, 'percent-encoded host');
  refuse(
    `postgresql://postgres:${PASSWORD}@127.0.0.1:${db}/postgres`,
    'database URL in an API variable',
  );
  refuse('', 'empty value');
  refuse(' http://127.0.0.1:54321', 'leading whitespace');
  refuse('not a url', 'malformed');
  test('accepts the local API URL (127.0.0.1, localhost)', () => {
    expect(checkUrl('NEXT_PUBLIC_SUPABASE_URL', `http://127.0.0.1:${api}`, API, config).ok).toBe(
      true,
    );
    expect(checkUrl('NEXT_PUBLIC_SUPABASE_URL', `http://localhost:${api}`, API, config).ok).toBe(
      true,
    );
  });
  test('studio and mail URLs must use their own ports', () => {
    expect(checkAll([{ name: 'STUDIO_URL', value: `http://127.0.0.1:${studio}` }], config).ok).toBe(
      true,
    );
    expect(checkAll([{ name: 'MAILPIT_URL', value: `http://127.0.0.1:${mail}` }], config).ok).toBe(
      true,
    );
    expect(checkAll([{ name: 'STUDIO_URL', value: `http://127.0.0.1:${api}` }], config).ok).toBe(
      false,
    );
  });
});

describe('Database-class URLs', () => {
  const refuse = (value, why) =>
    test(`refuses: ${why}`, () => {
      const r = checkUrl('DB_URL', value, DB, config);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain(PASSWORD);
    });
  refuse(samples.hostedDbUrl(db), 'credentials with a hosted host');
  refuse(
    `postgresql://postgres:${PASSWORD}@10.0.0.5:${db}/postgres`,
    'credentials with a non-local host',
  );
  refuse(
    `postgresql://postgres:${PASSWORD}@127.0.0.1:5432/postgres`,
    'credentials with the wrong port',
  );
  refuse(
    `postgresql://postgres:${PASSWORD}@127.0.0.1:${db}/postgres?host=db.example.org`,
    'host= query parameter',
  );
  refuse(
    `postgresql://postgres:${PASSWORD}@127.0.0.1:${db}/postgres?hostaddr=10.0.0.5`,
    'hostaddr= query parameter',
  );
  refuse(
    `postgresql://postgres:${PASSWORD}@127.0.0.1:${db},db.example.org:5432/postgres`,
    'multi-host URL',
  );
  refuse(`postgresql://postgres:${PASSWORD}@LOCALHOST%2E:${db}/postgres`, 'percent-encoded host');
  refuse(`postgresql://postgres:${PASSWORD}@127.0.0.1:${db}/other`, 'other database name');
  refuse(`http://127.0.0.1:${db}`, 'HTTP URL in a database variable');
  test('accepts a credentialed local database URL (credentials allowed only because host and port match)', () => {
    expect(
      checkUrl('DB_URL', `postgresql://postgres:${PASSWORD}@127.0.0.1:${db}/postgres`, DB, config)
        .ok,
    ).toBe(true);
    expect(
      checkUrl(
        'DB_URL',
        `postgres://postgres:${PASSWORD}@localhost:${db}/postgres?sslmode=disable`,
        DB,
        config,
      ).ok,
    ).toBe(true);
  });
  test('variable names are classified', () => {
    expect(classify('DB_URL').cls).toBe('database');
    expect(classify('NEXT_PUBLIC_SUPABASE_URL')).toEqual({ cls: 'api', service: 'api' });
    expect(classify('SOMETHING_ELSE')).toBeNull();
  });
});

describe('CLI never prints a URL value', { timeout: 60000 }, () => {
  const run = (env) =>
    spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'assert-local.mjs')], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, ...env },
    });
  test('refusal output names the variable and reason only', () => {
    const hosted = samples.hostedDbUrl(db);
    const r = run({
      DB_URL: hosted,
      NEXT_PUBLIC_SUPABASE_URL: `http://u:${PASSWORD}@127.0.0.1:${api}`,
    });
    expect(r.status).toBe(1);
    const out = r.stdout + r.stderr;
    expect(out).toContain('DB_URL');
    expect(out).not.toContain(PASSWORD);
    expect(out).not.toContain(hosted);
    expect(out).not.toMatch(/abcdefghijklmnopqrst/);
  });
  test('success output does not echo the credentialed local URL either', () => {
    const local = `postgresql://postgres:${PASSWORD}@127.0.0.1:${db}/postgres`;
    const r = run({ DB_URL: local, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${api}` });
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).not.toContain(PASSWORD);
  });
  test('refuses when there is nothing to check', () => {
    expect(run({}).status).toBe(1);
  });
});
