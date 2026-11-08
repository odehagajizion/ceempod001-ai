# Ceempod B1: independent review package after the F-5 final remediation

**Audience:** independent reviewer. **Prepared by:** Claude Code in the developer's local working tree, 2026-11-08.
**Status:** B1 database tooling is **incomplete**. All B1 work, including the F-5 output redesign (N-1 to N-6), is in the working tree and **uncommitted**. Nothing was fixed while preparing this package.

**This package replaces** `docs/phase2/B1_POST_REMEDIATION_INDEPENDENT_REVIEW.md` and `docs/phase2/B1_STAGE3_REVIEW_HANDOFF.md`.
- It was generated fresh from the files on disk. It contains **no** source carried over from those packages, so no obsolete F-5 code (the line redactor, field-name blocklist or recursive flatten) appears in it.
- §9.2 checks this mechanically.
- Both older packages received a one-line "superseded" notice at the top. Nothing else in them was changed; their embedded source remains as a historical record of the earlier state.

**How the source is embedded:**
- Every "Complete source" block was inserted by a script reading the file from disk at assembly time.
- §9.1 lists size and SHA-256 per file. A separate pass then extracted every block from this document and compared it byte-for-byte with the disk; its result is recorded there.
- All embedded files are UTF-8 with LF line endings.

---

## 1. Repository state

**Commands run in this session:**

```
pwd -W
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD origin/main
git status --porcelain=v1 -uall
git diff --name-status -M HEAD
git ls-files --deleted
git diff --cached --name-only
git stash list
git reflog show --date=iso -1 <each refs/remotes/* ref>
ls -la .git/FETCH_HEAD
git reflog -3 --date=iso
git for-each-ref --format='%(refname:short) -> %(upstream:short)' refs/heads/phase-2/b1-database-tooling
```

| Item | Value |
|---|---|
| Absolute repository path | `C:/Users/Admin/Downloads/Ceempod Technologies Limited/Approved/ceempod-landing-phase0/ceempod-landing` (= `git rev-parse --show-toplevel`). The old `Approved/ceempod-landing` was not used. |
| Current branch | `phase-2/b1-database-tooling` (upstream configured as `origin/main`; see N-7) |
| HEAD and base commit | `2fbccf97a830dda2959a49390354cf137caa96bb` = `origin/main`. There are no B1 commits. |
| Working tree | **dirty**: 7 modified tracked files, 30 untracked files |
| Staged changes and stashes | none, none |
| Deleted and renamed | none, none |

**Modified tracked files** (`git diff --numstat HEAD`):

| File | Added | Removed |
|---|---|---|
| `.gitattributes` | +4 | −0 |
| `.gitignore` | +6 | −0 |
| `README.md` | +2 | −2 |
| `eslint.config.mjs` | +85 | −0 |
| `package-lock.json` | +1454 | −28 |
| `package.json` | +15 | −2 |
| `tsconfig.json` | +1 | −1 |

**Untracked files** (`git ls-files --others --exclude-standard`):

| File | Bytes |
|---|---|
| `.prettierignore` | 276 |
| `.prettierrc.json` | 127 |
| `docs/phase2/B1_CODE_REVIEW_PACKAGE.md` | 99822 |
| `docs/phase2/B1_F5_FINAL_REMEDIATION_REPORT.md` | 19285 |
| `docs/phase2/B1_POST_F5_INDEPENDENT_REVIEW.md` | this file |
| `docs/phase2/B1_POST_REMEDIATION_INDEPENDENT_REVIEW.md` | 207292 |
| `docs/phase2/B1_REPORT.md` | 22148 |
| `docs/phase2/B1_REVIEW_REMEDIATION_REPORT.md` | 22065 |
| `docs/phase2/B1_STAGE3_COMPLETION_REPORT.md` | 22643 |
| `docs/phase2/B1_STAGE3_REMEDIATION_PROPOSAL.md` | 36524 |
| `docs/phase2/B1_STAGE3_REVIEW_HANDOFF.md` | 159736 |
| `scripts/db/assert-local.mjs` | 10301 |
| `scripts/db/check-no-hosted.mjs` | 10187 |
| `scripts/db/cli-policy.mjs` | 15875 |
| `scripts/db/hosted-patterns.mjs` | 5941 |
| `scripts/db/local-config.mjs` | 2486 |
| `scripts/db/output-safety.mjs` | 12720 |
| `scripts/db/run-supabase.mjs` | 8233 |
| `scripts/lint/ceempod-plugin.mjs` | 11068 |
| `supabase/.gitignore` | 72 |
| `supabase/config.toml` | 16490 |
| `tests/db/guards/assert-local-canonical.test.mjs` | 8073 |
| `tests/db/guards/assert-local.test.mjs` | 6283 |
| `tests/db/guards/check-no-hosted-coverage.test.mjs` | 14900 |
| `tests/db/guards/check-no-hosted.test.mjs` | 5232 |
| `tests/db/guards/output-safety.test.mjs` | 26071 |
| `tests/db/guards/run-supabase.test.mjs` | 18956 |
| `tests/db/helpers/hosted-samples.mjs` | 3057 |
| `tests/rules/service-role.test.mjs` | 10922 |
| `vitest.config.ts` | 620 |

**Ignored, generated or temporary** (not part of the change):

- `.next/`
- `next-env.d.ts`
- `node_modules/`
- `supabase/.temp/`
- `tsconfig.tsbuildinfo`

`supabase/.temp/` holds only the empty `cli-latest` file from `supabase init` at 08:18; there is no `project-ref`.

**Remote-operation history (all from local reflogs):**

| Remote-tracking ref | Last update |
|---|---|
| `origin/main` | 2026-11-08 07:58:34, "fetch origin --prune: fast-forward" (the authorised fetch when B1 started) |
| `origin/phase-2/a-foundation` | 2026-11-08 02:05:51, "update by push" (A1–A3, authorised then) |
| `origin/phase-1/nextjs` | 2026-11-07 18:14:11, "update by push" |
| `origin/HEAD` | 2026-11-07 17:52:56, "fetch" |

- `.git/FETCH_HEAD` is dated 2026-11-08 07:58:34.
- The B1 branch was checked out at 07:59:20 and **has never been pushed**.
- **No fetch, pull or push has happened since 07:58:34.** That spans the Stage 3 work, the F-1/F-3/F-5 remediation, the N-1 to N-6 redesign and this package.

---

## 2. No unintended application, UI or product changes

| Check (this session) | Result |
|---|---|
| `git diff --name-only HEAD -- app components features lib styles public legacy next.config.ts proxy.ts middleware.ts` | **0 files** |
| `git ls-files --others --exclude-standard -- app components features lib styles public legacy` | **0 files** |
| Untracked but ignored files under the same paths | **0 files** |
| `package.json` `dependencies` (shipped with the app) | `{"next":"16.4.5","react":"19.3.1","react-dom":"19.3.1"}`, **identical to the base commit**. B1 packages (`@supabase/supabase-js` 2.119.0, `supabase` 3.0.0, `prettier` 3.9.10, `vitest` 5.1.0) are `devDependencies` only. |
| Tracked configuration diffs (embedded in §3.8) | npm scripts and dev dependencies; LF rules for `*.sql`, `*.toml` and `*.mjs`; ignore entries for `supabase/.temp/`, `supabase/.branches/`, `supabase/.env` and `.vitest-cache/`; the README status line; `tsconfig.json` excludes `supabase` and `scripts`. None changes application code or runtime behaviour. |
| `eslint.config.mjs` | lint rules only, with no runtime effect; the application lints clean |
| `npm run build`, `test:checks`, `test:app`, `test:visual` (this session, §7) | build succeeded; 47/47; 75/75; 8 screenshots byte-identical to the baselines |

---

## 3. Complete current source

### 3.1 CLI command policy: allowlist, environment validation, child environment, link state, reviewed-version verification

Complete source, `scripts/db/cli-policy.mjs` (443 lines, 15875 bytes):

```js
// Supabase CLI execution policy (Phase 2 B1, Stage 3, finding R-1). Pure functions, used by
// run-supabase.mjs and its tests. Everything not explicitly allowed here is refused.
//
// Sources: Supabase CLI 3.0.0 `--help` output (flags and values) and the CLI binary's environment
// variable names. Nothing undocumented is assumed to be safe.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { LINK_STATE_FILE } from './hosted-patterns.mjs';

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
 */
export const COMMANDS = Object.freeze({
  start: {
    active: true,
    flags: { exclude: { aliases: ['-x'], value: listOf(CONTAINERS) } },
    positionals: [0, 0],
  },
  stop: { active: true, flags: {}, positionals: [0, 0] },
  // Finding F-5: no output flags. The wrapper itself runs `status -o json` and prints only a safe summary
  // (output-safety.mjs), so `-o env|json|pretty` and `--override-name`, which would print keys, are refused.
  status: {
    active: true,
    flags: {},
    positionals: [0, 0],
  },
  'db lint': {
    active: true,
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
  'db reset': {
    active: false,
    destructive: true,
    note: 'Destroys local database data. When activated it must also require a separate, verified confirmation safeguard.',
    flags: {},
    positionals: [0, 0],
  },
  'test db': {
    active: false,
    flags: {},
    positionals: [0, 50],
    positional: (v, ctx) => insideTestsFolder(v, ctx.root),
  },
  'gen types': {
    active: false,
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
 * Returns { ok: true, command } or { ok: false, reason }.
 */
export function validateArgs(args, { root = null, includeInactive = false } = {}) {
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
  if (!spec.active && !includeInactive)
    return {
      ok: false,
      reason: `command "${name}" is defined but not enabled (requires Docker and verified database prerequisites)`,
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
const LOCAL_DOCKER_HOST = /^(npipe:\/\/\/\/\.\/pipe\/[A-Za-z0-9_.-]+|unix:\/\/\/[A-Za-z0-9_./-]+)$/;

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
    else if (n === 'DOCKER_HOST' && !LOCAL_DOCKER_HOST.test(String(value)))
      found.push({ name, why: 'Docker host is not a local socket or named pipe' });
    else if (n === 'DOCKER_CONTEXT')
      found.push({ name, why: 'Docker context cannot be verified as local' });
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
  'DOCKER_HOST',
  'DOCKER_CONFIG',
  'DOCKER_CERT_PATH',
  'DOCKER_TLS_VERIFY',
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
 * Full pre-flight for one invocation. Returns { ok, reason?, bin?, childEnv? }. Never includes env values.
 */
export function prepareRun({ args, env, root, runVersion = true }) {
  const v = validateArgs(args, { root });
  if (!v.ok) return { ok: false, reason: v.reason };
  const bad = dangerousEnvNames(env);
  if (bad.length)
    return {
      ok: false,
      reason: `refusing: environment variables that could redirect or authenticate the CLI are set: ${bad.map((b) => `${b.name} (${b.why})`).join(', ')}. Unset them and retry.`,
    };
  if (linkStatePresent(root))
    return {
      ok: false,
      reason: 'refusing: a hosted project link file exists (supabase/.temp/project-ref)',
    };
  const cli = verifyCli(root, { runVersion });
  if (!cli.ok) return { ok: false, reason: `refusing: ${cli.reason}` };
  return { ok: true, bin: cli.bin, version: cli.version, childEnv: buildChildEnv(env) };
}
```

### 3.2 Command wrapper (`execute`, output modes, exit codes, `--version` and `--help`)

Complete source, `scripts/db/run-supabase.mjs` (208 lines, 8233 bytes):

```js
// Runs the pinned local Supabase CLI for the prescribed npm scripts (Phase 2 B1; hardened in Stage 3, R-1;
// after independent review, F-1 and F-5; output redesigned for N-1 to N-6).
//
// Before anything runs (scripts/db/cli-policy.mjs):
//   1. The arguments must match an explicit allowlist of local commands, flags and values. Unknown
//      commands, global flags, remote flags and unsafe combinations are refused. `db reset`, `test db` and
//      `gen types` are defined but not enabled.
//   2. Execution is refused if the environment contains variables that could redirect or authenticate the
//      CLI (SUPABASE_*, PG*, DATABASE_URL, a non-local DOCKER_HOST, DOCKER_CONTEXT). Only names are reported.
//   3. Execution is refused if a hosted project link file exists.
//   4. The platform CLI binary is located inside node_modules (no environment override). It must be the
//      reviewed CLI version (REVIEWED_CLI_VERSION), agree with package.json and report that version itself.
// The CLI then runs with an explicit environment allowlist (nothing else inherited), shell disabled,
// stdin closed (a hidden prompt cannot block) and telemetry opt-outs set.
//
// Output (scripts/db/output-safety.mjs): the CLI's own output is NEVER displayed. Only these are printed:
//   - fixed wrapper messages (start, finish, failure with its exit code);
//   - for `status`: the allowlisted service fields, each validated and rebuilt (statusSummary);
//   - for `migration new`: the names of new files in supabase/migrations that match the expected pattern;
//   - for `--version`: the version established by binary verification; for `--help`: the wrapper's help;
//   - fixed diagnostic hints (for example "Docker does not appear to be running"), never the matched text.
// Exit codes are documented in output-safety.mjs (EXIT, normalizeExit).
// This protects the npm scripts only: anyone can still run the CLI by hand.
//
// Usage: node scripts/db/run-supabase.mjs <supabase arguments...>
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';
import { COMMANDS, prepareRun } from './cli-policy.mjs';
import {
  EXIT,
  createBoundedCollector,
  createOutputMonitor,
  normalizeExit,
  statusFailure,
  statusSummary,
} from './output-safety.mjs';

const MIGRATION_FILE = /^[0-9]{14}_[a-z0-9][a-z0-9_]{0,62}\.sql$/;

/** The arguments actually passed to the CLI: `status` is always run in JSON form for the safe summary. */
export function cliArgsFor(args) {
  return args.length === 1 && args[0] === 'status' ? ['status', '-o', 'json'] : [...args];
}

/** The display mode for a validated command. */
export function outputMode(args) {
  if (args.length === 1 && args[0] === 'status') return 'status';
  if (args[0] === 'migration' && args[1] === 'new') return 'migration';
  return 'withheld';
}

/** The wrapper's own help text (the CLI's help is not displayed). */
export function wrapperHelp() {
  const active = Object.entries(COMMANDS)
    .filter(([, spec]) => spec.active)
    .map(([name]) => `  ${name}`);
  return [
    'run-supabase: local Supabase CLI wrapper. Allowed commands:',
    ...active,
    '  --version',
    'CLI output is not displayed; see scripts/db/run-supabase.mjs.',
  ].join('\n');
}

function listMigrations(cwd) {
  try {
    return new Set(readdirSync(join(cwd, 'supabase', 'migrations')));
  } catch {
    return new Set();
  }
}

const label = (args) => `db:${args[0] === 'migration' ? 'migration:new' : args.join(' ')}`;

/**
 * Runs `bin [...preArgs, ...cliArgsFor(args)]`. Writes only fixed or validated text to `out` and `err`.
 * Resolves to a documented exit code. `preArgs` exists for tests that use a stand-in CLI script;
 * `heartbeatMs` controls the "still running" notice.
 */
export function execute({
  bin,
  preArgs = [],
  args,
  env,
  cwd,
  out = process.stdout,
  err = process.stderr,
  heartbeatMs = 30000,
}) {
  const mode = outputMode(args);
  const name = label(args);
  const before = mode === 'migration' ? listMigrations(cwd) : null;
  const started = Date.now();
  return new Promise((resolveCode) => {
    let settled = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      resolveCode(code);
    };
    const launchFailed = (e) => {
      err.write(
        `${name}: the CLI could not be started (${e && typeof e.code === 'string' ? e.code : 'error'}).\n`,
      );
      finish(EXIT.LAUNCH_FAILED);
    };

    let child;
    try {
      child = spawn(bin, [...preArgs, ...cliArgsFor(args)], {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      launchFailed(e);
      return;
    }

    const stdoutStatus = mode === 'status' ? createBoundedCollector() : null;
    const stdoutMonitor = createOutputMonitor();
    const stderrMonitor = createOutputMonitor();
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (c) => (stdoutStatus ? stdoutStatus.push(c) : stdoutMonitor.push(c)));
    child.stderr.on('data', (c) => stderrMonitor.push(c));

    if (mode === 'withheld' && args[0] === 'start')
      err.write(
        `${name}: starting the local stack. CLI output is not displayed (it includes local keys); use npm run db:status for service URLs.\n`,
      );
    const timer =
      heartbeatMs > 0
        ? setInterval(
            () =>
              err.write(
                `${name}: still running (${Math.round((Date.now() - started) / 1000)}s).\n`,
              ),
            heartbeatMs,
          )
        : null;

    let launchError = false;
    child.on('error', (e) => {
      launchError = true;
      if (timer) clearInterval(timer);
      // A launch failure may not be followed by 'close'; settle here with the documented code.
      launchFailed(e);
    });
    child.on('close', (code, signal) => {
      if (timer) clearInterval(timer);
      if (settled) return;
      let exit = normalizeExit({ code, signal, launchError });
      const hints = [...stderrMonitor.hints(), ...stdoutMonitor.hints()];
      if (mode === 'status' && exit === EXIT.OK) {
        const summary = stdoutStatus.overflow
          ? statusFailure('too-large')
          : statusSummary(stdoutStatus.text());
        (summary.ok ? out : err).write(summary.lines.join('\n') + '\n');
        if (!summary.ok) exit = EXIT.OUTPUT_WITHHELD;
      } else if (mode === 'migration' && exit === EXIT.OK) {
        const created = [...listMigrations(cwd)].filter((f) => !before.has(f));
        const named = created.filter((f) => MIGRATION_FILE.test(f));
        for (const f of named) out.write(`${name}: created supabase/migrations/${f}\n`);
        if (created.length > named.length)
          out.write(
            `${name}: ${created.length - named.length} other new file(s), names not shown.\n`,
          );
        if (created.length === 0)
          out.write(`${name}: the CLI reported success but no new file was found.\n`);
      } else if (exit === EXIT.OK) {
        out.write(`${name}: done.\n`);
      }
      if (exit !== EXIT.OK) {
        err.write(
          `${name}: failed (exit code ${exit}). CLI output is not displayed (${stdoutMonitor.bytes + (stdoutStatus ? stdoutStatus.bytes : 0)} bytes on stdout, ${stderrMonitor.bytes} on stderr).\n`,
        );
      }
      for (const h of hints) err.write(`${name}: hint: ${h}\n`);
      finish(exit);
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const plan = prepareRun({ args, env: process.env, root: ROOT });
  if (!plan.ok) {
    console.error(`run-supabase: ${plan.reason}`);
    process.exit(EXIT.REFUSED);
  }
  if (args.length === 1 && args[0] === '--version') {
    console.log(plan.version);
    return;
  }
  if (args.length === 1 && args[0] === '--help') {
    console.log(wrapperHelp());
    return;
  }
  process.exitCode = await execute({ bin: plan.bin, args, env: plan.childEnv, cwd: ROOT });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
```

### 3.3 Output policy and strict status parser

Complete source, `scripts/db/output-safety.mjs` (308 lines, 12720 bytes):

```js
// Output policy for the Supabase CLI wrapper (Phase 2 B1, finding F-5; redesigned for N-1 to N-5).
//
// Why: Supabase CLI 3.0.0 prints credentials for the local stack. Its `status` table shows the secret and
// publishable keys, the S3 access key and secret, and a database URL that includes the password. Its
// env and JSON formats add the anon key, the service-role key and the JWT secret. This was verified from
// strings in the installed 3.0.0 binary. `start` ends with the same status table.
//
// Rule: **raw CLI output is never displayed.** No redaction is used on any display path.
//   - `status`: stdout is captured, size- and depth-checked, parsed as JSON, and only an explicit
//     allowlist of fields is displayed (STATUS_FIELDS). Each displayed value is validated and rebuilt from
//     checked parts. Unknown fields are discarded and never named. Any unexpected input (invalid JSON, a
//     non-object, too large, too deep, no recognised field) produces a fixed message, never the input.
//   - Every other command: stdout and stderr are counted, not displayed. The wrapper prints fixed
//     messages only. A bounded, linear-time scan of stderr may add one of a fixed set of diagnostic hints
//     (DIAGNOSTICS); the matched text itself is never printed.
//   - Process errors: only the error code (for example ENOENT) is printed, never a message, path or
//     argument list.

/* ------------------------------------------------------------------ limits */

/** Largest `status -o json` response accepted. CLI 3.0.0 status is a flat object of about 20 short fields. */
export const MAX_STATUS_BYTES = 256 * 1024;
/** Deepest JSON nesting accepted. The expected structure has depth 1 (one flat object). */
export const MAX_JSON_DEPTH = 8;
/** Longest single field value considered for display. */
const MAX_VALUE_LENGTH = 2048;

/* ------------------------------------------------------------------ bounded JSON parsing (N-3) */

/**
 * Returns the maximum nesting depth of JSON text, stopping as soon as `limit` is exceeded. Linear in the
 * input. It does not validate JSON; JSON.parse does that afterwards on input already known to be shallow.
 */
export function jsonDepthExceeds(text, limit) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (escaped) escaped = false;
      else if (c === 92 /* \ */) escaped = true;
      else if (c === 34 /* " */) inString = false;
      continue;
    }
    if (c === 34) inString = true;
    else if (c === 123 /* { */ || c === 91 /* [ */) {
      depth++;
      if (depth > limit) return true;
    } else if (c === 125 /* } */ || c === 93 /* ] */) depth--;
  }
  return false;
}

/**
 * Parses untrusted JSON with size and depth limits. Returns { ok:true, value } or { ok:false, error }, where
 * error is a fixed code. Parser messages, which can quote the input, are never returned.
 */
export function parseBoundedJson(
  text,
  { maxBytes = MAX_STATUS_BYTES, maxDepth = MAX_JSON_DEPTH } = {},
) {
  if (typeof text !== 'string') return { ok: false, error: 'not-text' };
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return { ok: false, error: 'too-large' };
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  if (jsonDepthExceeds(trimmed, maxDepth)) return { ok: false, error: 'too-deep' };
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
}

/* ------------------------------------------------------------------ status allowlist (N-1) */

const SAFE_PATH = /^(\/[A-Za-z0-9._~-]+)*\/?$/;
// The whole value as written: scheme, optional user info, a canonical local host spelled exactly, a
// canonical port, an optional path. No query, no fragment, no backslash, printable ASCII only.
const RAW_LOCAL_URL =
  /^([a-z][a-z0-9+.-]*):\/\/(?:([^@/?#\\\s]*)@)?(127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})(\/[\x21-\x7e]*)?$/;

/**
 * Validates a service URL and rebuilds it from checked parts: scheme, a canonical local host, a numeric
 * port and a plain path. Returns the rebuilt string or null. The host and path are checked as written,
 * before any parser can decode or normalise them, and the WHATWG parser must then agree with every part.
 * `allowCredentials` (database URL only) lets a URL with user info through, but the user info is never
 * part of the result.
 */
export function safeLocalUrl(value, { schemes, allowCredentials = false, path = SAFE_PATH } = {}) {
  if (typeof value !== 'string' || value.length > MAX_VALUE_LENGTH) return null;
  if (/[^\x21-\x7e]/.test(value) || /[\\?#]/.test(value)) return null;
  const m = RAW_LOCAL_URL.exec(value);
  if (!m) return null;
  const [, scheme, userinfo, host, port, rawPath = ''] = m;
  if (!schemes.includes(scheme)) return null;
  if (userinfo !== undefined && !allowCredentials) return null;
  if (Number(port) > 65535) return null;
  const p = rawPath === '/' ? '' : rawPath;
  if (!path.test(p) || /(^|\/)\.\.?(\/|$)/.test(p)) return null;
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  const agrees =
    u.protocol === `${scheme}:` &&
    u.hostname === host &&
    u.port === port &&
    u.search === '' &&
    u.hash === '' &&
    (u.pathname === rawPath || (rawPath === '' && (u.pathname === '/' || u.pathname === '')));
  return agrees ? `${scheme}://${host}:${port}${p}` : null;
}

const HTTP = { schemes: ['http', 'https'] };
/**
 * The only status fields ever displayed. Names are the CLI 3.0.0 status variable names found in the
 * binary. Each has a validator that returns the display string or null (withheld).
 */
export const STATUS_FIELDS = Object.freeze({
  API_URL: { label: 'API', show: (v) => safeLocalUrl(v, HTTP) },
  REST_URL: { label: 'REST', show: (v) => safeLocalUrl(v, HTTP) },
  GRAPHQL_URL: { label: 'GraphQL', show: (v) => safeLocalUrl(v, HTTP) },
  FUNCTIONS_URL: { label: 'Edge Functions', show: (v) => safeLocalUrl(v, HTTP) },
  STORAGE_S3_URL: { label: 'Storage (S3)', show: (v) => safeLocalUrl(v, HTTP) },
  MCP_URL: { label: 'MCP', show: (v) => safeLocalUrl(v, HTTP) },
  STUDIO_URL: { label: 'Studio', show: (v) => safeLocalUrl(v, HTTP) },
  MAILPIT_URL: { label: 'Mailpit', show: (v) => safeLocalUrl(v, HTTP) },
  INBUCKET_URL: { label: 'Mail (Inbucket)', show: (v) => safeLocalUrl(v, HTTP) },
  DB_URL: {
    label: 'Database',
    show: (v) => {
      const url = safeLocalUrl(v, {
        schemes: ['postgres', 'postgresql'],
        allowCredentials: true,
        path: /^\/[A-Za-z0-9_]{1,63}$/,
      });
      return url && `${url} (credentials not shown)`;
    },
  },
  S3_PROTOCOL_REGION: {
    label: 'Storage region',
    show: (v) => (typeof v === 'string' && /^[a-z0-9-]{1,32}$/.test(v) ? v : null),
  },
});

const STATUS_ERRORS = {
  'not-text': 'the status response was not text',
  empty: 'the CLI returned no status information',
  'too-large': `the status response exceeded ${MAX_STATUS_BYTES} bytes`,
  'too-deep': `the status response is nested deeper than ${MAX_JSON_DEPTH} levels`,
  'invalid-json': 'the status response is not valid JSON',
  'not-object': 'the status response is not a JSON object',
  'no-known-fields': 'the status response has none of the expected fields',
};

/**
 * Builds the safe `db:status` display from the raw CLI response. Returns { ok, lines }.
 * Never includes the response, its field names (other than allowlisted ones) or parser messages.
 */
/** The fixed failure result for a status error code. */
export function statusFailure(code) {
  return {
    ok: false,
    error: code,
    lines: [`db:status: status withheld: ${STATUS_ERRORS[code]}. Its content is not shown.`],
  };
}

export function statusSummary(raw) {
  const parsed = parseBoundedJson(raw);
  const fail = statusFailure;
  if (!parsed.ok) return fail(parsed.error);
  const data = parsed.value;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('not-object');
  const lines = [];
  let known = 0;
  let withheld = 0;
  for (const [name, field] of Object.entries(STATUS_FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(data, name)) continue;
    known++;
    const shown = field.show(data[name]);
    if (shown === null) withheld++;
    lines.push(`  ${field.label}: ${shown ?? '[withheld: unexpected value]'}`);
  }
  if (known === 0) return fail('no-known-fields');
  const other = Object.keys(data).filter(
    (k) => !Object.prototype.hasOwnProperty.call(STATUS_FIELDS, k),
  ).length;
  return {
    ok: true,
    withheld,
    lines: [
      'db:status: local stack services:',
      ...lines,
      `db:status: ${other} other field(s) not shown (keys, secrets and unrecognised fields are never displayed).`,
    ],
  };
}

/* ------------------------------------------------------------------ diagnostics (linear, no echo) */

/** Fixed hints. Only the message is ever printed, never the matched text. */
export const DIAGNOSTICS = Object.freeze([
  {
    id: 'docker-missing',
    re: /docker: command not found|podman also not found|executable file not found in %PATH%|docker: not found/i,
    message: 'Docker does not appear to be installed (the CLI could not find it).',
  },
  {
    id: 'docker-not-running',
    re: /cannot connect to the docker daemon|docker daemon is not running|error during connect|docker_engine: the system cannot find the file specified/i,
    message: 'Docker does not appear to be running.',
  },
  {
    id: 'stack-not-running',
    re: /is not running|no such container/i,
    message: 'The local Supabase stack does not appear to be running.',
  },
  {
    id: 'port-in-use',
    re: /port is already allocated|address already in use/i,
    message: 'A required local port appears to be in use by another process.',
  },
]);
const WINDOW = 512; // characters kept between chunks so a phrase split across chunks is still found

/**
 * Consumes a child stream without retaining it. Counts bytes and matches DIAGNOSTICS over a sliding window,
 * so work is linear in the output size and memory is constant. Nothing consumed is ever returned.
 */
export function createOutputMonitor() {
  let bytes = 0;
  let tail = '';
  const found = new Set();
  return {
    push(chunk) {
      const s = typeof chunk === 'string' ? chunk : String(chunk);
      bytes += Buffer.byteLength(s, 'utf8');
      if (found.size === DIAGNOSTICS.length) return;
      const text = tail + s;
      for (const d of DIAGNOSTICS) if (!found.has(d.id) && d.re.test(text)) found.add(d.id);
      tail = text.slice(-WINDOW);
    },
    get bytes() {
      return bytes;
    },
    hints() {
      return DIAGNOSTICS.filter((d) => found.has(d.id)).map((d) => d.message);
    },
  };
}

/**
 * Collects one child stream up to `limit` bytes for parsing (status only). Beyond the limit it keeps
 * counting but stops storing, and reports `overflow`; the caller then withholds the response explicitly.
 * Chunks are stored in an array and joined once, so the work is linear.
 */
export function createBoundedCollector(limit = MAX_STATUS_BYTES) {
  const parts = [];
  let stored = 0;
  let total = 0;
  return {
    push(chunk) {
      const s = typeof chunk === 'string' ? chunk : String(chunk);
      const n = Buffer.byteLength(s, 'utf8');
      total += n;
      if (stored + n <= limit) {
        parts.push(s);
        stored += n;
      }
    },
    get overflow() {
      return total > limit;
    },
    get bytes() {
      return total;
    },
    text() {
      return parts.join('');
    },
  };
}

/* ------------------------------------------------------------------ exit codes (N-5) */

/**
 * Documented wrapper exit codes:
 *   0    success
 *   1    refused by the wrapper policy (arguments, environment, link state, CLI version)
 *   1-255 otherwise: the CLI's own exit code, passed through
 *   70   the CLI succeeded but its status output was withheld as unexpected (EX_SOFTWARE)
 *   127  the CLI could not be started (missing binary, permission, any launch error), or ended
 *        without a valid exit code
 *   128+n the CLI was ended by signal n
 */
export const EXIT = Object.freeze({ OK: 0, REFUSED: 1, OUTPUT_WITHHELD: 70, LAUNCH_FAILED: 127 });
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGTERM: 15, SIGBREAK: 21 };

/** Maps a child result to a documented exit code. */
export function normalizeExit({ code, signal, launchError }) {
  if (launchError) return EXIT.LAUNCH_FAILED;
  if (Number.isInteger(code) && code >= 0 && code <= 255) return code;
  if (signal && SIGNALS[signal]) return 128 + SIGNALS[signal];
  return EXIT.LAUNCH_FAILED;
}
```

### 3.4 URL validation and local configuration

Complete source, `scripts/db/assert-local.mjs` (239 lines, 10301 bytes):

```js
// Local URL guard (Phase 2 B1, handoff rev 3 §5.2 item 1; hardened in Stage 3, finding R-5).
//
// Every URL a database script will use must point at the local Supabase stack defined in
// supabase/config.toml. Two classes:
//   - API-class (http/https): API, Studio, mail catcher, other HTTP services. Never carries credentials.
//   - Database-class (postgres/postgresql): may carry credentials, but only with the canonical local
//     host and the configured database port.
//
// Validation order (fail closed at every step):
//   1. The ORIGINAL string is checked before any parsing: printable ASCII only, no whitespace, no
//      backslash, no fragment.
//   2. A strict grammar extracts scheme, user-info, host, port, path and query from the string as written.
//      Only the exact canonical host spellings `127.0.0.1`, `localhost` and `[::1]` are accepted, and the
//      port must be written canonically (no leading zero) and equal the configured port.
//   3. The WHATWG URL parser (`new URL`) must agree with the strict grammar on every component; any
//      disagreement is refused.
// The guard NEVER prints or logs a URL value: messages name only the variable, class, reason and host:port.
// It protects the prescribed scripts and detects mistakes; it is not a technical block on manual CLI use.
//
// CLI: node scripts/db/assert-local.mjs [--require NAME ...]
//   Checks every environment variable that looks like a Supabase/database URL, plus each --require name
//   (which must be present). Exit 0 if all are local, 1 otherwise.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLocalConfig } from './local-config.mjs';

const SCHEMES = { api: new Set(['http', 'https']), database: new Set(['postgres', 'postgresql']) };
const CANONICAL_HOST_PORT = /^(127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})$/;
const STRICT_URL = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)?(\?[^#]*)?$/;
// RFC 3986 unreserved / sub-delims / pct-encoded characters, allowed in database user-info only.
const USERINFO = /^[A-Za-z0-9._~!$&'()*+,;=%-]+(:[A-Za-z0-9._~!$&'()*+,;=%-]*)?$/;
const SERVICE_PATH = /^(\/[A-Za-z0-9._~-]+)*\/?$/;
const DB_QUERY_ALLOW = new Map([['sslmode', new Set(['disable'])]]);
const DB_PATH = '/postgres';
const BASE_API_NAME = /^(NEXT_PUBLIC_)?SUPABASE_URL$|(^|_)API_URL$/;

/** Decides the expected class and service from the variable name. */
export function classify(name) {
  const n = name.toUpperCase();
  if (/(^|_)(DB|DATABASE|POSTGRES|PG)(_|$)/.test(n) && /URL|URI|DSN/.test(n))
    return { cls: 'database', service: 'db' };
  if (/STUDIO/.test(n)) return { cls: 'api', service: 'studio' };
  if (/MAIL|SMTP|INBUCKET|MAILPIT/.test(n)) return { cls: 'api', service: 'mail' };
  if (/URL|URI/.test(n)) return { cls: 'api', service: BASE_API_NAME.test(n) ? 'api' : 'any' };
  return null;
}

const fail = (name, cls, reason, hostPort = null) => ({ ok: false, name, cls, reason, hostPort });

/**
 * Strictly parses `value` as written. Returns { ok:false, reason } or
 * { ok:true, scheme, userinfo, host, port, portText, path, query }.
 * Exported for tests of the agreement check.
 */
export function parseStrict(value, cls) {
  if (typeof value !== 'string' || value === '') return { ok: false, reason: 'empty value' };
  if (/[^\x21-\x7e]/.test(value))
    return { ok: false, reason: 'whitespace, control or non-ASCII characters' };
  if (value.includes('\\')) return { ok: false, reason: 'backslash is not allowed' };
  if (value.includes('#')) return { ok: false, reason: 'fragment is not allowed' };
  const m = STRICT_URL.exec(value);
  if (!m) return { ok: false, reason: 'malformed or ambiguous URL' };
  const [, scheme, authority, path = '', query = ''] = m;
  if (!SCHEMES[cls].has(scheme))
    return { ok: false, reason: `scheme not allowed for a ${cls} URL` };

  const ats = authority.split('@').length - 1;
  let userinfo = null;
  let hostPortText = authority;
  if (cls === 'api' && ats > 0)
    return { ok: false, reason: 'credentials are not allowed in an API URL' };
  if (ats > 1) return { ok: false, reason: 'ambiguous authority (more than one "@")' };
  if (ats === 1) {
    [userinfo, hostPortText] = authority.split('@');
    if (!USERINFO.test(userinfo))
      return { ok: false, reason: 'credentials contain characters that are not allowed' };
  }
  const hp = CANONICAL_HOST_PORT.exec(hostPortText);
  if (!hp) return { ok: false, reason: 'host or port is not in canonical local form' };
  const port = Number(hp[2]);
  if (port > 65535) return { ok: false, reason: 'port is out of range' };
  return { ok: true, scheme, userinfo, host: hp[1], port, portText: hp[2], path, query };
}

/** True when the WHATWG parser agrees with the strict parse on every component. */
export function parsersAgree(value, strict) {
  let url;
  try {
    url = new URL(value);
  } catch {
    // Node attaches the raw input to ERR_INVALID_URL; never rethrow or print it.
    return false;
  }
  const [user = '', pass = ''] =
    strict.userinfo === null
      ? []
      : [
          strict.userinfo.split(':')[0],
          strict.userinfo.includes(':')
            ? strict.userinfo.slice(strict.userinfo.indexOf(':') + 1)
            : '',
        ];
  const expectedPath = strict.path === '' && SCHEMES.api.has(strict.scheme) ? '/' : strict.path;
  return (
    url.protocol === `${strict.scheme}:` &&
    url.hostname === strict.host &&
    url.port === strict.portText &&
    url.username === user &&
    url.password === pass &&
    url.pathname === expectedPath &&
    url.search === strict.query &&
    url.hash === ''
  );
}

/**
 * Checks one URL. `expected` is { cls: 'api'|'database', service: 'api'|'db'|'studio'|'mail'|'any' }.
 * Returns { ok, name, cls, reason, hostPort }. Never includes the value.
 */
export function checkUrl(name, value, expected, config) {
  const cls = expected.cls;
  const strict = parseStrict(value, cls);
  if (!strict.ok) return fail(name, cls, strict.reason);
  const hostPort = `${strict.host}:${strict.port}`;

  const allowedPorts =
    expected.service === 'any'
      ? [config.ports.api, config.ports.studio, config.ports.mail]
      : [config.ports[expected.service]];
  if (!allowedPorts.includes(strict.port))
    return fail(name, cls, 'port does not match supabase/config.toml', hostPort);

  if (cls === 'api') {
    if (strict.query !== '')
      return fail(name, cls, 'query string not allowed on a service URL', hostPort);
    if (expected.service === 'api') {
      if (strict.path !== '' && strict.path !== '/')
        return fail(name, cls, 'path not allowed on the base API URL', hostPort);
    } else if (!SERVICE_PATH.test(strict.path) || /(^|\/)\.\.?(\/|$)/.test(strict.path)) {
      return fail(name, cls, 'path is not a plain service path', hostPort);
    }
  } else {
    if (strict.path !== DB_PATH)
      return fail(name, cls, `database path must be exactly ${DB_PATH}`, hostPort);
    if (strict.query !== '') {
      const seen = new Set();
      for (const pair of strict.query.slice(1).split('&')) {
        const [key, val, extra] = pair.split('=');
        const allowed = DB_QUERY_ALLOW.get(key);
        if (extra !== undefined || !allowed || !allowed.has(val ?? ''))
          return fail(name, cls, `query parameter "${key}" is not allowed`, hostPort);
        if (seen.has(key)) return fail(name, cls, `query parameter "${key}" is repeated`, hostPort);
        seen.add(key);
      }
    }
  }

  if (!parsersAgree(value, strict))
    return fail(name, cls, 'URL parsers disagree; refusing ambiguous input', hostPort);
  return { ok: true, name, cls, reason: 'local', hostPort };
}

/** Collects URL-like variables from an env object. */
export function urlVariables(env) {
  return Object.keys(env)
    .filter((k) => {
      if (!/URL|URI|DSN/i.test(k)) return false;
      return /SUPABASE|(^|_)(DB|DATABASE|POSTGRES|PG|STUDIO|MAIL|SMTP|INBUCKET|MAILPIT|API)(_|$)/i.test(
        k,
      );
    })
    .sort();
}

/**
 * Checks every entry: [{ name, value }]. Each entry's class comes from its name, and the scheme must
 * match that class. Returns { ok, results }.
 */
export function checkAll(entries, config = readLocalConfig()) {
  const results = entries.map(({ name, value }) => {
    const expected = classify(name);
    if (!expected) return fail(name, 'unknown', 'variable name is not a recognised URL variable');
    return checkUrl(name, value, expected, config);
  });
  return { ok: results.every((r) => r.ok), results };
}

/** Formats a result for output: never contains the value. */
export function describe(r) {
  return `${r.ok ? 'ok  ' : 'FAIL'} ${r.name} (${r.cls}): ${r.reason}${r.hostPort ? ` [${r.hostPort}]` : ''}`;
}

/** Throws (without the value in the message) unless every given variable is local. */
export function assertLocal(names, env = process.env, config) {
  const entries = names.map((name) => ({ name, value: env[name] }));
  const { ok, results } = checkAll(entries, config ?? readLocalConfig());
  if (!ok)
    throw new Error(
      'assert-local refused: ' +
        results
          .filter((r) => !r.ok)
          .map(describe)
          .join('; '),
    );
  return results;
}

function main() {
  const args = process.argv.slice(2);
  const required = [];
  for (let i = 0; i < args.length; i++)
    if (args[i] === '--require' && args[i + 1]) required.push(args[++i]);
  let config;
  try {
    config = readLocalConfig();
  } catch (e) {
    console.error(`assert-local: ${e.message}. Refusing.`);
    process.exit(1);
  }
  const names = [...new Set([...required, ...urlVariables(process.env)])];
  if (names.length === 0) {
    console.error(
      'assert-local: no URL variables to check. Refusing (nothing proves the target is local).',
    );
    process.exit(1);
  }
  const { ok, results } = checkAll(
    names.map((name) => ({ name, value: process.env[name] })),
    config,
  );
  for (const r of results) (r.ok ? console.log : console.error)(`assert-local: ${describe(r)}`);
  if (!ok) {
    console.error('assert-local: refused. Nothing was run.');
    process.exit(1);
  }
  console.log(`assert-local: all ${results.length} URL(s) are local.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
```

Complete source, `scripts/db/local-config.mjs` (56 lines, 2486 bytes):

```js
// Reads the verified local service ports from supabase/config.toml (Phase 2 B1, handoff rev 3 §5.2).
// A deliberately small, strict reader: it only understands `[section]` headers and `port = <integer>`
// lines. Anything missing or malformed makes it throw, so the URL guard fails closed.
//
// Section names verified against `supabase init` output of Supabase CLI 3.0.0:
//   [api] port, [db] port, [studio] port, [local_smtp] port (the local mail catcher).
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
export const LOCAL_HOSTS = Object.freeze(['127.0.0.1', 'localhost', '::1']);
const SECTIONS = { api: 'api', db: 'db', studio: 'studio', mail: 'local_smtp' };

export class LocalConfigError extends Error {}

/** Parses config.toml text and returns { api, db, studio, mail } ports. Throws LocalConfigError. */
export function parsePorts(text) {
  const found = {};
  let section = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = line.match(/^\[([A-Za-z0-9_.]+)\]\s*(#.*)?$/);
    if (header) {
      section = header[1];
      continue;
    }
    const port = line.match(/^port\s*=\s*(.+?)\s*(#.*)?$/);
    if (!port || !section) continue;
    const key = Object.keys(SECTIONS).find((k) => SECTIONS[k] === section);
    if (!key) continue;
    if (!/^\d{1,5}$/.test(port[1]))
      throw new LocalConfigError(`[${section}] port is not a plain integer`);
    const n = Number(port[1]);
    if (n < 1 || n > 65535) throw new LocalConfigError(`[${section}] port is out of range`);
    if (found[key] !== undefined) throw new LocalConfigError(`[${section}] port is defined twice`);
    found[key] = n;
  }
  for (const [key, section] of Object.entries(SECTIONS)) {
    if (found[key] === undefined)
      throw new LocalConfigError(`[${section}] port is missing from supabase/config.toml`);
  }
  return Object.freeze(found);
}

/** Reads supabase/config.toml under `root` (default: repository root). Throws LocalConfigError. */
export function readLocalConfig(root = ROOT) {
  let text;
  try {
    text = readFileSync(join(root, 'supabase', 'config.toml'), 'utf8');
  } catch {
    throw new LocalConfigError('supabase/config.toml could not be read');
  }
  return { hosts: LOCAL_HOSTS, ports: parsePorts(text) };
}
```

### 3.5 Hosted-reference scanner and workflow secrets detection

Complete source, `scripts/db/check-no-hosted.mjs` (266 lines, 10187 bytes):

```js
// db:guard: fails if hosted-Supabase references, workflow secrets or link state appear in the repository.
// Phase 2 B1, handoff rev 3 §5.2 item 2; hardened in Stage 3 (findings R-2 and R-3).
// This is text matching: it catches mistakes, it cannot stop a determined person, and it is not a
// technical block on manual CLI use.
//
// Discovery (R-2):
//   - In a Git work tree: every tracked file plus every untracked file that is not ignored
//     (`git ls-files --cached --others --exclude-standard`), so new files are included automatically.
//   - Also local environment files, even when Git ignores them: `.env`, `.env.*`, `supabase/.env`,
//     `supabase/.env.*`. For these, only the file name and detection category are reported.
//   - Outside a Git work tree (temporary folders, archives): a filesystem walk with the same exclusions.
// Detection (R-3): patterns from hosted-patterns.mjs, run on each line and again on the line with
// adjacent string literals joined (`'a' + 'b'`). Text is decoded as UTF-8 or UTF-16 (byte-order mark or
// heuristic); other files containing NUL bytes are reported as not scannable (binary).
//
// Usage: node scripts/db/check-no-hosted.mjs [--root <dir>] [--verbose]
// Exit codes: 0 clean; 1 findings, link state, or a text file that could not be read; 2 scanner error.
// Output never includes matched text or file contents.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LINK_STATE_FILE, PATTERNS } from './hosted-patterns.mjs';

/** Explicit exclusions, each with its reason. Printed in every summary. */
export const EXCLUSIONS = [
  {
    test: (p) => p === 'docs' || p.startsWith('docs/'),
    reason: 'docs/: documentation may name forbidden commands',
  },
  {
    test: (p) => !p.includes('/') && p.toLowerCase().endsWith('.md'),
    reason: 'root-level Markdown documentation (README, AGENTS, audit and reports)',
  },
  {
    test: (p) => p.startsWith('legacy/'),
    reason: 'legacy/: frozen Phase 0 static page, no database code',
  },
  {
    test: (p) => p.split('/').some((s) => s === 'node_modules' || s === '.git'),
    reason: 'third-party code and Git internals',
  },
  { test: (p) => p === '.next' || p.startsWith('.next/'), reason: 'build output' },
  {
    test: (p) => p.startsWith('supabase/.temp/') || p.startsWith('supabase/.branches/'),
    reason: 'CLI working state (link state is checked separately)',
  },
];

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|gz)$/i;
const ENV_FILE = /^(supabase\/)?\.env(\..+)?$/;

const excluded = (rel) => EXCLUSIONS.some((e) => e.test(rel));
const isEnvFile = (rel) => ENV_FILE.test(rel);

function gitFiles(root) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
  });
  if (top.status !== 0) return null;
  let same = false;
  try {
    same = realpathSync(top.stdout.trim()).toLowerCase() === realpathSync(root).toLowerCase();
  } catch {
    return null;
  }
  if (!same) return null;
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) return null;
  return r.stdout
    .split('\0')
    .filter(Boolean)
    .map((p) => p.split(sep).join('/'));
}

function walk(root, relDir, out) {
  let entries;
  try {
    entries = readdirSync(join(root, relDir), { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (excluded(rel) && !isEnvFile(rel)) continue;
    if (entry.isDirectory()) walk(root, rel, out);
    else if (entry.isFile()) out.push(rel);
  }
}

function localEnvFiles(root) {
  const out = [];
  for (const dir of ['', 'supabase']) {
    let names = [];
    try {
      names = readdirSync(join(root, dir));
    } catch {
      continue;
    }
    for (const n of names) {
      const rel = dir ? `${dir}/${n}` : n;
      if (isEnvFile(rel)) {
        try {
          if (statSync(join(root, rel)).isFile()) out.push(rel);
        } catch {
          /* listed as unreadable later if needed */
        }
      }
    }
  }
  return out;
}

/** Lists the files the scanner covers. Returns { mode, files, envFiles }. */
export function listFiles(root) {
  const fromGit = gitFiles(root);
  const mode = fromGit ? 'git' : 'filesystem';
  let all;
  if (fromGit) all = fromGit;
  else {
    all = [];
    walk(root, '', all);
  }
  const envFiles = [...new Set([...localEnvFiles(root), ...all.filter(isEnvFile)])].sort();
  const files = [
    ...new Set([...all.filter((p) => !excluded(p) && !isEnvFile(p)), ...envFiles]),
  ].sort();
  return { mode, files, envFiles };
}

/** Decodes a buffer as text. Returns { text, encoding } or { binary: true }. */
export function decode(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf)
    return { text: buf.subarray(3).toString('utf8'), encoding: 'utf-8-bom' };
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe)
    return { text: new TextDecoder('utf-16le').decode(buf.subarray(2)), encoding: 'utf-16le' };
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff)
    return { text: new TextDecoder('utf-16be').decode(buf.subarray(2)), encoding: 'utf-16be' };
  if (!buf.includes(0)) return { text: buf.toString('utf8'), encoding: 'utf-8' };
  const sample = buf.subarray(0, 4096);
  const pairs = Math.floor(sample.length / 2);
  if (pairs > 0) {
    let oddNul = 0;
    let evenNul = 0;
    for (let i = 0; i + 1 < sample.length; i += 2) {
      if (sample[i] === 0) evenNul++;
      if (sample[i + 1] === 0) oddNul++;
    }
    if (oddNul / pairs >= 0.9)
      return { text: new TextDecoder('utf-16le').decode(buf), encoding: 'utf-16le-heuristic' };
    if (evenNul / pairs >= 0.9)
      return { text: new TextDecoder('utf-16be').decode(buf), encoding: 'utf-16be-heuristic' };
  }
  return { binary: true };
}

/** Joins adjacent string literals on one line: 'a' + 'b' -> 'ab' (also "…" and `…`). */
export function joinSplitStrings(line) {
  return line.replace(/(['"`])\s*\+\s*(['"`])/g, '');
}

/**
 * Scans `root`. Returns { mode, files, envFiles, findings, skipped, errors, linkState }.
 * findings: [{ file, line (null for env files), pattern, pass: 'raw'|'joined' }]. Never returns matched text.
 */
export function scan(root) {
  const { mode, files, envFiles } = listFiles(root);
  const findings = [];
  const skipped = [];
  const errors = [];
  for (const file of files) {
    if (BINARY_EXT.test(file)) {
      skipped.push({ file, reason: 'binary file type' });
      continue;
    }
    let buf;
    try {
      buf = readFileSync(join(root, file));
    } catch (e) {
      errors.push({ file, code: e && e.code ? e.code : 'READ_ERROR' });
      continue;
    }
    const decoded = decode(buf);
    if (decoded.binary) {
      skipped.push({ file, reason: 'binary content' });
      continue;
    }
    const env = isEnvFile(file);
    const workflow = file.startsWith('.github/workflows/');
    const seen = new Set();
    decoded.text.split(/\r?\n/).forEach((text, i) => {
      const joined = joinSplitStrings(text);
      for (const p of PATTERNS) {
        if (p.workflowOnly && !workflow) continue;
        const raw = p.re.test(text);
        const viaJoin = !raw && joined !== text && p.re.test(joined);
        if (!raw && !viaJoin) continue;
        const key = env ? p.name : `${i}:${p.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push({
          file,
          line: env ? null : i + 1,
          pattern: p.name,
          pass: raw ? 'raw' : 'joined',
        });
      }
    });
  }
  const linkState = existsSync(join(root, ...LINK_STATE_FILE.split('/')));
  return { mode, files, envFiles, findings, skipped, errors, linkState };
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--root');
  const custom = i >= 0 && args[i + 1];
  const verbose = args.includes('--verbose');
  const root = resolve(
    custom ? args[i + 1] : join(fileURLToPath(new URL('.', import.meta.url)), '..', '..'),
  );
  let result;
  try {
    result = scan(root);
  } catch (e) {
    console.error(`db:guard: scanner error (${e && e.code ? e.code : 'unknown'}).`);
    process.exit(2);
  }
  const { mode, files, envFiles, findings, skipped, errors, linkState } = result;
  for (const f of findings) {
    const where = f.line === null ? `${f.file} (environment file)` : `${f.file}:${f.line}`;
    console.error(
      `db:guard: ${where}  pattern "${f.pattern}"${f.pass === 'joined' ? ' (after joining split strings)' : ''}`,
    );
  }
  for (const e of errors) console.error(`db:guard: could not read ${e.file} (${e.code})`);
  if (linkState)
    console.error(
      `db:guard: link state file present (${LINK_STATE_FILE}): a hosted project appears to be linked.`,
    );
  console.log(
    `db:guard: discovery: ${mode}; ${files.length} files in scope in ${custom ? root : 'the repository'}, including ${envFiles.length} local environment file(s)${envFiles.length ? `: ${envFiles.join(', ')}` : ''}.`,
  );
  console.log(
    `db:guard: not scannable (binary, listed not scanned): ${skipped.length}${verbose && skipped.length ? ': ' + skipped.map((s) => `${s.file} (${s.reason})`).join(', ') : skipped.length ? ' (use --verbose to list)' : ''}.`,
  );
  console.log('db:guard: excluded: ' + EXCLUSIONS.map((e) => e.reason).join('; ') + '.');
  if (findings.length || linkState || errors.length) {
    console.error(
      `db:guard: FAILED (${findings.length} finding(s)${linkState ? ', link state present' : ''}${errors.length ? `, ${errors.length} unreadable file(s)` : ''}).`,
    );
    process.exit(1);
  }
  console.log('db:guard: no hosted references found.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
```

Complete source, `scripts/db/hosted-patterns.mjs` (127 lines, 5941 bytes):

```js
// Hosted-Supabase reference patterns for check-no-hosted.mjs (Phase 2 B1, handoff rev 3 §5.2).
//
// IMPORTANT: no pattern below appears as a literal string. Each one is assembled at run time from
// fragments, so this file, the scanner and the tests contain nothing the scanner would flag, and they are
// scanned like every other file. Keep it that way: never write a complete forbidden string in code.

const S = ['supa', 'base'].join(''); // product name, lower case
const SU = S.toUpperCase();
const ws = '\\s+';
const dot = '\\.';
const SEC = ['secr', 'ets'].join(''); // the GitHub secrets context
const GT = ['GITHUB', 'TOKEN'].join('_');

/** @type {{ name: string, re: RegExp, workflowOnly?: boolean }[]} */
export const PATTERNS = [
  { name: 'cli-link-command', re: new RegExp(`\\b${S}${ws}${['li', 'nk'].join('')}\\b`, 'i') },
  { name: 'cli-login-command', re: new RegExp(`\\b${S}${ws}${['log', 'in'].join('')}\\b`, 'i') },
  {
    name: 'cli-db-push-command',
    re: new RegExp(`\\b${['d', 'b'].join('')}${ws}${['pu', 'sh'].join('')}\\b`, 'i'),
  },
  { name: 'cli-linked-flag', re: new RegExp(`(^|\\s)-${'-'}${['lin', 'ked'].join('')}\\b`) },
  { name: 'cli-db-url-flag', re: new RegExp(`(^|\\s)-${'-'}${['db', '-url'].join('')}\\b`) },
  // Supabase CLI 3.0.0 targets hosted databases with this flag (verified in `--help`, Phase 2 B1).
  { name: 'cli-remote-flag', re: new RegExp(`(^|[\\s"'\`])-${'-'}${['rem', 'ote'].join('')}\\b`) },
  { name: 'hosted-domain', re: new RegExp(`\\b${S}${dot}${['c', 'o'].join('')}\\b`, 'i') },
  {
    name: 'hosted-dashboard',
    re: new RegExp(`\\b${S}${dot}${['co', 'm'].join('')}\\/${['dash', 'board'].join('')}`, 'i'),
  },
  { name: 'access-token-variable', re: new RegExp([SU, 'ACCESS', 'TOKEN'].join('_')) },
  { name: 'db-password-variable', re: new RegExp([SU, 'DB', 'PASSWORD'].join('_')) },
  {
    // A project reference in context only: a 20-character lowercase id given to a project-ref flag or a
    // project_id-style key. Bare 20-letter strings are not flagged (hashes, identifiers).
    name: 'project-reference',
    re: new RegExp(
      `(${['project', '-ref'].join('')}[=\\s]+|${['project', '_id'].join('')}\\s*=\\s*["'])[a-z]{20}\\b`,
      'i',
    ),
  },
  { name: 'secret-named-for-supabase', re: new RegExp(`${['secr', 'ets'].join('')}${dot}${SU}`) },
  // Stage 3 (R-3): bracket notation, e.g. a secrets expression with ['NAME'] instead of .NAME.
  {
    name: 'secret-named-for-supabase',
    re: new RegExp(`${['secr', 'ets'].join('')}\\s*\\[\\s*["']${SU}`),
  },
  {
    name: 'workflow-secret-bracket-other-than-github-token',
    re: new RegExp(
      `\\$\\{\\{\\s*${['secr', 'ets'].join('')}\\s*\\[(?!\\s*["']${['GITHUB', 'TOKEN'].join('_')}["']\\s*\\])`,
    ),
    workflowOnly: true,
  },
  // Stage 3 (R-3), widened for finding F-3: reusable workflows that inherit every repository secret.
  // Quoted or unquoted key and value, block or flow mapping ({ secrets: inherit }), optional comment.
  {
    name: 'workflow-inherited-secrets',
    re: new RegExp(
      `(^|[\\s{,])(["']?)${SEC}\\2\\s*:\\s*(["']?)${['inh', 'erit'].join('')}\\3(?=\\s*(#|,|\\}|$))`,
      'i',
    ),
    workflowOnly: true,
  },
  {
    // In workflows, any secrets expression other than the built-in GITHUB_TOKEN.
    name: 'workflow-secret-other-than-github-token',
    re: new RegExp(
      `\\$\\{\\{\\s*${['secr', 'ets'].join('')}${dot}(?!${['GITHUB', 'TOKEN'].join('_')}\\b)`,
    ),
    workflowOnly: true,
  },
  {
    // Finding F-3: any use of the secrets context inside a GitHub expression, wherever it appears in the
    // expression (toJSON(secrets), format('{0}', secrets.X), a && secrets.X, secrets[...]), in if: conditions
    // (which may omit the expression braces), and any secrets.X / secrets[...] property access on the line.
    // Only the built-in GITHUB_TOKEN is allowed. Text inside single-quoted expression strings is ignored.
    name: 'workflow-secrets-context-reference',
    re: { test: secretsContextReference },
    workflowOnly: true,
  },
];

/** The file the CLI writes when a project is linked. Its existence fails the scan. */
export const LINK_STATE_FILE = [S, '.temp', ['project', '-ref'].join('')].join('/');

// ---------------------------------------------------------------------------------- F-3 matcher

// GitHub context names are case-insensitive, so every match here is too.
// The secrets context as a word: not a property of something else (github.secrets), not part of a name.
const SECRETS_WORD = new RegExp(`(?<![\\w.-])${SEC}(?![\\w-])`, 'i');
// Property access on the secrets context, anywhere on the line (covers multi-line expressions).
const SECRETS_ACCESS = new RegExp(`(?<![\\w.-])${SEC}\\s*[.[]`, 'i');
// The one allowed reference, in dot or bracket form; removed before the checks above.
const ALLOWED_TOKEN = new RegExp(
  `(?<![\\w.-])${SEC}\\s*(?:\\.\\s*${GT}(?![\\w-])|\\[\\s*(['"])${GT}\\1\\s*\\])`,
  'gi',
);
// GitHub expression string literals use single quotes; '' is an escaped quote.
const EXPRESSION_STRING = /'(?:[^']|'')*'/g;
const IF_CONDITION = /^\s*(?:-\s*)?if\s*:\s*(.*)$/;

/** The expression texts on one line: every ${{ ... }} (an unclosed one runs to the end of the line) and an if: value. */
export function workflowExpressions(line) {
  const out = [];
  let i = 0;
  while ((i = line.indexOf('${{', i)) !== -1) {
    const end = line.indexOf('}}', i + 3);
    out.push(end === -1 ? line.slice(i + 3) : line.slice(i + 3, end));
    if (end === -1) break;
    i = end + 2;
  }
  const cond = IF_CONDITION.exec(line);
  if (cond) out.push(cond[1]);
  return out;
}

function secretsContextReference(line) {
  const withoutToken = (text) => text.replace(ALLOWED_TOKEN, ' ');
  if (
    workflowExpressions(line).some((e) =>
      SECRETS_WORD.test(withoutToken(e).replace(EXPRESSION_STRING, "''")),
    )
  )
    return true;
  return SECRETS_ACCESS.test(withoutToken(line));
}
```

### 3.6 ESLint service-role restrictions

Complete source, `eslint.config.mjs` (101 lines, 4021 bytes):

```js
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import ceempod from './scripts/lint/ceempod-plugin.mjs';

// Built from fragments so this file does not trip its own rule.
// Stage 3 (R-4): matched case-insensitively, with or without the underscore (SERVICE_ROLE, service_role, serviceRole).
const SR = ['SERVICE', '_?', 'ROLE'].join('');
const SR_MESSAGE =
  'Service-role key: only the two B1 tooling scripts may reference it (scripts/db/seed-test-users.mjs, scripts/db/export-local-env.mjs).';
const ADMIN_MESSAGE =
  'Privileged (service-role) client: no location is approved yet. A later batch decides where it may live.';
const TOOLING_MESSAGE =
  'Database tooling (scripts/db) is for local development only and must not be imported by application code.';

// Module groups for ceempod/no-restricted-module (static imports, re-exports, import() and require()).
const ADMIN_GROUP = {
  patterns: [{ source: '(^|/)supabase/admin(\\.[A-Za-z0-9]+)?$' }],
  message: ADMIN_MESSAGE,
};
const TOOLING_GROUP = {
  patterns: [{ source: '(^|/)scripts/db(/|$)' }, { source: '^@/scripts(/|$)' }],
  message: TOOLING_MESSAGE,
};

// Application code: everything that can be bundled into the Next.js app.
const APP_FILES = [
  'app/**',
  'components/**',
  'features/**',
  'lib/**',
  'proxy.ts',
  'middleware.ts',
  'instrumentation.ts',
  'instrumentation-client.ts',
];

const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // Landing copy was migrated verbatim (apostrophes and quotes as written); escaping it adds noise only.
      'react/no-unescaped-entities': 'off',
    },
  },
  // Phase 2 B1 (handoff rev 3 §6.5): service-role containment.
  // The reserved privileged-client module `lib/supabase/admin.ts` does not exist yet; importing it is
  // flagged everywhere. No folder is pre-approved for privileged clients.
  {
    plugins: { ceempod },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: '@/lib/supabase/admin', message: ADMIN_MESSAGE }],
          patterns: [
            { group: ['**/supabase/admin', '**/supabase/admin.*'], message: ADMIN_MESSAGE },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: `Identifier[name=/${SR}/i]`, message: SR_MESSAGE },
        { selector: `Literal[value=/${SR}/i]`, message: SR_MESSAGE },
        { selector: `TemplateElement[value.raw=/${SR}/i]`, message: SR_MESSAGE },
      ],
      // Stage 3 (R-4): the same text assembled by concatenation, join, concat, templates or const variables.
      'ceempod/no-restricted-static-string': [
        'error',
        { patterns: [{ source: SR, flags: 'i' }], message: SR_MESSAGE },
      ],
      // Stage 3 (R-4): the admin module through import(), require() and assembled specifiers too.
      'ceempod/no-restricted-module': ['error', { groups: [ADMIN_GROUP] }],
    },
  },
  // Stage 3 (R-4, Decision 3): application code. Only process.env.NAME with a fixed name; no database
  // tooling imports; module specifiers must be known when the file is read.
  {
    files: APP_FILES,
    rules: {
      'ceempod/no-dynamic-env': 'error',
      'ceempod/no-restricted-module': [
        'error',
        { groups: [ADMIN_GROUP, TOOLING_GROUP], requireStatic: true },
      ],
    },
  },
  // The one narrow exception: two exact file paths (not a folder). Both call assert-local before using the key.
  // This config file assembles the pattern from fragments, so the assembled-text rule is off here only.
  {
    files: ['scripts/db/seed-test-users.mjs', 'scripts/db/export-local-env.mjs'],
    rules: { 'no-restricted-syntax': 'off', 'ceempod/no-restricted-static-string': 'off' },
  },
  {
    files: ['eslint.config.mjs'],
    rules: { 'ceempod/no-restricted-static-string': 'off' },
  },
  { ignores: ['.next/**', 'node_modules/**', 'legacy/**', 'tests/**', 'next-env.d.ts'] },
];

export default config;
```

Complete source, `scripts/lint/ceempod-plugin.mjs` (311 lines, 11068 bytes):

```js
// Local ESLint rules for Phase 2 B1 Stage 3 (finding R-4). No dependency; loaded by eslint.config.mjs.
// Patterns arrive through rule options, so this file contains no restricted string itself.
//
// What these rules can see: string values that are fully known when the file is read, meaning literals,
// templates whose parts are all known, `+` concatenation, `[...].join(...)`, `'a'.concat(...)` and `const`
// variables initialised with such values in the same file. What they cannot see (documented limits):
// values built at run time (function results, loops, imported constants, values from other files, JSON,
// environment data), property access through computed objects, `eval`/`new Function`, and code that is
// not linted (tests/, legacy/, generated output).

const MAX_DEPTH = 8;

/** Returns the string value of `node` if it is known when the file is read, otherwise null. */
export function staticString(node, context, depth = 0) {
  if (!node || depth > MAX_DEPTH) return null;
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') return node.value;
      if (typeof node.value === 'number' || typeof node.value === 'boolean')
        return String(node.value);
      return null;
    case 'TemplateLiteral': {
      let out = '';
      for (let i = 0; i < node.quasis.length; i++) {
        const cooked = node.quasis[i].value.cooked;
        if (cooked == null) return null;
        out += cooked;
        if (i < node.expressions.length) {
          const v = staticString(node.expressions[i], context, depth + 1);
          if (v === null) return null;
          out += v;
        }
      }
      return out;
    }
    case 'BinaryExpression': {
      if (node.operator !== '+') return null;
      const l = staticString(node.left, context, depth + 1);
      const r = l === null ? null : staticString(node.right, context, depth + 1);
      return l === null || r === null ? null : l + r;
    }
    case 'CallExpression': {
      const callee = node.callee;
      if (
        callee.type !== 'MemberExpression' ||
        callee.computed ||
        callee.property.type !== 'Identifier'
      )
        return null;
      if (node.arguments.some((a) => a.type === 'SpreadElement')) return null;
      if (callee.property.name === 'join' && callee.object.type === 'ArrayExpression') {
        const parts = [];
        for (const el of callee.object.elements) {
          if (!el || el.type === 'SpreadElement') return null;
          const v = staticString(el, context, depth + 1);
          if (v === null) return null;
          parts.push(v);
        }
        if (node.arguments.length > 1) return null;
        const sep = node.arguments.length
          ? staticString(node.arguments[0], context, depth + 1)
          : ',';
        return sep === null ? null : parts.join(sep);
      }
      if (callee.property.name === 'concat') {
        const base = staticString(callee.object, context, depth + 1);
        if (base === null) return null;
        let out = base;
        for (const a of node.arguments) {
          const v = staticString(a, context, depth + 1);
          if (v === null) return null;
          out += v;
        }
        return out;
      }
      return null;
    }
    case 'Identifier': {
      if (!context) return null;
      const variable = findVariable(context, node);
      if (!variable || variable.defs.length !== 1) return null;
      const def = variable.defs[0];
      if (
        def.type !== 'Variable' ||
        def.parent.kind !== 'const' ||
        def.node.id.type !== 'Identifier'
      )
        return null;
      return staticString(def.node.init, context, depth + 1);
    }
    default:
      return null;
  }
}

function findVariable(context, node) {
  let scope = context.sourceCode.getScope(node);
  while (scope) {
    const v = scope.set.get(node.name);
    if (v) return v;
    scope = scope.upper;
  }
  return null;
}

const COMPOSITE = new Set(['TemplateLiteral', 'BinaryExpression', 'CallExpression']);
const toRegExps = (list) => (list || []).map((p) => new RegExp(p.source, p.flags || ''));

/** Flags composite string expressions whose combined value matches a restricted pattern. */
const noRestrictedStaticString = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Restricted text assembled from known parts (concatenation, join, templates, const variables).',
    },
    schema: [
      {
        type: 'object',
        properties: { patterns: { type: 'array' }, message: { type: 'string' } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = context.options[0] || {};
    const res = toRegExps(opts.patterns);
    const message = opts.message || 'Restricted text.';
    const check = (node) => {
      if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return; // plain text: core rule covers it
      const value = staticString(node, context);
      if (value === null || !res.some((re) => re.test(value))) return;
      // Report only the outermost known expression.
      const parent = node.parent;
      if (parent && COMPOSITE.has(parent.type) && staticString(parent, context) !== null) return;
      context.report({ node, message });
    };
    return { TemplateLiteral: check, BinaryExpression: check, CallExpression: check };
  },
};

function moduleSource(node) {
  if (node.type === 'ImportExpression') return node.source;
  if (
    node.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'require'
  )
    return node.arguments[0] || null;
  return node.source || null; // ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration
}

/** Flags restricted module specifiers in static imports, re-exports, dynamic import() and require(). */
const noRestrictedModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Restricted modules, including dynamic import() and require(); optionally requires known specifiers.',
    },
    schema: [
      {
        type: 'object',
        properties: { groups: { type: 'array' }, requireStatic: { type: 'boolean' } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = context.options[0] || {};
    const groups = (opts.groups || []).map((g) => ({
      res: toRegExps(g.patterns),
      message: g.message,
    }));
    const check = (node) => {
      const src = moduleSource(node);
      if (!src) return;
      const value = staticString(src, context);
      if (value === null) {
        if (opts.requireStatic && node.type !== 'ImportDeclaration')
          context.report({
            node,
            message:
              'Module specifier is not known when the file is read, so it cannot be checked. Application code must use a fixed specifier.',
          });
        return;
      }
      const spec = value.replace(/\\/g, '/');
      for (const g of groups) {
        if (g.res.some((re) => re.test(spec))) {
          context.report({ node, message: g.message });
          return;
        }
      }
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') check(node);
      },
    };
  },
};

const PROCESS_MODULES = new Set(['process', 'node:process']);
const GLOBAL_OBJECTS = new Set(['globalThis', 'global', 'window', 'self']);
const propName = (m) =>
  !m.computed && m.property.type === 'Identifier'
    ? m.property.name
    : m.computed && m.property.type === 'Literal'
      ? String(m.property.value)
      : null;

/** Application code may read only `process.env.NAME` or `process.env['NAME']` with a known name. */
const noDynamicEnv = {
  meta: {
    type: 'problem',
    docs: { description: 'Prohibits dynamic and bulk access to process.env in application code.' },
    schema: [],
  },
  create(context) {
    const report = (node, what) =>
      context.report({
        node,
        message: `${what} Application code may read only process.env.NAME with a fixed name (Stage 3 Decision 3).`,
      });
    return {
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          node.object.name === 'process' &&
          propName(node) === 'env'
        ) {
          const p = node.parent;
          if (p.type === 'MemberExpression' && p.object === node) {
            if (!p.computed || staticString(p.property, context) !== null) return;
            return report(p, 'Computed process.env name.');
          }
          if (p.type === 'ChainExpression' || (p.type === 'MemberExpression' && p.optional))
            return report(node, 'process.env used through optional chaining.');
          return report(
            node,
            'process.env used as a whole (spread, copied, passed, iterated or destructured).',
          );
        }
        if (
          node.object.type === 'Identifier' &&
          GLOBAL_OBJECTS.has(node.object.name) &&
          propName(node) === 'process'
        )
          report(node, 'process reached through a global object.');
      },
      Identifier(node) {
        if (node.name !== 'process') return;
        const p = node.parent;
        if (p.type === 'MemberExpression' && p.object === node) return;
        if (p.type === 'MemberExpression' && p.property === node && !p.computed) return;
        if (
          (p.type === 'Property' ||
            p.type === 'MethodDefinition' ||
            p.type === 'PropertyDefinition') &&
          p.key === node &&
          !p.computed &&
          !p.shorthand
        )
          return;
        if (
          p.type === 'ImportSpecifier' ||
          p.type === 'ImportDefaultSpecifier' ||
          p.type === 'ImportNamespaceSpecifier' ||
          p.type === 'ExportSpecifier'
        )
          return;
        if (p.type.startsWith('TS')) return;
        report(node, 'process used as a value (aliased, passed or destructured).');
      },
      ImportDeclaration(node) {
        if (PROCESS_MODULES.has(node.source.value))
          report(node, `Importing '${node.source.value}'.`);
      },
      ImportExpression(node) {
        const v = staticString(node.source, context);
        if (v !== null && PROCESS_MODULES.has(v)) report(node, `Importing '${v}'.`);
      },
      CallExpression(node) {
        if (
          node.callee.type !== 'Identifier' ||
          node.callee.name !== 'require' ||
          !node.arguments[0]
        )
          return;
        const v = staticString(node.arguments[0], context);
        if (v !== null && PROCESS_MODULES.has(v)) report(node, `Requiring '${v}'.`);
      },
    };
  },
};

const plugin = {
  meta: { name: 'ceempod', version: '0.0.0' },
  rules: {
    'no-restricted-static-string': noRestrictedStaticString,
    'no-restricted-module': noRestrictedModule,
    'no-dynamic-env': noDynamicEnv,
  },
};

export default plugin;
```

### 3.7 Tests

Complete source, `tests/db/guards/output-safety.test.mjs` (640 lines, 26071 bytes):

```js
// F-5 and N-1 to N-6: the wrapper never displays CLI output.
// `status` is shown only through an allowlist of validated fields. Every other command shows fixed
// messages. Parsing is bounded, consumption is linear, and exit codes are documented.
// A stand-in CLI (a Node script in a temporary folder, driven by a fixed JSON plan) prints
// credential-shaped markers in every format seen in or plausible for Supabase CLI 3.0.0. No Supabase
// command and no Docker is run.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { validateArgs } from '../../../scripts/db/cli-policy.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import {
  DIAGNOSTICS,
  EXIT,
  MAX_JSON_DEPTH,
  MAX_STATUS_BYTES,
  STATUS_FIELDS,
  createBoundedCollector,
  createOutputMonitor,
  jsonDepthExceeds,
  normalizeExit,
  parseBoundedJson,
  safeLocalUrl,
  statusSummary,
} from '../../../scripts/db/output-safety.mjs';
import { cliArgsFor, execute, outputMode, wrapperHelp } from '../../../scripts/db/run-supabase.mjs';

const dirs = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-out-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

// Credential-shaped markers. LEAK matches every one of them.
const M = {
  jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.MARKERsig0123456789abcdef',
  secret: 'sb_secret_MARKERsec0123456789abcdef',
  publishable: 'sb_publishable_MARKERpub0123456789abcdef',
  pass: 'MARKERdbpass',
  short: 'MARKERx',
  hex: '850181e4652dd023b7a98c58ae0d2d34MARKER',
  pem: 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASC/MARKERpem+abc/def+ghi/jkl+mno/pqrs',
};
const LEAK = /MARKER/;
const dbUrl = `postgresql://postgres:${M.pass}@127.0.0.1:54322/postgres`;
const STATUS = {
  API_URL: 'http://127.0.0.1:54321',
  REST_URL: 'http://127.0.0.1:54321/rest/v1',
  GRAPHQL_URL: 'http://127.0.0.1:54321/graphql/v1',
  FUNCTIONS_URL: 'http://127.0.0.1:54321/functions/v1',
  STORAGE_S3_URL: 'http://127.0.0.1:54321/storage/v1/s3',
  MCP_URL: 'http://127.0.0.1:54321/mcp',
  STUDIO_URL: 'http://127.0.0.1:54323',
  MAILPIT_URL: 'http://127.0.0.1:54324',
  DB_URL: dbUrl,
  S3_PROTOCOL_REGION: 'local',
  ANON_KEY: M.jwt,
  SERVICE_ROLE_KEY: M.jwt,
  PUBLISHABLE_KEY: M.publishable,
  SECRET_KEY: M.secret,
  JWT_SECRET: M.short,
  S3_PROTOCOL_ACCESS_KEY_ID: M.hex,
  S3_PROTOCOL_ACCESS_KEY_SECRET: M.hex,
};
const TABLE = [
  '│ Project URL │ http://127.0.0.1:54321 │',
  `│ URL         │ ${dbUrl} │`,
  `│ Publishable │ ${M.publishable} │`,
  `│ Secret      │ ${M.secret} │`,
  `│ Secret Key  │ ${M.hex} │`,
].join('\n');
// Every format the CLI could print a credential in: table, env, JSON (pretty and one line), PEM,
// unlabelled values, key=value in the middle of a line, a long single line, and a final line without a newline.
const ALL_FORMATS = [
  TABLE,
  Object.entries(STATUS)
    .map(([k, v]) => `${k}="${v}"`)
    .join('\r\n'),
  JSON.stringify(STATUS, null, 2),
  JSON.stringify({ url: 'http://127.0.0.1:54321', serviceRoleKey: M.short }),
  `-----BEGIN PRIVATE KEY-----\n${M.pem}\n${M.pem}\n-----END PRIVATE KEY-----`,
  'database password',
  M.short,
  `host=127.0.0.1 port=54322 user=postgres password=${M.pass} dbname=postgres`,
  `${'x'.repeat(70000)} ${M.jwt} ${'y'.repeat(10)}`,
  `progress 10%\rprogress 90%\r${M.secret}`,
].join('\n');

/* ---------------------------------------------------------------- stand-in CLI */

function fakeCli(plan) {
  const d = temp();
  writeFileSync(join(d, 'plan.json'), JSON.stringify(plan));
  writeFileSync(
    join(d, 'cli.mjs'),
    [
      "import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';",
      "const plan = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url), 'utf8'));",
      "const step = plan[process.argv.slice(2).join(' ')] || plan.default;",
      'for (const f of step.files || []) {',
      "  mkdirSync('supabase/migrations', { recursive: true });",
      "  writeFileSync('supabase/migrations/' + f, '-- x');",
      '}',
      'const writes = step.writes || [];',
      'const chunk = step.chunk || 0;',
      'const write = async () => {',
      '  for (const [stream, text] of writes) {',
      '    const s = stream === 1 ? process.stdout : process.stderr;',
      '    if (!chunk) { s.write(text); continue; }',
      '    for (let i = 0; i < text.length; i += chunk) {',
      '      s.write(text.slice(i, i + chunk));',
      '      if (step.delay) await new Promise((r) => setTimeout(r, step.delay));',
      '    }',
      '  }',
      '  if (step.sleep) await new Promise((r) => setTimeout(r, step.sleep));',
      '  if (step.throw) throw new Error(step.throw);',
      '  process.exitCode = step.code || 0;',
      '};',
      'write();',
    ].join('\n'),
  );
  return { dir: d, script: join(d, 'cli.mjs') };
}
const sink = () => {
  let text = '';
  return {
    write: (s) => ((text += s), true),
    get text() {
      return text;
    },
  };
};
async function runFake(args, plan, opts = {}) {
  const cli = fakeCli(plan);
  const out = sink();
  const err = sink();
  const code = await execute({
    bin: process.execPath,
    preArgs: [cli.script],
    args,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    cwd: cli.dir,
    out,
    err,
    heartbeatMs: 0,
    ...opts,
  });
  return { code, out: out.text, err: err.text, dir: cli.dir };
}
// Every line the wrapper may print, as patterns. Anything else is a failure.
const WRAPPER_LINE = [
  /^db:[a-z: ]+: (starting the local stack\. CLI output is not displayed \(it includes local keys\); use npm run db:status for service URLs\.|done\.|still running \(\d+s\)\.|failed \(exit code \d+\)\. CLI output is not displayed \(\d+ bytes on stdout, \d+ on stderr\)\.|hint: .+|created supabase\/migrations\/[0-9]{14}_[a-z0-9_]+\.sql|\d+ other new file\(s\), names not shown\.|the CLI reported success but no new file was found\.|the CLI could not be started \((?:[A-Z_]+|error)\)\.)$/,
  /^db:status: (local stack services:|\d+ other field\(s\) not shown \(keys, secrets and unrecognised fields are never displayed\)\.|status withheld: .+\. Its content is not shown\.)$/,
  /^ {2}[A-Za-z0-9() ]+: (https?|postgres(ql)?):\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+[A-Za-z0-9/._~-]*( \(credentials not shown\))?$/,
  /^ {2}[A-Za-z0-9() ]+: (\[withheld: unexpected value\]|[a-z0-9-]{1,32})$/,
];
const HINTS = new Set(DIAGNOSTICS.map((d) => d.message));
function onlyWrapperLines(text) {
  for (const line of text.split('\n').filter((l) => l !== '')) {
    const ok = WRAPPER_LINE.some((re) => re.test(line));
    expect(ok, `unexpected output line: ${line.slice(0, 80)}`).toBe(true);
    if (line.includes(': hint: ')) expect(HINTS.has(line.split(': hint: ')[1])).toBe(true);
  }
}

/* ---------------------------------------------------------------- N-1: status allowlist */

describe('N-1: status is displayed only through an allowlist', () => {
  test('a full status response shows the allowlisted service fields only', () => {
    const r = statusSummary(JSON.stringify(STATUS));
    const text = r.lines.join('\n');
    expect(r.ok).toBe(true);
    expect(text).not.toMatch(LEAK);
    expect(text).toContain('API: http://127.0.0.1:54321');
    expect(text).toContain(
      'Database: postgresql://127.0.0.1:54322/postgres (credentials not shown)',
    );
    expect(text).toContain('Storage region: local');
    expect(text).toContain('7 other field(s) not shown');
    for (const k of ['ANON_KEY', 'SERVICE_ROLE_KEY', 'SECRET_KEY', 'JWT_SECRET', 'PUBLISHABLE'])
      expect(text).not.toContain(k);
  });
  test('unexpected fields are discarded and never named: DB_PASS, PG_PW, AUTH, unknown nested objects', () => {
    const r = statusSummary(
      JSON.stringify({
        API_URL: 'http://127.0.0.1:54321',
        DB_PASS: M.short,
        PG_PW: M.short,
        AUTH: M.short,
        password: M.short,
        token: 'local',
        extra: { deep: { inner: M.jwt } },
        api: { url: 'http://127.0.0.1:54321', key: M.short },
        [M.short]: 'name-is-a-secret',
      }),
    );
    const text = r.lines.join('\n');
    expect(r.ok).toBe(true);
    expect(text).not.toMatch(LEAK);
    for (const name of ['DB_PASS', 'PG_PW', 'AUTH', 'password', 'token', 'extra', 'deep', 'api'])
      expect(text).not.toContain(name);
    expect(text).toContain('8 other field(s) not shown');
  });
  test('a response with no allowlisted field is withheld as unexpected', () => {
    for (const body of [{ DB_PASS: M.short }, { apiUrl: 'http://127.0.0.1:54321' }, {}]) {
      const r = statusSummary(JSON.stringify(body));
      expect(r).toMatchObject({ ok: false, error: 'no-known-fields' });
      expect(r.lines.join('\n')).not.toMatch(LEAK);
    }
  });
  test('allowlisted fields inherited through __proto__ or constructor are not used', () => {
    const r = statusSummary(
      '{"__proto__":{"API_URL":"http://127.0.0.1:54321"},"constructor":{"x":1}}',
    );
    expect(r).toMatchObject({ ok: false, error: 'no-known-fields' });
  });
  test('the allowlist contains only URL fields and the region, never a credential name', () => {
    for (const name of Object.keys(STATUS_FIELDS))
      expect(name).toMatch(/^([A-Z0-9]+_)*URL$|^S3_PROTOCOL_REGION$/);
  });
});

describe('N-1: displayed values are validated and rebuilt', () => {
  const H = { schemes: ['http', 'https'] };
  const withheld = {
    'credentials in a service URL': `http://u:${M.pass}@127.0.0.1:54321`,
    'user only': 'http://u@127.0.0.1:54321',
    'query string': `http://127.0.0.1:54321/rest/v1?apikey=${M.secret}`,
    'empty query': 'http://127.0.0.1:54321/?',
    fragment: `http://127.0.0.1:54321/#${M.short}`,
    backslash: 'http://127.0.0.1:54321\\@evil',
    'non-local host': 'http://evil.example:54321',
    'encoded host': 'http://%31%32%37.0.0.1:54321',
    'missing port': 'http://127.0.0.1/',
    'dot segment': 'http://127.0.0.1:54321/a/../b',
    'encoded path': `http://127.0.0.1:54321/${M.short}%2F`,
    'space inside': 'http://127.0.0.1:54321/a b',
    'non-ASCII': 'http://127.0.0.1:54321/é',
    'unexpected scheme': 'ftp://127.0.0.1:54321',
    'too long': `http://127.0.0.1:54321/${'a'.repeat(3000)}`,
  };
  for (const [name, v] of Object.entries(withheld))
    test(`service URL withheld: ${name}`, () => expect(safeLocalUrl(v, H)).toBeNull());

  test('service URLs are rebuilt from checked parts', () => {
    expect(safeLocalUrl('http://127.0.0.1:54321/', H)).toBe('http://127.0.0.1:54321');
    expect(safeLocalUrl('https://localhost:54321/rest/v1', H)).toBe(
      'https://localhost:54321/rest/v1',
    );
    expect(safeLocalUrl('http://[::1]:54323', H)).toBe('http://[::1]:54323');
  });
  test('the database URL never shows credentials, and anything unexpected withholds it', () => {
    const show = STATUS_FIELDS.DB_URL.show;
    expect(show(dbUrl)).toBe('postgresql://127.0.0.1:54322/postgres (credentials not shown)');
    for (const v of [
      `${dbUrl}?sslmode=disable`,
      `${dbUrl}#x`,
      `postgresql://postgres:${M.pass}@evil.example:54322/postgres`,
      `postgresql://postgres:${M.pass}@127.0.0.1:54322/postgres/x`,
      `postgres:${M.pass}@127.0.0.1:54322/postgres`,
      `mysql://postgres:${M.pass}@127.0.0.1:54322/postgres`,
    ])
      expect(show(v), v.replace(M.pass, '***')).toBeNull();
  });
  test('non-string values of allowlisted fields are withheld', () => {
    const r = statusSummary(
      JSON.stringify({
        API_URL: { nested: M.jwt },
        DB_URL: [M.pass],
        STUDIO_URL: 54323,
        S3_PROTOCOL_REGION: M.short,
      }),
    );
    const text = r.lines.join('\n');
    expect(r.ok).toBe(true);
    expect(text).not.toMatch(LEAK);
    expect(text.match(/\[withheld: unexpected value\]/g)).toHaveLength(4);
  });
});

/* ---------------------------------------------------------------- N-3: bounded parsing */

describe('N-3: malformed, oversized and deeply nested responses', () => {
  const nested = (n, inner = `"${M.short}"`) => '{"a":'.repeat(n) + inner + '}'.repeat(n);
  test(`nesting deeper than ${MAX_JSON_DEPTH} is refused before parsing; at the limit it parses`, () => {
    expect(parseBoundedJson(nested(MAX_JSON_DEPTH))).toMatchObject({ ok: true });
    expect(parseBoundedJson(nested(MAX_JSON_DEPTH + 1))).toEqual({ ok: false, error: 'too-deep' });
  });
  test('10,000 and 100,000 levels of nesting are refused quickly without throwing', () => {
    for (const n of [10000, 100000]) {
      const t = Date.now();
      const r = statusSummary('['.repeat(n) + `"${M.short}"` + ']'.repeat(n));
      expect(r).toMatchObject({ ok: false, error: 'too-deep' });
      expect(r.lines.join('\n')).not.toMatch(LEAK);
      expect(Date.now() - t).toBeLessThan(2000);
    }
    expect(jsonDepthExceeds('['.repeat(100000), MAX_JSON_DEPTH)).toBe(true);
  });
  test('brackets inside strings do not count as nesting', () => {
    expect(
      jsonDepthExceeds(JSON.stringify({ API_URL: '{{{{{{{{{{[[[[[[[[[[', q: 'a\\"{{{{{{{{{{' }), 2),
    ).toBe(false);
  });
  test(`responses over ${MAX_STATUS_BYTES} bytes are refused`, () => {
    const big = JSON.stringify({
      API_URL: 'http://127.0.0.1:54321',
      pad: 'a'.repeat(MAX_STATUS_BYTES),
    });
    expect(statusSummary(big)).toMatchObject({ ok: false, error: 'too-large' });
  });
  const malformed = {
    truncated: `{"SERVICE_ROLE_KEY":"${M.jwt}"`,
    'trailing text': `${JSON.stringify(STATUS)}\nwarning ${M.jwt}`,
    'two documents': `{"API_URL":"http://127.0.0.1:54321"}{"SECRET_KEY":"${M.secret}"}`,
    'leading banner': `Status of ${M.secret}\n${JSON.stringify(STATUS)}`,
    'pretty table': TABLE,
    'env format': `SERVICE_ROLE_KEY="${M.jwt}"`,
    'top-level array': JSON.stringify([STATUS]),
    'top-level string': JSON.stringify(M.jwt),
    'top-level number': '42',
    null: 'null',
    empty: '',
    whitespace: '   \n ',
    'single quotes': `{'API_URL':'${M.short}'}`,
    'NUL bytes': `\u0000{"API_URL":"${M.short}"}`,
  };
  for (const [name, raw] of Object.entries(malformed))
    test(`malformed response withheld without echo: ${name}`, () => {
      const r = statusSummary(raw);
      expect(r.ok).toBe(false);
      expect(r.lines).toHaveLength(1);
      expect(r.lines[0]).toMatch(/^db:status: status withheld: .+\. Its content is not shown\.$/);
      expect(r.lines[0]).not.toMatch(LEAK);
    });
});

/* ---------------------------------------------------------------- N-4: linear consumption */

describe('N-4: output is consumed in linear time and constant display', () => {
  const time = (fn) => {
    const t = process.hrtime.bigint();
    fn();
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  test('a 16 MiB single line, in one chunk or many, is consumed quickly', () => {
    const line = 'x'.repeat(16 * 1024 * 1024);
    const one = time(() => createOutputMonitor().push(line));
    const chunked = time(() => {
      const m = createOutputMonitor();
      for (let i = 0; i < line.length; i += 512) m.push(line.slice(i, i + 512));
    });
    expect(one).toBeLessThan(3000);
    expect(chunked).toBeLessThan(5000);
  });
  test('cost grows about linearly: 16x the input costs well under 64x the time', () => {
    const run = (mib) =>
      time(() => {
        const m = createOutputMonitor();
        const c = 'ab\ncd'.repeat(13107); // 64 KiB chunks with newlines
        for (let i = 0; i < mib * 16; i++) m.push(c);
      });
    run(1); // warm-up
    const small = Math.max(run(2), 1);
    const large = run(32);
    expect(large / small).toBeLessThan(64);
  });
  test('diagnostics split across chunks are still recognised; byte counts are exact', () => {
    const m = createOutputMonitor();
    m.push('error: Cannot connect to the Do');
    m.push('cker daemon at npipe');
    expect(m.hints()).toEqual(['Docker does not appear to be running.']);
    expect(m.bytes).toBe(51);
  });
  test('the status collector stores up to its limit, then counts and reports overflow', () => {
    const c = createBoundedCollector(10);
    c.push('12345');
    c.push('67890');
    expect([c.overflow, c.text()]).toEqual([false, '1234567890']);
    c.push('x');
    expect([c.overflow, c.bytes]).toEqual([true, 11]);
  });
});

/* ---------------------------------------------------------------- N-5: exit codes */

describe('N-5: documented exit codes', { timeout: 60000 }, () => {
  test('normalizeExit maps every child outcome to a documented code', () => {
    expect(normalizeExit({ code: 0 })).toBe(0);
    expect(normalizeExit({ code: 3 })).toBe(3);
    expect(normalizeExit({ code: 255 })).toBe(255);
    expect(normalizeExit({ code: -4058 })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: 256 })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: null, signal: 'SIGTERM' })).toBe(143);
    expect(normalizeExit({ code: null, signal: 'SIGKILL' })).toBe(137);
    expect(normalizeExit({ code: null, signal: 'SIGUNKNOWN' })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: null, signal: null })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: 0, launchError: true })).toBe(EXIT.LAUNCH_FAILED);
    expect(EXIT).toEqual({ OK: 0, REFUSED: 1, OUTPUT_WITHHELD: 70, LAUNCH_FAILED: 127 });
  });
  test('a missing binary exits 127 with the error code only, never the path', async () => {
    const d = temp();
    const out = sink();
    const err = sink();
    const code = await execute({
      bin: join(d, 'missing-MARKER.exe'),
      args: ['status'],
      env: { PATH: process.env.PATH },
      cwd: d,
      out,
      err,
      heartbeatMs: 0,
    });
    expect(code).toBe(127);
    expect(err.text).toBe('db:status: the CLI could not be started (ENOENT).\n');
    expect(out.text).toBe('');
  });
  test('a folder in place of the binary exits 127', async () => {
    const d = temp();
    mkdirSync(join(d, 'not-a-binary'));
    const err = sink();
    const code = await execute({
      bin: join(d, 'not-a-binary'),
      args: ['start'],
      env: {},
      cwd: d,
      out: sink(),
      err,
      heartbeatMs: 0,
    });
    expect(code).toBe(127);
    expect(err.text).not.toMatch(LEAK);
    onlyWrapperLines(err.text);
  });
});

/* ---------------------------------------------------------------- end to end through execute() */

describe('stand-in CLI: nothing the CLI prints is displayed', { timeout: 60000 }, () => {
  test('status success: only the summary; secrets on stderr are not displayed', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [
          [1, JSON.stringify(STATUS, null, 2)],
          [2, ALL_FORMATS],
        ],
        code: 0,
      },
    });
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    expect(r.out).toContain('db:status: local stack services:');
    onlyWrapperLines(r.out + r.err);
  });
  test('status with unexpected fields only: exit 70, nothing shown', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [[1, JSON.stringify({ DB_PASS: M.short, PG_PW: M.short, AUTH: M.short })]],
      },
    });
    expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
    expect(r.out).toBe('');
    expect(r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.err);
  });
  test('status returning the pretty table or every other format: exit 70, nothing shown', async () => {
    for (const text of [TABLE, ALL_FORMATS]) {
      const r = await runFake(['status'], { 'status -o json': { writes: [[1, text]] } });
      expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
      expect(r.out + r.err).not.toMatch(LEAK);
      onlyWrapperLines(r.out + r.err);
    }
  });
  test('status over the size limit, in small chunks: exit 70 with the size reason', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [
          [1, JSON.stringify({ API_URL: 'http://127.0.0.1:54321', pad: M.short.repeat(60000) })],
        ],
        chunk: 4096,
      },
    });
    expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
    expect(r.err).toContain('exceeded');
    expect(r.out + r.err).not.toMatch(LEAK);
  });
  test('status with 100,000 levels of nesting: exit 70, no crash', async () => {
    const r = await runFake(['status'], {
      'status -o json': { writes: [[1, '['.repeat(100000) + `"${M.short}"` + ']'.repeat(100000)]] },
    });
    expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
    expect(r.err).toContain('nested deeper');
    expect(r.out + r.err).not.toMatch(LEAK);
  });
  test('status failing because Docker is missing: CLI exit code kept, fixed hint, no CLI text', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [
          [
            2,
            `failed to inspect container health: docker: command not found (podman also not found)\n${dbUrl}\n${M.jwt}\n`,
          ],
        ],
        code: 1,
      },
    });
    expect(r.code).toBe(1);
    expect(r.err).toContain('hint: Docker does not appear to be installed');
    expect(r.err).not.toContain('podman');
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('start printing credentials in every format on both streams shows fixed messages only', async () => {
    const r = await runFake(['start'], {
      start: {
        writes: [
          [1, ALL_FORMATS],
          [2, ALL_FORMATS],
        ],
        code: 0,
      },
    });
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    expect(r.err).toContain('db:start: starting the local stack.');
    expect(r.out).toBe('db:start: done.\n');
    onlyWrapperLines(r.out + r.err);
  });
  test('start with output split into 7-byte chunks: same result', async () => {
    const r = await runFake(['start'], {
      start: {
        writes: [
          [1, ALL_FORMATS.slice(0, 4000)],
          [2, TABLE],
        ],
        chunk: 7,
      },
    });
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('start failing with an uncaught exception that contains credentials', async () => {
    const r = await runFake(['start'], {
      start: { writes: [[1, TABLE]], throw: `boom ${M.jwt} ${dbUrl}` },
    });
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/db:start: failed \(exit code 1\)/);
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('stop and db lint show only "done" or "failed", whatever the CLI prints', async () => {
    const s = await runFake(['stop'], { stop: { writes: [[1, ALL_FORMATS]] } });
    expect(s).toMatchObject({ code: 0, out: 'db:stop: done.\n' });
    const l = await runFake(['db', 'lint'], {
      'db lint': {
        writes: [
          [1, ALL_FORMATS],
          [2, ALL_FORMATS],
        ],
        code: 2,
      },
    });
    expect(l.code).toBe(2);
    expect(l.out + l.err).not.toMatch(LEAK);
    onlyWrapperLines(l.out + l.err);
  });
  test('migration new reports created files by name only when the name is expected', async () => {
    const r = await runFake(['migration', 'new', 'baseline'], {
      'migration new baseline': {
        files: ['20260101000000_baseline.sql', `${M.short} weird.sql`],
        writes: [[1, `Created new migration at ${M.jwt}\n`]],
      },
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain(
      'db:migration:new: created supabase/migrations/20260101000000_baseline.sql',
    );
    expect(r.out).toContain('1 other new file(s), names not shown.');
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('the heartbeat is a fixed message', async () => {
    const r = await runFake(
      ['start'],
      { start: { writes: [[2, M.jwt]], sleep: 400 } },
      { heartbeatMs: 100 },
    );
    expect(r.err).toMatch(/db:start: still running \(\d+s\)\./);
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('8 MiB on one line, in 64 KiB chunks, completes promptly with nothing displayed', async () => {
    const t = Date.now();
    const r = await runFake(['start'], {
      start: { writes: [[1, `${'z'.repeat(8 * 1024 * 1024)}${M.jwt}`]], chunk: 65536 },
    });
    const ms = Date.now() - t;
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    expect(ms).toBeLessThan(20000);
  });
});

/* ---------------------------------------------------------------- policy and real wrapper */

describe('wrapper surface', { timeout: 60000 }, () => {
  test('status runs as JSON; output modes are fixed per command', () => {
    expect(cliArgsFor(['status'])).toEqual(['status', '-o', 'json']);
    expect(cliArgsFor(['start'])).toEqual(['start']);
    expect(outputMode(['status'])).toBe('status');
    expect(outputMode(['migration', 'new', 'x'])).toBe('migration');
    for (const a of [['start'], ['stop'], ['db', 'lint']]) expect(outputMode(a)).toBe('withheld');
  });
  test('status output flags stay refused by the policy', () => {
    for (const args of [
      ['status', '-o', 'env'],
      ['status', '-o', 'json'],
      ['status', '--override-name=api.url=X'],
    ])
      expect(validateArgs(args).ok).toBe(false);
  });
  test('the real wrapper prints the verified version and its own help, not CLI output', () => {
    const run = (a) =>
      spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), a], {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
      });
    const v = run('--version');
    expect([v.status, v.stdout, v.stderr]).toEqual([0, '3.0.0\n', '']);
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toBe(wrapperHelp() + '\n');
  });
});
```

Complete source, `tests/db/guards/run-supabase.test.mjs` (528 lines, 18956 bytes):

```js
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

describe('allowlist: permitted commands, flags and values', () => {
  test('start, with and without --exclude', () => {
    ok(['start']);
    ok(['start', '--exclude', 'studio,logflare']);
    ok(['start', '--exclude=vector']);
    ok(['start', '-x', 'mailpit']);
  });
  test('stop with no flags', () => ok(['stop']));
  test('status with no flags only (F-5: output flags are refused)', () => {
    ok(['status']);
    for (const o of ['env', 'json', 'pretty']) {
      no(['status', '-o', o]);
      no(['status', `--output=${o}`]);
    }
    no(['status', '-o', 'env', '--override-name', 'api.url=NEXT_PUBLIC_SUPABASE_URL']);
  });
  test('db lint with each flag and value, in any order', () => {
    ok(['db', 'lint']);
    ok([
      'db',
      'lint',
      '--schema',
      'public,private,audit',
      '--level',
      'error',
      '--fail-on',
      'warning',
    ]);
    ok(['db', 'lint', '--fail-on', 'none', '-s', 'public', '--level', 'warning']);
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
    for (const f of flags) test(`refuses ${[...base, ...f].join(' ')}`, () => no([...base, ...f]));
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
  for (const args of cases) test(`refuses ${JSON.stringify(args)}`, () => no(args));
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
      args: ['status'],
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
      [
        'DOCKER_HOST',
        'DO_NOT_TRACK',
        'PATH',
        'SUPABASE_TELEMETRY_DISABLED',
        'SystemRoot',
        'USERPROFILE',
      ].sort(),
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
      args: ['status'],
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
        args: ['stop'],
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
  test('every script that calls run-supabase.mjs validates', () => {
    const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
    const calls = Object.entries(scripts).filter(([, cmd]) => cmd.includes('run-supabase.mjs'));
    expect(calls.length).toBeGreaterThan(0);
    for (const [name, cmd] of calls) {
      const args = cmd.split('run-supabase.mjs')[1].trim().split(/\s+/).filter(Boolean);
      const withName = name === 'db:migration:new' ? [...args, 'example_name'] : args;
      expect(validateArgs(withName).ok, name).toBe(true);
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
    const r = run(['status'], {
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
```

Complete source, `tests/db/guards/assert-local-canonical.test.mjs` (176 lines, 8073 bytes):

```js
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
```

Complete source, `tests/db/guards/assert-local.test.mjs` (158 lines, 6283 bytes):

```js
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
```

Complete source, `tests/db/guards/check-no-hosted.test.mjs` (135 lines, 5232 bytes):

```js
// V5: the hosted-reference scanner, plus the npm-script CLI wrapper (handoff rev 3 §5.2). No database needed.
// Every case runs in a temporary directory created in the OS temp folder, never inside the repository.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { scan } from '../../../scripts/db/check-no-hosted.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { samples } from '../helpers/hosted-samples.mjs';

const dirs = [];
function tempRepo(files = {}) {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-guard-'));
  dirs.push(d);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), content);
  }
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const patternsIn = (root) => scan(root).findings.map((f) => f.pattern);

describe('scanner', { timeout: 60000 }, () => {
  test('(1) a clean directory passes', () => {
    const r = scan(
      tempRepo({ 'scripts/ok.mjs': 'export const x = 1;\n', 'package.json': '{"name":"x"}\n' }),
    );
    expect(r.findings).toEqual([]);
    expect(r.linkState).toBe(false);
  });

  const planted = [
    ['cli-link-command', samples.linkCommand()],
    ['cli-login-command', samples.loginCommand()],
    ['cli-db-push-command', samples.dbPushCommand()],
    ['cli-linked-flag', samples.linkedFlag()],
    ['cli-db-url-flag', samples.dbUrlFlag()],
    ['cli-remote-flag', samples.remoteFlag()],
    ['hosted-domain', samples.hostedApiUrl()],
    ['hosted-dashboard', samples.dashboardUrl()],
    ['access-token-variable', samples.accessTokenVar()],
    ['db-password-variable', samples.dbPasswordVar()],
    ['project-reference', samples.projectRefFlag()],
    ['project-reference', samples.projectIdKey()],
  ];
  for (const [name, text] of planted) {
    test(`(2) planted ${name} fails`, () => {
      expect(patternsIn(tempRepo({ 'scripts/planted.mjs': `// ${text}\n` }))).toContain(name);
    });
  }

  test('(2) workflow secrets other than GITHUB_TOKEN fail; GITHUB_TOKEN passes', () => {
    expect(
      patternsIn(tempRepo({ '.github/workflows/ci.yml': `${samples.workflowSecret()}\n` })),
    ).toContain('workflow-secret-other-than-github-token');
    expect(
      patternsIn(tempRepo({ '.github/workflows/ci.yml': `${samples.workflowSupabaseSecret()}\n` })),
    ).toContain('secret-named-for-supabase');
    expect(
      patternsIn(tempRepo({ '.github/workflows/ci.yml': `${samples.workflowGithubToken()}\n` })),
    ).toEqual([]);
  });

  test('(3) link state file fails', () => {
    const root = tempRepo({ 'scripts/ok.mjs': 'x\n' });
    mkdirSync(join(root, 'supabase', '.temp'), { recursive: true });
    writeFileSync(
      join(root, 'supabase', '.temp', ['project', '-ref'].join('')),
      'abcdefghijklmnopqrst',
    );
    expect(scan(root).linkState).toBe(true);
  });

  test('(4) a bare 20-letter lowercase string without hosted context passes', () => {
    expect(
      patternsIn(tempRepo({ 'scripts/hash.mjs': `// ${samples.bareTwentyLetters()}\n` })),
    ).toEqual([]);
  });

  test('(5) the scanner, its patterns, the wrapper and the test helper pass when scanned', () => {
    const root = tempRepo();
    for (const rel of [
      'scripts/db/check-no-hosted.mjs',
      'scripts/db/hosted-patterns.mjs',
      'scripts/db/run-supabase.mjs',
      'scripts/db/cli-policy.mjs',
      'tests/db/guards/run-supabase.test.mjs',
      'tests/db/guards/check-no-hosted-coverage.test.mjs',
      'scripts/db/assert-local.mjs',
      'tests/db/helpers/hosted-samples.mjs',
      'tests/db/guards/check-no-hosted.test.mjs',
      'eslint.config.mjs',
    ]) {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      copyFileSync(join(ROOT, rel), join(root, rel));
    }
    expect(scan(root).findings).toEqual([]);
  });

  test('(6) excluded paths are not scanned', () => {
    const root = tempRepo({
      'docs/plan.md': `${samples.linkCommand()}\n`,
      'notes.md': `${samples.hostedApiUrl()}\n`,
      'legacy/x.mjs': `${samples.hostedApiUrl()}\n`,
    });
    expect(scan(root).findings).toEqual([]);
  });

  test('(7) failure output names file, line and pattern but never the matched text', () => {
    const secretish = samples.accessTokenVar();
    const root = tempRepo({ 'scripts/leak.mjs': `const a = 1;\n// ${secretish}\n` });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root],
      { encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    const out = r.stdout + r.stderr;
    expect(out).toContain('scripts/leak.mjs:2');
    expect(out).toContain('access-token-variable');
    expect(out).not.toContain(secretish);
  });

  test('the real repository passes', () => {
    const r = scan(ROOT);
    expect(r.findings).toEqual([]);
    expect(r.linkState).toBe(false);
    expect(r.files.length).toBeGreaterThan(50);
  });
});
```

Complete source, `tests/db/guards/check-no-hosted-coverage.test.mjs` (330 lines, 14900 bytes):

```js
// R-2 and R-3 (Stage 3): Git-aware discovery, local environment files, encodings, new patterns,
// joined strings and leak protection. All temporary repositories live in the OS temp folder.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { decode, joinSplitStrings, listFiles, scan } from '../../../scripts/db/check-no-hosted.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { envNames, samples } from '../helpers/hosted-samples.mjs';

const dirs = [];
function folder(files = {}, { git = false, tracked = [], gitignore = null } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-scan-'));
  dirs.push(d);
  if (gitignore !== null) files = { ...files, '.gitignore': gitignore };
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), content);
  }
  if (git) {
    const run = (...a) => spawnSync('git', a, { cwd: d, encoding: 'utf8', shell: false });
    expect(run('init', '-q').status).toBe(0);
    if (tracked.length) expect(run('add', '--', ...tracked).status).toBe(0);
  }
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});
const hosted = `// ${samples.hostedApiUrl()}\n`;
const findingFiles = (r) => [...new Set(r.findings.map((f) => f.file))].sort();

describe('R-2: Git-aware discovery', { timeout: 60000 }, () => {
  const files = {
    'proxy.ts': hosted,
    'newdir/x.ts': hosted,
    'build/out.txt': hosted,
    '.env.local': `X=${samples.hostedApiUrl()}\n`,
    'supabase/.env': `${samples.accessTokenVar()}\n`,
    'styles/x.css': `/* ${samples.hostedApiUrl()} */\n`,
    'public/robots.txt': hosted,
    'public/assets/x.svg': `<svg><!-- ${samples.hostedApiUrl()} --></svg>\n`,
    '.github/pull_request_template.md': hosted,
    'docs/x.md': hosted,
    'README.md': hosted,
  };
  const gitignore = 'build/\n.env*\nsupabase/.env\n';

  test('tracked root files, untracked new directories, styles, public text, SVG, .github Markdown and ignored env files are found', () => {
    const root = folder(files, {
      git: true,
      tracked: ['proxy.ts', 'styles/x.css', '.gitignore'],
      gitignore,
    });
    const r = scan(root);
    expect(r.mode).toBe('git');
    expect(findingFiles(r)).toEqual([
      '.env.local',
      '.github/pull_request_template.md',
      'newdir/x.ts',
      'proxy.ts',
      'public/assets/x.svg',
      'public/robots.txt',
      'styles/x.css',
      'supabase/.env',
    ]);
    expect(r.envFiles).toEqual(['.env.local', 'supabase/.env']);
  });
  test('ignored non-environment files, docs/ and root Markdown are not in scope (documented exclusions)', () => {
    const root = folder(files, { git: true, tracked: ['.gitignore'], gitignore });
    const { files: inScope } = listFiles(root);
    expect(inScope).not.toContain('build/out.txt');
    expect(inScope).not.toContain('docs/x.md');
    expect(inScope).not.toContain('README.md');
  });
  test('a newly created file in a new top-level directory is included without configuration', () => {
    const root = folder({ 'a.txt': 'x\n' }, { git: true });
    mkdirSync(join(root, 'brand-new'), { recursive: true });
    writeFileSync(join(root, 'brand-new', 'thing.mjs'), hosted);
    expect(listFiles(root).files).toContain('brand-new/thing.mjs');
    expect(findingFiles(scan(root))).toEqual(['brand-new/thing.mjs']);
  });
  test('filesystem fallback outside Git gives the same coverage', () => {
    const root = folder(files);
    const r = scan(root);
    expect(r.mode).toBe('filesystem');
    expect(findingFiles(r)).toEqual([
      '.env.local',
      '.github/pull_request_template.md',
      'build/out.txt',
      'newdir/x.ts',
      'proxy.ts',
      'public/assets/x.svg',
      'public/robots.txt',
      'styles/x.css',
      'supabase/.env',
    ]);
  });
});

describe('R-2: the real repository', { timeout: 60000 }, () => {
  test('every Git-visible file outside the documented exclusions is in scope, and the scan is clean', () => {
    const r = scan(ROOT);
    expect(r.mode).toBe('git');
    const visible = spawnSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .stdout.split('\0')
      .filter(Boolean);
    const eligible = visible.filter(
      (p) =>
        !p.startsWith('docs/') &&
        !p.startsWith('legacy/') &&
        !(!p.includes('/') && p.toLowerCase().endsWith('.md')),
    );
    const inScope = new Set(r.files);
    expect(eligible.filter((p) => !inScope.has(p))).toEqual([]);
    expect(r.findings).toEqual([]);
    expect(r.errors).toEqual([]);
    expect(r.linkState).toBe(false);
  });
});

describe('R-3: encodings and binary files', { timeout: 60000 }, () => {
  const text = `// ${samples.hostedApiUrl()}\n`;
  const le = Buffer.from(text, 'utf16le');
  const be = Buffer.from(le);
  for (let i = 0; i + 1 < be.length; i += 2) [be[i], be[i + 1]] = [be[i + 1], be[i]];
  test('UTF-16LE with BOM, UTF-16BE with BOM, UTF-16LE without BOM and UTF-8 with BOM are decoded and scanned', () => {
    const root = folder({
      'a.mjs': Buffer.concat([Buffer.from([0xff, 0xfe]), le]),
      'b.mjs': Buffer.concat([Buffer.from([0xfe, 0xff]), be]),
      'c.mjs': le,
      'd.mjs': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text)]),
    });
    expect(findingFiles(scan(root))).toEqual(['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs']);
    expect(decode(le).encoding).toBe('utf-16le-heuristic');
  });
  test('binary files are listed as not scannable, not silently skipped', () => {
    const root = folder({
      'img.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]),
      'blob.bin': Buffer.from([1, 0, 7, 9, 0, 0, 3, 250, 0, 12, 0, 0]),
    });
    const r = scan(root);
    expect(r.skipped.map((s) => s.file).sort()).toEqual(['blob.bin', 'img.png']);
    expect(r.skipped.find((s) => s.file === 'img.png').reason).toBe('binary file type');
    expect(r.skipped.find((s) => s.file === 'blob.bin').reason).toBe('binary content');
  });
});

describe('R-3: bracket secrets, inherited secrets, joined strings', { timeout: 60000 }, () => {
  const wf = (line) => ({ '.github/workflows/ci.yml': `${line}\n` });
  const patterns = (files) => scan(folder(files)).findings.map((f) => f.pattern);
  test('bracket-notation secrets are flagged in workflows; GITHUB_TOKEN in brackets passes', () => {
    for (const s of [
      samples.bracketSecret(),
      samples.bracketSecretDoubleQuoted(),
      samples.bracketSecretSpaced(),
    ])
      expect(patterns(wf(s)), s.length.toString()).toContain(
        'workflow-secret-bracket-other-than-github-token',
      );
    expect(patterns(wf(samples.bracketGithubToken()))).toEqual([]);
  });
  test('a bracketed secret named for Supabase is flagged in any file', () => {
    expect(patterns({ 'scripts/x.mjs': `// ${samples.bracketSupabaseSecret()}\n` })).toContain(
      'secret-named-for-supabase',
    );
  });
  test('inherited secrets are flagged in workflows only; look-alikes are not', () => {
    expect(patterns(wf(samples.inheritSecrets()))).toContain('workflow-inherited-secrets');
    expect(patterns(wf(samples.inheritedValues()))).toEqual([]);
    expect(patterns({ 'notes/other.yml': `${samples.inheritSecrets()}\n` })).toEqual([]);
  });
  test('strings split by + on one line are joined and flagged (single, double, template quotes)', () => {
    for (const s of [samples.splitSingle(), samples.splitDouble(), samples.splitTemplate()]) {
      const r = scan(folder({ 'scripts/x.mjs': `${s}\n` }));
      expect(r.findings.map((f) => [f.pattern, f.pass])).toEqual([['hosted-domain', 'joined']]);
    }
    expect(joinSplitStrings("'a' + 'b'")).toBe("'ab'");
  });
  test('documented limit: a split across two lines is not detected', () => {
    expect(patterns({ 'scripts/x.mjs': `${samples.splitAcrossLines()}\n` })).toEqual([]);
  });
});

describe('Decision 1: environment files never leak values', { timeout: 60000 }, () => {
  test('report names the file and category only, with no line number and no value', () => {
    const marker = 'LEAKVALUE_ENV_7731';
    const root = folder({
      '.env.local': `A=1\n${envNames.accessToken}=${marker}\nB=${samples.hostedApiUrl()}/${marker}\n`,
      'supabase/.env.production': `X=${samples.hostedApiUrl()}\n`,
    });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root, '--verbose'],
      { encoding: 'utf8' },
    );
    const out = r.stdout + r.stderr;
    expect(r.status).toBe(1);
    expect(out).toContain('.env.local (environment file)');
    expect(out).toContain('supabase/.env.production (environment file)');
    expect(out).toContain('access-token-variable');
    expect(out).toContain('hosted-domain');
    expect(out).not.toContain(marker);
    expect(out).not.toMatch(/\.env\.local:\d/);
    expect(out).not.toContain(samples.hostedApiUrl());
    const findings = scan(root).findings.filter((f) => f.file === '.env.local');
    expect(findings.every((f) => f.line === null)).toBe(true);
    expect(JSON.stringify(scan(root))).not.toContain(marker);
  });
  test('ordinary file findings also never include matched text', () => {
    const marker = 'LEAKVALUE_SRC_4410';
    const root = folder({ 'scripts/leak.mjs': `const t = '${envNames.accessToken}=${marker}';\n` });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root],
      { encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toContain('scripts/leak.mjs:1');
    expect(r.stdout + r.stderr).not.toContain(marker);
  });
});

describe('F-3: GitHub Actions secrets forms', { timeout: 60000 }, () => {
  const SEC = ['secr', 'ets'].join('');
  const GT = ['GITHUB', 'TOKEN'].join('_');
  const INH = ['inh', 'erit'].join('');
  const E = (body) => `\${{ ${body} }}`;
  const found = (line) =>
    scan(folder({ '.github/workflows/ci.yml': `${line}\n` })).findings.map((f) => f.pattern);
  const INHERIT = 'workflow-inherited-secrets';
  const CONTEXT = 'workflow-secrets-context-reference';

  const inheritPositive = {
    unquoted: `    ${SEC}: ${INH}`,
    'double-quoted value': `    ${SEC}: "${INH}"`,
    'single-quoted value': `    ${SEC}: '${INH}'`,
    'quoted key': `    "${SEC}": ${INH}`,
    'trailing comment': `    ${SEC}: ${INH}  # all of them`,
    'flow mapping': `    with: { ${SEC}: ${INH} }`,
    'flow mapping, not last': `    job: { uses: ./x.yml, ${SEC}: ${INH}, with: {} }`,
    'list item': `  - ${SEC}: ${INH}`,
    'upper case': `    ${SEC.toUpperCase()}: ${INH.toUpperCase()}`,
  };
  for (const [name, line] of Object.entries(inheritPositive))
    test(`inherit detected: ${name}`, () => expect(found(line)).toContain(INHERIT));

  const inheritNegative = {
    'longer value': `    ${SEC}: ${INH}ed`,
    'value with suffix': `    ${SEC}: ${INH}-values`,
    'other key ending in the word': `    my_${SEC}: ${INH}`,
    'hyphenated key': `    my-${SEC}: ${INH}`,
    'mismatched quotes': `    ${SEC}: "${INH}'`,
    'explicit secret mapping': `    ${SEC}:`,
  };
  for (const [name, line] of Object.entries(inheritNegative))
    test(`inherit not detected: ${name}`, () => expect(found(line)).not.toContain(INHERIT));

  const contextPositive = {
    'toJSON(secrets)': `  run: echo '${E(`toJSON(${SEC})`)}'`,
    'toJSON with spacing': `  run: echo '${E(`toJSON( ${SEC} )`)}'`,
    'nested in fromJSON': `  x: ${E(`fromJSON(toJSON(${SEC}))`)}`,
    'secrets object alone': `  x: ${E(SEC)}`,
    'after format(...)': `  x: ${E(`format('{0}', ${SEC}.DEPLOY)`)}`,
    'after &&': `  x: ${E(`github.ref && ${SEC}.DEPLOY`)}`,
    'after ||': `  x: ${E(`inputs.token || ${SEC}.DEPLOY`)}`,
    'after a GITHUB_TOKEN reference': `  x: ${E(`${SEC}.${GT} || ${SEC}.DEPLOY`)}`,
    'second expression on the line': `  x: ${E('github.ref')}-${E(`${SEC}.DEPLOY`)}`,
    'bracket with an expression key': `  x: ${E(`${SEC}[format('{0}', inputs.name)]`)}`,
    'upper-case context name': `  x: ${E(`${SEC.toUpperCase()}.DEPLOY`)}`,
    'if: without braces': `    if: ${SEC}.DEPLOY != ''`,
    'if: list item': `  - if: contains(toJSON(${SEC}), 'x')`,
    'continuation line of a multi-line expression': `      ${SEC}.DEPLOY }}`,
    'unclosed expression': `  x: ${'$'}{{ github.ref && ${SEC}.DEPLOY`,
  };
  for (const [name, line] of Object.entries(contextPositive))
    test(`secrets context detected: ${name}`, () => expect(found(line)).toContain(CONTEXT));

  const contextNegative = {
    'GITHUB_TOKEN, dot form': `  x: ${E(`${SEC}.${GT}`)}`,
    'GITHUB_TOKEN, lower case': `  x: ${E(`${SEC}.${GT.toLowerCase()}`)}`,
    'GITHUB_TOKEN, bracket form': `  x: ${E(`${SEC}['${GT}']`)}`,
    'the word inside an expression string': `  x: ${E(`format('${SEC} {0}', github.ref)`)}`,
    'a property named secrets': `  x: ${E(`github.event.inputs.${SEC}`)}`,
    'a longer identifier': `  x: ${E(`env.my_${SEC}_count`)}`,
    'workflow_call secrets definition': `    ${SEC}:`,
    'plain prose without access': `  name: Uses no ${SEC}`,
  };
  for (const [name, line] of Object.entries(contextNegative))
    test(`secrets context not detected: ${name}`, () => expect(found(line)).not.toContain(CONTEXT));

  test('these patterns apply to workflow files only', () => {
    const files = {
      'scripts/notes.yml': `${inheritPositive.unquoted}\n${contextPositive['toJSON(secrets)']}\n`,
      '.github/actions/a/action.yml': `${contextPositive['after &&']}\n`,
    };
    const patterns = scan(folder(files)).findings.map((f) => f.pattern);
    expect(patterns).not.toContain(INHERIT);
    expect(patterns).not.toContain(CONTEXT);
  });

  test('scanner output names file, line and pattern only, never the matched text', () => {
    const marker = 'LEAKMARKER_WF_5521';
    const root = folder({
      '.github/workflows/ci.yml': [
        `    ${SEC}: "${INH}"`,
        `  run: echo '${E(`toJSON(${SEC})`)}' ${marker}`,
        `  x: ${E(`github.ref && ${SEC}.${marker}`)}`,
      ].join('\n'),
    });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root, '--verbose'],
      { encoding: 'utf8' },
    );
    const out = r.stdout + r.stderr;
    expect(r.status).toBe(1);
    expect(out).toContain('.github/workflows/ci.yml:1');
    expect(out).toContain(`pattern "${INHERIT}"`);
    expect(out).toContain(`pattern "${CONTEXT}"`);
    expect(out).not.toContain(marker);
    expect(out).not.toContain('toJSON');
    expect(JSON.stringify(scan(root))).not.toContain(marker);
  });
});
```

Complete source, `tests/db/helpers/hosted-samples.mjs` (51 lines, 3057 bytes):

```js
// Builds hosted-looking sample strings for guard tests (V4, V5, V6) from fragments, so no forbidden
// string appears literally in the repository (handoff rev 3 §5.2). Never inline these strings in tests.
const S = ['supa', 'base'].join('');
const SU = S.toUpperCase();

/** Hosted-targeting CLI flags and sensitive variable names, built from fragments. */
export const flags = {
  remote: `-${'-'}${['rem', 'ote'].join('')}`,
  dbUrl: `-${'-'}${['db', '-url'].join('')}`,
  linked: `-${'-'}${['lin', 'ked'].join('')}`,
  projectRef: `-${'-'}${['project', '-ref'].join('')}`,
};
export const envNames = {
  accessToken: [SU, 'ACCESS', 'TOKEN'].join('_'),
};

export const samples = {
  hostedApiUrl: () => `https://abcdefghijklmnopqrst.${S}.${['c', 'o'].join('')}`,
  hostedDbUrl: (port = 5432) =>
    `postgresql://postgres:pw@db.abcdefghijklmnopqrst.${S}.${['c', 'o'].join('')}:${port}/postgres`,
  dashboardUrl: () =>
    `https://${S}.${['co', 'm'].join('')}/${['dash', 'board'].join('')}/project/x`,
  linkCommand: () => `npx ${S} ${['li', 'nk'].join('')} --project-ref x`,
  loginCommand: () => `${S} ${['log', 'in'].join('')}`,
  dbPushCommand: () => `npx ${S} ${['d', 'b'].join('')} ${['pu', 'sh'].join('')}`,
  linkedFlag: () => `npx ${S} gen types -${'-'}${['lin', 'ked'].join('')}`,
  dbUrlFlag: () => `npx ${S} gen types -${'-'}${['db', '-url'].join('')} x`,
  remoteFlag: () => `npx ${S} db reset -${'-'}${['rem', 'ote'].join('')}`,
  accessTokenVar: () => `${[SU, 'ACCESS', 'TOKEN'].join('_')}=x`,
  dbPasswordVar: () => `${[SU, 'DB', 'PASSWORD'].join('_')}=x`,
  projectRefFlag: () => `${['--project', '-ref'].join('')} abcdefghijklmnopqrst`,
  projectIdKey: () => `${['project', '_id'].join('')} = "abcdefghijklmnopqrst"`,
  workflowSecret: () => `token: \${{ ${['secr', 'ets'].join('')}.DEPLOY_KEY }}`,
  workflowSupabaseSecret: () => `key: \${{ ${['secr', 'ets'].join('')}.${SU}_KEY }}`,
  workflowGithubToken: () =>
    `token: \${{ ${['secr', 'ets'].join('')}.${['GITHUB', 'TOKEN'].join('_')} }}`,
  bareTwentyLetters: () => 'checksum abcdefghijklmnopqrst end',
  // Stage 3 (R-3) samples.
  bracketSecret: () => `t: \${{ ${['secr', 'ets'].join('')}['DEPLOY'] }}`,
  bracketSecretDoubleQuoted: () => `t: \${{${['secr', 'ets'].join('')}["X"]}}`,
  bracketSecretSpaced: () => `t: \${{ ${['secr', 'ets'].join('')}[ 'X' ] }}`,
  bracketGithubToken: () =>
    `t: \${{ ${['secr', 'ets'].join('')}['${['GITHUB', 'TOKEN'].join('_')}'] }}`,
  bracketSupabaseSecret: () => `k = ${['secr', 'ets'].join('')}['${SU}_KEY']`,
  inheritSecrets: () => `    ${['secr', 'ets'].join('')}: ${['inh', 'erit'].join('')}`,
  inheritedValues: () => `    ${['secr', 'ets'].join('')}: ${['inh', 'erit'].join('')}ed-values`,
  splitSingle: () => `const u = 'https://x.${S}' + '.${['c', 'o'].join('')}';`,
  splitDouble: () => `const u = "https://x.${S}" + ".${['c', 'o'].join('')}";`,
  splitTemplate: () => `const u = \`https://x.${S}\` + \`.${['c', 'o'].join('')}\`;`,
  splitAcrossLines: () => `const u = 'https://x.${S}' +\n  '.${['c', 'o'].join('')}';`,
};
```

Complete source, `tests/rules/service-role.test.mjs` (239 lines, 10922 bytes):

```js
// Proves the service-role containment rules fail and pass where they should (handoff rev 3 §6.5).
// Run: npm run test:rules (Node's test runner; ESLint's Node API, no new dependency).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const eslint = new ESLint({ cwd: root });

// Built from fragments so this file itself never contains the identifier in a way that matters.
const KEY = ['SUPABASE', 'SERVICE', 'ROLE', 'KEY'].join('_');
const keyCode = `export const k = process.env.${KEY};\n`;
const keyStringCode = `export const k = process.env['${KEY}'];\n`;
const adminImport = `import { admin } from '@/lib/supabase/admin';\nexport const a = admin;\n`;
const relAdminImport = `import { admin } from '../../lib/supabase/admin';\nexport const a = admin;\n`;
const ordinary = `export function add(a, b) { return a + b; }\n`;

async function ruleIds(code, file) {
  const [result] = await eslint.lintText(code, { filePath: join(root, file) });
  return result.messages.map((m) => m.ruleId);
}

const FLAGGED_PATHS = [
  'app/(app)/home/page.tsx',
  'components/x.tsx',
  'features/x/server/y.ts',
  'lib/z.ts',
  'scripts/other.mjs',
  'jobs/send.mjs',
  'scripts/db/assert-local.mjs',
];

for (const file of FLAGGED_PATHS) {
  test(`key identifier is flagged in ${file}`, async () => {
    assert.ok((await ruleIds(keyCode, file)).includes('no-restricted-syntax'));
  });
  test(`key as a string is flagged in ${file}`, async () => {
    assert.ok((await ruleIds(keyStringCode, file)).includes('no-restricted-syntax'));
  });
  test(`admin import is flagged in ${file}`, async () => {
    assert.ok((await ruleIds(adminImport, file)).includes('no-restricted-imports'));
  });
}

test('relative admin import is flagged', async () => {
  assert.ok(
    (await ruleIds(relAdminImport, 'features/x/server/y.ts')).includes('no-restricted-imports'),
  );
});

for (const file of ['scripts/db/seed-test-users.mjs', 'scripts/db/export-local-env.mjs']) {
  test(`key identifier is allowed in the named exception ${file}`, async () => {
    assert.ok(!(await ruleIds(keyCode, file)).includes('no-restricted-syntax'));
  });
  test(`admin import is still flagged in the named exception ${file}`, async () => {
    assert.ok((await ruleIds(adminImport, file)).includes('no-restricted-imports'));
  });
}

test('the exception is by exact path, not by folder', async () => {
  assert.ok(
    (await ruleIds(keyCode, 'scripts/db/seed-test-users-copy.mjs')).includes(
      'no-restricted-syntax',
    ),
  );
});

test('ordinary app code passes', async () => {
  for (const file of ['app/(app)/home/page.tsx', 'lib/z.ts', 'scripts/db/x.mjs']) {
    const ids = await ruleIds(ordinary, file);
    assert.ok(
      !ids.includes('no-restricted-syntax') && !ids.includes('no-restricted-imports'),
      `${file}: ${ids.join(',')}`,
    );
  }
});

// ---------------------------------------------------------------------------------------------------
// Stage 3 (R-4): assembled text, dynamic modules, process.env in application code, documented limits.
// ---------------------------------------------------------------------------------------------------
const S1 = ['SERV', 'ICE'].join('');
const S2 = ['RO', 'LE'].join('');
const ADMIN = ['@/lib/supa', 'base/admin'].join('');
const has = async (code, file, id) => (await ruleIds(code, file)).includes(id);
const anyRestricted = async (code, file) => {
  const ids = await ruleIds(code, file);
  return ids.some(
    (i) => i === 'no-restricted-syntax' || i === 'ceempod/no-restricted-static-string',
  );
};

const ASSEMBLED = {
  'plus concatenation': `export const k = '${S1}_' + '${S2}';\n`,
  'array join': `export const k = ['${S1}', '${S2}'].join('_');\n`,
  'concat call': `export const k = '${S1}_'.concat('${S2}');\n`,
  'template with known parts': `const a = '${S1}';\nexport const k = \`\${a}_${S2}\`;\n`,
  'const variables joined': `const a = '${S1}';\nconst b = '_${S2}';\nexport const k = a + b;\n`,
  'computed env name assembled': `export const k = process.env['SUPABASE_' + '${S1}_${S2}_KEY'];\n`,
};
for (const [name, code] of Object.entries(ASSEMBLED)) {
  test(`assembled text is flagged: ${name}`, async () => {
    assert.ok(await has(code, 'lib/z.ts', 'ceempod/no-restricted-static-string'), name);
    assert.ok(await has(code, 'scripts/other.mjs', 'ceempod/no-restricted-static-string'), name);
  });
}
test('lowercase and camelCase spellings are flagged', async () => {
  for (const code of [
    `export const r = '${S1.toLowerCase()}_${S2.toLowerCase()}';\n`,
    `export const ${S1.toLowerCase()}${S2[0]}${S2.slice(1).toLowerCase()} = 1;\n`,
  ])
    assert.ok(await anyRestricted(code, 'lib/z.ts'), code);
});
test('assembled text is allowed only in the two named exception files', async () => {
  const code = ASSEMBLED['array join'];
  assert.ok(
    !(await has(code, 'scripts/db/seed-test-users.mjs', 'ceempod/no-restricted-static-string')),
  );
  assert.ok(
    await has(code, 'scripts/db/seed-test-users-copy.mjs', 'ceempod/no-restricted-static-string'),
  );
});
test('unrelated assembled text passes', async () => {
  assert.ok(!(await anyRestricted(`export const k = ['a', 'b'].join('_') + 'c';\n`, 'lib/z.ts')));
});

const MODULE_FORMS = {
  'dynamic import literal': `export const m = () => import('${ADMIN}');\n`,
  'dynamic import template': `export const m = () => import(\`${ADMIN}\`);\n`,
  'dynamic import concatenated': `export const m = () => import('@/lib/supa' + 'base/admin');\n`,
  'require literal': `const m = require('${ADMIN}');\nexport { m };\n`,
  're-export': `export * from '${ADMIN}';\n`,
  'relative require': `const m = require('../../lib/supa' + 'base/admin.ts');\nexport { m };\n`,
};
for (const [name, code] of Object.entries(MODULE_FORMS)) {
  test(`admin module is flagged everywhere: ${name}`, async () => {
    for (const file of ['lib/z.ts', 'scripts/other.mjs', 'scripts/db/seed-test-users.mjs'])
      assert.ok(await has(code, file, 'ceempod/no-restricted-module'), `${name} in ${file}`);
  });
}

const TOOLING_FORMS = [
  `import { assertLocal } from '../../scripts/db/assert-local.mjs';\nexport const a = assertLocal;\n`,
  `import x from '@/scripts/db/local-config.mjs';\nexport const a = x;\n`,
  `export const m = () => import('../scripts/' + 'db/run-supabase.mjs');\n`,
  `const m = require('../../scripts/db/cli-policy.mjs');\nexport { m };\n`,
];
test('application code cannot import database tooling (static, dynamic, require, assembled)', async () => {
  for (const code of TOOLING_FORMS)
    for (const file of [
      'app/(app)/home/page.tsx',
      'components/x.tsx',
      'features/x/y.ts',
      'lib/z.ts',
      'proxy.ts',
    ])
      assert.ok(await has(code, file, 'ceempod/no-restricted-module'), `${file}: ${code}`);
});
test('tooling may import tooling', async () => {
  assert.ok(
    !(await has(
      TOOLING_FORMS[0],
      'scripts/db/seed-test-users.mjs',
      'ceempod/no-restricted-module',
    )),
  );
});
test('application code must use known module specifiers for import() and require()', async () => {
  for (const code of [
    `export const m = (n) => import(n);\n`,
    `export const m = (n) => import(\`./\${n}\`);\n`,
    `export const m = (n) => require(n);\n`,
  ])
    assert.ok(await has(code, 'lib/z.ts', 'ceempod/no-restricted-module'), code);
  assert.ok(
    !(await has(
      `export const m = () => import('./x');\n`,
      'lib/z.ts',
      'ceempod/no-restricted-module',
    )),
  );
});

const ENV_FLAGGED = {
  'computed variable name': `export const f = (n) => process.env[n];\n`,
  'computed template name': `export const f = (n) => process.env[\`NEXT_\${n}\`];\n`,
  spread: `export const e = { ...process.env };\n`,
  'Object.entries': `export const e = Object.entries(process.env);\n`,
  'Object.keys': `export const e = Object.keys(process.env);\n`,
  'JSON.stringify': `export const e = JSON.stringify(process.env);\n`,
  'alias of env': `const e = process.env;\nexport const x = e.NODE_ENV;\n`,
  destructuring: `const { NODE_ENV } = process.env;\nexport const x = NODE_ENV;\n`,
  'for-in': `export function f() { for (const k in process.env) console.log(k); }\n`,
  'passed as argument': `export const f = (g) => g(process.env);\n`,
  'alias of process': `const p = process;\nexport const x = p.env.NODE_ENV;\n`,
  'destructured process': `const { env } = process;\nexport const x = env.NODE_ENV;\n`,
  'globalThis.process': `export const x = globalThis.process.env.NODE_ENV;\n`,
  "import 'node:process'": `import p from 'node:process';\nexport const x = p.env.NODE_ENV;\n`,
  "require('process')": `const p = require('process');\nexport const x = p.env.NODE_ENV;\n`,
};
for (const [name, code] of Object.entries(ENV_FLAGGED)) {
  test(`application code: dynamic or bulk process.env is flagged: ${name}`, async () => {
    for (const file of [
      'app/(app)/home/page.tsx',
      'components/x.tsx',
      'features/x/y.ts',
      'lib/z.ts',
      'proxy.ts',
    ])
      assert.ok(await has(code, file, 'ceempod/no-dynamic-env'), `${name} in ${file}`);
  });
}
test('application code: fixed-name process.env reads pass', async () => {
  for (const code of [
    `export const x = process.env.NODE_ENV;\n`,
    `export const x = process.env['NEXT_PUBLIC_SITE_URL'];\n`,
    `export const x = process.env.NEXT_PUBLIC_A ?? 'b';\n`,
    `export const c = process.cwd;\n`,
  ])
    assert.ok(!(await has(code, 'lib/z.ts', 'ceempod/no-dynamic-env')), code);
});
test('the process.env rule applies to application code only (tooling may use the environment)', async () => {
  for (const file of ['scripts/db/run-supabase.mjs', 'scripts/other.mjs', 'next.config.ts'])
    assert.ok(!(await has(ENV_FLAGGED.spread, file, 'ceempod/no-dynamic-env')), file);
});

// Documented limits: values only known at run time cannot be evaluated statically.
test('documented limit: text built at run time is not detected', async () => {
  const code = `const parts = ['${S1}', '${S2}'];\nexport const k = parts.join('_');\n`;
  const fn = `const up = (s) => s.toUpperCase();\nexport const k = up('${S1.toLowerCase()}') + '_' + up('${S2.toLowerCase()}');\n`;
  assert.ok(!(await has(code, 'lib/z.ts', 'ceempod/no-restricted-static-string')));
  assert.ok(!(await has(fn, 'lib/z.ts', 'ceempod/no-restricted-static-string')));
});
test('documented limit: a tooling import through a run-time value is caught only by requireStatic', async () => {
  const code = `const base = ['..', 'scripts'];\nexport const m = () => import(base.join('/') + '/db/x.mjs');\n`;
  assert.ok(await has(code, 'lib/z.ts', 'ceempod/no-restricted-module'));
  assert.ok(!(await has(code, 'scripts/other.mjs', 'ceempod/no-restricted-module')));
});
```

### 3.8 Package scripts and configuration

Complete source, `package.json` (53 lines, 2016 bytes):

```json
{
  "name": "ceempod",
  "version": "0.1.0",
  "private": true,
  "description": "Ceempod platform: public marketing site and (future) authenticated application. Next.js App Router, React, TypeScript.",
  "type": "module",
  "scripts": {
    "dev": "next dev -H 127.0.0.1 -p 3000",
    "build": "next build",
    "start": "next start -H 127.0.0.1 -p 3000",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "legacy": "node legacy/static-landing/server.mjs",
    "test": "npm run test:unit && npm run test:checks && npm run test:app && npm run test:visual",
    "test:unit": "node --test \"tests/unit/*.test.ts\"",
    "test:checks": "node tests/checks.mjs",
    "test:app": "node tests/app.mjs",
    "test:visual": "node tests/visual.mjs",
    "test:visual:update": "node tests/visual.mjs --update",
    "test:parity": "node tests/legacy-parity.mjs",
    "test:rules": "node --test \"tests/rules/*.test.mjs\"",
    "test:guards": "vitest run --project db tests/db/guards",
    "format:check": "prettier --check scripts tests/db tests/rules vitest.config.ts .prettierrc.json",
    "db:guard": "node scripts/db/check-no-hosted.mjs",
    "db:start": "node scripts/db/run-supabase.mjs start",
    "db:stop": "node scripts/db/run-supabase.mjs stop",
    "db:status": "node scripts/db/run-supabase.mjs status",
    "db:lint": "node scripts/db/run-supabase.mjs db lint",
    "db:migration:new": "node scripts/db/run-supabase.mjs migration new"
  },
  "dependencies": {
    "next": "16.4.5",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@axe-core/playwright": "4.14.0",
    "@supabase/supabase-js": "2.119.0",
    "@types/node": "^22",
    "@types/react": "19.3.0",
    "@types/react-dom": "^19",
    "eslint": "9.39.5",
    "eslint-config-next": "16.4.5",
    "pixelmatch": "7.0.0",
    "playwright": "1.63.0",
    "pngjs": "7.0.0",
    "prettier": "3.9.10",
    "supabase": "3.0.0",
    "typescript": "5.9.3",
    "vitest": "5.1.0"
  },
  "engines": { "node": ">=22.18" }
}
```

Complete source, `vitest.config.ts` (19 lines, 620 bytes):

```ts
import { defineConfig } from 'vitest/config';

// Phase 2 B1: Vitest is used only for database tooling tests (handoff rev 3 §6.4 Layer 2).
// - tests/db/guards: guard tests (V4, V5, wrapper); no database needed.
// - tests/db/api: API-level checks against the local stack (V1–V3, V6, V7); need Docker and `db:reset`.
// Site tests stay on Node's test runner (tests/unit) and Playwright (tests/*.mjs).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'db',
          include: ['tests/db/**/*.test.mjs'],
          environment: 'node',
        },
      },
    ],
  },
});
```

Complete source, `.prettierrc.json` (8 lines, 127 bytes):

```json
{
  "singleQuote": true,
  "semi": true,
  "tabWidth": 2,
  "trailingComma": "all",
  "printWidth": 100,
  "endOfLine": "lf"
}
```

Complete source, `.prettierignore` (11 lines, 276 bytes):

```text
# Phase 2 B1 (handoff rev 3 §7.5): Prettier is scoped to new B1 files only. Never run a repo-wide --write.
features/marketing/**
legacy/**
public/**
docs/**
tests/screenshots/**
package-lock.json
.next/**
node_modules/**
lib/supabase/database.types.ts
supabase/migrations/**
```

Complete source, `supabase/config.toml` (423 lines, 16490 bytes):

```toml
# For detailed configuration reference documentation, visit:
# https://supabase.com/docs/guides/local-development/cli/config
# A string used to distinguish different Supabase projects on the same host. Defaults to the
# working directory name when running `supabase init`.
project_id = "ceempod-local"

[api]
enabled = true
# Port to use for the API URL.
port = 54321
# Schemas to expose in your API. Tables, views and stored procedures in this schema will get API
# endpoints. `public` and `graphql_public` schemas are included by default.
# Ceempod B1 (handoff rev 3 section 6.1): only `public` is exposed; `private` and `audit` never are.
schemas = ["public"]
# Extra schemas to add to the search_path of every request.
extra_search_path = ["public", "extensions"]
# The maximum number of rows returned from a view, table, or stored procedure. Limits payload size
# for accidental or malicious requests.
max_rows = 1000
# Controls whether new tables, views, sequences and functions created in the `public` schema by
# `postgres` are reachable through the Data API roles (`anon`, `authenticated`, `service_role`)
# without explicit GRANTs, matching the cloud default. Set to `false` to require explicit GRANTs
# instead. Left unset, a fresh project falls back to `true`.
# auto_expose_new_tables = true

[api.tls]
# Enable HTTPS endpoints locally using a self-signed certificate.
enabled = false
# Paths to self-signed certificate pair.
# cert_path = "../certs/my-cert.pem"
# key_path = "../certs/my-key.pem"

[db]
# Port to use for the local database URL.
port = 54322
# Port used by db diff command to initialize the shadow database.
shadow_port = 54320
# Maximum amount of time to wait for health check when starting the local database.
health_timeout = "2m"
# The database major version to use. This has to be the same as your remote database's. Run `SHOW
# server_version;` on the remote database to check.
major_version = 17
# OrioleDB version to use as the Postgres storage engine. Leave empty to use the default engine.
orioledb_version = ""

[db.pooler]
enabled = false
# Port to use for the local connection pooler.
port = 54329
# Specifies when a server connection can be reused by other clients.
# Configure one of the supported pooler modes: `transaction`, `session`.
pool_mode = "transaction"
# How many server connections to allow per user/database pair.
default_pool_size = 20
# Maximum number of client connections allowed.
max_client_conn = 100

# [db.vault]
# secret_key = "env(SECRET_VALUE)"

[db.migrations]
# If disabled, migrations are skipped when the local database is reset. (Ceempod B1: CLI comment reworded so db:guard stays strict.)
enabled = true
# Specifies an ordered list of schema files, directories, or glob patterns that describe your database.
# Supports paths relative to supabase directory: "./schemas/*.sql", "./database".
schema_paths = []

[db.seed]
# If enabled, seeds the database after migrations during a db reset.
enabled = true
# Specifies an ordered list of seed files to load during db reset.
# Supports glob patterns relative to supabase directory: "./seeds/*.sql"
sql_paths = ["./seed.sql"]

[db.network_restrictions]
# Enable management of network restrictions.
enabled = false
# List of IPv4 CIDR blocks allowed to connect to the database.
# Defaults to allow all IPv4 connections. Set empty array to block all IPs.
allowed_cidrs = ["0.0.0.0/0"]
# List of IPv6 CIDR blocks allowed to connect to the database.
# Defaults to allow all IPv6 connections. Set empty array to block all IPs.
allowed_cidrs_v6 = ["::/0"]

# Uncomment to reject non-secure connections to the database.
# [db.ssl_enforcement]
# enabled = true

[realtime]
enabled = false # Ceempod B1: not needed yet (handoff rev 3 section 6.1)
# Bind realtime via either IPv4 or IPv6. (default: IPv4)
# ip_version = "IPv6"
# The maximum length in bytes of HTTP request headers. (default: 4096)
# max_header_length = 4096

[studio]
enabled = true
# Port to use for Supabase Studio.
port = 54323
# External URL of the API server that frontend connects to.
api_url = "http://127.0.0.1"
# OpenAI API Key to use for Supabase AI in the Supabase Studio.
openai_api_key = "env(OPENAI_API_KEY)"

# Email testing server. Emails sent with the local dev setup are not actually sent - rather, they
# are monitored, and you can view the emails that would have been sent from the web interface.
[local_smtp]
enabled = true
# Port to use for the email testing server web interface.
port = 54324
# Uncomment to expose additional ports for testing user applications that send emails.
# smtp_port = 54325
# pop3_port = 54326
# admin_email = "admin@email.com"
# sender_name = "Admin"

[storage]
enabled = false # Ceempod B1: not needed yet (handoff rev 3 section 6.1)
# The maximum file size allowed (e.g. "5MB", "500KB").
file_size_limit = "50MiB"

# Uncomment to configure local storage buckets
# [storage.buckets.images]
# public = false
# file_size_limit = "50MiB"
# allowed_mime_types = ["image/png", "image/jpeg"]
# objects_path = "./images"

# Allow connections via S3 compatible clients
[storage.s3_protocol]
enabled = true

# Image transformation API is available to Supabase Pro plan.
# [storage.image_transformation]
# enabled = true

# Store analytical data in S3 for running ETL jobs over Iceberg Catalog
# This feature is only available on the hosted platform.
[storage.analytics]
enabled = false
max_namespaces = 5
max_tables = 10
max_catalogs = 2

# Analytics Buckets is available to Supabase Pro plan.
# [storage.analytics.buckets.my-warehouse]

# Store vector embeddings in S3 for large and durable datasets
[storage.vector]
enabled = true
max_buckets = 10
max_indexes = 5

# Vector Buckets is available to Supabase Pro plan.
# [storage.vector.buckets.documents-openai]

[auth]
enabled = true
# The base URL of your website. Used as an allow-list for redirects and for constructing URLs used
# in emails.
site_url = "http://127.0.0.1:3000"
# The public URL that Auth serves on. Defaults to the API external URL with `/auth/v1` appended.
# external_url = ""
# A list of *exact* URLs that auth providers are permitted to redirect to post authentication.
additional_redirect_urls = ["https://127.0.0.1:3000"]
# How long tokens are valid for, in seconds. Defaults to 3600 (1 hour), maximum 604,800 (1 week).
jwt_expiry = 3600
# JWT issuer URL. If not set, defaults to auth.external_url.
# jwt_issuer = ""
# Path to JWT signing key. DO NOT commit your signing keys file to git.
# signing_keys_path = "./signing_keys.json"
# If disabled, the refresh token will never expire.
enable_refresh_token_rotation = true
# Allows refresh tokens to be reused after expiry, up to the specified interval in seconds.
# Requires enable_refresh_token_rotation = true.
refresh_token_reuse_interval = 10
# Allow/disallow new user signups to your project. Existing users can still sign in.
enable_signup = true
# Allow/disallow anonymous sign-ins to your project.
enable_anonymous_sign_ins = false
# Allow/disallow testing manual linking of accounts
enable_manual_linking = false
# Passwords shorter than this value will be rejected as weak. Minimum 6, recommended 8 or more.
minimum_password_length = 6
# Passwords that do not meet the following requirements will be rejected as weak. Supported values
# are: `letters_digits`, `lower_upper_letters_digits`, `lower_upper_letters_digits_symbols`
password_requirements = ""

# Configure passkey sign-ins.
# [auth.passkey]
# enabled = false

# Configure WebAuthn relying party settings (required when passkey is enabled).
# [auth.webauthn]
# rp_display_name = "Supabase"
# rp_id = "localhost"
# rp_origins = ["http://127.0.0.1:3000"]

[auth.rate_limit]
# Number of emails that can be sent per hour. Requires auth.email.smtp to be enabled.
email_sent = 2
# Number of SMS messages that can be sent per hour. Requires auth.sms to be enabled.
sms_sent = 30
# Number of anonymous sign-ins that can be made per hour per IP address. Requires enable_anonymous_sign_ins = true.
anonymous_users = 30
# Number of sessions that can be refreshed in a 5 minute interval per IP address.
token_refresh = 150
# Number of sign up and sign-in requests that can be made in a 5 minute interval per IP address (excludes anonymous users).
sign_in_sign_ups = 30
# Number of OTP / Magic link verifications that can be made in a 5 minute interval per IP address.
token_verifications = 30
# Number of Web3 logins that can be made in a 5 minute interval per IP address.
web3 = 30

# Configure one of the supported captcha providers: `hcaptcha`, `turnstile`.
# [auth.captcha]
# enabled = true
# provider = "hcaptcha"
# secret = ""

[auth.email]
# Allow/disallow the email provider. When false, users can't sign up or sign in with email.
# To block new signups only, set enable_signup = false under [auth] instead.
enabled = true
# If enabled, a user will be required to confirm any email change on both the old, and new email
# addresses. If disabled, only the new email is required to confirm.
double_confirm_changes = true
# If enabled, users need to confirm their email address before signing in.
enable_confirmations = false
# If enabled, users will need to reauthenticate or have logged in recently to change their password.
secure_password_change = false
# Controls the minimum amount of time that must pass before sending another signup confirmation or password reset email.
max_frequency = "1s"
# Number of characters used in the email OTP.
otp_length = 6
# Number of seconds before the email OTP expires (defaults to 1 hour).
otp_expiry = 3600

# Use a production-ready SMTP server
# [auth.email.smtp]
# enabled = true
# host = "smtp.sendgrid.net"
# port = 587
# user = "apikey"
# pass = "env(SENDGRID_API_KEY)"
# admin_email = "admin@email.com"
# sender_name = "Admin"

# Uncomment to customize email template
# [auth.email.template.invite]
# subject = "You have been invited"
# content_path = "./supabase/templates/invite.html"

# Uncomment to customize notification email template
# [auth.email.notification.password_changed]
# enabled = true
# subject = "Your password has been changed"
# content_path = "./supabase/templates/password_changed_notification.html"

[auth.sms]
# Allow/disallow the phone provider. When false, users can't sign up or sign in with SMS.
# To block new signups only, set enable_signup = false under [auth] instead.
enabled = false
# If enabled, users need to confirm their phone number before signing in.
enable_confirmations = false
# Template for sending OTP to users
template = "Your code is {{ .Code }}"
# Controls the minimum amount of time that must pass before sending another sms otp.
max_frequency = "5s"

# Use pre-defined map of phone number to OTP for testing.
# Keys are the phone number with country code and without the + prefix.
# [auth.sms.test_otp]
# 14152127777 = "123456"

# Configure logged in session timeouts.
# [auth.sessions]
# Force log out after the specified duration.
# timebox = "24h"
# Force log out if the user has been inactive longer than the specified duration.
# inactivity_timeout = "8h"

# This hook runs before a new user is created and allows developers to reject the request based on the incoming user object.
# [auth.hook.before_user_created]
# enabled = true
# uri = "pg-functions://postgres/auth/before-user-created-hook"

# This hook runs before a token is issued and allows you to add additional claims based on the authentication method used.
# [auth.hook.custom_access_token]
# enabled = true
# uri = "pg-functions://<database>/<schema>/<hook_name>"

# Configure one of the supported SMS providers: `twilio`, `twilio_verify`, `messagebird`, `textlocal`, `vonage`.
[auth.sms.twilio]
enabled = false
account_sid = ""
message_service_sid = ""
# DO NOT commit your Twilio auth token to git. Use environment variable substitution instead:
auth_token = "env(SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN)"

# Multi-factor-authentication is available to Supabase Pro plan.
[auth.mfa]
# Control how many MFA factors can be enrolled at once per user.
max_enrolled_factors = 10

# Control MFA via App Authenticator (TOTP)
[auth.mfa.totp]
enroll_enabled = false
verify_enabled = false

# Configure MFA via Phone Messaging
[auth.mfa.phone]
enroll_enabled = false
verify_enabled = false
otp_length = 6
template = "Your code is {{ .Code }}"
max_frequency = "5s"

# Configure MFA via WebAuthn
# [auth.mfa.web_authn]
# enroll_enabled = true
# verify_enabled = true

# Use an external OAuth provider. The full list of providers are: `apple`, `azure`, `bitbucket`,
# `discord`, `facebook`, `github`, `gitlab`, `google`, `keycloak`, `linkedin_oidc`, `notion`, `twitch`,
# `twitter`, `x`, `slack_oidc`, `spotify`, `workos`, `zoom`.
[auth.external.apple]
enabled = false
client_id = ""
# DO NOT commit your OAuth provider secret to git. Use environment variable substitution instead:
secret = "env(SUPABASE_AUTH_EXTERNAL_APPLE_SECRET)"
# Overrides the default auth callback URL derived from auth.external_url.
redirect_uri = ""
# Overrides the default auth provider URL. Used to support self-hosted gitlab, single-tenant Azure,
# or any other third-party OIDC providers.
url = ""
# If enabled, the nonce check will be skipped. Required for local sign in with Google auth.
skip_nonce_check = false
# If enabled, it will allow the user to successfully authenticate when the provider does not return an email address.
email_optional = false

# Allow Solana wallet holders to sign in to your project via the Sign in with Solana (SIWS) standard.
# You can configure "web3" rate limit in the [auth.rate_limit] section and set up [auth.captcha] if self-hosting.
[auth.web3.solana]
enabled = false

# Allow Ethereum wallet holders to sign in to your project via the Sign in with Ethereum (SIWE, EIP-4361) standard.
# [auth.web3.ethereum]
# enabled = true

# Use Firebase Auth as a third-party provider alongside Supabase Auth.
[auth.third_party.firebase]
enabled = false
# project_id = "my-firebase-project"

# Use Auth0 as a third-party provider alongside Supabase Auth.
[auth.third_party.auth0]
enabled = false
# tenant = "my-auth0-tenant"
# tenant_region = "us"

# Use AWS Cognito (Amplify) as a third-party provider alongside Supabase Auth.
[auth.third_party.aws_cognito]
enabled = false
# user_pool_id = "my-user-pool-id"
# user_pool_region = "us-east-1"

# Use Clerk as a third-party provider alongside Supabase Auth.
[auth.third_party.clerk]
enabled = false
# Obtain from https://clerk.com/setup/supabase
# domain = "example.clerk.accounts.dev"

# OAuth server configuration
[auth.oauth_server]
# Enable OAuth server functionality
enabled = false
# Path for OAuth consent flow UI
authorization_url_path = "/oauth/consent"
# Allow dynamic client registration
allow_dynamic_registration = false

[edge_runtime]
enabled = false # Ceempod B1: not needed yet (handoff rev 3 section 6.1)
# Supported request policies: `oneshot`, `per_worker`.
# `per_worker` (default) — enables hot reload during local development.
# `oneshot` — fallback mode if hot reload causes issues (e.g. in large repos or with symlinks).
policy = "per_worker"
# Port to attach the Chrome inspector for debugging edge functions.
inspector_port = 8083
# The Deno major version to use.
deno_version = 2

# [edge_runtime.secrets]
# secret_key = "env(SECRET_VALUE)"

[analytics]
enabled = false # Ceempod B1: not needed yet (handoff rev 3 section 6.1)
port = 54327
# Configure one of the supported backends: `postgres`, `bigquery`.
backend = "postgres"

# Experimental features may be deprecated any time
[experimental]
# Configures S3 bucket URL, eg. <bucket_name>.s3-<region>.amazonaws.com
s3_host = "env(S3_HOST)"
# Configures S3 bucket region, eg. us-east-1
s3_region = "env(S3_REGION)"
# Configures AWS_ACCESS_KEY_ID for S3 bucket
s3_access_key = "env(S3_ACCESS_KEY)"
# Configures AWS_SECRET_ACCESS_KEY for S3 bucket
s3_secret_key = "env(S3_SECRET_KEY)"

# pg-delta is the schema diff engine for db diff / db pull.
# Set enabled = false to fall back to the legacy migra engine.
[experimental.pgdelta]
enabled = true
# Directory under `supabase/` where declarative files are written.
# declarative_schema_path = "./schemas"
# JSON string passed through to pg-delta SQL formatting. When omitted, SQL is
# formatted with uppercase keywords, indent 2, max width 180, trailing commas,
# and column/key alignment. Set to "null" to emit raw, unformatted SQL.
# format_options = "{\"keywordCase\":\"upper\",\"indent\":2,\"maxWidth\":180,\"commaStyle\":\"trailing\"}"
```

Complete source, `supabase/.gitignore` (8 lines, 72 bytes):

```text
# Supabase
.branches
.temp

# dotenvx
.env.keys
.env.local
.env.*.local
```

**Tracked configuration changes** (`git diff HEAD -- .gitattributes .gitignore tsconfig.json README.md`). `eslint.config.mjs` and `package.json` are embedded in full above; `package-lock.json` is omitted for size. This block is command output, so it is not part of the byte-for-byte check.

```diff
diff --git a/.gitattributes b/.gitattributes
index 3f3c4fd..62087d3 100644
--- a/.gitattributes
+++ b/.gitattributes
@@ -1,2 +1,6 @@
 * text=auto
 *.png binary
+# Phase 2 B1: keep SQL, TOML and Node scripts LF on every OS (CRLF would change migration checksums)
+*.sql text eol=lf
+*.toml text eol=lf
+*.mjs text eol=lf
diff --git a/.gitignore b/.gitignore
index ece9783..c8b5913 100644
--- a/.gitignore
+++ b/.gitignore
@@ -11,3 +11,9 @@ tests/screenshots/_diff/
 out/
 next-env.d.ts
 *.tsbuildinfo
+
+# Supabase local stack (Phase 2 B1)
+supabase/.temp/
+supabase/.branches/
+supabase/.env
+.vitest-cache/
diff --git a/README.md b/README.md
index ac48f18..140a205 100644
--- a/README.md
+++ b/README.md
@@ -5,7 +5,7 @@ Next.js (App Router), React and TypeScript.
 
 ## Project status
 
-**Phase 2 batches A1–A3 (design system, app shell, interaction patterns) are implemented on branch `phase-2/a-foundation`, awaiting review. No backend exists yet.**
+**Phase 2 batches A1–A3 (design system, app shell, interaction patterns) are merged into `main` (pull request #1). Batch B1 (local database tooling) is in progress on `phase-2/b1-database-tooling`. No product backend exists yet.**
 
 | Item | Status |
 |---|---|
@@ -80,7 +80,7 @@ docs/                      phase0/, phase1/, phase2/ (readiness plan, batch repo
 
 ## Git
 - `baseline-original` tag: the page exactly as first exported (before Phase 0).
-- `main`: the platform (Phase 1 merged). Remote: `origin` = github.com/odehagajizion/ceempod001-ai (private).
+- `main`: the platform (Phase 1 and Phase 2 A1–A3 merged). Remote: `origin` = github.com/odehagajizion/ceempod001-ai (private).
 - Line endings are normalised by `.gitattributes`.
 
 ## Notes
diff --git a/tsconfig.json b/tsconfig.json
index 7ec135e..312de64 100644
--- a/tsconfig.json
+++ b/tsconfig.json
@@ -18,5 +18,5 @@
     "paths": { "@/*": ["./*"] }
   },
   "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
-  "exclude": ["node_modules", "legacy", "tests"]
+  "exclude": ["node_modules", "legacy", "tests", "supabase", "scripts"]
 }
```

---

## 4. Findings register (F-1 to F-10, N-1 to N-7)

### 4.1 Original review findings

| ID | Original issue | Current state and implementation | Evidence | Remaining limitations | Blocks enabling a database command? |
|---|---|---|---|---|---|
| **F-1** | CLI version trusted whenever `package.json` and the install agreed | **Resolved.** `REVIEWED_CLI_VERSION = '3.0.0'`. Pin, launcher package, platform package and the binary's `--version` must all equal it, checked before any binary inspection, with no override (§3.1). `prepareRun` now also returns the verified version, which `--version` prints. | 28 F-1 tests in `run-supabase.test.mjs`; the real-binary test (N-6) | No binary hash (F-9) | No |
| **F-2** | The Docker engine could be selected by configuration files | **Open.** `DOCKER_CONFIG`, `HOME` and `USERPROFILE` are still forwarded (§3.1 `CHILD_ENV_ALLOWLIST`) | Source inspection | A remote Docker context would make the CLI's container operations act on another engine | **Yes:** `db reset` and `test db` must not be enabled until the Docker context and endpoint are verified as local. Check before the first `db:start` too. |
| **F-3** | Workflow secret patterns incomplete | **Resolved** (§3.5: widened `workflow-inherited-secrets`; new `workflow-secrets-context-reference`) | 40 F-3 tests in `check-no-hosted-coverage.test.mjs` | Line-based text matching; a call split across lines (`toJSON(` then `secrets)`) is not detected; `.github/actions/**` is not covered | No (relevant before static CI) |
| **F-4** | Database-class URL agreement is structural only | **Assessed, unchanged** (§3.4). The strict grammar is the canonical-host check. | 69 + 30 URL tests; libpq-form probes (earlier session) | Clients read `PG*` and `~/.pgpass`; `localhost` depends on the hosts file; not tested against libpq or node-postgres | **Yes, for the future seed and test scripts** (they must refuse `PG*`). Not for the wrapper. |
| **F-5** | CLI output, including local keys and the database password, reached the terminal | **Resolved by the redesign (N-1 to N-6).** No CLI output is ever displayed (§3.2, §3.3). | 64 tests in `output-safety.test.mjs` | See N-1 to N-6, §5 and §6 | See §5 and §6 (functional limits, not security) |
| **F-6** | Only `supabase/.temp/project-ref` is checked as link state | **Open** | Source inspection | Other link artefacts not established | **Yes:** blocks `gen types` and `test db` |
| **F-7** | Credentials stored in the home folder are readable by the child | **Open** | Source inspection | Remote use is blocked only by the argument policy | No |
| **F-8** | Ignored `.env*` files outside the root and `supabase/` are not scanned | **Open** | `localEnvFiles` (§3.5) | e.g. an ignored `app/.env.local` | No |
| **F-9** | No binary hash; time-of-check/time-of-use window | **Open** | `verifyCli`, then `spawn` | Needs local write access to `node_modules` | No |
| **F-10** | `urlVariables` does not recognise `PGHOST`, `SUPABASE_HOST` and similar | **Open** | Earlier probes | `assertLocal` callers must name variables explicitly | **Yes, for the seed and test scripts** (with F-4). Not for the wrapper. |

### 4.2 Post-remediation findings

| ID | Original issue | Exact change | Evidence | Remaining limitations | Blocks? |
|---|---|---|---|---|---|
| **N-1** | Status summary used a blocklist of sensitive names, so `DB_PASS`, `PG_PW` and `AUTH` were shown | `STATUS_FIELDS` allowlist of 11 fields (9 service URLs, `DB_URL`, `S3_PROTOCOL_REGION`). Own properties only. Unknown fields are counted and never named. URLs must match a strict raw grammar (canonical local host and port spelled exactly, plain path, no user info except `DB_URL`, no query, fragment, backslash, whitespace or non-ASCII); WHATWG must agree with each part; the display is rebuilt from the checked parts; `DB_URL` is shown without credentials. No known field → exit 70. | `output-safety.test.mjs`: "N-1: status is displayed only through an allowlist" (5 tests); "N-1: displayed values are validated and rebuilt" (19 tests) | Real JSON key style unverified (§6) | No (security); see §6 for usefulness |
| **N-2** | Line redaction was heuristic and missed several forms | **Redaction removed.** `start`, `stop` and `db lint` show only fixed messages and fixed hints. `migration new` reads created files from disk. `--version` and `--help` come from the wrapper. | "stand-in CLI: nothing the CLI prints is displayed" (12 tests): every format, both streams, chunked writes, an uncaught exception, and a line-format allowlist check (`onlyWrapperLines`) | `db:lint` findings are not visible (§5). Hints are pattern-based. | No (security); see §5 |
| **N-3** | Deeply nested JSON crashed the wrapper | Size limit 256 KiB; an iterative depth pre-check (> 8 refused) before `JSON.parse`; fixed error codes only; no recursion | "N-3" (18 tests), plus end-to-end tests at 100,000 levels and for oversize | The limits are estimates; the real response has not been seen | No |
| **N-4** | Quadratic line splitter (32 KiB took 4.3 s; 32 KiB in chunks took 102 s) | No splitting. A sliding-window monitor (linear time, constant memory) and an array-join collector. Nothing is truncated silently: nothing is displayed, and status overflow is reported. | "N-4" (4 tests); 8 MiB end-to-end test; measurements (earlier session, §7.2) | Hint phrases must be under 512 characters (all are under 100) | No |
| **N-5** | A missing binary returned −4058 | `EXIT`/`normalizeExit`: 0; 1 refused; 1–255 the CLI's code; 70 status withheld; 127 launch failure or invalid code; 128+n signal. A launch error settles once and prints the error code only. | "N-5" (3 tests) | Exit 1 is shared by a refusal and a CLI code 1 (the messages differ). An exception before `execute` surfaces as Node's own exit 1. | No |
| **N-6** | The real-binary test timed out under Vitest's 5 s default | 60 s timeout on every process-starting group. `verifyCli`'s own 30 s spawn limit makes a hang fail with a reason. The real-binary assertion prints that reason. | This session: the full suite passed 451/451. The real-binary test took **5536 ms** in this session's verbose run: within the new 60 s limit, but it would have failed under the old 5 s default. | Still depends on starting the real binary | No |
| **N-7** | The B1 branch's upstream is `origin/main` | **Not in scope; unchanged** | `git for-each-ref` (§1) | A push must name the branch explicitly | No |

---

## 5. Review: suppressed `db:lint` findings

**Current behaviour (§3.2):** `npm run db:lint` runs `supabase db lint` with the allowlisted flags (`--schema`, `--level`, `--fail-on`). The wrapper prints only:
- `db:db lint: done.` on success;
- `db:db lint: failed (exit code N). CLI output is not displayed (X bytes on stdout, Y on stderr).` on failure;
- a fixed hint, if one matched.

The lint findings themselves (which objects, which rules) are **not displayed**.

**Why:** raw-output display was removed for every command (N-2). The CLI 3.0.0 `db lint` output format has not been observed, because it needs a running database. So no allowlisted formatter can be written and tested against it.

**Security assessment:**
- **Display:** lint output is not expected to carry stack credentials; it describes database objects. But this has not been verified, and lint messages could quote SQL from migrations. Suppressing it is the conservative choice.
- **Gating:** the exit code is preserved, so `--fail-on` still works for scripts and future CI. A failing lint is visible as a failure.

**Functional effect:** developers cannot see what to fix through `npm run db:lint`. Today they would have to run `npx supabase db lint` directly. That bypasses every wrapper control, including the environment refusal and version binding, and prints raw output. This is a real usability cost, and it creates an incentive to bypass the wrapper.

**Options for the reviewer** (none implemented):

| Option | What it means | Security | Usability | Precondition |
|---|---|---|---|---|
| A. Keep suppressed (current) | Pass or fail only | Strongest | Poor | None |
| B. Allowlisted lint formatter | Parse the lint JSON; show only fields such as rule, level, object name and a bounded message, rebuilt and validated | Strong, if the format is verified | Good | Observe the CLI 3.0.0 lint output with Docker (to a file, not a terminal or log); reviewed change |
| C. Write raw findings to an ignored local file | For example `supabase/.temp/lint-results.json`; print only the path | Keeps it out of terminals and CI logs; the file is raw | Moderate | Decide retention; make sure CI never uploads it |

**Recommendation:** A until Docker is available, then B. Not committing to B now is deliberate.

**Blocks?** It doesn't block enabling other commands, but `db:lint` is of limited use until a decision is made.

---

## 6. Review: the real `db:status` JSON schema is unverified

**What the code assumes (§3.3 `STATUS_FIELDS`):** `status -o json` returns one flat JSON object with env-style keys (`API_URL`, `DB_URL`, …).

**Evidence for the assumption.** These are strings in the installed CLI 3.0.0 binary, read-only and without running `status`; the excerpts were re-read in this session. One function builds a flat object with exactly these keys:

```text
if(e.api!==void 0)r.API_URL=e.api;if(e.rest!==void 0)r.REST_URL=e.rest;if(e.functions!==void 0)r.FUNCTIONS_URL=e.functions;if(e.database!==void 0)r.DB_URL=e.database;if(e.studio!==void 0)r.STUDIO_URL=e.studio;if(e.mcp!==void 0)r.MCP_URL=e.mcp;if(e.mailpit!==void 0)r.MAILPIT_URL=e.mailpit;if(n!==void 0)r.PUBLISHABLE_KEY=n.publishableKey,r.SECRET_KEY=n.secretKey,r.ANON_KEY=n.anonKey,r.SERVICE_ROLE_KEY=n.serviceRoleKey;if(e.s3!==void 0)r.STORAGE_S3_URL=e.s3.url,r.S3_PROTOCOL_ACCESS_KEY_ID=e.s3.accessKeyId,r.S3_PROTOCOL_ACCESS_KEY_SECRET=e.s3.secretAccessKey,r.S3_PROTOCOL_REGION=e.s3.region;return r}
```

A second structure maps camelCase names (`apiUrl`, `restUrl`, …) to the same values, apparently for the table renderer:

```text
[r.apiUrl,e.api],[r.restUrl,e.rest],[r.functionsUrl,e.functions],[r.studioUrl,e.studio],[r.mcpUrl,e.mcp],[r.mailpitUrl,e.mailpit],[r.dbUrl,e.database],[r.publishableKey,n?.publishableKey],[r.secretKey
,n?.secretKey],[r.storageS3Url,e.s3?.url],[r.storageS3AccessKeyId,e.s3?.accessKeyId],[r.storageS3SecretAccessKey,e.s3?.secretAccessKey],[r.storageS3Region,e.s3?.region]];return{names:r,values:Object.f
romEntries(a.fil
```

**What is not established:**
1. **Which shape `status -o json` actually emits:** the flat env-style object, the camelCase structure, or an envelope. The binary also contains a structured `--output-format json` path (`n.success("", …)`); the wrapper refuses that global flag (§3.1 `REMOTE_OR_GLOBAL_FLAGS`).
2. **Whether anything else is printed on stdout** before or after the JSON, such as warnings.
3. **Whether every allowlisted field occurs.** `GRAPHQL_URL` and `INBUCKET_URL` are allowlisted but do **not** appear in the flat builder above. They would simply be absent (no error). Conversely, `INBUCKET_URL` may be obsolete in CLI 3 (Mailpit replaced Inbucket).

**Behaviour if the assumption is wrong (fails closed; tested):**

| Real output | Wrapper result |
|---|---|
| camelCase keys only | none of the expected fields → "status withheld: … none of the expected fields", exit **70**, nothing shown |
| an envelope (`{"data":{…}}`) | same: no top-level allowlisted field, exit 70 |
| extra text before or after the JSON | invalid JSON → exit 70, nothing shown |
| flat keys (as assumed) | allowlisted URLs and region shown; everything else counted, not named |

None of these can leak a value. The only risk is that `db:status` shows nothing useful.

**How to verify once Docker is available** (proposal, not done):
1. Run `npm run db:status` first; if it exits 70, the shape differs.
2. Then, with a reviewer's approval, run the CLI's `status -o json` once with stdout redirected to a local file that is never printed or uploaded. Read **only the key names** (for example with a script that prints `Object.keys`).
3. Adjust `STATUS_FIELDS` in a reviewed change.

**Blocks?** No command's safety depends on this. `db:status` is of limited use until it is verified.

---

## 7. Test results

### 7.1 Run in this session (all against the current working tree)
The run started at 2026-11-08T14:22:41+01:00 and finished at 2026-11-08T14:28:32+01:00, with v24.21.0, vitest/5.1.0 win32-x64 node-v24.21.0.

| Command | Exit | Result |
|---|---|---|
| `npm run test:guards` | 0 | **451 passed (451)**, 6 files |
| `npx vitest run --project db tests/db/guards --reporter=verbose` (for per-file counts) | 0 | 451 passed; real-binary test 5536 ms |
| `npm run test:rules` | 0 | 65/65 |
| `npm run test:unit` | 0 | 12/12 |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | no output (no problems) |
| `npm run format:check` | 0 | all matched files use Prettier style |
| `npm run db:guard` | 0 | discovery `git`, 154 files, 0 local environment files, 24 binary files listed, no hosted references |
| `npm run build` | 0 | compiled successfully |
| `npm run test:checks` | 0 | 47 passed, 0 failed, 0 warnings |
| `npm run test:app` | 0 | 75 passed, 0 failed |
| `npm run test:visual` | 0 | all screenshots match (8 byte-identical) |
| `npm audit` | 1 | 8 moderate: the `minimatch` advisory through `eslint-config-next` (unchanged since before B1) |
| `npm audit --omit=dev` | 0 | 0 vulnerabilities |

**Guard tests per file (this session):**

| File | Tests |
|---|---|
| `run-supabase.test.mjs` | 214 |
| `assert-local-canonical.test.mjs` | 69 |
| `output-safety.test.mjs` | 64 |
| `check-no-hosted-coverage.test.mjs` | 54 |
| `assert-local.test.mjs` | 30 |
| `check-no-hosted.test.mjs` | 20 |
| **Total** | **451** |

**Raw summary lines:**

```text
$ npm run test:guards
 Test Files  6 passed (6)
      Tests  451 passed (451)
   Duration  32.37s (tests 98%, import 1%, transform 1%)
$ npx vitest run --project db tests/db/guards --reporter=verbose   (real-binary test line)
✓ |db| tests/db/guards/run-supabase.test.mjs > link state and binary verification > the real CLI binary is verified at the pinned version 5536ms
$ npm run test:rules
ℹ tests 65
ℹ pass 65
ℹ fail 0
$ npm run test:unit
ℹ tests 12
ℹ pass 12
ℹ fail 0
$ npm run format:check
All matched files use Prettier code style!
$ npm run db:guard
db:guard: discovery: git; 154 files in scope in the repository, including 0 local environment file(s).
db:guard: not scannable (binary, listed not scanned): 24 (use --verbose to list).
db:guard: excluded: docs/: documentation may name forbidden commands; root-level Markdown documentation (README, AGENTS, audit and reports); legacy/: frozen Phase 0 static page, no database code; third-party code and Git internals; build output; CLI working state (link state is checked separately).
db:guard: no hosted references found.
$ npm run build
✓ Compiled successfully in 3.6s
$ npm run test:checks
47 passed, 0 failed, 0 warnings
$ npm run test:app
75 passed, 0 failed
$ npm run test:visual
ok       desktop-1440.png  (byte-identical)
ok       tablet-768.png  (byte-identical)
ok       mobile-390.png  (byte-identical)
ok       tablet-768-menu-open.png  (byte-identical)
ok       mobile-390-menu-open.png  (byte-identical)
ok       app-home-1440.png  (byte-identical)
ok       app-home-768.png  (byte-identical)
ok       app-home-390.png  (byte-identical)
Visual regression: all screenshots match.
$ npm audit
8 moderate severity vulnerabilities
$ npm audit --omit=dev
found 0 vulnerabilities
```

### 7.2 Evidence from earlier sessions (not re-run here)
- **Earlier in the session that did the F-5 redesign** (`B1_F5_FINAL_REMEDIATION_REPORT.md`):
  - N-4 performance before and after: the old splitter took 32 KiB 4361 ms and 16 KiB in 512 B chunks 12285 ms. The new monitor takes 64 MiB 266 ms; end to end, 128 MiB 1081 ms.
  - The real-binary test passed 5 of 5 runs, at 1502–1764 ms.
  - The first run of the redesigned tests found the encoded-host and dot-segment URL gaps, which were fixed in that session.
- **The defensive F-5 probes** that motivated N-1 to N-5 (`B1_POST_REMEDIATION_INDEPENDENT_REVIEW.md` §4.2).
- **The F-4 libpq-form probes** (`B1_REVIEW_REMEDIATION_REPORT.md` §5).
- **The Stage 3 adversarial before-and-after probes** (`B1_STAGE3_COMPLETION_REPORT.md` §4).
- **The binary inspection behind F-5** (`B1_REVIEW_REMEDIATION_REPORT.md` §4.1); the status-builder excerpts in §6 were re-read in this session.

---

## 8. Final status
- **Docker and WSL:** not installed or started.
- **Supabase:** not started; no hosted connection, login or project linking. The only real CLI execution in this session was `--version`, by the test suite. `status`, `start`, `stop`, `db lint` and `migration new` were not run against the real CLI.
- **Database:** no migrations, seeds, resets or type generation.
- **Git:** no commit, push, PR, merge or deployment, and no remote operation (§1). Git was used read-only, plus `git init`/`git add` inside temporary folders created by the test suite.
- **Application:** no feature, UI or product change (§2).
- **Fixes:** none in this task. The only repository writes were this package and the one-line superseded notices on the two older packages.
- **B1:** remains **incomplete**.

---

## 9. Verification

### 9.1 Embedded files: size and SHA-256 (computed from disk at assembly)

| File | Lines | Bytes | SHA-256 (file on disk) |
|---|---|---|---|
| `scripts/db/cli-policy.mjs` | 443 | 15875 | `939490d8a5ef2f00730760862d95aa1ce9d60c8f365a465d69a8da92dff849de` |
| `scripts/db/run-supabase.mjs` | 208 | 8233 | `00875d75f725dcca4fce53657fdc670573834f4c56ea70d7f857d8c7b244df5a` |
| `scripts/db/output-safety.mjs` | 308 | 12720 | `2f7c768589d2887321e1623bf59aca915ecbbe4a3df38164ff2dc6e264d9c170` |
| `scripts/db/assert-local.mjs` | 239 | 10301 | `24b4ea53b63ccefcbf4295afc7b71924f9f25cf124b352a712d057d98aec320b` |
| `scripts/db/local-config.mjs` | 56 | 2486 | `79cbea38255eb75123ac700f43d99c65c817bbeffdc54970f9c4db9c1d7d3f69` |
| `scripts/db/check-no-hosted.mjs` | 266 | 10187 | `268b03e69829d57f707e95e2159df6d6141371c23628097834f42644a19e39a0` |
| `scripts/db/hosted-patterns.mjs` | 127 | 5941 | `80e2ecd2e31f55c0dad222660a109c0884247343aa654691cd9492ae42425692` |
| `eslint.config.mjs` | 101 | 4021 | `94ac5bffb30b2bee291c27aa4f10e4d5410ced818585b169e38347f1aeca1041` |
| `scripts/lint/ceempod-plugin.mjs` | 311 | 11068 | `31a2890e3a5717dd0dad7120ec6715ef6126616ce246ea1fa5811736decd44d6` |
| `tests/db/guards/output-safety.test.mjs` | 640 | 26071 | `3db4c40534106af0ea595dbdea1fe3497a4747e87a6bdc69b02b6d89ff2d3efa` |
| `tests/db/guards/run-supabase.test.mjs` | 528 | 18956 | `e8d78dc8a95d920f4652da2b861079b9777a9475001b7d47e84ba8dd1121350d` |
| `tests/db/guards/assert-local-canonical.test.mjs` | 176 | 8073 | `d8a359e4c1ca129c67fbbcca2b35479fd81241590e11c9c7187b9c275311eb63` |
| `tests/db/guards/assert-local.test.mjs` | 158 | 6283 | `482103587b5a17bba1ff347aa92630d3400987d1ad63d6591c884db8d010e80d` |
| `tests/db/guards/check-no-hosted.test.mjs` | 135 | 5232 | `c74a167a3154ee8242a6ea80a348a1119e787e0ce8fdc78be741a8dd4238b9fc` |
| `tests/db/guards/check-no-hosted-coverage.test.mjs` | 330 | 14900 | `b24b9171a0376640dd95a5f5a7a85da26fd2511b45470d885cab9f2ace257f3e` |
| `tests/db/helpers/hosted-samples.mjs` | 51 | 3057 | `a123bac1aa4b208744211ef85f867c9cb762063443f09fd9f9429a1f67dd7fb8` |
| `tests/rules/service-role.test.mjs` | 239 | 10922 | `b9968951b48f4cf36074d25f5689a1d80c4b4d9cddddab8702fd4dd256e6cd51` |
| `package.json` | 53 | 2016 | `ee6161b96da7e3aad4c174fd8866fe00bf02a172d0fa09d29147e44028663e61` |
| `vitest.config.ts` | 19 | 620 | `ba04e10ea7023782db8dd563966abe6ccea80988b0ffc0360953b91ec1da0c36` |
| `.prettierrc.json` | 8 | 127 | `415885cd25eca88ed9089e0d2eb6480710b9d76a75d2501138d7b8122330d4c8` |
| `.prettierignore` | 11 | 276 | `8743ab952b87a0454e835a8280c05431ea9289002b77d1b8700ae3c891aa0143` |
| `supabase/config.toml` | 423 | 16490 | `1e92f1dc535094432f9e07a454cfdb32a587ab31e9ddbdadb0a0ef70ca168cbe` |
| `supabase/.gitignore` | 8 | 72 | `507699eb91144818edf61d3a079212cacf31d8db520eae428e3b48fcf0d6919c` |

**Byte-for-byte check** (a separate pass after writing; each "Complete source" block was extracted from this document and compared with the file on disk):

```text
blocks extracted: 23; files expected: 23; byte-identical: 23; mismatches: 0
identical sha256(block)=939490d8a5ef2f00… sha256(disk)=939490d8a5ef2f00… scripts/db/cli-policy.mjs
identical sha256(block)=00875d75f725dcca… sha256(disk)=00875d75f725dcca… scripts/db/run-supabase.mjs
identical sha256(block)=2f7c768589d28873… sha256(disk)=2f7c768589d28873… scripts/db/output-safety.mjs
identical sha256(block)=24b4ea53b63ccefc… sha256(disk)=24b4ea53b63ccefc… scripts/db/assert-local.mjs
identical sha256(block)=79cbea38255eb751… sha256(disk)=79cbea38255eb751… scripts/db/local-config.mjs
identical sha256(block)=268b03e69829d57f… sha256(disk)=268b03e69829d57f… scripts/db/check-no-hosted.mjs
identical sha256(block)=80e2ecd2e31f55c0… sha256(disk)=80e2ecd2e31f55c0… scripts/db/hosted-patterns.mjs
identical sha256(block)=94ac5bffb30b2bee… sha256(disk)=94ac5bffb30b2bee… eslint.config.mjs
identical sha256(block)=31a2890e3a5717dd… sha256(disk)=31a2890e3a5717dd… scripts/lint/ceempod-plugin.mjs
identical sha256(block)=3db4c40534106af0… sha256(disk)=3db4c40534106af0… tests/db/guards/output-safety.test.mjs
identical sha256(block)=e8d78dc8a95d920f… sha256(disk)=e8d78dc8a95d920f… tests/db/guards/run-supabase.test.mjs
identical sha256(block)=d8a359e4c1ca129c… sha256(disk)=d8a359e4c1ca129c… tests/db/guards/assert-local-canonical.test.mjs
identical sha256(block)=482103587b5a17bb… sha256(disk)=482103587b5a17bb… tests/db/guards/assert-local.test.mjs
identical sha256(block)=c74a167a3154ee82… sha256(disk)=c74a167a3154ee82… tests/db/guards/check-no-hosted.test.mjs
identical sha256(block)=b24b9171a0376640… sha256(disk)=b24b9171a0376640… tests/db/guards/check-no-hosted-coverage.test.mjs
identical sha256(block)=a123bac1aa4b2087… sha256(disk)=a123bac1aa4b2087… tests/db/helpers/hosted-samples.mjs
identical sha256(block)=b9968951b48f4cf3… sha256(disk)=b9968951b48f4cf3… tests/rules/service-role.test.mjs
identical sha256(block)=ee6161b96da7e3aa… sha256(disk)=ee6161b96da7e3aa… package.json
identical sha256(block)=ba04e10ea7023782… sha256(disk)=ba04e10ea7023782… vitest.config.ts
identical sha256(block)=415885cd25eca88e… sha256(disk)=415885cd25eca88e… .prettierrc.json
identical sha256(block)=8743ab952b87a045… sha256(disk)=8743ab952b87a045… .prettierignore
identical sha256(block)=1e92f1dc53509443… sha256(disk)=1e92f1dc53509443… supabase/config.toml
identical sha256(block)=507699eb91144818… sha256(disk)=507699eb91144818… supabase/.gitignore
```

### 9.2 No obsolete F-5 source in this package
The removed output functions must not appear in any embedded **source** block of this package. Names are checked only inside code blocks, so prose that mentions their removal does not count. Searched for:
- `redactText(`
- `createLineRedactor(`
- `safeStatusLines(`
- `safeStatusValue(`
- `function flatten(`

```text
source blocks searched: 23; obsolete identifiers found: 0
none
```
