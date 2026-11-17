// B1 completion guards: the GitHub-hosted runner gate (F-2 positive verification), the db:test and db:lint
// output allowlists, and the CI helper's key selection. No database or Docker is needed.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  COMMANDS,
  RESET_CONFIRMATION,
  prepareRun,
  validateArgs,
} from '../../../scripts/db/cli-policy.mjs';
import {
  RUNNER_ENGINE_SOCKET,
  runnerEngineVerification,
} from '../../../scripts/db/engine-context.mjs';
import { lintSummary, tapSummary } from '../../../scripts/db/output-safety.mjs';
import { publicKeyFrom } from '../../../scripts/db/export-local-env.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';

const emptyHome = () => mkdtempSync(join(tmpdir(), 'ceempod-b1-home-'));
const runnerEnv = (extra = {}) => ({
  PATH: process.env.PATH,
  HOME: emptyHome(),
  CI: 'true',
  GITHUB_ACTIONS: 'true',
  RUNNER_ENVIRONMENT: 'github-hosted',
  ...extra,
});
const socket = () => ({ isSocket: () => true });
const file = () => ({ isSocket: () => false });
// The machine-specific parts (docker on PATH, Docker and Podman configuration found on this machine) are
// injected so the rules are tested the same way on Windows and Linux.
const clean = { hasDocker: () => true, inspect: () => [] };

describe('positive local-engine verification: GitHub-hosted runners only', () => {
  test('a GitHub-hosted Linux runner with a local socket is verified', () => {
    expect(
      runnerEngineVerification(runnerEnv(), { platform: 'linux', stat: socket, ...clean }),
    ).toEqual({ ok: true });
  });
  test('an installed podman executable alone is accepted on a runner (engine pinned to Docker)', () => {
    const inspect = () => ['Podman is installed (on PATH); Podman engines are not supported'];
    expect(
      runnerEngineVerification(runnerEnv(), {
        platform: 'linux',
        stat: socket,
        hasDocker: () => true,
        inspect,
      }),
    ).toEqual({ ok: true });
  });
  test.each([
    ['Podman connection configuration', 'Podman connection configuration found'],
    ['a Docker context selecting another engine', 'the active Docker context uses a tcp endpoint'],
  ])('refused on a runner: %s', (_, finding) => {
    const r = runnerEngineVerification(runnerEnv(), {
      platform: 'linux',
      stat: socket,
      hasDocker: () => true,
      inspect: () => [finding],
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain(finding);
  });
  test('refused on a runner without docker on PATH', () => {
    const r = runnerEngineVerification(runnerEnv(), {
      platform: 'linux',
      stat: socket,
      hasDocker: () => false,
      inspect: () => [],
    });
    expect(r).toEqual({ ok: false, reason: 'docker is not on PATH' });
  });
  test.each([
    ['Windows or macOS', runnerEnv(), 'win32', socket],
    ['not in CI', { PATH: process.env.PATH, HOME: emptyHome() }, 'linux', socket],
    ['a self-hosted runner', runnerEnv({ RUNNER_ENVIRONMENT: 'self-hosted' }), 'linux', socket],
    ['CI=true without GITHUB_ACTIONS', runnerEnv({ GITHUB_ACTIONS: '' }), 'linux', socket],
    [
      'DOCKER_HOST set (even to a local socket)',
      runnerEnv({ DOCKER_HOST: 'unix:///var/run/docker.sock' }),
      'linux',
      socket,
    ],
    ['DOCKER_CONTEXT set', runnerEnv({ DOCKER_CONTEXT: 'remote' }), 'linux', socket],
    ['the socket path is not a socket', runnerEnv(), 'linux', file],
    [
      'the socket is missing',
      runnerEnv(),
      'linux',
      () => {
        throw new Error('ENOENT');
      },
    ],
  ])('refused: %s', (_, env, platform, stat) => {
    const r = runnerEngineVerification(env, { platform, stat, ...clean });
    expect(r.ok).toBe(false);
    expect(typeof r.reason).toBe('string');
  });
});

describe('engine commands stay refused unless verified', () => {
  test('the static active flags are unchanged: only "migration new" is active everywhere', () => {
    expect(Object.keys(COMMANDS).filter((c) => COMMANDS[c].active)).toEqual(['migration new']);
  });
  test('runner-capable commands are exactly start, stop, status, db lint, db reset, test db and gen types', () => {
    expect(Object.keys(COMMANDS).filter((c) => COMMANDS[c].runnerEngine)).toEqual([
      'start',
      'stop',
      'status',
      'db lint',
      'db reset',
      'test db',
      'gen types',
    ]);
    expect(Object.keys(COMMANDS).filter((c) => COMMANDS[c].active)).toEqual(['migration new']);
  });
  test('without verification, start and test db are refused and the reason says why', () => {
    for (const args of [['start'], ['test', 'db']]) {
      const r = prepareRun({
        args,
        env: { PATH: process.env.PATH, HOME: emptyHome() },
        root: ROOT,
        runVersion: false,
      });
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/not enabled|Not enabled here/);
    }
  });
  test('with verification, the child is pinned to the runner socket', () => {
    const r = prepareRun({
      args: ['start'],
      env: { PATH: process.env.PATH, HOME: emptyHome() },
      root: ROOT,
      runVersion: false,
      runnerCheck: () => ({ ok: true }),
    });
    expect(r.ok).toBe(true);
    expect(r.childEnv.DOCKER_HOST).toBe(`unix://${RUNNER_ENGINE_SOCKET}`);
  });
  test('db reset and gen types need verification; remote flags stay refused even when verified', () => {
    expect(validateArgs(['db', 'reset'], { root: ROOT }).ok).toBe(false);
    expect(validateArgs(['gen', 'types'], { root: ROOT }).ok).toBe(false);
    expect(validateArgs(['db', 'reset'], { root: ROOT, engineVerified: true }).ok).toBe(true);
    expect(
      validateArgs(['gen', 'types', '--lang', 'typescript', '--schema', 'public'], {
        root: ROOT,
        engineVerified: true,
      }).ok,
    ).toBe(true);
    expect(validateArgs(['db', 'reset', '--linked'], { root: ROOT, engineVerified: true }).ok).toBe(
      false,
    );
    expect(
      validateArgs(['gen', 'types', '--schema', 'private'], { root: ROOT, engineVerified: true })
        .ok,
    ).toBe(false);
    expect(
      validateArgs(['start', '--project-ref', 'x'], { root: ROOT, engineVerified: true }).ok,
    ).toBe(false);
    expect(
      validateArgs(['db', 'lint', '--db-url', 'postgres://x'], { root: ROOT, engineVerified: true })
        .ok,
    ).toBe(false);
  });
  test('db reset on a verified runner is refused without the confirmation safeguard', () => {
    const base = { PATH: process.env.PATH, HOME: emptyHome() };
    const run = (env) =>
      prepareRun({
        args: ['db', 'reset'],
        env,
        root: ROOT,
        runVersion: false,
        runnerCheck: () => ({ ok: true }),
      });
    const refused = run(base);
    expect(refused.ok).toBe(false);
    expect(refused.reason).toMatch(new RegExp(RESET_CONFIRMATION.name));
    const wrong = run({ ...base, [RESET_CONFIRMATION.name]: 'yes' });
    expect(wrong.ok).toBe(false);
    const confirmed = run({ ...base, [RESET_CONFIRMATION.name]: RESET_CONFIRMATION.value });
    expect(confirmed.reason ?? '').not.toMatch(new RegExp(RESET_CONFIRMATION.name));
  });
  test('a verified runner still cannot run engine commands with a hosted link file or refused variables', () => {
    const r = prepareRun({
      args: ['status'],
      env: { PATH: process.env.PATH, HOME: emptyHome(), PGHOST: '127.0.0.1' },
      root: ROOT,
      runVersion: false,
      runnerCheck: () => ({ ok: true }),
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/PGHOST/);
  });
});

describe('db:test shows TAP result lines only', () => {
  test('results, plans, diagnostics and pg_prove summaries are shown', () => {
    const raw = [
      'supabase/tests/b1_deny_by_default.test.sql .. ok',
      '1..17',
      'ok 1 - anon has no access to the private schema',
      'not ok 2 - a new public table grants nothing to anon',
      '#   Failed test 2: "a new public table grants nothing to anon"',
      'All tests successful.',
      'Files=1, Tests=17,  0 wallclock secs ( 0.02 usr  0.00 sys +  0.01 cusr  0.00 csys =  0.03 CPU)',
      'Result: PASS',
    ].join('\n');
    const s = tapSummary(raw);
    expect(s.shown).toBe(8);
    expect(s.hidden).toBe(0);
  });
  test('connection strings, keys and anything else are never shown', () => {
    const raw = [
      'Connecting to local database...',
      'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
      'SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abc',
      'sb_secret_abcdefghijklmnop',
      'ok 1 - fine',
      `ok 2 - ${'x'.repeat(400)}`,
      'ok 3 - non-ascii é',
    ].join('\n');
    const s = tapSummary(raw);
    expect(s.lines).toEqual(['ok 1 - fine']);
    expect(s.hidden).toBe(6);
    expect(s.lines.join('\n')).not.toMatch(/postgres:|SERVICE_ROLE|sb_secret_/);
  });
});

describe('db:lint shows allowlisted findings (closes the B1 lint-output decision)', () => {
  test('empty output means no findings', () => {
    expect(lintSummary('')).toEqual({ ok: true, lines: ['no findings.'], findings: 0 });
    expect(lintSummary('[]').ok).toBe(true);
  });
  test('function, level, SQLSTATE and message are shown when valid', () => {
    const s = lintSummary(
      JSON.stringify([
        {
          function: 'private.enforce(text)',
          issues: [{ level: 'error', message: 'relation "x" does not exist', sqlState: '42P01' }],
        },
      ]),
    );
    expect(s.ok).toBe(true);
    expect(s.findings).toBe(1);
    expect(s.lines).toEqual([
      'error [42P01] in private.enforce(text): relation "x" does not exist',
    ]);
  });
  test('unsafe names and messages are withheld; unknown formats show nothing', () => {
    const s = lintSummary(
      JSON.stringify([
        {
          function: "x'; drop table y; --",
          issues: [{ level: 'severe', message: `token ${'y'.repeat(400)}`, sqlState: 'nope' }],
        },
      ]),
    );
    expect(s.lines).toEqual(['finding in (function name withheld): (message withheld)']);
    expect(lintSummary('Connecting to postgresql://postgres:postgres@127.0.0.1:54322').ok).toBe(
      false,
    );
    expect(lintSummary('{"not":"a list"}').lines).toEqual([
      'findings withheld: the lint output format was not recognised.',
    ]);
  });
});

describe('CI helper takes only the public key', () => {
  const jwt = (role) =>
    ['{"alg":"HS256"}', JSON.stringify({ role })]
      .map((s) => Buffer.from(s).toString('base64url'))
      .join('.') + '.signaturepart';
  test('a publishable key is taken', () => {
    expect(
      publicKeyFrom({ PUBLISHABLE_KEY: 'sb_publishable_abcdefghijk', SECRET_KEY: 'sb_secret_x' }),
    ).toBe('sb_publishable_abcdefghijk');
  });
  test('a legacy anon key is taken only when its role is anon', () => {
    expect(publicKeyFrom({ ANON_KEY: jwt('anon') })).toBe(jwt('anon'));
    expect(publicKeyFrom({ ANON_KEY: jwt('service_role') })).toBeNull();
  });
  test('secret and service-role keys are never taken', () => {
    expect(
      publicKeyFrom({ SECRET_KEY: 'sb_secret_abcdefghijk', SERVICE_ROLE_KEY: jwt('service_role') }),
    ).toBeNull();
    expect(publicKeyFrom({ PUBLISHABLE_KEY: 'sb_secret_abcdefghijk' })).toBeNull();
  });
});
