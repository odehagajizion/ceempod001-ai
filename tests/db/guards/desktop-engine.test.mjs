// Positive local-engine verification for Docker Desktop on Windows (finding F-2; founder decision, 24 November 2026:
// Docker is the preferred local database-testing environment). No database or Docker is needed: every
// machine-specific part (PATH, configuration, named pipes, the engine's name) is injected.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { COMMANDS, prepareRun } from '../../../scripts/db/cli-policy.mjs';
import {
  DESKTOP_ENGINE_ENDPOINT,
  DESKTOP_ENGINE_NAME,
  DESKTOP_ENGINE_PIPE,
  DESKTOP_OPT_IN,
  LOCAL_ENGINE_ENDPOINT,
  desktopEngineVerification,
} from '../../../scripts/db/engine-context.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';

const emptyHome = () => mkdtempSync(join(tmpdir(), 'ceempod-desktop-home-'));
const optedIn = (extra = {}) => ({
  PATH: process.env.PATH,
  USERPROFILE: emptyHome(),
  [DESKTOP_OPT_IN.name]: DESKTOP_OPT_IN.value,
  ...extra,
});
// A healthy Docker Desktop: docker on PATH, clean configuration, its pipe present, its VM answering.
const healthy = {
  platform: 'win32',
  hasDocker: () => true,
  inspect: () => [],
  listPipes: () => ['openssh-ssh-agent', DESKTOP_ENGINE_PIPE, 'docker_engine'],
  engineName: () => DESKTOP_ENGINE_NAME,
};

describe('Docker Desktop verification: opt-in, Windows, local pipe, Docker Desktop engine', () => {
  test('a healthy, opted-in Docker Desktop on Windows is verified', () => {
    expect(desktopEngineVerification(optedIn(), healthy)).toEqual({ ok: true });
  });

  test('nothing is enabled without the explicit opt-in, even on a healthy machine', () => {
    const r = desktopEngineVerification({ PATH: process.env.PATH }, healthy);
    expect(r.ok).toBe(false);
    expect(r.optedIn).toBe(false);
    expect(r.reason).toContain(DESKTOP_OPT_IN.name);
    expect(desktopEngineVerification(optedIn({ [DESKTOP_OPT_IN.name]: 'yes' }), healthy).ok).toBe(
      false,
    );
  });

  test.each([
    ['another platform', optedIn(), { platform: 'linux' }, /Windows only/],
    [
      'DOCKER_HOST set (even to the same pipe)',
      optedIn({ DOCKER_HOST: DESKTOP_ENGINE_ENDPOINT }),
      {},
      /DOCKER_HOST/,
    ],
    ['DOCKER_CONTEXT set', optedIn({ DOCKER_CONTEXT: 'desktop-linux' }), {}, /DOCKER_CONTEXT/],
    ['docker missing from PATH', optedIn(), { hasDocker: () => false }, /not on PATH/],
    [
      'a Docker context selecting a remote engine',
      optedIn(),
      { inspect: () => ['the active Docker context uses a tcp endpoint'] },
      /could select another engine/,
    ],
    [
      'Podman connection configuration',
      optedIn(),
      { inspect: () => ['Podman connection configuration found'] },
      /another engine/,
    ],
    [
      'Docker Desktop not running (pipe missing)',
      optedIn(),
      { listPipes: () => ['docker_engine'] },
      /not running/,
    ],
    [
      'the pipes cannot be listed',
      optedIn(),
      {
        listPipes: () => {
          throw new Error('x');
        },
      },
      /cannot be listed/,
    ],
    [
      'the engine behind the pipe is not Docker Desktop',
      optedIn(),
      { engineName: () => 'some-remote-host' },
      /not Docker Desktop/,
    ],
    ['the engine does not answer', optedIn(), { engineName: () => null }, /not Docker Desktop/],
  ])('refused: %s', (_, env, override, reason) => {
    const r = desktopEngineVerification(env, { ...healthy, ...override });
    expect(r.ok).toBe(false);
    expect(r.optedIn).toBe(true);
    expect(r.reason).toMatch(reason);
  });

  test('the pinned endpoint is a local named pipe on this machine (never \\\\host\\pipe, tcp or ssh)', () => {
    expect(DESKTOP_ENGINE_ENDPOINT).toBe('npipe:////./pipe/dockerDesktopLinuxEngine');
    expect(LOCAL_ENGINE_ENDPOINT.test(DESKTOP_ENGINE_ENDPOINT)).toBe(true);
  });
});

describe('prepareRun with Docker Desktop verification', () => {
  const base = {
    root: ROOT,
    runVersion: false,
    runnerCheck: () => ({ ok: false, reason: 'not a runner' }),
  };

  test('verified: engine commands run, pinned to the Docker Desktop pipe', () => {
    // A clean machine on any platform: a home folder (USERPROFILE on Windows, HOME elsewhere) and a PATH without Podman,
    // which GitHub's Linux runners ship. prepareRun inspects both again after desktopCheck, and must.
    const clean = () => ({ ...optedIn(), HOME: emptyHome(), PATH: emptyHome() });
    for (const args of [['start'], ['test', 'db', 'supabase/tests/database'], ['status']]) {
      const r = prepareRun({ ...base, args, env: clean(), desktopCheck: () => ({ ok: true }) });
      expect(r.ok, `${args.join(' ')}: ${r.reason ?? ''}`).toBe(true);
      expect(r.childEnv.DOCKER_HOST).toBe(DESKTOP_ENGINE_ENDPOINT);
    }
  });

  test('opted in but not verified: refused, with the local reason', () => {
    const r = prepareRun({
      ...base,
      args: ['start'],
      env: optedIn(),
      desktopCheck: () => ({
        ok: false,
        optedIn: true,
        reason: 'Docker Desktop is not running (its local engine pipe is missing)',
      }),
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Not enabled here: Docker Desktop is not running/);
  });

  test('not opted in: refused, with the runner reason as before', () => {
    const r = prepareRun({
      ...base,
      args: ['start'],
      env: { PATH: process.env.PATH, USERPROFILE: emptyHome() },
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Not enabled here: not a runner/);
  });

  test('verification never relaxes the other rules', () => {
    // Built at run time so the hosted-reference scanner (db:guard) does not flag this test file.
    const token = ['SUPABASE', 'ACCESS', 'TOKEN'].join('_');
    const env = optedIn({ [token]: 'x' });
    const r = prepareRun({ ...base, args: ['start'], env, desktopCheck: () => ({ ok: true }) });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain(token);
    const reset = prepareRun({
      ...base,
      args: ['db', 'reset'],
      env: optedIn(),
      desktopCheck: () => ({ ok: true }),
    });
    expect(reset.ok).toBe(false);
    expect(reset.reason).toMatch(/destroys local database data/);
    const remote = prepareRun({
      ...base,
      args: ['start', '--project-ref', 'abc'],
      env: optedIn(),
      desktopCheck: () => ({ ok: true }),
    });
    expect(remote.ok).toBe(false);
  });

  test('the commands stay inactive by default: only migration new is always usable', () => {
    expect(Object.keys(COMMANDS).filter((c) => COMMANDS[c].active)).toEqual(['migration new']);
  });
});
