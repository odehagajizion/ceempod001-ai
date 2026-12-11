// R-1 (Stage 3): Supabase CLI wrapper policy, environment isolation and binary verification.
// Nothing here runs a Supabase command other than `--version`; inactive commands are never executed.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  buildChildEnv,
  CHILD_ENV_FORCED,
  COMMANDS,
  dangerousEnvNames,
  linkStatePresent,
  prepareRun,
  REVIEWED_CLI_VERSION,
  validateArgs,
  verifyCli,
} from '../../../scripts/db/cli-policy.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { envNames, flags as F } from '../helpers/hosted-samples.mjs';

const dirs = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-cli-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const ok = (args, opts) =>
  expect(validateArgs(args, opts), args.join(' ')).toMatchObject({ ok: true });
const no = (args, opts) => expect(validateArgs(args, opts).ok, args.join(' ')).toBe(false);

// F-2: start, stop, status and db lint are inactive; their specifications are still tested with includeInactive.
const S = { includeInactive: true };
describe('allowlist: permitted commands, flags and values', () => {
  test('start, with and without --exclude', () => {
    ok(['start'], S);
    ok(['start', '--exclude', 'studio,logflare'], S);
    ok(['start', '--exclude=vector'], S);
    ok(['start', '-x', 'mailpit'], S);
  });
  test('stop with no flags', () => ok(['stop'], S));
  test('status with no flags only (F-5: output flags are refused)', () => {
    ok(['status'], S);
    for (const o of ['env', 'json', 'pretty']) {
      no(['status', '-o', o], S);
      no(['status', `--output=${o}`], S);
    }
    no(['status', '-o', 'env', '--override-name', 'api.url=NEXT_PUBLIC_SUPABASE_URL'], S);
  });
  test('db lint with each flag and value, in any order', () => {
    ok(['db', 'lint'], S);
    ok(
      [
        'db',
        'lint',
        '--schema',
        'public,private,audit',
        '--level',
        'error',
        '--fail-on',
        'warning',
      ],
      S,
    );
    ok(['db', 'lint', '--fail-on', 'none', '-s', 'public', '--level', 'warning'], S);
  });
  test('migration new with a valid name', () => {
    ok(['migration', 'new', 'schemas_and_default_privileges']);
    ok(['migration', 'new', 'b1']);
  });
  test('--version and --help alone', () => {
    ok(['--version']);
    ok(['--help']);
  });
});

describe('Decision 4: pre-defined commands are inactive', () => {
  for (const cmd of [
    ['db', 'reset'],
    ['test', 'db'],
    ['gen', 'types'],
  ]) {
    test(`${cmd.join(' ')} is refused as not enabled`, () => {
      const r = validateArgs(cmd);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/defined but not enabled/);
    });
  }
  test('the inactive entries are marked inactive, and db reset is marked destructive', () => {
    expect(COMMANDS['db reset'].active).toBe(false);
    expect(COMMANDS['db reset'].destructive).toBe(true);
    expect(COMMANDS['test db'].active).toBe(false);
    expect(COMMANDS['gen types'].active).toBe(false);
  });
  test('their specifications (exercised only with includeInactive) refuse remote and unsafe arguments', () => {
    const o = { includeInactive: true, root: ROOT };
    ok(['db', 'reset'], o);
    no(['db', 'reset', F.remote], o);
    no(['db', 'reset', '--version', '1'], o);
    no(['db', 'reset', '--no-seed'], o);
    no(['db', 'reset', '--sql-paths', 'x'], o);
    ok(['gen', 'types', '--lang', 'typescript', '-s', 'public', '--query-timeout', '30s'], o);
    no(['gen', 'types', '--lang', 'go'], o);
    no(['gen', 'types', '-s', 'private'], o);
    no(['gen', 'types', `${F.remote}=abc`], o);
    no(['test', 'db', '../outside'], o);
    no(['test', 'db', 'supabase/tests/../../package.json'], o);
    no(['test', 'db', 'supabase/tests/does-not-exist'], o);
  });
  test('test db paths must exist inside supabase/tests (temporary root)', () => {
    const root = temp();
    mkdirSync(join(root, 'supabase', 'tests', 'database'), { recursive: true });
    writeFileSync(join(root, 'outside.sql'), 'select 1;');
    const o = { includeInactive: true, root };
    ok(['test', 'db', 'supabase/tests/database'], o);
    ok(['test', 'db'], o);
    no(['test', 'db', 'outside.sql'], o);
    no(['test', 'db', 'supabase/tests/database/../../../outside.sql'], o);
  });
});

describe('denied: unknown and hosted-capable commands', () => {
  const denied = [
    ['backups', 'list'],
    ['bootstrap'],
    ['branches', 'list'],
    ['completion', 'bash'],
    ['config', 'push'],
    ['domains', 'get'],
    ['encryption', 'get-root-key'],
    ['feedback'],
    ['functions', 'deploy'],
    ['functions', 'serve'],
    ['gen', 'signing-key'],
    ['gen', 'bearer-jwt'],
    ['init'],
    ['inspect', 'db', 'locks'],
    ['issue'],
    ['link'],
    ['login'],
    ['logout'],
    ['migration', 'list'],
    ['migration', 'repair'],
    ['migration', 'up'],
    ['network-bans', 'get'],
    ['network-restrictions', 'get'],
    ['notebooks', 'list'],
    ['orgs', 'list'],
    ['postgres-config', 'get'],
    ['projects', 'list'],
    ['pull'],
    ['secrets', 'list'],
    ['seed', 'buckets'],
    ['services'],
    ['snippets', 'list'],
    ['sso', 'list'],
    ['ssl-enforcement', 'get'],
    ['storage', 'ls'],
    ['telemetry', 'enable'],
    ['db', 'push'],
    ['db', 'pull'],
    ['db', 'dump'],
    ['db', 'diff'],
    ['db', 'query', 'select 1'],
    ['db', 'start'],
    ['db', 'advisors'],
    ['db', 'schema'],
    ['db', 'wipe'],
    ['made-up-command'],
  ];
  for (const args of denied) test(`refuses ${args.join(' ')}`, () => no(args));
});

describe('denied: remote and global flags on every permitted command', () => {
  const flags = [
    [F.remote],
    [`${F.remote}=x`],
    [F.dbUrl, 'x'],
    [F.linked],
    [F.projectRef, 'x'],
    ['-p', 'x'],
    ['--password', 'x'],
    ['--workdir', '..'],
    ['--profile', 'x'],
    ['--yes'],
    ['--debug'],
    ['--experimental'],
    ['--network-id', 'x'],
    ['--output-format', 'json'],
    ['--log-level', 'debug'],
  ];
  for (const base of [['start'], ['stop'], ['status'], ['db', 'lint'], ['migration', 'new', 'x']]) {
    for (const f of flags)
      test(`refuses ${[...base, ...f].join(' ')}`, () => no([...base, ...f], S));
  }
});

describe('denied: unsafe combinations and malformed input', () => {
  const cases = [
    ['stop', '--no-backup'],
    ['stop', '--all'],
    ['stop', '--project-id', 'x'],
    ['start', '--ignore-health-check'],
    ['start', '-x', 'unknown-container'],
    ['start', '-x', ''],
    ['status', '-o', 'yaml'],
    ['status', '--override-name', 'bad'],
    ['db', 'lint', '-s', 'auth'],
    ['db', 'lint', '--level', 'info'],
    ['migration', 'new'],
    ['migration', 'new', 'a', 'b'],
    ['migration', 'new', '../x'],
    ['migration', 'new', 'UpperCase'],
    ['status', '-o', 'env', '-o', 'json'],
    ['status', '--'],
    ['start', 'extra'],
    ['status', '-o'],
    ['status', '-o', '-x'],
    ['status', '-oenv'],
    ['status', '---x'],
    ['status', 'a\u0000b'],
    ['status', ''],
    ['--version', 'status'],
    ['--help', 'start'],
    [],
  ];
  for (const args of cases) test(`refuses ${JSON.stringify(args)}`, () => no(args, S));
});

describe('Decision 2: dangerous environment variables refuse execution', () => {
  const families = {
    [envNames.accessToken]: 'sbp_SECRET_VALUE_1',
    SUPABASE_DB_URL: 'postgresql://u:SECRET_VALUE_2@db.example:5432/postgres',
    SUPABASE_CLI_BINARY_OVERRIDE: 'C:\\SECRET_VALUE_3.exe',
    SUPABASE_PROJECT_ID: 'SECRET_VALUE_4',
    SUPABASE_WORKDIR: '/SECRET_VALUE_5',
    SUPABASE_OTLP_ENDPOINT: 'https://SECRET_VALUE_6.example',
    SUPABASE_SERVICE_ROLE_KEY: 'SECRET_VALUE_7',
    PGHOST: 'SECRET_VALUE_8.example',
    PGPASSWORD: 'SECRET_VALUE_9',
    PGSERVICEFILE: '/SECRET_VALUE_10',
    DATABASE_URL: 'postgresql://SECRET_VALUE_11',
    DOCKER_HOST: 'tcp://SECRET_VALUE_12.example:2376',
    DOCKER_CONTEXT: 'SECRET_VALUE_13',
  };
  for (const [name, value] of Object.entries(families)) {
    test(`${name} is detected, by name only`, () => {
      const found = dangerousEnvNames({ PATH: 'x', [name]: value });
      expect(found.map((f) => f.name)).toEqual([name]);
      expect(JSON.stringify(found)).not.toContain(value);
    });
  }
  test('lower-case names are detected (Windows environments are case-insensitive)', () => {
    expect(dangerousEnvNames({ supabase_db_url: 'x', pghost: 'y' }).map((f) => f.name)).toEqual([
      'pghost',
      'supabase_db_url',
    ]);
  });
  test('benign variables and local Docker hosts are not refused', () => {
    expect(
      dangerousEnvNames({
        SUPABASE_TELEMETRY_DISABLED: '1',
        NEXT_PUBLIC_SUPABASE_URL: 'x',
        DOCKER_HOST: 'npipe:////./pipe/docker_engine',
      }),
    ).toEqual([]);
    expect(dangerousEnvNames({ DOCKER_HOST: 'unix:///var/run/docker.sock' })).toEqual([]);
  });
  test('prepareRun refuses before touching the binary and reports names only', () => {
    const r = prepareRun({
      args: ['migration', 'new', 'x'],
      env: { PATH: process.env.PATH, ...families },
      root: ROOT,
      runVersion: false,
    });
    expect(r.ok).toBe(false);
    for (const [name, value] of Object.entries(families)) {
      expect(r.reason).toContain(name);
      expect(r.reason).not.toContain(value);
    }
  });
});

describe('explicit child environment', () => {
  test('only allowlisted variables are inherited; forced telemetry opt-outs are set', () => {
    const child = buildChildEnv({
      PATH: '/bin',
      SystemRoot: 'C:\\Windows',
      USERPROFILE: 'C:\\Users\\x',
      DOCKER_HOST: 'npipe:////./pipe/docker_engine',
      NODE_OPTIONS: '--require evil.js',
      HTTPS_PROXY: 'http://proxy',
      MY_SECRET: 'x',
      NEXT_PUBLIC_SUPABASE_URL: 'x',
      SUPABASE_TELEMETRY_DISABLED: '0',
      GITHUB_TOKEN: 'x',
    });
    expect(Object.keys(child).sort()).toEqual(
      ['DO_NOT_TRACK', 'PATH', 'SUPABASE_TELEMETRY_DISABLED', 'SystemRoot', 'USERPROFILE'].sort(),
    );
    expect(child.SUPABASE_TELEMETRY_DISABLED).toBe(CHILD_ENV_FORCED.SUPABASE_TELEMETRY_DISABLED);
    expect(child.DO_NOT_TRACK).toBe('1');
  });
});

describe('link state and binary verification', { timeout: 60000 }, () => {
  test('a project link file refuses execution (temporary root)', () => {
    const root = temp();
    mkdirSync(join(root, 'supabase', '.temp'), { recursive: true });
    expect(linkStatePresent(root)).toBe(false);
    writeFileSync(
      join(root, 'supabase', '.temp', ['project', '-ref'].join('')),
      'abcdefghijklmnopqrst',
    );
    expect(linkStatePresent(root)).toBe(true);
    const r = prepareRun({
      args: ['migration', 'new', 'x'],
      env: { PATH: process.env.PATH },
      root,
      runVersion: false,
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/link file exists/);
    expect(r.reason).not.toContain('abcdefghijklmnopqrst');
  });
  test('the real CLI binary is verified at the pinned version', () => {
    // verifyCli limits its own --version spawn to 30 s, so a hung binary fails here with a reason,
    // inside this group's 60 s test timeout, instead of being reported as a Vitest timeout.
    const r = verifyCli(ROOT);
    expect(r, r.reason).toMatchObject({ ok: true });
    expect(r.version).toBe(
      JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).devDependencies.supabase,
    );
    expect(r.bin.startsWith(join(ROOT, 'node_modules'))).toBe(true);
  });
  test('a root without the pinned CLI package is refused', () => {
    const root = temp();
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ devDependencies: { supabase: '3.0.0' } }),
    );
    expect(verifyCli(root, { runVersion: false }).ok).toBe(false);
  });
  test('a non-exact version pin is refused (fail closed on unknown versions)', () => {
    const root = temp();
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ devDependencies: { supabase: '^3.0.0' } }),
    );
    expect(verifyCli(root, { runVersion: false })).toMatchObject({ ok: false });
  });
  test('an unsupported platform is refused', () => {
    expect(verifyCli(ROOT, { runVersion: false, platform: 'aix', arch: 'ppc64' }).ok).toBe(false);
  });
});

describe('F-1: execution is bound to the reviewed CLI version', () => {
  const W = { platform: 'win32', arch: 'x64' };
  function fakeCliTree({
    pin = REVIEWED_CLI_VERSION,
    launcher = pin,
    platformVersion = pin,
    platformName = '@supabase/cli-windows-x64',
    bin = true,
  } = {}) {
    const root = temp();
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ devDependencies: pin === null ? {} : { supabase: pin } }),
    );
    mkdirSync(join(root, 'node_modules', 'supabase'), { recursive: true });
    writeFileSync(
      join(root, 'node_modules', 'supabase', 'package.json'),
      JSON.stringify(
        launcher === null ? { name: 'supabase' } : { name: 'supabase', version: launcher },
      ),
    );
    const dir = join(root, 'node_modules', '@supabase', 'cli-windows-x64');
    mkdirSync(join(dir, 'bin'), { recursive: true });
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: platformName, version: platformVersion }),
    );
    if (bin) writeFileSync(join(dir, 'bin', 'supabase.exe'), '');
    return root;
  }
  const verify = (root, reported = REVIEWED_CLI_VERSION) =>
    verifyCli(root, { ...W, readVersion: () => reported });

  test('the reviewed version is an exact version and equals the repository pin', () => {
    expect(REVIEWED_CLI_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    const pin = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).devDependencies
      .supabase;
    expect(pin).toBe(REVIEWED_CLI_VERSION);
  });
  test('a complete tree at the reviewed version, whose binary reports it, is accepted', () => {
    expect(verify(fakeCliTree())).toMatchObject({ ok: true, version: REVIEWED_CLI_VERSION });
  });

  describe('version change: pin, install and binary agree on an unreviewed version', () => {
    for (const v of ['3.0.1', '3.1.0', '4.0.0', '2.99.0']) {
      test(`${v} is refused although package.json and node_modules agree`, () => {
        const r = verify(fakeCliTree({ pin: v }), v);
        expect(r.ok).toBe(false);
        expect(r.reason).toMatch(/has not been reviewed/);
      });
    }
    test('prepareRun refuses an unreviewed version before running anything', () => {
      const root = fakeCliTree({ pin: '3.1.0' });
      const r = prepareRun({
        args: ['migration', 'new', 'x'],
        env: { PATH: process.env.PATH },
        root,
        runVersion: false,
      });
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/has not been reviewed/);
    });
  });

  describe('version mismatch', () => {
    test('installed launcher package differs from the pin', () => {
      expect(verify(fakeCliTree({ launcher: '3.0.1' })).reason).toMatch(/differs from pinned/);
    });
    test('platform package version differs from the pin', () => {
      expect(verify(fakeCliTree({ platformVersion: '3.0.1' })).ok).toBe(false);
    });
    test('platform package has an unexpected name', () => {
      expect(verify(fakeCliTree({ platformName: '@evil/cli-windows-x64' })).ok).toBe(false);
    });
    test('the binary reports a different version than the packages', () => {
      expect(verify(fakeCliTree(), '3.0.1').reason).toMatch(/unexpected version/);
    });
    test('the binary is missing', () => {
      expect(verify(fakeCliTree({ bin: false })).ok).toBe(false);
    });
  });

  describe('unknown or unverifiable version', () => {
    for (const reported of [
      '',
      'v3.0.0',
      '3.0.0-beta.1',
      '3.0.0 (dev)',
      'unknown',
      null,
      undefined,
    ]) {
      test(`binary --version output ${JSON.stringify(reported)} is refused`, () => {
        expect(verifyCli(fakeCliTree(), { ...W, readVersion: () => reported }).ok).toBe(false);
      });
    }
    test('a failing --version read is refused', () => {
      const r = verifyCli(fakeCliTree(), {
        ...W,
        readVersion: () => {
          throw new Error('spawn failed');
        },
      });
      expect(r.ok).toBe(false);
    });
    for (const pin of ['^3.0.0', '~3.0.0', 'latest', '3.0', '>=3.0.0', '*', null]) {
      test(`pin ${JSON.stringify(pin)} is refused`, () => {
        expect(
          verify(
            fakeCliTree({
              pin,
              launcher: REVIEWED_CLI_VERSION,
              platformVersion: REVIEWED_CLI_VERSION,
            }),
          ).ok,
        ).toBe(false);
      });
    }
    test('an installed launcher package without a version is refused', () => {
      expect(verify(fakeCliTree({ launcher: null })).ok).toBe(false);
    });
  });
});

describe('the npm scripts use permitted arguments', () => {
  test('every script that calls run-supabase.mjs validates; engine scripts are refused under F-2', () => {
    const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
    const calls = Object.entries(scripts).filter(([, cmd]) => cmd.includes('run-supabase.mjs'));
    expect(calls.map(([n]) => n).sort()).toEqual(
      [
        'db:lint',
        'db:migration:new',
        'db:start',
        'db:status',
        'db:stop',
        'db:reset:cli',
        'db:test:run1',
        'db:test:post-run',
        'db:test:evidence',
        'db:test:concurrency',
        'db:test:post-api',
        'db:test:mfa-fixture',
        'db:test:review-fixture',
        'db:test:appeal-fixture',
        'db:test:report-fixture',
        'db:test:people-fixture',
        'db:test:venture-fixture',
        // L2: the TEST policy publication for the browser checks (disposable local stack only).
        'db:test:policy-fixture',
        // E3b: the Pod suggestion master switch ON for the browser checks (disposable local stack only).
        'db:test:suggestion-fixture',
        // R-26b: a Pod whose (throwaway) Founder left, for the interim lead browser checks (disposable local stack only).
        'db:test:lead-fixture',
      ].sort(),
    );
    for (const [name, cmd] of calls) {
      const args = cmd.split('run-supabase.mjs')[1].trim().split(/\s+/).filter(Boolean);
      const withName = name === 'db:migration:new' ? [...args, 'example_name'] : args;
      // Path arguments (db:test:run1, db:test:post-run, db:test:evidence, db:test:concurrency) are resolved against the repository root, as the wrapper does.
      expect(validateArgs(withName, { ...S, root: ROOT }).ok, `${name} specification`).toBe(true);
      const r = validateArgs(withName, { root: ROOT });
      if (name === 'db:migration:new') expect(r.ok, name).toBe(true);
      else
        expect(r.reason, name).toMatch(
          /not enabled \(requires a container engine verified as local \(finding F-2\)/,
        );
    }
  });
});

describe('end-to-end: the wrapper never prints values', { timeout: 60000 }, () => {
  const run = (args, extraEnv) =>
    spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), ...args], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...extraEnv },
    });
  test('--version runs the verified CLI with a clean environment', () => {
    const r = run(['--version'], {});
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('3.0.0');
  });
  test('a binary override is refused and its value is not printed', () => {
    const r = run(['--version'], { SUPABASE_CLI_BINARY_OVERRIDE: 'C:\\LEAK_MARKER_A.exe' });
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toContain('SUPABASE_CLI_BINARY_OVERRIDE');
    expect(r.stdout + r.stderr).not.toContain('LEAK_MARKER_A');
  });
  test('a credential variable is refused and its value is not printed', () => {
    const r = run(['--version'], {
      [envNames.accessToken]: 'sbp_LEAK_MARKER_B',
      PGPASSWORD: 'LEAK_MARKER_C',
    });
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).not.toMatch(/LEAK_MARKER_[BC]/);
  });
  test('a remote flag and an inactive command are refused without running the CLI', () => {
    expect(run(['db', 'lint', F.remote], {}).status).toBe(1);
    expect(run(['db', 'reset'], {}).status).toBe(1);
  });
});
