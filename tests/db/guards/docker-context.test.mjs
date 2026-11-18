// F-2: Docker context isolation. Engine commands are disabled; Docker and Podman configuration that could
// select a remote or unverified engine is refused; no Docker variable reaches the CLI.
// All fixtures are temporary folders. No Docker, Podman or Supabase command is run; the only real CLI
// execution is `--version` in the end-to-end group.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  CHILD_ENV_ALLOWLIST,
  COMMANDS,
  buildChildEnv,
  dangerousEnvNames,
  enginePreflight,
  prepareRun,
  validateArgs,
} from '../../../scripts/db/cli-policy.mjs';
import {
  dockerContextFindings,
  engineContextRefusal,
  homeCandidates,
  onPath,
  podmanFindings,
} from '../../../scripts/db/engine-context.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';

const dirs = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-f2-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

// Fixture values carry MARKER so a single check finds any leak of a path, host or context name.
const LEAK = /MARKER|203\.0\.113/;
const REMOTE_TCP = 'tcp://203.0.113.10:2376';
const REMOTE_SSH = 'ssh://deploy-MARKER@203.0.113.11';

/** Writes a Docker config folder: config.json and, optionally, the context metadata for its currentContext. */
function dockerFolder(dir, { context, host, config, meta } = {}) {
  mkdirSync(dir, { recursive: true });
  if (config !== undefined) writeFileSync(join(dir, 'config.json'), config);
  else if (context !== undefined)
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ currentContext: context }));
  if (context !== undefined && (host !== undefined || meta !== undefined)) {
    const id = createHash('sha256').update(context, 'utf8').digest('hex');
    const m = join(dir, 'contexts', 'meta', id);
    mkdirSync(m, { recursive: true });
    writeFileSync(
      join(m, 'meta.json'),
      meta !== undefined
        ? meta
        : JSON.stringify({ Name: context, Endpoints: { docker: { Host: host } } }),
    );
  }
  return dir;
}
/** A home folder whose .docker folder has the given settings. */
function home(settings) {
  const h = join(temp(), 'home-MARKER');
  dockerFolder(join(h, '.docker'), settings);
  return h;
}
const WIN = { platform: 'win32' };
const LINUX = { platform: 'linux' };
const winEnv = (h, extra = {}) => ({ USERPROFILE: h, PATH: '', ...extra });
const linuxEnv = (h, extra = {}) => ({ HOME: h, PATH: '', ...extra });
const refusal = (env, opts) => {
  const r = engineContextRefusal(env, opts);
  if (r !== null) expect(r, 'refusal must not reveal fixture values').not.toMatch(LEAK);
  return r;
};

/* ---------------------------------------------------------------- P1: engine commands disabled */

describe('F-2 P1: commands that reach the container engine are disabled', () => {
  const engineCommands = [
    ['start'],
    ['start', '-x', 'studio'],
    ['stop'],
    ['status'],
    ['db', 'lint'],
    ['db', 'lint', '--level', 'error'],
  ];
  for (const args of engineCommands)
    test(`${args.join(' ')} is refused with the F-2 reason`, () => {
      const r = validateArgs(args);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/requires a container engine verified as local \(finding F-2\)/);
    });
  test('every command that reaches the engine is marked, and only migration new stays enabled', () => {
    const engine = Object.keys(COMMANDS)
      .filter((c) => COMMANDS[c].requiresEngine)
      .sort();
    expect(engine).toEqual([
      'db lint',
      'db reset',
      'gen types',
      'start',
      'status',
      'stop',
      'test db',
    ]);
    const active = Object.keys(COMMANDS).filter((c) => COMMANDS[c].active);
    expect(active).toEqual(['migration new']);
    expect(COMMANDS['migration new'].requiresEngine).toBeUndefined();
  });
  test('migration new, --version and --help stay available', () => {
    for (const args of [['migration', 'new', 'baseline'], ['--version'], ['--help']])
      expect(validateArgs(args).ok, args.join(' ')).toBe(true);
  });
  test('prepareRun refuses engine commands before any binary inspection (root without a CLI)', () => {
    const root = temp();
    writeFileSync(join(root, 'package.json'), '{}');
    for (const args of [['start'], ['status']]) {
      const r = prepareRun({ args, env: { PATH: '' }, root, runVersion: false });
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/finding F-2/);
      expect(r.reason).not.toMatch(/not installed|pin/);
    }
  });
});

/* ---------------------------------------------------------------- P2: environment isolation */

describe('F-2 P2: Docker and Podman configuration variables', () => {
  const refused = {
    DOCKER_CONFIG: 'C:\\MARKER\\docker-config',
    DOCKER_CERT_PATH: 'C:\\MARKER\\certs',
    DOCKER_TLS_VERIFY: '1',
    DOCKER_TLS: '1',
    DOCKER_CONTEXT: 'remote-MARKER',
    DOCKER_HOST: REMOTE_TCP,
    CONTAINER_HOST: 'ssh://core@203.0.113.12/run/podman/podman.sock',
    CONTAINER_CONNECTION: 'prod-MARKER',
    CONTAINERS_CONF: 'C:\\MARKER\\containers.conf',
    CONTAINERS_CONF_OVERRIDE: 'C:\\MARKER\\override.conf',
  };
  for (const [name, value] of Object.entries(refused)) {
    test(`${name} is refused by name only`, () => {
      const found = dangerousEnvNames({ PATH: 'x', [name]: value });
      expect(found.map((f) => f.name)).toEqual([name]);
      expect(JSON.stringify(found)).not.toMatch(LEAK);
    });
    test(`${name} is refused in lower case and when empty`, () => {
      expect(dangerousEnvNames({ [name.toLowerCase()]: value }).map((f) => f.name)).toEqual([
        name.toLowerCase(),
      ]);
      if (name !== 'DOCKER_HOST')
        expect(dangerousEnvNames({ [name]: '' }).map((f) => f.name)).toEqual([name]);
    });
  }
  test('a local DOCKER_HOST is not refused, but no Docker or Podman variable is forwarded', () => {
    expect(dangerousEnvNames({ DOCKER_HOST: 'npipe:////./pipe/docker_engine' })).toEqual([]);
    const child = buildChildEnv({
      PATH: 'x',
      DOCKER_HOST: 'npipe:////./pipe/docker_engine',
      DOCKER_CONFIG: 'x',
      DOCKER_CERT_PATH: 'x',
      DOCKER_TLS_VERIFY: '1',
      DOCKER_API_VERSION: '1.41',
      CONTAINER_HOST: 'x',
      CONTAINERS_CONF: 'x',
    });
    expect(Object.keys(child).filter((k) => /^(DOCKER|CONTAINER)/i.test(k))).toEqual([]);
    expect(CHILD_ENV_ALLOWLIST.filter((k) => /^(DOCKER|CONTAINER)/.test(k))).toEqual([]);
  });
  test('prepareRun refuses migration new when Docker configuration is set, naming the variable only', () => {
    const r = prepareRun({
      args: ['migration', 'new', 'x'],
      env: { PATH: '', DOCKER_CONFIG: 'C:\\MARKER\\cfg' },
      root: ROOT,
      runVersion: false,
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('DOCKER_CONFIG');
    expect(r.reason).not.toMatch(LEAK);
  });
});

/* ---------------------------------------------------------------- P3: active-context inspection */

describe('F-2 P3: remote and unverified Docker contexts are refused', () => {
  test('remote TCP context selected through the Windows profile folder', () => {
    expect(refusal(winEnv(home({ context: 'prod-MARKER', host: REMOTE_TCP })), WIN)).toMatch(
      /not a local named pipe or socket \(scheme tcp\)/,
    );
  });
  test('remote SSH context selected through HOME on Linux', () => {
    expect(refusal(linuxEnv(home({ context: 'ssh-MARKER', host: REMOTE_SSH })), LINUX)).toMatch(
      /scheme ssh/,
    );
  });
  test('a context selected through a DOCKER_CONFIG folder is inspected too', () => {
    const dir = dockerFolder(join(temp(), 'cfg-MARKER'), { context: 'prod', host: REMOTE_TCP });
    const f = dockerContextFindings({ DOCKER_CONFIG: dir, USERPROFILE: temp() }, WIN);
    expect(f.join(' ')).toMatch(/scheme tcp/);
  });
  for (const [label, host] of [
    ['TCP to loopback', 'tcp://127.0.0.1:2375'],
    ['TCP to localhost', 'tcp://localhost:2375'],
    ['HTTP', 'http://203.0.113.10:2375'],
    ['HTTPS', 'https://203.0.113.10:2376'],
    ['fd', 'fd://'],
    ['named pipe on another machine', 'npipe://server-MARKER/pipe/docker_engine'],
    ['relative Unix socket', 'unix://relative/docker.sock'],
    ['no scheme', '203.0.113.10:2375'],
  ])
    test(`endpoint refused: ${label}`, () => {
      expect(refusal(winEnv(home({ context: 'x-MARKER', host })), WIN)).toMatch(/not a local/);
    });

  test('a context without metadata is refused as unknown', () => {
    expect(refusal(winEnv(home({ context: 'ghost-MARKER' })), WIN)).toMatch(/no metadata/);
  });
  const malformed = {
    'invalid config.json': { config: '{ not json' },
    'config.json is an array': { config: '[]' },
    'currentContext is a number': { config: '{"currentContext": 7}' },
    'invalid meta.json': { context: 'c-MARKER', meta: '{ nope' },
    'meta.json without an endpoint': { context: 'c-MARKER', meta: '{"Endpoints":{}}' },
    'meta.json with an empty endpoint': {
      context: 'c-MARKER',
      meta: '{"Endpoints":{"docker":{"Host":""}}}',
    },
  };
  for (const [label, settings] of Object.entries(malformed))
    test(`fails closed: ${label}`, () => {
      expect(refusal(winEnv(home(settings)), WIN)).not.toBeNull();
    });
  test('fails closed: config.json larger than 1 MiB, or a folder', () => {
    const big = home({ config: JSON.stringify({ pad: 'x'.repeat(1024 * 1024) }) });
    expect(refusal(winEnv(big), WIN)).toMatch(/larger than 1 MiB/);
    const h = join(temp(), 'h');
    mkdirSync(join(h, '.docker', 'config.json'), { recursive: true });
    expect(refusal(winEnv(h), WIN)).toMatch(/not a regular file/);
  });
  test('hostile context names cannot reach other files (metadata is found only by SHA-256 name)', () => {
    for (const name of ['../../etc/passwd-MARKER', '..\\..\\Windows-MARKER', 'x'.repeat(5000)])
      expect(
        refusal(winEnv(home({ config: JSON.stringify({ currentContext: name }) })), WIN),
      ).toMatch(/no metadata/);
  });
  test('fails closed when no home folder can be established', () => {
    expect(refusal({ PATH: '' }, WIN)).toMatch(/no home folder/);
    expect(refusal({ PATH: '', HOMEDRIVE: 'C:' }, WIN)).toMatch(/no home folder/);
    expect(refusal({ PATH: '' }, LINUX)).toMatch(/no home folder/);
  });
});

describe('F-2 P3: Windows home-folder variations', () => {
  test('home candidates: USERPROFILE, HOMEDRIVE+HOMEPATH and HOME on Windows; HOME only elsewhere', () => {
    const env = { USERPROFILE: 'C:\\U', HOMEDRIVE: 'D:', HOMEPATH: '\\H', HOME: 'E:\\home' };
    expect(homeCandidates(env, 'win32')).toEqual(['C:\\U', 'D:\\H', 'E:\\home']);
    expect(homeCandidates(env, 'linux')).toEqual(['E:\\home']);
    expect(homeCandidates({ userprofile: 'C:\\U', home: 'C:\\U' }, 'win32')).toEqual(['C:\\U']);
  });
  const remote = () => home({ context: 'prod-MARKER', host: REMOTE_TCP });
  test('a remote context in any one candidate refuses, even when the others are clean', () => {
    const clean = temp();
    const r = remote();
    const drive = r.slice(0, 2);
    const path = r.slice(2);
    expect(refusal({ USERPROFILE: r, PATH: '' }, WIN)).not.toBeNull();
    expect(
      refusal({ USERPROFILE: clean, HOMEDRIVE: drive, HOMEPATH: path, PATH: '' }, WIN),
    ).not.toBeNull();
    expect(refusal({ USERPROFILE: clean, HOME: r, PATH: '' }, WIN)).not.toBeNull();
    expect(refusal({ HOME: r, PATH: '' }, WIN)).not.toBeNull();
  });
  test('lower-case variable names are read (Windows environments are case-insensitive)', () => {
    expect(refusal({ userprofile: remote(), PATH: '' }, WIN)).not.toBeNull();
  });
});

/* ---------------------------------------------------------------- Podman */

describe('F-2: Podman configuration is refused (Podman is not supported)', () => {
  test('a podman executable on PATH (Windows PATHEXT forms) is refused', () => {
    for (const file of ['podman.exe', 'podman.cmd']) {
      const bin = temp();
      writeFileSync(join(bin, file), '');
      expect(onPath('podman', { PATH: bin, PATHEXT: '.EXE;.CMD' }, 'win32')).toBe(true);
      expect(refusal(winEnv(temp(), { PATH: bin, PATHEXT: '.EXE;.CMD' }), WIN)).toMatch(
        /Podman is installed/,
      );
    }
    expect(onPath('podman', { PATH: temp(), PATHEXT: '.EXE' }, 'win32')).toBe(false);
  });
  test('podman-connections.json in any user configuration folder is refused', () => {
    const appdata = temp();
    mkdirSync(join(appdata, 'containers'), { recursive: true });
    writeFileSync(join(appdata, 'containers', 'podman-connections.json'), '{"Connection":{}}');
    expect(refusal(winEnv(temp(), { APPDATA: appdata }), WIN)).toMatch(
      /Podman connection configuration/,
    );

    const xdg = temp();
    mkdirSync(join(xdg, 'containers'), { recursive: true });
    writeFileSync(join(xdg, 'containers', 'podman-connections.json'), '{}');
    expect(refusal(linuxEnv(temp(), { XDG_CONFIG_HOME: xdg }), LINUX)).toMatch(/Podman connection/);

    const h = temp();
    mkdirSync(join(h, '.config', 'containers'), { recursive: true });
    writeFileSync(join(h, '.config', 'containers', 'podman-connections.json'), '{}');
    expect(refusal(linuxEnv(h), LINUX)).toMatch(/Podman connection/);
  });
  for (const conf of [
    '[engine]\nactive_service = "prod"\n',
    '[engine]\n  service_destinations = {}\n',
    '[engine.service_destinations.prod]\nuri = "ssh://core@203.0.113.12/run/podman/podman.sock"\n',
  ])
    test(`containers.conf selecting a service destination is refused: ${conf.split('\n')[1].trim().slice(0, 30)}`, () => {
      const appdata = temp();
      mkdirSync(join(appdata, 'containers'), { recursive: true });
      writeFileSync(join(appdata, 'containers', 'containers.conf'), conf);
      expect(refusal(winEnv(temp(), { APPDATA: appdata }), WIN)).toMatch(/service destination/);
    });
  test('a containers.conf without a service destination is not a finding', () => {
    const appdata = temp();
    mkdirSync(join(appdata, 'containers'), { recursive: true });
    writeFileSync(
      join(appdata, 'containers', 'containers.conf'),
      '[containers]\nlog_size_max = 1000\n',
    );
    expect(podmanFindings(winEnv(temp(), { APPDATA: appdata }), WIN)).toEqual([]);
  });
});

/* ---------------------------------------------------------------- safe local configurations */

describe('F-2: safe local configurations produce no finding (necessary, not sufficient)', () => {
  const safe = {
    'no .docker folder': () => temp(),
    'empty config.json object': () => home({ config: '{}' }),
    'currentContext "default"': () => home({ config: '{"currentContext":"default"}' }),
    'currentContext empty string': () => home({ config: '{"currentContext":""}' }),
    'Docker Desktop named pipe context': () =>
      home({ context: 'desktop-linux', host: 'npipe:////./pipe/dockerDesktopLinuxEngine' }),
    'local Unix socket context': () =>
      home({ context: 'rootless', host: 'unix:///run/user/1000/docker.sock' }),
  };
  for (const [label, make] of Object.entries(safe))
    test(label, () => {
      expect(engineContextRefusal(winEnv(make()), WIN)).toBeNull();
      expect(engineContextRefusal(linuxEnv(make()), LINUX)).toBeNull();
    });
  test('a clean result still does not enable an engine command', () => {
    expect(enginePreflight('start', winEnv(temp()), WIN)).toBeNull();
    expect(validateArgs(['start']).ok).toBe(false);
  });
});

/* ---------------------------------------------------------------- the gate used by prepareRun */

describe('F-2: enginePreflight (the gate prepareRun applies to engine commands)', () => {
  const remote = () => winEnv(home({ context: 'prod-MARKER', host: REMOTE_TCP }));
  test('every engine command is refused under a remote context; migration new is not affected', () => {
    for (const c of ['start', 'stop', 'status', 'db lint', 'db reset', 'test db', 'gen types'])
      expect(enginePreflight(c, remote(), WIN), c).toMatch(/finding F-2/);
    expect(enginePreflight('migration new', remote(), WIN)).toBeNull();
    expect(enginePreflight('--version', remote(), WIN)).toBeNull();
  });
});

/* ---------------------------------------------------------------- end to end */

describe('F-2 end to end: the real wrapper', { timeout: 60000 }, () => {
  const run = (args, extra) =>
    spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), ...args], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...extra },
    });
  test('db:start with a remote context in the profile folder: refused, exit 1, nothing revealed', () => {
    const h = home({ context: 'prod-MARKER', host: REMOTE_TCP });
    const r = run(['start'], { USERPROFILE: h, HOME: h });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/finding F-2/);
    expect(r.stdout + r.stderr).not.toMatch(LEAK);
  });
  test('DOCKER_CONFIG refuses even --version, naming the variable only', () => {
    const r = run(['--version'], { DOCKER_CONFIG: join(temp(), 'MARKER') });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('DOCKER_CONFIG');
    expect(r.stdout + r.stderr).not.toMatch(LEAK);
  });
  test('--version does not need the engine and still works with a remote context configured', () => {
    const h = home({ context: 'prod-MARKER', host: REMOTE_TCP });
    const r = run(['--version'], { USERPROFILE: h, HOME: h });
    expect([r.status, r.stdout]).toEqual([0, '3.0.0\n']);
  });
});
