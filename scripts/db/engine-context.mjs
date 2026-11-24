// Container-engine context inspection (Phase 2 B1, finding F-2). Read-only; pure apart from file reads.
//
// Why: with DOCKER_HOST and DOCKER_CONTEXT absent, Supabase CLI 3.0.0 reaches the engine through the
// `docker` executable (observed: `status` runs `docker container inspect …`). The engine is then chosen by
// the Docker config folder: DOCKER_CONFIG, else <home>/.docker, whose config.json `currentContext` names
// a context whose metadata (contexts/meta/<sha256(name)>/meta.json, Endpoints.docker.Host) may be a remote
// tcp:// or ssh:// engine. The same resolution appears in the CLI binary (functions Yin, jio and Fio,
// docs/phase2/B1_F2_DOCKER_CONTEXT_PROPOSAL.md, Appendix A). If `docker` is missing, the CLI falls back to
// `podman`, which honours CONTAINER_HOST, CONTAINER_CONNECTION and its own connection configuration.
//
// What this module does: it reports every configuration that could select a remote or unverifiable engine.
// It fails closed: unreadable, oversized, malformed or ambiguous configuration is a finding. It checks every
// candidate home folder (Windows: USERPROFILE, HOMEDRIVE+HOMEPATH, HOME; POSIX: HOME), because which one the
// CLI and `docker` use is not fully established.
//
// What it does NOT do: it does not prove that a local engine is running or that a local socket really belongs
// to a local engine (a socket can be forwarded). A clean result is necessary, not sufficient: engine commands
// stay disabled in cli-policy.mjs until positive local-engine verification exists (F-2, Phase 2).
// Findings name categories only, never paths, context names, hosts or file content.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The only endpoints treated as local: a named pipe on this machine or an absolute Unix socket path. */
export const LOCAL_ENGINE_ENDPOINT =
  /^(npipe:\/\/\/\/\.\/pipe\/[A-Za-z0-9_.-]+|unix:\/\/\/[A-Za-z0-9_./-]+)$/;
const MAX_CONFIG_BYTES = 1024 * 1024;

/** Case-insensitive lookup (Windows environments are case-insensitive). Empty values count as unset. */
function envValue(env, name) {
  for (const [k, v] of Object.entries(env))
    if (k.toUpperCase() === name && typeof v === 'string' && v !== '') return v;
  return undefined;
}

/** Every folder that may be the user's home for the CLI or `docker`, without duplicates. */
export function homeCandidates(env, platform = process.platform) {
  const out = [];
  if (platform === 'win32') {
    const profile = envValue(env, 'USERPROFILE');
    if (profile) out.push(profile);
    const drive = envValue(env, 'HOMEDRIVE');
    const path = envValue(env, 'HOMEPATH');
    if (drive && path) out.push(drive + path);
  }
  const home = envValue(env, 'HOME');
  if (home) out.push(home);
  return [...new Set(out)];
}

/** Reads a small regular file. Returns { state: 'absent' | 'ok' | 'invalid', text?, why? }. */
function readSmallFile(path) {
  let st;
  try {
    st = lstatSync(path);
  } catch (e) {
    return e && e.code === 'ENOENT' ? { state: 'absent' } : { state: 'invalid', why: 'unreadable' };
  }
  if (st.isSymbolicLink()) return { state: 'invalid', why: 'a symbolic link' };
  if (!st.isFile()) return { state: 'invalid', why: 'not a regular file' };
  if (st.size > MAX_CONFIG_BYTES) return { state: 'invalid', why: 'larger than 1 MiB' };
  try {
    return { state: 'ok', text: readFileSync(path, 'utf8') };
  } catch {
    return { state: 'invalid', why: 'unreadable' };
  }
}

function parseObject(text) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function scheme(endpoint) {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(endpoint);
  return m ? m[1].toLowerCase() : 'unknown';
}

/** Findings for one Docker config folder. */
function dockerFolderFindings(dir) {
  const cfg = readSmallFile(join(dir, 'config.json'));
  if (cfg.state === 'absent') return [];
  if (cfg.state === 'invalid') return [`a Docker configuration file is ${cfg.why}`];
  const obj = parseObject(cfg.text);
  if (!obj) return ['a Docker configuration file is not a valid JSON object'];
  const name = obj.currentContext;
  if (name === undefined || name === '' || name === 'default') return [];
  if (typeof name !== 'string')
    return ['a Docker configuration file has an invalid currentContext'];
  const id = createHash('sha256').update(name, 'utf8').digest('hex');
  const meta = readSmallFile(join(dir, 'contexts', 'meta', id, 'meta.json'));
  if (meta.state === 'absent')
    return ['the active Docker context has no metadata, so its endpoint is unknown'];
  if (meta.state === 'invalid') return [`the active Docker context metadata is ${meta.why}`];
  const m = parseObject(meta.text);
  const host = m && m.Endpoints && m.Endpoints.docker && m.Endpoints.docker.Host;
  if (typeof host !== 'string' || host === '')
    return ['the active Docker context has no Docker endpoint'];
  if (!LOCAL_ENGINE_ENDPOINT.test(host))
    return [
      `the active Docker context endpoint is not a local named pipe or socket (scheme ${scheme(host)})`,
    ];
  return [];
}

/** Findings for Docker contexts selected through configuration files. */
export function dockerContextFindings(env, { platform = process.platform } = {}) {
  const findings = [];
  const homes = homeCandidates(env, platform);
  const dirs = [];
  const configured = envValue(env, 'DOCKER_CONFIG');
  if (configured) dirs.push(configured);
  for (const h of homes) dirs.push(join(h, '.docker'));
  if (homes.length === 0)
    findings.push('no home folder is set, so the active Docker context cannot be established');
  for (const dir of [...new Set(dirs)]) findings.push(...dockerFolderFindings(dir));
  return [...new Set(findings)];
}

/** Locates an executable on PATH (PATHEXT on Windows). */
export function onPath(name, env, platform = process.platform) {
  const path = envValue(env, 'PATH');
  if (!path) return false;
  const exts =
    platform === 'win32'
      ? [
          '',
          // Windows matches PATHEXT case-insensitively; try both cases so case-sensitive file systems agree.
          ...(envValue(env, 'PATHEXT') || '.COM;.EXE;.BAT;.CMD')
            .split(';')
            .filter(Boolean)
            .flatMap((e) => [e, e.toLowerCase()]),
        ]
      : [''];
  for (const dir of path.split(platform === 'win32' ? ';' : ':').filter(Boolean))
    for (const ext of exts) {
      try {
        if (lstatSync(join(dir, name + ext)).isFile()) return true;
      } catch {
        /* not here */
      }
    }
  return false;
}

/** Findings for Podman: an installed executable or any connection configuration. Podman is not supported. */
export function podmanFindings(env, { platform = process.platform } = {}) {
  const findings = [];
  if (onPath('podman', env, platform))
    findings.push('Podman is installed (on PATH); Podman engines are not supported');
  const dirs = [];
  const xdg = envValue(env, 'XDG_CONFIG_HOME');
  if (xdg) dirs.push(join(xdg, 'containers'));
  for (const h of homeCandidates(env, platform)) dirs.push(join(h, '.config', 'containers'));
  if (platform === 'win32') {
    const appdata = envValue(env, 'APPDATA');
    const programdata = envValue(env, 'PROGRAMDATA');
    if (appdata) dirs.push(join(appdata, 'containers'));
    if (programdata) dirs.push(join(programdata, 'containers'));
  } else {
    dirs.push('/etc/containers', '/usr/share/containers');
  }
  for (const dir of [...new Set(dirs)]) {
    if (readSmallFile(join(dir, 'podman-connections.json')).state !== 'absent')
      findings.push('Podman connection configuration found');
    const conf = readSmallFile(join(dir, 'containers.conf'));
    if (conf.state === 'invalid') findings.push(`a Podman containers.conf is ${conf.why}`);
    else if (
      conf.state === 'ok' &&
      /^\s*(active_service|service_destinations)\b|^\s*\[engine\.service_destinations/m.test(
        conf.text,
      )
    )
      findings.push('a Podman containers.conf selects a service destination');
  }
  return [...new Set(findings)];
}

/**
 * Null when no configuration that could select a remote or unverified engine was found; otherwise the
 * refusal reason (categories only). A null result does not prove a local engine (see header).
 */
export function engineContextRefusal(env, { platform = process.platform } = {}) {
  const findings = [
    ...dockerContextFindings(env, { platform }),
    ...podmanFindings(env, { platform }),
  ];
  if (findings.length === 0) return null;
  return `refusing: the container engine cannot be verified as local (finding F-2): ${findings.join('; ')}.`;
}

/* ------------------------------------------------------------------ positive verification (F-2 Phase 2) */

/** The engine socket of a GitHub-hosted Linux runner: the only endpoint engine commands are pinned to. */
export const RUNNER_ENGINE_SOCKET = '/var/run/docker.sock';

/**
 * Positive local-engine verification (finding F-2), granted ONLY on a GitHub-hosted Actions runner
 * (approved environment decision, B1 completion): a disposable Linux VM whose Docker engine runs on the
 * VM itself. All of these must hold:
 *   - Linux, with CI=true, GITHUB_ACTIONS=true and RUNNER_ENVIRONMENT=github-hosted (self-hosted runners
 *     are refused: their engine is whatever their owner configured);
 *   - DOCKER_HOST and DOCKER_CONTEXT unset, and no Docker or Podman configuration that could select a
 *     remote engine (engineContextRefusal);
 *   - the local engine socket exists and is a Unix socket.
 * Engine commands are then pinned to that socket (DOCKER_HOST is set explicitly in the child).
 * Everywhere else, including this repository's developer machines, engine commands stay refused.
 * Limits: environment variables can be set by hand, so this is a guard against mistakes, not against a
 * person deliberately impersonating a runner (who could also run the CLI directly). `stat`, `hasDocker` and
 * `inspect` are injectable for tests only. Returns { ok: true } or { ok: false, reason } (categories only).
 */
export function runnerEngineVerification(
  env,
  {
    platform = process.platform,
    stat = lstatSync,
    hasDocker = (e, p) => onPath('docker', e, p),
    inspect = (e, p) => [
      ...dockerContextFindings(e, { platform: p }),
      ...podmanFindings(e, { platform: p }),
    ],
  } = {},
) {
  if (platform !== 'linux')
    return { ok: false, reason: 'not a Linux GitHub-hosted Actions runner' };
  if (envValue(env, 'CI') !== 'true' || envValue(env, 'GITHUB_ACTIONS') !== 'true')
    return { ok: false, reason: 'not running in GitHub Actions' };
  if (envValue(env, 'RUNNER_ENVIRONMENT') !== 'github-hosted')
    return { ok: false, reason: 'not a GitHub-hosted runner' };
  if (envValue(env, 'DOCKER_HOST') !== undefined || envValue(env, 'DOCKER_CONTEXT') !== undefined)
    return { ok: false, reason: 'DOCKER_HOST or DOCKER_CONTEXT is set' };
  if (!hasDocker(env, platform)) return { ok: false, reason: 'docker is not on PATH' };
  // GitHub-hosted Ubuntu images ship Podman. The CLI falls back to podman only when docker is missing, and
  // engine commands here are pinned to the Docker socket, so an installed podman executable alone is not a
  // finding on a runner. Every other finding (Docker contexts and config, Podman connection configuration)
  // still refuses.
  const findings = inspect(env, platform).filter(
    (f) => !f.startsWith('Podman is installed (on PATH)'),
  );
  if (findings.length)
    return {
      ok: false,
      reason: `engine configuration could select another engine: ${findings.join('; ')}`,
    };
  let st;
  try {
    st = stat(RUNNER_ENGINE_SOCKET);
  } catch {
    return { ok: false, reason: 'the local engine socket is missing' };
  }
  if (!st.isSocket())
    return { ok: false, reason: 'the local engine endpoint is not a Unix socket' };
  return { ok: true };
}

/* ------------------------------------------------- positive verification: Docker Desktop on Windows */

/** Docker Desktop's Linux engine pipe. A `\\.\pipe\` name exists on this machine only (a remote pipe is `\\host\pipe\`). */
export const DESKTOP_ENGINE_PIPE = 'dockerDesktopLinuxEngine';
export const DESKTOP_ENGINE_ENDPOINT = `npipe:////./pipe/${DESKTOP_ENGINE_PIPE}`;
/** The engine name Docker Desktop's own VM reports (`docker info --format {{.Name}}`). */
export const DESKTOP_ENGINE_NAME = 'docker-desktop';
/** Explicit, per-shell opt-in: nothing enables a developer machine silently. Not a secret. */
export const DESKTOP_OPT_IN = Object.freeze({
  name: 'CEEMPOD_LOCAL_ENGINE',
  value: 'docker-desktop',
});

const listLocalPipes = () => readdirSync('\\\\.\\pipe\\');
const askEngineName = (env) => {
  const r = spawnSync('docker', ['info', '--format', '{{.Name}}'], {
    env: { ...env, DOCKER_HOST: DESKTOP_ENGINE_ENDPOINT },
    encoding: 'utf8',
    shell: false,
    timeout: 30000,
    windowsHide: true,
  });
  return r.status === 0 ? String(r.stdout ?? '').trim() : null;
};

/**
 * Positive local-engine verification (finding F-2) for a developer's Windows machine running Docker Desktop
 * (founder decision, 24 November 2026: Docker is the preferred local database-testing environment). All of
 * these must hold:
 *   - Windows, and the explicit opt-in CEEMPOD_LOCAL_ENGINE=docker-desktop in this shell;
 *   - DOCKER_HOST and DOCKER_CONTEXT unset, and no Docker or Podman configuration that could select a
 *     remote engine (the same inspection as everywhere else);
 *   - `docker` on PATH;
 *   - Docker Desktop's named pipe exists among this machine's local pipes (`\\.\pipe\`);
 *   - the engine reached through THAT pipe reports itself as Docker Desktop's own VM ("docker-desktop").
 * Engine commands are then pinned to that pipe (DOCKER_HOST is set explicitly in the child), like the runner
 * socket on CI. Everything else stays refused: other platforms, remote or TCP/SSH engines, other contexts.
 * Limits (as for the runner check): a guard against mistakes, not against a person deliberately faking it.
 * `listPipes`, `hasDocker`, `inspect` and `engineName` are injectable for tests only.
 * Returns { ok: true } or { ok: false, optedIn, reason } (categories only).
 */
export function desktopEngineVerification(
  env,
  {
    platform = process.platform,
    listPipes = listLocalPipes,
    hasDocker = (e, p) => onPath('docker', e, p),
    inspect = (e, p) => [
      ...dockerContextFindings(e, { platform: p }),
      ...podmanFindings(e, { platform: p }),
    ],
    engineName = askEngineName,
  } = {},
) {
  if (envValue(env, DESKTOP_OPT_IN.name) !== DESKTOP_OPT_IN.value)
    return {
      ok: false,
      optedIn: false,
      reason: `local Docker Desktop not opted in (set ${DESKTOP_OPT_IN.name}=${DESKTOP_OPT_IN.value})`,
    };
  const no = (reason) => ({ ok: false, optedIn: true, reason });
  if (platform !== 'win32') return no('local Docker Desktop verification is for Windows only');
  if (envValue(env, 'DOCKER_HOST') !== undefined || envValue(env, 'DOCKER_CONTEXT') !== undefined)
    return no('DOCKER_HOST or DOCKER_CONTEXT is set');
  if (!hasDocker(env, platform)) return no('docker is not on PATH');
  const findings = inspect(env, platform);
  if (findings.length)
    return no(`engine configuration could select another engine: ${findings.join('; ')}`);
  let pipes;
  try {
    pipes = listPipes();
  } catch {
    return no('the local named pipes cannot be listed');
  }
  if (!Array.isArray(pipes) || !pipes.includes(DESKTOP_ENGINE_PIPE))
    return no('Docker Desktop is not running (its local engine pipe is missing)');
  if (engineName(env) !== DESKTOP_ENGINE_NAME)
    return no('the engine behind the local pipe is not Docker Desktop');
  return { ok: true };
}
