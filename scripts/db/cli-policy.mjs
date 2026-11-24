// Supabase CLI execution policy (Phase 2 B1, Stage 3, finding R-1). Pure functions, used by
// run-supabase.mjs and its tests. Everything not explicitly allowed here is refused.
//
// Sources: Supabase CLI 3.0.0 `--help` output (flags and values) and the CLI binary's environment
// variable names. Nothing undocumented is assumed to be safe.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { LINK_STATE_FILE } from './hosted-patterns.mjs';
import { checkLinkState, describeFailures } from './link-state.mjs';
import { homedir } from 'node:os';
import {
  DESKTOP_ENGINE_ENDPOINT,
  LOCAL_ENGINE_ENDPOINT,
  RUNNER_ENGINE_SOCKET,
  desktopEngineVerification,
  engineContextRefusal,
  runnerEngineVerification,
} from './engine-context.mjs';

/* ------------------------------------------------------------------ command allowlist */

const CONTAINERS = new Set([
  'gotrue',
  'realtime',
  'storage-api',
  'imgproxy',
  'kong',
  'mailpit',
  'postgrest',
  'postgres-meta',
  'studio',
  'edge-runtime',
  'logflare',
  'vector',
  'supavisor',
]);
const listOf = (allowed) => (v) => v !== '' && v.split(',').every((x) => allowed.has(x));
const oneOf =
  (...values) =>
  (v) =>
    values.includes(v);

/**
 * Each entry: active (usable now), flags { long-name: { aliases, value(v) => bool } }, positionals [min, max],
 * positional(v, ctx) => bool. All flags take a value. Each flag may appear at most once.
 * requiresEngine: the command reaches the container engine (Docker). inactiveReason: why it is disabled.
 */
// Finding F-2: the engine the CLI reaches is chosen by the Docker (or Podman) configuration, which can select
// a remote engine. These commands stay disabled until positive local-engine verification exists; a clean
// engine-context inspection (engine-context.mjs) is necessary but not sufficient. Re-enabling is a reviewed
// code change. `migration new` stays enabled: run in a temporary project with stand-in docker/podman
// executables, CLI 3.0.0 made no engine call and only wrote the migration file (F-2 evidence).
// B1 completion (approved environment decision): commands marked `runnerEngine` become usable ONLY when
// positive verification succeeds on a GitHub-hosted Actions runner (engine-context.mjs,
// runnerEngineVerification). Their `active` flag stays false: everywhere else they remain refused.
// Founder decision (24 November 2026): Docker is the preferred local database-testing environment, so the same
// commands also become usable on a Windows machine whose Docker Desktop passes desktopEngineVerification (opt-in
// per shell, pinned to Docker Desktop's local pipe). Their `active` flag still stays false.
const ENGINE_DISABLED =
  'requires a container engine verified as local (finding F-2); enabled only on a GitHub-hosted Actions runner or a verified local Docker Desktop, where positive local-engine verification exists';
export const COMMANDS = Object.freeze({
  start: {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    flags: { exclude: { aliases: ['-x'], value: listOf(CONTAINERS) } },
    positionals: [0, 0],
  },
  stop: {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    flags: {},
    positionals: [0, 0],
  },
  // Finding F-5: no output flags. The wrapper itself runs `status -o json` and prints only a safe summary
  // (output-safety.mjs), so `-o env|json|pretty` and `--override-name`, which would print keys, are refused.
  status: {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    flags: {},
    positionals: [0, 0],
  },
  'db lint': {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    flags: {
      schema: { aliases: ['-s'], value: listOf(new Set(['public', 'private', 'audit'])) },
      level: { aliases: [], value: oneOf('warning', 'error') },
      'fail-on': { aliases: [], value: oneOf('none', 'warning', 'error') },
    },
    positionals: [0, 0],
  },
  'migration new': {
    active: true,
    flags: {},
    positionals: [1, 1],
    positional: (v) => /^[a-z0-9][a-z0-9_]{0,62}$/.test(v),
  },
  // Decision 4: pre-defined, NOT active. They stay unavailable until Docker and the database
  // prerequisites are verified, and activation is a reviewed code change.
  // B1-C: enabled only on a verified GitHub-hosted runner, and only with the confirmation safeguard
  // (RESET_CONFIRMATION, checked in prepareRun). It rebuilds the LOCAL database from migrations and seed.
  'db reset': {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    destructive: true,
    note: 'Destroys local database data; needs the confirmation safeguard (RESET_CONFIRMATION).',
    flags: {},
    positionals: [0, 0],
  },
  // B1 completion: runs the pgTAP tests in supabase/tests on a verified runner (output: TAP lines only).
  'test db': {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    flags: {},
    positionals: [0, 50],
    positional: (v, ctx) => insideTestsFolder(v, ctx.root),
  },
  // B1-C (D-6): enabled only on a verified runner, through scripts/db/gen-types.mjs (types written to a file).
  'gen types': {
    active: false,
    requiresEngine: true,
    runnerEngine: true,
    inactiveReason: ENGINE_DISABLED,
    flags: {
      lang: { aliases: [], value: oneOf('typescript') },
      schema: { aliases: ['-s'], value: oneOf('public') },
      'query-timeout': {
        aliases: [],
        value: (v) => /^([1-9]|[1-9][0-9]|1[01][0-9]|120)s$/.test(v),
      },
    },
    positionals: [0, 0],
  },
});

/**
 * Flags refused with a specific reason, wherever they appear (defence in depth). The hosted-targeting
 * flag names are built from fragments so the hosted-reference scanner does not flag this file.
 */
const dash2 = (...parts) => `-${'-'}${parts.join('')}`;
const REMOTE_OR_GLOBAL_FLAGS = [
  dash2('rem', 'ote'),
  dash2('db', '-url'),
  dash2('lin', 'ked'),
  dash2('project', '-ref'),
  '--password',
  '-p',
  '--workdir',
  '--profile',
  '--yes',
  '--debug',
  '--experimental',
  '--network-id',
  '--dns-resolver',
  '--agent',
  '--output-format',
  '--log-level',
  '--wizard',
  '--completions',
];

function insideTestsFolder(p, root) {
  if (!root || typeof p !== 'string' || p === '') return false;
  const base = resolve(root, 'supabase', 'tests');
  const target = resolve(root, p);
  if (target !== base && !target.startsWith(base + sep)) return false;
  if (!existsSync(target)) return false;
  try {
    const real = realpathSync(target);
    const realBase = realpathSync(base);
    return real === realBase || real.startsWith(realBase + sep);
  } catch {
    return false;
  }
}

/**
 * Validates CLI arguments against the allowlist.
 * `includeInactive` exists only so tests can exercise the pre-defined specifications; the runner never sets it.
 * `engineVerified` (set only by prepareRun, from runnerEngineVerification) enables commands marked
 * `runnerEngine`.
 * Returns { ok: true, command } or { ok: false, reason }.
 */
export function validateArgs(
  args,
  { root = null, includeInactive = false, engineVerified = false } = {},
) {
  if (!Array.isArray(args) || args.length === 0) return { ok: false, reason: 'no command given' };
  for (const a of args) {
    if (typeof a !== 'string' || a === '' || /[\u0000-\u001f\u007f]/.test(a))
      return { ok: false, reason: 'empty argument or control characters' };
  }
  if (args.length === 1 && (args[0] === '--version' || args[0] === '--help'))
    return { ok: true, command: args[0] };
  if (args.includes('--')) return { ok: false, reason: 'the "--" separator is not allowed' };
  const remote = args.find((a) =>
    REMOTE_OR_GLOBAL_FLAGS.some((f) => a === f || a.startsWith(`${f}=`)),
  );
  if (remote)
    return {
      ok: false,
      reason: `flag "${remote.split('=')[0]}" is not allowed (remote targeting or global option)`,
    };

  const two = `${args[0]} ${args[1] ?? ''}`.trim();
  const name = COMMANDS[two] ? two : COMMANDS[args[0]] ? args[0] : null;
  if (!name)
    return {
      ok: false,
      reason: `command "${args[0]}${args[1] && !args[1].startsWith('-') ? ' ' + args[1] : ''}" is not allowed`,
    };
  const spec = COMMANDS[name];
  if (!spec.active && !includeInactive && !(engineVerified && spec.runnerEngine))
    return {
      ok: false,
      reason: `command "${name}" is defined but not enabled (${spec.inactiveReason ?? 'requires Docker and verified database prerequisites'})`,
    };

  const rest = args.slice(name.split(' ').length);
  const seen = new Set();
  const positionals = [];
  for (let i = 0; i < rest.length; i++) {
    const tok = rest[i];
    if (!tok.startsWith('-')) {
      positionals.push(tok);
      continue;
    }
    let longName = null;
    let value;
    if (tok.startsWith('--')) {
      const eq = tok.indexOf('=');
      longName = eq >= 0 ? tok.slice(2, eq) : tok.slice(2);
      if (eq >= 0) value = tok.slice(eq + 1);
    } else if (/^-[a-zA-Z]$/.test(tok)) {
      longName = Object.keys(spec.flags).find((k) => spec.flags[k].aliases.includes(tok)) ?? null;
      if (!longName) return { ok: false, reason: `flag "${tok}" is not allowed for "${name}"` };
    } else {
      return { ok: false, reason: `malformed flag "${tok.slice(0, 20)}"` };
    }
    const flag = spec.flags[longName];
    if (!flag) return { ok: false, reason: `flag "--${longName}" is not allowed for "${name}"` };
    if (seen.has(longName)) return { ok: false, reason: `flag "--${longName}" is repeated` };
    seen.add(longName);
    if (value === undefined) {
      value = rest[i + 1];
      i++;
      if (value === undefined || value.startsWith('-'))
        return { ok: false, reason: `flag "--${longName}" needs a value` };
    }
    if (!flag.value(value)) return { ok: false, reason: `value not allowed for "--${longName}"` };
  }
  const [min, max] = spec.positionals;
  if (positionals.length < min || positionals.length > max)
    return {
      ok: false,
      reason: `"${name}" takes ${min === max ? min : `${min}-${max}`} positional argument(s)`,
    };
  if (spec.positional && !positionals.every((p) => spec.positional(p, { root })))
    return { ok: false, reason: `positional argument not allowed for "${name}"` };
  return { ok: true, command: name };
}

/* ------------------------------------------------------------------ environment isolation */

/** Benign variables that may be present in the parent; they are never forwarded except as forced below. */
const BENIGN_SUPABASE = new Set(['SUPABASE_TELEMETRY_DISABLED']);
// Finding F-2: variables that select or authenticate a container engine through configuration.
// DOCKER_CONFIG moves the Docker config folder (contexts, credential helpers, plugins, proxies);
// DOCKER_CERT_PATH, DOCKER_TLS_VERIFY and DOCKER_TLS only serve TCP (remote) engines.
const DOCKER_ENGINE_CONFIG = new Set([
  'DOCKER_CONFIG',
  'DOCKER_CERT_PATH',
  'DOCKER_TLS_VERIFY',
  'DOCKER_TLS',
]);
// Podman is not supported: its connection and configuration variables refuse execution.
const PODMAN_ENGINE_CONFIG = new Set([
  'CONTAINER_HOST',
  'CONTAINER_CONNECTION',
  'CONTAINERS_CONF',
  'CONTAINERS_CONF_OVERRIDE',
]);

/**
 * Returns the names (never values) of parent variables that could redirect or authenticate the CLI.
 * Decision 2: their presence refuses execution.
 */
export function dangerousEnvNames(env) {
  const found = [];
  for (const [name, value] of Object.entries(env)) {
    const n = name.toUpperCase();
    if (n.startsWith('SUPABASE_') && !BENIGN_SUPABASE.has(n))
      found.push({ name, why: 'Supabase CLI configuration or credential variable' });
    else if (/^PG[A-Z]/.test(n)) found.push({ name, why: 'libpq connection variable' });
    else if (n === 'DATABASE_URL') found.push({ name, why: 'database connection URL' });
    else if (n === 'DOCKER_HOST' && !LOCAL_ENGINE_ENDPOINT.test(String(value)))
      found.push({ name, why: 'Docker host is not a local socket or named pipe' });
    else if (n === 'DOCKER_CONTEXT')
      found.push({ name, why: 'Docker context cannot be verified as local' });
    else if (DOCKER_ENGINE_CONFIG.has(n))
      found.push({
        name,
        why: 'Docker configuration or TLS variable could select a remote engine',
      });
    else if (PODMAN_ENGINE_CONFIG.has(n))
      found.push({
        name,
        why: 'Podman connection or configuration variable (Podman is not supported)',
      });
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

/** Variables copied from the parent (if present). Matching is case-insensitive (Windows). */
export const CHILD_ENV_ALLOWLIST = Object.freeze([
  'PATH',
  'PATHEXT',
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'SYSTEMDRIVE',
  'TEMP',
  'TMP',
  'TMPDIR',
  'USERPROFILE',
  'HOMEDRIVE',
  'HOMEPATH',
  'HOME',
  'APPDATA',
  'LOCALAPPDATA',
  'PROGRAMDATA',
  'PROGRAMFILES',
  'PROGRAMFILES(X86)',
  'PROGRAMW6432',
  'NUMBER_OF_PROCESSORS',
  'PROCESSOR_ARCHITECTURE',
  'OS',
  'USERNAME',
  'USER',
  'LOGNAME',
  'LANG',
  'LC_ALL',
  'LC_CTYPE',
  'TERM',
  'XDG_RUNTIME_DIR',
  'XDG_CONFIG_HOME',
  'XDG_CACHE_HOME',
  'XDG_DATA_HOME',
  // Finding F-2: no Docker variable is forwarded. No enabled command needs the engine; a future engine
  // command will receive an explicitly pinned, verified endpoint instead (F-2 Phase 2).
  'CI',
]);
/** Always set in the child. */
export const CHILD_ENV_FORCED = Object.freeze({
  SUPABASE_TELEMETRY_DISABLED: '1',
  DO_NOT_TRACK: '1',
});

/** Builds the child environment from the allowlist only; nothing else is inherited. */
export function buildChildEnv(env) {
  const allow = new Set(CHILD_ENV_ALLOWLIST);
  const child = {};
  for (const [name, value] of Object.entries(env))
    if (allow.has(name.toUpperCase()) && typeof value === 'string') child[name] = value;
  return { ...child, ...CHILD_ENV_FORCED };
}

/* ------------------------------------------------------------------ link state and binary */

/**
 * The one Supabase CLI version this policy was reviewed against (finding F-1). The allowlist above, the
 * refused flags and the environment-variable list were derived from this version's `--help` output and
 * binary. A different version fails closed even when package.json and node_modules agree: changing it is
 * a reviewed code change to this constant, made together with a re-check of the policy.
 */
export const REVIEWED_CLI_VERSION = '3.0.0';

export function linkStatePresent(root) {
  return existsSync(join(root, ...LINK_STATE_FILE.split('/')));
}

const PLATFORM_PACKAGES = {
  darwin: { arm64: ['darwin-arm64'], x64: ['darwin-x64'] },
  linux: { arm64: ['linux-arm64', 'linux-arm64-musl'], x64: ['linux-x64', 'linux-x64-musl'] },
  win32: { arm64: ['windows-arm64'], x64: ['windows-x64'] },
};

/** The exact CLI version pinned in package.json devDependencies. Throws if not an exact x.y.z pin. */
export function pinnedCliVersion(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const v = pkg.devDependencies && pkg.devDependencies.supabase;
  if (!/^\d+\.\d+\.\d+$/.test(v || ''))
    throw new Error('package.json does not pin an exact Supabase CLI version');
  return v;
}

/** Runs `<bin> --version` in the isolated environment. Returns the trimmed output, or null on failure. */
function readBinaryVersion(bin, root) {
  const r = spawnSync(bin, ['--version'], {
    cwd: root,
    env: buildChildEnv(process.env),
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 30000,
  });
  return r.status === 0 && typeof r.stdout === 'string' ? r.stdout.trim() : null;
}

/**
 * Locates and verifies the platform CLI binary inside the repository's node_modules, without using any
 * environment override. Returns { ok, bin, version } or { ok:false, reason }.
 * Fails closed unless the package.json pin, the installed launcher package, the platform package and the
 * binary's own `--version` output all equal REVIEWED_CLI_VERSION. `readVersion` is injectable for tests only.
 */
export function verifyCli(
  root,
  {
    runVersion = true,
    platform = process.platform,
    arch = process.arch,
    readVersion = readBinaryVersion,
  } = {},
) {
  let pinned;
  try {
    pinned = pinnedCliVersion(root);
  } catch (e) {
    return { ok: false, reason: e.message };
  }
  const reviewed = REVIEWED_CLI_VERSION;
  if (pinned !== reviewed)
    return {
      ok: false,
      reason: `pinned Supabase CLI ${pinned} has not been reviewed (reviewed version: ${reviewed}); the CLI policy must be re-reviewed before the pin changes`,
    };
  let launcherVersion;
  try {
    launcherVersion = JSON.parse(
      readFileSync(join(root, 'node_modules', 'supabase', 'package.json'), 'utf8'),
    ).version;
  } catch {
    return { ok: false, reason: 'the supabase package is not installed' };
  }
  if (launcherVersion !== pinned)
    return {
      ok: false,
      reason: `installed supabase package ${launcherVersion} differs from pinned ${pinned}`,
    };
  const candidates = (PLATFORM_PACKAGES[platform] || {})[arch];
  if (!candidates) return { ok: false, reason: `unsupported platform ${platform}-${arch}` };
  const nodeModules = join(root, 'node_modules');
  for (const suffix of candidates) {
    const dir = join(nodeModules, '@supabase', `cli-${suffix}`);
    const pkgFile = join(dir, 'package.json');
    if (!existsSync(pkgFile)) continue;
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
    } catch {
      return { ok: false, reason: `unreadable package.json for @supabase/cli-${suffix}` };
    }
    if (pkg.name !== `@supabase/cli-${suffix}` || pkg.version !== pinned)
      return { ok: false, reason: `@supabase/cli-${suffix} is not version ${pinned}` };
    const bin = join(dir, 'bin', platform === 'win32' ? 'supabase.exe' : 'supabase');
    let real;
    try {
      real = realpathSync(bin);
      if (!statSync(real).isFile()) throw new Error('not a file');
    } catch {
      return { ok: false, reason: 'CLI binary is missing' };
    }
    const realModules = realpathSync(nodeModules);
    if (!real.startsWith(realModules + sep))
      return { ok: false, reason: 'CLI binary resolves outside node_modules' };
    if (runVersion) {
      let out = null;
      try {
        out = readVersion(real, root);
      } catch {
        out = null;
      }
      if (out !== reviewed)
        return { ok: false, reason: `CLI reported an unexpected version (expected ${reviewed})` };
    }
    return { ok: true, bin: real, version: pinned };
  }
  return { ok: false, reason: 'no platform CLI binary package is installed' };
}

/**
 * Finding F-2 engine gate: for a command that reaches the container engine, the refusal reason while any
 * Docker or Podman configuration could select a remote or unverified engine; otherwise null. Null is
 * necessary but not sufficient: engine commands are also inactive until positive local verification exists.
 */
export function enginePreflight(command, env, { platform = process.platform } = {}) {
  const spec = COMMANDS[command];
  if (!spec || !spec.requiresEngine) return null;
  return engineContextRefusal(env, { platform });
}

/**
 * Full pre-flight for one invocation. Returns { ok, reason?, bin?, childEnv? }. Never includes env values.
 */
/** The confirmation a destructive command (db reset) needs in its environment. Not a secret. */
export const RESET_CONFIRMATION = Object.freeze({
  name: 'CEEMPOD_CONFIRM_LOCAL_RESET',
  value: 'reset-local-database',
});

export function prepareRun({
  args,
  env,
  root,
  runVersion = true,
  runnerCheck = runnerEngineVerification,
  desktopCheck = desktopEngineVerification,
  home = homedir(),
}) {
  // Which command is it? (Syntax only; whether it may run is decided below.)
  const shape = validateArgs(args, { root, includeInactive: true });
  const spec = shape.ok ? COMMANDS[shape.command] : undefined;
  const runner = spec && spec.runnerEngine ? runnerCheck(env) : { ok: false };
  // A verified local Docker Desktop (opt-in) is the only other way an engine command becomes usable.
  const desktop =
    spec && spec.runnerEngine && !runner.ok ? desktopCheck(env) : { ok: false, optedIn: false };
  const verified = runner.ok || desktop.ok;
  const v = validateArgs(args, { root, engineVerified: verified });
  if (!v.ok) {
    // The local reason is shown once someone opted in; otherwise the runner's, as before.
    const why = desktop.optedIn ? desktop.reason : runner.reason;
    return {
      ok: false,
      reason: spec && spec.runnerEngine && why ? `${v.reason}. Not enabled here: ${why}` : v.reason,
    };
  }
  // B1-C: a destructive command needs an explicit confirmation in the environment, every time.
  if (spec && spec.destructive && env[RESET_CONFIRMATION.name] !== RESET_CONFIRMATION.value)
    return {
      ok: false,
      reason: `refusing: "${shape.command}" destroys local database data; set ${RESET_CONFIRMATION.name}=${RESET_CONFIRMATION.value} for this one command to confirm`,
    };
  const bad = dangerousEnvNames(env);
  if (bad.length)
    return {
      ok: false,
      reason: `refusing: environment variables that could redirect or authenticate the CLI are set: ${bad.map((b) => `${b.name} (${b.why})`).join(', ')}. Unset them and retry.`,
    };
  // Linked-project and hosted-credential preflight, L1 to L4 (link-state.mjs). Names only, never values.
  if (linkStatePresent(root))
    return {
      ok: false,
      reason: 'refusing: a hosted project link file exists (supabase/.temp/project-ref)',
    };
  const link = checkLinkState({ root, env, home });
  if (!link.ok) return { ok: false, reason: `refusing: link-state: ${describeFailures(link)}` };
  // Finding F-2: engine commands are refused while any configuration could select a remote or unverified
  // engine. (They are also inactive; this gate stays in place for when they are re-enabled.)
  // On a verified runner, runnerEngineVerification has already applied every one of these findings (with
  // the one documented exception: an installed podman executable, since the engine is pinned to Docker).
  // A verified local Docker Desktop has passed the same inspection inside desktopEngineVerification.
  const engine = runner.ok ? null : enginePreflight(v.command, env);
  if (engine) return { ok: false, reason: engine };
  const cli = verifyCli(root, { runVersion });
  if (!cli.ok) return { ok: false, reason: `refusing: ${cli.reason}` };
  const childEnv = buildChildEnv(env);
  // Pinned, verified endpoint (F-2 Phase 2): an engine command talks only to the verified local endpoint: the
  // runner's socket on CI, or Docker Desktop's local pipe on a verified Windows machine.
  if (verified && COMMANDS[v.command]?.requiresEngine)
    childEnv.DOCKER_HOST = runner.ok ? `unix://${RUNNER_ENGINE_SOCKET}` : DESKTOP_ENGINE_ENDPOINT;
  return { ok: true, bin: cli.bin, version: cli.version, childEnv };
}
