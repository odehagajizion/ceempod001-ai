# Ceempod Phase 2 B1: code review package (Stage 1 + Stage 2, Docker-free work)

**Purpose:** let an independent reviewer inspect the complete B1 Docker-free implementation without the full patch. Security-relevant files and **all new tests are embedded verbatim**; the lockfile is summarised. Generated from the working tree on 8 November 2026.

**Ground rules for this package:**
- Nothing here was committed, pushed, merged or deployed. No hosted Supabase project was contacted.
- D-3 and `auto_expose_new_tables` are unchanged. Static CI is not implemented.
- Labels: **[FACT]** verified in this session, **[TEST]** executed test evidence, **[RISK]** potential vulnerability, **[ASSUMPTION]** unverified, **[DECISION]** needs your approval.

## 1. Repository state [FACT]

| Item | Value |
|---|---|
| Branch | `phase-2/b1-database-tooling` |
| HEAD | `2fbccf97a830dda2959a49390354cf137caa96bb` (= `origin/main`, "Merge pull request #1") |
| Commits on the branch | 0. All work is uncommitted. |
| Changed tracked files (7) | `.gitattributes`, `.gitignore`, `README.md`, `eslint.config.mjs`, `package-lock.json`, `package.json`, `tsconfig.json` |
| Untracked files (16, including this package) | `.prettierignore`, `.prettierrc.json`, `docs/phase2/B1_REPORT.md`, `docs/phase2/B1_CODE_REVIEW_PACKAGE.md`, `scripts/db/{assert-local,check-no-hosted,hosted-patterns,local-config,run-supabase}.mjs`, `supabase/.gitignore`, `supabase/config.toml`, `tests/db/guards/{assert-local,check-no-hosted}.test.mjs`, `tests/db/helpers/hosted-samples.mjs`, `tests/rules/service-role.test.mjs`, `vitest.config.ts` |
| Ignored (not in review) | `node_modules/`, `.next/`, `next-env.d.ts`, `tsconfig.tsbuildinfo`, `supabase/.temp/` (contains only an empty `cli-latest` file written by `supabase init`; no `project-ref`) |
| Patch match | The **original 3,476-line patch no longer exists**: it was overwritten when the patch was regenerated on request. The regenerated `Downloads/B1_stage1_full_diff.patch` (3,602 lines with header) **matches the working tree byte for byte** (`cmp`, excluding its header). The only difference from the original was the later Stage 2 additions to `docs/phase2/B1_REPORT.md` plus the header. This package file itself is new since then. |
| Test count | **93** new tests (28 lint-rule + 65 guard), not 96. Both suites executed below. |

## 2. File-by-file review

### `scripts/db/assert-local.mjs`
- **Purpose:** Local URL guard. Classifies each URL variable as API-class (http/https) or database-class (postgres/postgresql) from its name and scheme, and accepts it only if host ∈ {127.0.0.1, localhost, ::1} and the port equals the matching port in `supabase/config.toml`.
- **Security implications / details:** Credentials are refused in API URLs and allowed in database URLs only after host and port pass. Database query string is allow-listed (`sslmode=disable` only), which blocks libpq `host`/`hostaddr`/`service`/`options` overrides. Raw-authority check for `%`, because WHATWG decodes `http` hosts. Parse errors are swallowed so `ERR_INVALID_URL.input` is never printed. Output never contains the value.
- **Known limitations:** Accepts WHATWG-normalised local forms: decimal/hex/short IPv4 (`http://2130706433:…`), a backslash `\@` path trick, a leading-zero port. All are local under WHATWG; see R-5. CLI mode auto-discovers only variables whose names match heuristics; scripts should pass `--require`.
- **Interacts with:** `local-config.mjs`; used by future `db:reset`, `db:test`, `db:types`, seed and export scripts (not yet written).
- **Test coverage:** V4: 31 tests. Probes in §5.2.

### `scripts/db/local-config.mjs`
- **Purpose:** Strict reader of `[api]`, `[db]`, `[studio]`, `[local_smtp]` ports in `supabase/config.toml`.
- **Security implications / details:** Fails closed: missing section, non-integer (including `env()` substitution), out-of-range or duplicate port throws. It is the single source of "what is local".
- **Known limitations:** Not a TOML parser: quoted or spaced headers, dotted keys and inline tables are not understood, but each case fails closed (probes §5.2).
- **Interacts with:** Read by `assert-local.mjs` and `run-supabase.mjs` (for `ROOT`).
- **Test coverage:** 3 tests in V4; 7 probes.

### `scripts/db/check-no-hosted.mjs`
- **Purpose:** Hosted-reference scanner (`db:guard`). Scans listed directories and root files line by line against `hosted-patterns.mjs`; also fails if `supabase/.temp/project-ref` exists.
- **Security implications / details:** Never prints matched text, only file:line and pattern name. Exit 0/1/2.
- **Known limitations:** **Scope is an allow-list of directories** (R-2): root files not in the list (for example a future `proxy.ts`), `styles/`, `public/` text files, `*.md` anywhere (including `.github/*.md`) and UTF-16 files are not scanned. Text matching can be evaded by splitting strings (by design).
- **Interacts with:** `hosted-patterns.mjs`; npm `db:guard`; future CI.
- **Test coverage:** V5: 22 scanner tests; probes §5.2.

### `scripts/db/hosted-patterns.mjs`
- **Purpose:** 13 detection patterns (link/login/push commands, `--linked`, `--db-url`, `--remote`, hosted domain and dashboard, token and password variable names, contextual project reference, SUPABASE-named secrets, workflow secrets other than `GITHUB_TOKEN`) plus the link-state path.
- **Security implications / details:** Every pattern is assembled from fragments, so the repository contains no literal pattern and the scanner can scan itself.
- **Known limitations:** Misses bracket-notation secrets (`secrets['X']`) and `secrets: inherit` (R-3).
- **Interacts with:** Imported by the scanner; fragments mirrored in `tests/db/helpers/hosted-samples.mjs`.
- **Test coverage:** V5 planted cases.

### `scripts/db/run-supabase.mjs`
- **Purpose:** Wrapper used by all CLI npm scripts. Sets `SUPABASE_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1` for the child process and refuses hosted operations.
- **Security implications / details:** Refuses `link`, `login`, `logout`, `projects`, `orgs`, `branches`, `secrets`, `pull` as first command; `push` anywhere; `--remote`, `--db-url`, `--linked`, `--project-ref` (and `=value` forms).
- **Known limitations:** **Blocklist, not allowlist** (R-1): remote-only commands such as `functions deploy`, `backups`, `domains`, `sso`, `postgres-config`, `snippets`, `storage`, `seed`, `bootstrap`, `inspect` are allowed through. `--workdir`, `--profile` are allowed. It protects only the prescribed scripts; running the CLI directly bypasses it entirely (by design, documented). Telemetry opt-out effect not observable offline.
- **Interacts with:** `local-config.mjs` (ROOT); `node_modules/supabase/dist/supabase.js`.
- **Test coverage:** 15 wrapper tests (8 refused, 7 allowed). The spawn path is not unit-tested.

### `eslint.config.mjs`
- **Purpose:** Adds service-role containment: `no-restricted-imports` for `@/lib/supabase/admin` and `**/supabase/admin(.*)`, and `no-restricted-syntax` for identifiers, string literals and template elements containing `SERVICE_ROLE`. Turns `no-restricted-syntax` off for two exact files.
- **Security implications / details:** The exception is by exact path; the import rule still applies there. Selectors are built from fragments so the config does not flag itself.
- **Known limitations:** Speed bump, not a boundary (R-4): fragments, string concatenation, whole-env access and dynamic `import()` are not flagged; `require()` is caught only by a different rule. `tests/**` is ignored by ESLint (pre-existing).
- **Interacts with:** All linted files.
- **Test coverage:** 28 rule tests; 6 bypass probes.

### `supabase/config.toml`
- **Purpose:** Generated by `supabase init` (CLI 3.0.0), then edited per handoff §6.1.
- **Security implications / details:** Changes from the generated file: `project_id = "ceempod-local"`; `[api] schemas = ["public"]`; `enabled = false` for realtime, storage, edge_runtime, analytics; one CLI comment reworded so `db:guard` stays strict. `auto_expose_new_tables` left commented (default).
- **Known limitations:** No host-binding option exists; whether Docker publishes on all interfaces is unverified. `[auth]`, `[local_smtp]`, `[db.seed]` keep CLI defaults.
- **Interacts with:** `local-config.mjs` reads ports; the CLI reads everything.
- **Test coverage:** Ports covered by V4.

### `supabase/.gitignore`
- **Purpose:** Generated by `supabase init`: ignores `.branches`, `.temp`, `.env.keys`, `.env.local`, `.env.*.local`.
- **Security implications / details:** Keeps CLI state and local env files out of git.
- **Known limitations:** None.
- **Interacts with:** Root `.gitignore` also ignores `supabase/.temp/` and `supabase/.branches/`.
- **Test coverage:** n/a

### `vitest.config.ts`
- **Purpose:** One Vitest project `db` including `tests/db/**/*.test.mjs`.
- **Security implications / details:** None.
- **Known limitations:** It is type-checked by the Next tsconfig (`**/*.ts` include); verified clean.
- **Interacts with:** npm `test:guards`.
- **Test coverage:** n/a

### `tests/db/guards/assert-local.test.mjs`
- **Purpose:** V4: URL guard and config reader tests, including CLI output leak checks.
- **Security implications / details:** Proves values and passwords are not printed.
- **Known limitations:** No tests for decimal/hex IPv4, backslash or leading-zero forms (behaviour shown by probes only).
- **Interacts with:** assert-local, local-config, hosted-samples.
- **Test coverage:** 31 tests.

### `tests/db/guards/check-no-hosted.test.mjs`
- **Purpose:** V5 scanner tests (in temporary OS directories) and wrapper refusal tests.
- **Security implications / details:** Proves self-scan passes and output does not leak matched text.
- **Known limitations:** No test for scanner scope coverage (root files, `styles/`), bracket secrets, `secrets: inherit`.
- **Interacts with:** check-no-hosted, run-supabase, hosted-samples.
- **Test coverage:** 34 tests.

### `tests/db/helpers/hosted-samples.mjs`
- **Purpose:** Builds hosted-looking strings from fragments for tests.
- **Security implications / details:** Keeps the repository free of literal hosted strings.
- **Known limitations:** None.
- **Interacts with:** Both guard test files.
- **Test coverage:** n/a

### `tests/rules/service-role.test.mjs`
- **Purpose:** Lint-rule tests through the ESLint Node API.
- **Security implications / details:** Proves fail and pass cases at the specified paths.
- **Known limitations:** No cases for dynamic import, concatenation or fragment bypasses.
- **Interacts with:** `eslint.config.mjs`.
- **Test coverage:** 28 tests.

### `package.json`
- **Purpose:** Adds 4 exact-pinned devDependencies and 9 scripts.
- **Security implications / details:** No runtime dependency added. `@supabase/ssr` and `zod` not installed.
- **Known limitations:** Database scripts that need Docker or unwritten files (`db:reset`, `db:test`, `db:types`) are deliberately absent.
- **Interacts with:** All scripts above.
- **Test coverage:** Scripts smoke-tested.

### `package-lock.json`
- **Purpose:** 80 added packages; see §4.
- **Security implications / details:** One new install script (`fsevents`, macOS-only optional dependency of Vite).
- **Known limitations:** Lockfile includes platform CLI binaries for all OSes.
- **Interacts with:** npm.
- **Test coverage:** `npm ci --dry-run` succeeded.

### `.gitattributes`
- **Purpose:** LF for `*.sql`, `*.toml`, `*.mjs`.
- **Security implications / details:** Prevents CRLF changing migration checksums on Windows.
- **Known limitations:** Working copies of 4 existing `.mjs` files have CRLF; committed content unaffected (git reports no modification).
- **Interacts with:** Git.
- **Test coverage:** n/a

### `.gitignore`
- **Purpose:** Adds `supabase/.temp/`, `supabase/.branches/`, `supabase/.env`, `.vitest-cache/`.
- **Security implications / details:** Keeps link state and env files out of git.
- **Known limitations:** None.
- **Interacts with:** Git.
- **Test coverage:** n/a

### `tsconfig.json`
- **Purpose:** Excludes `supabase` and `scripts`.
- **Security implications / details:** Type-checked project file set identical before and after (80 files, `tsc --listFilesOnly`).
- **Known limitations:** None found.
- **Interacts with:** TypeScript, Next build.
- **Test coverage:** Verified by file-set diff.

### `README.md`
- **Purpose:** Status line: A1–A3 merged; B1 in progress. Git line updated.
- **Security implications / details:** None.
- **Known limitations:** Database section deferred until the stack runs.
- **Interacts with:** n/a
- **Test coverage:** n/a

### `.prettierrc.json / .prettierignore`
- **Purpose:** Scoped Prettier (single quotes, width 100, LF); ignore list per handoff §7.5.
- **Security implications / details:** Prevents formatting the approved landing copy.
- **Known limitations:** `format:check` covers only B1 paths; these two files are not themselves scanned by `db:guard` (R-2).
- **Interacts with:** npm `format:check`.
- **Test coverage:** format check passes.

### `docs/phase2/B1_REPORT.md`
- **Purpose:** Running B1 report (in progress).
- **Security implications / details:** Documents limits honestly; GitHub Actions marked "Not yet run".
- **Known limitations:** Docs are excluded from `db:guard` by design.
- **Interacts with:** n/a
- **Test coverage:** n/a

## 3. Complete source of critical files [FACT]

Embedded verbatim from the working tree (line endings normalised to LF). `eslint.config.mjs` is complete; the new rules are the second and third blocks.

#### `scripts/db/assert-local.mjs` (186 lines, complete)

````js
// Local URL guard (Phase 2 B1, handoff rev 3 §5.2 item 1).
//
// Every URL a database script will use must point at the local Supabase stack defined in
// supabase/config.toml. Two classes:
//   - API-class (http/https): API, Studio, mail catcher, other HTTP services. Never carries credentials.
//   - Database-class (postgres/postgresql): may carry credentials, but only when host AND port match
//     the verified local configuration.
// The guard NEVER prints or logs a URL value: messages name only the variable, class, reason and host:port.
// It protects the prescribed scripts and detects mistakes; it is not a technical block on manual CLI use.
//
// CLI: node scripts/db/assert-local.mjs [--require NAME ...]
//   Checks every environment variable that looks like a Supabase/database URL, plus each --require name
//   (which must be present). Exit 0 if all are local, 1 otherwise.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLocalConfig } from './local-config.mjs';

const API_SCHEMES = new Set(['http:', 'https:']);
const DB_SCHEMES = new Set(['postgres:', 'postgresql:']);
const DB_QUERY_ALLOW = new Map([['sslmode', new Set(['disable'])]]);
const DB_NAME = 'postgres';

/** Decides the expected class and service from the variable name. */
export function classify(name) {
  const n = name.toUpperCase();
  if (/(^|_)(DB|DATABASE|POSTGRES|PG)(_|$)/.test(n) && /URL|URI|DSN/.test(n))
    return { cls: 'database', service: 'db' };
  if (/STUDIO/.test(n)) return { cls: 'api', service: 'studio' };
  if (/MAIL|SMTP|INBUCKET|MAILPIT/.test(n)) return { cls: 'api', service: 'mail' };
  if (/URL|URI/.test(n))
    return { cls: 'api', service: /^(NEXT_PUBLIC_)?SUPABASE_URL$|API_URL/.test(n) ? 'api' : 'any' };
  return null;
}

const fail = (name, cls, reason, hostPort = null) => ({ ok: false, name, cls, reason, hostPort });

function normaliseHost(hostname) {
  // WHATWG URL lowercases hosts for special schemes (http/https) but treats postgres: hosts as opaque.
  const h = hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  return h.toLowerCase();
}

/**
 * Checks one URL. `expected` is { cls: 'api'|'database', service: 'api'|'db'|'studio'|'mail'|'any' }.
 * Returns { ok, name, cls, reason, hostPort }. Never includes the value.
 */
export function checkUrl(name, value, expected, config) {
  const cls = expected.cls;
  if (typeof value !== 'string' || value.trim() === '') return fail(name, cls, 'empty value');
  if (value !== value.trim() || /[\s\u0000-\u001f\u007f]/.test(value))
    return fail(name, cls, 'whitespace or control characters');

  let url;
  try {
    url = new URL(value);
  } catch {
    // Node attaches the raw input to ERR_INVALID_URL; never rethrow or print it.
    return fail(name, cls, 'malformed URL');
  }

  const schemes = cls === 'database' ? DB_SCHEMES : API_SCHEMES;
  if (!schemes.has(url.protocol)) return fail(name, cls, `scheme not allowed for a ${cls} URL`);

  // The WHATWG parser percent-decodes hosts for http/https (`%31%32%37.0.0.1` becomes `127.0.0.1`), so
  // check the raw authority as written, before normalisation (handoff rev 3 §5.2: encoded hosts are refused).
  const afterScheme = value.slice(value.indexOf('//') + 2);
  const authority = afterScheme.split(/[/?#]/)[0];
  const writtenHost = authority.slice(authority.lastIndexOf('@') + 1);
  const rawHost = url.hostname;
  if (
    writtenHost.includes('%') ||
    rawHost.includes('%') ||
    /[^\x21-\x7e]/.test(writtenHost + rawHost)
  )
    return fail(name, cls, 'encoded or non-ASCII host');
  if (rawHost.includes(',')) return fail(name, cls, 'more than one host');
  const host = normaliseHost(rawHost);
  if (host.endsWith('.')) return fail(name, cls, 'host has a trailing dot');
  if (!config.hosts.includes(host)) return fail(name, cls, 'host is not local');

  if (url.port === '') return fail(name, cls, 'port missing', host);
  const port = Number(url.port);
  const hostPort = `${host.includes(':') ? `[${host}]` : host}:${port}`;
  const allowedPorts =
    expected.service === 'any'
      ? [config.ports.api, config.ports.studio, config.ports.mail]
      : [config.ports[expected.service]];
  if (!allowedPorts.includes(port))
    return fail(name, cls, 'port does not match supabase/config.toml', hostPort);

  const hasCredentials = url.username !== '' || url.password !== '';
  if (cls === 'api') {
    if (hasCredentials)
      return fail(name, cls, 'embedded credentials are not allowed in an API URL', hostPort);
    if (url.search !== '')
      return fail(name, cls, 'query string not allowed on a service URL', hostPort);
  } else {
    // Credentials are acceptable here only because host and port were verified above.
    for (const [key, val] of url.searchParams) {
      const allowed = DB_QUERY_ALLOW.get(key);
      if (!allowed || !allowed.has(val))
        return fail(name, cls, `query parameter "${key}" is not allowed`, hostPort);
    }
    if (decodeURIComponent(url.pathname) !== `/${DB_NAME}`)
      return fail(name, cls, `database name must be ${DB_NAME}`, hostPort);
  }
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
````

#### `scripts/db/local-config.mjs` (56 lines, complete)

````js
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
````

#### `scripts/db/check-no-hosted.mjs` (140 lines, complete)

````js
// db:guard: fails if hosted-Supabase references, workflow secrets or link state appear in the repository.
// Phase 2 B1, handoff rev 3 §5.2 item 2. This is text matching: it catches mistakes, it cannot stop a
// determined person, and it is not a technical block on manual CLI use.
//
// Usage: node scripts/db/check-no-hosted.mjs [--root <dir>]
// Exit codes: 0 clean, 1 findings, 2 scanner error.
// Output never includes the matched text (it could contain a token): only file, line and pattern name.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LINK_STATE_FILE, PATTERNS } from './hosted-patterns.mjs';

/** Directories and root files that are scanned (relative to the root). */
export const SCAN_DIRS = [
  'app',
  'components',
  'features',
  'lib',
  '.github',
  'scripts',
  'tests',
  'supabase',
];
export const SCAN_ROOT_FILES = [
  'package.json',
  'package-lock.json',
  '.env.example',
  'next.config.ts',
  'eslint.config.mjs',
  'vitest.config.ts',
  'tsconfig.json',
  '.gitattributes',
  '.gitignore',
];

/** Explicit exclusions, each with its reason. Printed in every summary. */
export const EXCLUSIONS = [
  {
    test: (p) => p === 'docs' || p.startsWith('docs/'),
    reason: 'documentation may name forbidden commands',
  },
  { test: (p) => p.toLowerCase().endsWith('.md'), reason: 'documentation (Markdown)' },
  { test: (p) => p.split('/').includes('node_modules'), reason: 'third-party code' },
  { test: (p) => p === '.next' || p.startsWith('.next/'), reason: 'build output' },
  { test: (p) => p.startsWith('legacy/'), reason: 'frozen Phase 0 static page, no database code' },
  {
    test: (p) => p.startsWith('supabase/.temp/') || p.startsWith('supabase/.branches/'),
    reason: 'CLI working state (link state is checked separately)',
  },
  {
    test: (p) =>
      p.startsWith('public/fonts/') ||
      p.startsWith('public/assets/') ||
      p.startsWith('tests/screenshots/'),
    reason: 'binary assets',
  },
];

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|gz)$/i;

function excluded(rel) {
  return EXCLUSIONS.some((e) => e.test(rel));
}

function walk(root, relDir, out) {
  const abs = join(root, relDir);
  if (!existsSync(abs)) return;
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (excluded(rel)) continue;
    if (entry.isDirectory()) walk(root, rel, out);
    else if (entry.isFile() && !BINARY_EXT.test(entry.name)) out.push(rel);
  }
}

/** Lists the files the scanner covers under `root` (POSIX-style relative paths). */
export function listFiles(root) {
  const files = [];
  for (const dir of SCAN_DIRS) walk(root, dir, files);
  for (const f of SCAN_ROOT_FILES)
    if (!excluded(f) && existsSync(join(root, f)) && statSync(join(root, f)).isFile())
      files.push(f);
  return files.sort();
}

/**
 * Scans `root`. Returns { files, findings: [{ file, line, pattern }], linkState: boolean }.
 * Never returns the matched text.
 */
export function scan(root) {
  const files = listFiles(root);
  const findings = [];
  for (const file of files) {
    const buf = readFileSync(join(root, file));
    if (buf.includes(0)) continue; // binary content
    const workflow = file.startsWith('.github/workflows/');
    const lines = buf.toString('utf8').split(/\r?\n/);
    lines.forEach((text, i) => {
      for (const p of PATTERNS) {
        if (p.workflowOnly && !workflow) continue;
        if (p.re.test(text)) findings.push({ file, line: i + 1, pattern: p.name });
      }
    });
  }
  const linkState = existsSync(join(root, ...LINK_STATE_FILE.split('/')));
  return { files, findings, linkState };
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--root');
  const custom = i >= 0 && args[i + 1];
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
  const { files, findings, linkState } = result;
  for (const f of findings) console.error(`db:guard: ${f.file}:${f.line}  pattern "${f.pattern}"`);
  if (linkState)
    console.error(
      `db:guard: link state file present (${LINK_STATE_FILE.split('/').join(sep)}): a hosted project appears to be linked.`,
    );
  console.log(`db:guard: scanned ${files.length} files in ${custom ? root : 'the repository'}.`);
  console.log('db:guard: excluded: ' + EXCLUSIONS.map((e) => e.reason).join('; ') + '.');
  if (findings.length || linkState) {
    console.error(
      `db:guard: FAILED (${findings.length} finding(s)${linkState ? ', link state present' : ''}).`,
    );
    process.exit(1);
  }
  console.log('db:guard: no hosted references found.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
````

#### `scripts/db/hosted-patterns.mjs` (52 lines, complete)

````js
// Hosted-Supabase reference patterns for check-no-hosted.mjs (Phase 2 B1, handoff rev 3 §5.2).
//
// IMPORTANT: no pattern below appears as a literal string. Each one is assembled at run time from
// fragments, so this file, the scanner and the tests contain nothing the scanner would flag, and they are
// scanned like every other file. Keep it that way: never write a complete forbidden string in code.

const S = ['supa', 'base'].join(''); // product name, lower case
const SU = S.toUpperCase();
const ws = '\\s+';
const dot = '\\.';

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
  {
    // In workflows, any secrets expression other than the built-in GITHUB_TOKEN.
    name: 'workflow-secret-other-than-github-token',
    re: new RegExp(
      `\\$\\{\\{\\s*${['secr', 'ets'].join('')}${dot}(?!${['GITHUB', 'TOKEN'].join('_')}\\b)`,
    ),
    workflowOnly: true,
  },
];

/** The file the CLI writes when a project is linked. Its existence fails the scan. */
export const LINK_STATE_FILE = [S, '.temp', ['project', '-ref'].join('')].join('/');
````

#### `scripts/db/run-supabase.mjs` (62 lines, complete)

````js
// Runs the pinned local Supabase CLI for the prescribed npm scripts (Phase 2 B1).
//
// - Sets the CLI's documented telemetry opt-outs for this process only (SUPABASE_TELEMETRY_DISABLED,
//   DO_NOT_TRACK); it does not change any user-level setting. Whether the CLI honours them could not be
//   observed offline; see docs/phase2/B1_REPORT.md.
// - Refuses arguments that target or authenticate against a hosted project (link, login, logout,
//   projects, push, the remote flag, the database-URL flag). This protects the npm scripts only: it
//   cannot stop anyone running the CLI by hand.
//
// Usage: node scripts/db/run-supabase.mjs <supabase arguments...>
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';

// Built from fragments so the hosted-reference scanner does not flag this file (handoff rev 3 §5.2).
const REFUSED_COMMANDS = new Set([
  ['li', 'nk'].join(''),
  ['log', 'in'].join(''),
  ['log', 'out'].join(''),
  'projects',
  'orgs',
  'branches',
  'secrets',
  ['pu', 'll'].join(''),
]);
const REFUSED_FLAGS = [
  `-${'-'}${['rem', 'ote'].join('')}`,
  `-${'-'}${['db', '-url'].join('')}`,
  `-${'-'}${['lin', 'ked'].join('')}`,
  `-${'-'}${['project', '-ref'].join('')}`,
];
const PUSH = ['pu', 'sh'].join('');

export function refusalReason(args) {
  const first = args.find((a) => !a.startsWith('-'));
  if (first && REFUSED_COMMANDS.has(first))
    return `command "${first}" works with hosted projects and is not allowed in npm scripts`;
  if (args.includes(PUSH)) return `"${PUSH}" is not allowed in npm scripts`;
  const flag = args.find((a) => REFUSED_FLAGS.some((f) => a === f || a.startsWith(`${f}=`)));
  if (flag)
    return `flag "${flag.split('=')[0]}" targets a hosted project and is not allowed in npm scripts`;
  return null;
}

function main() {
  const args = process.argv.slice(2);
  const reason = refusalReason(args);
  if (reason) {
    console.error(`run-supabase: refused: ${reason}.`);
    process.exit(1);
  }
  const cli = join(ROOT, 'node_modules', 'supabase', 'dist', 'supabase.js');
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1' },
  });
  process.exit(result.status ?? 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
````

#### `eslint.config.mjs` (41 lines, complete)

````js
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

// Built from fragments so this file does not trip its own rule.
const SR = ['SERVICE', 'ROLE'].join('_');
const SR_MESSAGE = 'Service-role key: only the two B1 tooling scripts may reference it (scripts/db/seed-test-users.mjs, scripts/db/export-local-env.mjs).';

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
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{ name: '@/lib/supabase/admin', message: 'Privileged (service-role) client: no location is approved yet. A later batch decides where it may live.' }],
        patterns: [{ group: ['**/supabase/admin', '**/supabase/admin.*'], message: 'Privileged (service-role) client: no location is approved yet. A later batch decides where it may live.' }],
      }],
      'no-restricted-syntax': ['error',
        { selector: `Identifier[name=/${SR}/]`, message: SR_MESSAGE },
        { selector: `Literal[value=/${SR}/]`, message: SR_MESSAGE },
        { selector: `TemplateElement[value.raw=/${SR}/]`, message: SR_MESSAGE },
      ],
    },
  },
  // The one narrow exception: two exact file paths (not a folder). Both call assert-local before using the key.
  {
    files: ['scripts/db/seed-test-users.mjs', 'scripts/db/export-local-env.mjs'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  { ignores: ['.next/**', 'node_modules/**', 'legacy/**', 'tests/**', 'next-env.d.ts'] },
];

export default config;
````

#### `supabase/config.toml` (423 lines, complete)

````toml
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
````

#### `vitest.config.ts` (19 lines, complete)

````ts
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
````

#### `package.json` (53 lines, complete)

````json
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
````

#### `.gitattributes` (6 lines, complete)

````text
* text=auto
*.png binary
# Phase 2 B1: keep SQL, TOML and Node scripts LF on every OS (CRLF would change migration checksums)
*.sql text eol=lf
*.toml text eol=lf
*.mjs text eol=lf
````

#### `.gitignore` (19 lines, complete)

````text
node_modules/
.env
.env.*
!.env.example
.DS_Store
tests/screenshots/_actual/
tests/screenshots/_diff/

# Next.js
.next/
out/
next-env.d.ts
*.tsbuildinfo

# Supabase local stack (Phase 2 B1)
supabase/.temp/
supabase/.branches/
supabase/.env
.vitest-cache/
````

#### `tsconfig.json` (22 lines, complete)

````json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
  "exclude": ["node_modules", "legacy", "tests", "supabase", "scripts"]
}
````

### 3.1 All new tests (93) and their helper, complete

#### `tests/rules/service-role.test.mjs` (78 lines, complete)

````js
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
````

#### `tests/db/guards/assert-local.test.mjs` (158 lines, complete)

````js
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

describe('CLI never prints a URL value', () => {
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
````

#### `tests/db/guards/check-no-hosted.test.mjs` (160 lines, complete)

````js
// V5: the hosted-reference scanner, plus the npm-script CLI wrapper (handoff rev 3 §5.2). No database needed.
// Every case runs in a temporary directory created in the OS temp folder, never inside the repository.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { scan } from '../../../scripts/db/check-no-hosted.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { refusalReason } from '../../../scripts/db/run-supabase.mjs';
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

describe('scanner', () => {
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

describe('run-supabase wrapper refuses hosted operations', () => {
  const refused = [
    [['li', 'nk'].join('')],
    [['log', 'in'].join('')],
    ['projects', 'list'],
    ['db', ['pu', 'sh'].join('')],
    ['db', 'reset', `-${'-'}${['rem', 'ote'].join('')}`],
    ['gen', 'types', `-${'-'}${['rem', 'ote'].join('')}=abc`],
    ['gen', 'types', `-${'-'}${['db', '-url'].join('')}`, 'x'],
    ['test', 'db', `-${'-'}${['lin', 'ked'].join('')}`],
  ];
  for (const args of refused)
    test(`refuses ${args.length} args starting "${args[0]}"`, () =>
      expect(refusalReason(args)).not.toBeNull());
  for (const args of [
    ['start'],
    ['status', '-o', 'env'],
    ['db', 'reset'],
    ['test', 'db', 'supabase/tests/database'],
    ['gen', 'types'],
    ['migration', 'new', 'x'],
    ['--version'],
  ]) {
    test(`allows ${args.join(' ')}`, () => expect(refusalReason(args)).toBeNull());
  }
});
````

#### `tests/db/helpers/hosted-samples.mjs` (27 lines, complete)

````js
// Builds hosted-looking sample strings for guard tests (V4, V5, V6) from fragments, so no forbidden
// string appears literally in the repository (handoff rev 3 §5.2). Never inline these strings in tests.
const S = ['supa', 'base'].join('');
const SU = S.toUpperCase();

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
};
````

Test inventory: `service-role.test.mjs` declares 8 `test()` calls, several inside loops over paths; they expand to **28** executed tests. The two Vitest files expand to **65** executed tests (31 + 34). Total **93**.

## 4. Lockfile inspection [FACT]

- **Added:** 80 packages. **Removed:** 0. **Changed existing:** 1, `detect-libc@2.1.2`: `optional: true` → `devOptional: true` (same version, resolved URL and integrity; Vitest now shares it with Next/sharp). No runtime effect.
- **Install scripts among new packages:** `fsevents` only (macOS-only optional dependency of Vite; not installed on Windows or Linux).
- **Platform-specific optional packages:** `@supabase/cli-{darwin-arm64,darwin-x64,linux-arm64,linux-arm64-musl,linux-x64,linux-x64-musl,windows-arm64,windows-x64}@3.0.0`, and Vite/Rolldown/lightningcss native builds (see table). `npm ci` on a Linux runner resolves `@supabase/cli-linux-x64`.
- **Advisories:** `npm audit` total 8 moderate, all the **pre-existing** `minimatch` advisory chain under `eslint-config-next` (`@typescript-eslint/*`, `typescript-eslint`, `minimatch`). **No advisory involves a new package.** `npm audit --omit=dev`: 0.
- **`npm ci`:** `npm ci --dry-run --ignore-scripts` succeeded ("up to date"), and `npm install --package-lock-only --dry-run` proposed no change (lockfile and `package.json` in sync). A real `npm ci` was **not** executed (it would reinstall dependencies, which this task forbids) [ASSUMPTION that a real run succeeds].

| Package (path) | Version | Classification | Platform | License |
|---|---|---|---|---|
| `@ecies/ciphers` | 0.2.6 | dev |  | MIT |
| `@noble/ciphers` | 1.3.0 | dev |  | MIT |
| `@noble/curves` | 1.9.7 | dev |  | MIT |
| `@noble/hashes` | 1.8.0 | dev |  | MIT |
| `@oxc-project/types` | 0.156.0 | dev,peer |  | MIT |
| `@rolldown/binding-android-arm-eabi` | 1.2.16 | dev,optional,peer | android arm | MIT |
| `@rolldown/binding-android-arm64` | 1.2.16 | dev,optional,peer | android arm64 | MIT |
| `@rolldown/binding-darwin-arm64` | 1.2.16 | dev,optional,peer | darwin arm64 | MIT |
| `@rolldown/binding-darwin-x64` | 1.2.16 | dev,optional,peer | darwin x64 | MIT |
| `@rolldown/binding-freebsd-x64` | 1.2.16 | dev,optional,peer | freebsd x64 | MIT |
| `@rolldown/binding-linux-arm-gnueabihf` | 1.2.16 | dev,optional,peer | linux arm | MIT |
| `@rolldown/binding-linux-arm64-gnu` | 1.2.16 | dev,optional,peer | linux arm64 glibc | MIT |
| `@rolldown/binding-linux-arm64-musl` | 1.2.16 | dev,optional,peer | linux arm64 musl | MIT |
| `@rolldown/binding-linux-ppc64-gnu` | 1.2.16 | dev,optional,peer | linux ppc64 glibc | MIT |
| `@rolldown/binding-linux-s390x-gnu` | 1.2.16 | dev,optional,peer | linux s390x glibc | MIT |
| `@rolldown/binding-linux-x64-gnu` | 1.2.16 | dev,optional,peer | linux x64 glibc | MIT |
| `@rolldown/binding-linux-x64-musl` | 1.2.16 | dev,optional,peer | linux x64 musl | MIT |
| `@rolldown/binding-openharmony-arm64` | 1.2.16 | dev,optional,peer | openharmony arm64 | MIT |
| `@rolldown/binding-win32-arm64-msvc` | 1.2.16 | dev,optional,peer | win32 arm64 | MIT |
| `@rolldown/binding-win32-x64-msvc` | 1.2.16 | dev,optional,peer | win32 x64 | MIT |
| `@rolldown/pluginutils` | 1.0.1 | dev,peer |  | MIT |
| `@supabase/auth-js` | 2.119.0 | dev |  | MIT |
| `@supabase/auth-js/node_modules/tslib` | 2.8.1 | dev |  | 0BSD |
| `@supabase/cli-darwin-arm64` | 3.0.0 | dev,optional | darwin arm64 | MIT |
| `@supabase/cli-darwin-x64` | 3.0.0 | dev,optional | darwin x64 | MIT |
| `@supabase/cli-linux-arm64` | 3.0.0 | dev,optional | linux arm64 glibc | MIT |
| `@supabase/cli-linux-arm64-musl` | 3.0.0 | dev,optional | linux arm64 musl | MIT |
| `@supabase/cli-linux-x64` | 3.0.0 | dev,optional | linux x64 glibc | MIT |
| `@supabase/cli-linux-x64-musl` | 3.0.0 | dev,optional | linux x64 musl | MIT |
| `@supabase/cli-windows-arm64` | 3.0.0 | dev,optional | win32 arm64 | MIT |
| `@supabase/cli-windows-x64` | 3.0.0 | dev,optional | win32 x64 | MIT |
| `@supabase/functions-js` | 2.119.0 | dev |  | MIT |
| `@supabase/functions-js/node_modules/tslib` | 2.8.1 | dev |  | 0BSD |
| `@supabase/phoenix` | 0.4.5 | dev |  | MIT |
| `@supabase/postgrest-js` | 2.119.0 | dev |  | MIT |
| `@supabase/postgrest-js/node_modules/tslib` | 2.8.1 | dev |  | 0BSD |
| `@supabase/realtime-js` | 2.119.0 | dev |  | MIT |
| `@supabase/realtime-js/node_modules/tslib` | 2.8.1 | dev |  | 0BSD |
| `@supabase/storage-js` | 2.119.0 | dev |  | MIT |
| `@supabase/storage-js/node_modules/tslib` | 2.8.1 | dev |  | 0BSD |
| `@supabase/supabase-js` | 2.119.0 | dev |  | MIT |
| `@types/chai` | 5.2.3 | dev |  | MIT |
| `@types/deep-eql` | 4.0.2 | dev |  | MIT |
| `@vitest/mocker` | 5.1.0 | dev |  | MIT |
| `@vitest/spy` | 5.1.0 | dev |  | MIT |
| `assertion-error` | 2.0.1 | dev |  | MIT |
| `chai` | 6.3.0 | dev |  | MIT |
| `eciesjs` | 0.5.0 | dev |  | MIT |
| `es-module-lexer` | 2.3.2 | dev |  | MIT |
| `estree-walker` | 3.0.3 | dev |  | MIT |
| `expect-type` | 1.4.0 | dev |  | Apache-2.0 |
| `fsevents` | 2.3.3 | dev,optional,peer | darwin | MIT |
| `iceberg-js` | 0.8.1 | dev |  | MIT |
| `jose` | 6.2.15 | dev |  | MIT |
| `lightningcss` | 1.33.0 | dev,peer |  | MPL-2.0 |
| `lightningcss-android-arm64` | 1.33.0 | dev,optional,peer | android arm64 | MPL-2.0 |
| `lightningcss-darwin-arm64` | 1.33.0 | dev,optional,peer | darwin arm64 | MPL-2.0 |
| `lightningcss-darwin-x64` | 1.33.0 | dev,optional,peer | darwin x64 | MPL-2.0 |
| `lightningcss-freebsd-x64` | 1.33.0 | dev,optional,peer | freebsd x64 | MPL-2.0 |
| `lightningcss-linux-arm-gnueabihf` | 1.33.0 | dev,optional,peer | linux arm | MPL-2.0 |
| `lightningcss-linux-arm64-gnu` | 1.33.0 | dev,optional,peer | linux arm64 glibc | MPL-2.0 |
| `lightningcss-linux-arm64-musl` | 1.33.0 | dev,optional,peer | linux arm64 musl | MPL-2.0 |
| `lightningcss-linux-x64-gnu` | 1.33.0 | dev,optional,peer | linux x64 glibc | MPL-2.0 |
| `lightningcss-linux-x64-musl` | 1.33.0 | dev,optional,peer | linux x64 musl | MPL-2.0 |
| `lightningcss-win32-arm64-msvc` | 1.33.0 | dev,optional,peer | win32 arm64 | MPL-2.0 |
| `lightningcss-win32-x64-msvc` | 1.33.0 | dev,optional,peer | win32 x64 | MPL-2.0 |
| `magic-string` | 1.4.5 | dev |  | MIT |
| `obug` | 3.0.0 | dev |  | MIT |
| `prettier` | 3.9.10 | dev |  | MIT |
| `rolldown` | 1.2.16 | dev,peer |  | MIT |
| `std-env` | 4.3.0 | dev |  | MIT |
| `supabase` | 3.0.0 | dev |  | MIT |
| `tinybench` | 6.2.3 | dev |  | MIT |
| `tinyexec` | 1.3.1 | dev |  | MIT |
| `vite` | 8.3.6 | dev,peer |  | MIT |
| `vite/node_modules/picomatch` | 4.0.7 | dev,peer |  | MIT |
| `vite/node_modules/postcss` | 8.5.32 | dev,peer |  | MIT |
| `vitest` | 5.1.0 | dev |  | MIT |
| `vitest/node_modules/picomatch` | 4.0.7 | dev |  | MIT |
| `why-is-node-running` | 3.2.1 | dev |  | MIT |

## 5. Validation

### 5.1 Executed test evidence [TEST]

Executed on 8 November 2026, Windows 11, Node 24.21.0:

| Command | Result |
|---|---|
| `npm run test:rules` | tests 28, pass 28, fail 0 |
| `npx vitest run --project db tests/db/guards` | Test Files 2 passed; Tests 65 passed (65) |
| `npm run db:guard` | scanned 111 files in the repository; no hosted references found |
| `npm run format:check` | All matched files use Prettier code style |
| `npx tsc --noEmit` | 0 errors |
| `npx eslint .` | 0 problems |
| Existing suites (previous stage, unchanged code) | build 18/18, unit 12/12, checks 47/0 warnings, app 75/75, visual all match |

Executed guard test names (Vitest verbose):

````text
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (1) a clean directory passes
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted cli-link-command fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted cli-login-command fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted cli-db-push-command fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted cli-linked-flag fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted cli-db-url-flag fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted cli-remote-flag fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted hosted-domain fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted hosted-dashboard fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted access-token-variable fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted db-password-variable fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted project-reference fails
✓ |db| tests/db/guards/assert-local.test.mjs > local-config reads the verified ports and fails closed > reads all four ports from supabase/config.toml
✓ |db| tests/db/guards/assert-local.test.mjs > local-config reads the verified ports and fails closed > missing section, non-integer and duplicate ports throw
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: hosted domain
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: look-alike host
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: trailing-dot host
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: embedded credentials
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: wrong port
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: missing port
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: query string
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: percent-encoded host
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: database URL in an API variable
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: empty value
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: leading whitespace
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > refuses: malformed
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > accepts the local API URL (127.0.0.1, localhost)
✓ |db| tests/db/guards/assert-local.test.mjs > API-class URLs > studio and mail URLs must use their own ports
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: credentials with a hosted host
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: credentials with a non-local host
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: credentials with the wrong port
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: host= query parameter
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: hostaddr= query parameter
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: multi-host URL
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: percent-encoded host
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: other database name
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > refuses: HTTP URL in a database variable
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > accepts a credentialed local database URL (credentials allowed only because host and port match)
✓ |db| tests/db/guards/assert-local.test.mjs > Database-class URLs > variable names are classified
✓ |db| tests/db/guards/assert-local.test.mjs > CLI never prints a URL value > refusal output names the variable and reason only
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) planted project-reference fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (2) workflow secrets other than GITHUB_TOKEN fail; GITHUB_TOKEN passes
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (3) link state file fails
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (4) a bare 20-letter lowercase string without hosted context passes
✓ |db| tests/db/guards/assert-local.test.mjs > CLI never prints a URL value > success output does not echo the credentialed local URL either
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (5) the scanner, its patterns, the wrapper and the test helper pass when scanned
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (6) excluded paths are not scanned
✓ |db| tests/db/guards/assert-local.test.mjs > CLI never prints a URL value > refuses when there is nothing to check
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > (7) failure output names file, line and pattern but never the matched text
✓ |db| tests/db/guards/check-no-hosted.test.mjs > scanner > the real repository passes
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 1 args starting "link"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 1 args starting "login"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 2 args starting "projects"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 2 args starting "db"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 3 args starting "db"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 3 args starting "gen"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 4 args starting "gen"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > refuses 3 args starting "test"
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows start
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows status -o env
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows db reset
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows test db supabase/tests/database
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows gen types
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows migration new x
✓ |db| tests/db/guards/check-no-hosted.test.mjs > run-supabase wrapper refuses hosted operations > allows --version
````

### 5.2 Adversarial probes (executed, not part of the repository) [TEST]

Probe script run against the real modules; "ACCEPTED" for the URL guard means it was treated as local. CLI flag parsing was tested separately in a temporary directory: `supabase init --force` → exit 0, but `--forc` (prefix), `--FORCE` (case) and `-f` → exit 1 with help. **The CLI rejects abbreviated and upper-case flags**, so `--rem`/`--REMOTE` cannot reach a hosted target even though the wrapper lets them through.

````text
### URL guard: API-class edge cases
ACCEPTED | decimal IPv4 (2130706433 = 127.0.0.1) | local
ACCEPTED | short IPv4 127.1 | local
ACCEPTED | hex IPv4 0x7f.1 | local
ACCEPTED | IPv6 loopback [::1] | local
refused  | IPv4-mapped IPv6 [::ffff:127.0.0.1] | host is not local
ACCEPTED | uppercase LOCALHOST | local
refused  | userinfo confusion 127.0.0.1:54321@evil | host is not local
refused  | fragment trick evil#@127.0.0.1 | host is not local
ACCEPTED | backslash trick 127.0.0.1:54321\@evil | local
ACCEPTED | leading-zero port 054321 | local
refused  | 0.0.0.0 | host is not local
refused  | localhost subdomain a.localhost | host is not local
refused  | tab inside | whitespace or control characters
refused  | hosted with port 54321 | host is not local

### URL guard: database-class edge cases
refused  | libpq options= parameter | query parameter "options" is not allowed
refused  | service= parameter | query parameter "service" is not allowed
refused  | empty host + host= param | host is not local
ACCEPTED | fragment | local
ACCEPTED | IPv6 [::1] | local
ACCEPTED | uppercase LOCALHOST | local
refused  | decimal IPv4 host (opaque) | host is not local
ACCEPTED | encoded path %70ostgres | local
refused  | sslmode=require | query parameter "sslmode" is not allowed
refused  | userinfo confusion | host is not local

### URL guard: variable-name coverage
urlVariables picks up: ["DATABASE_URL","DB_URL","NEXT_PUBLIC_SUPABASE_URL","POSTGRES_URL"]
checkAll on unrecognised name SUPABASE_ENDPOINT: "variable name is not a recognised URL variable"

### Config parser: tricks
throws  | spaced header [ api ] | [api] port is missing from supabase/config.toml
throws  | quoted header ["api"] | [api] port is missing from supabase/config.toml
throws  | dotted key api.port at top level | [api] port is missing from supabase/config.toml
throws  | env() substitution | [api] port is not a plain integer
throws  | inline table api = { port = 1111 } | [api] port is missing from supabase/config.toml
throws  | port after a spaced header attributes to previous section | [api] port is defined twice
parsed  | comment line # port = 1 | {"api":54321,"db":54322,"studio":54323,"mail":54324}

### Scanner: blind-spot probes (temporary directories)
MISSED   | bracket secrets ${{ secrets['X'] }} | 
MISSED   | reusable workflow `secrets: inherit` | 
MISSED   | hosted URL in .github/*.md (excluded by *.md rule) | 
MISSED   | hosted URL in root proxy.ts (not in scan list) | 
MISSED   | hosted URL in root middleware.ts | 
MISSED   | hosted URL in styles/x.css | 
MISSED   | hosted URL in public/robots.txt | 
MISSED   | hosted URL in .env.local (gitignored) | 
MISSED   | hosted URL in UTF-16 file under scripts | 
DETECTED | --remote inside JSON array | cli-remote-flag
DETECTED | uppercase hosted domain | hosted-domain
MISSED   | domain split across concatenation | 
DETECTED | hosted URL in supabase/functions/*.ts | hosted-domain

### Wrapper: blocklist probes (refusalReason only; nothing executed)
ALLOWED  | functions deploy
refused  | config push
ALLOWED  | seed buckets
ALLOWED  | storage ls
ALLOWED  | inspect db locks
ALLOWED  | backups list
ALLOWED  | domains get
ALLOWED  | sso list
ALLOWED  | postgres-config get
ALLOWED  | snippets list
ALLOWED  | bootstrap
ALLOWED  | migration list
ALLOWED  | migration repair
ALLOWED  | db reset --workdir ../other
ALLOWED  | status --profile x
ALLOWED  | db reset --rem
ALLOWED  | db reset --REMOTE

### Lint rule: bypass probes
MISSED   | fragments join | -
MISSED   | string concatenation | -
MISSED   | whole env dump | -
MISSED   | lowercase identifier service_role | -
MISSED   | dynamic import of reserved admin path | -
MISSED   | require of reserved admin path | @typescript-eslint/no-require-imports
````

### 5.3 Checks requested
| Check | Finding |
|---|---|
| URL parsing and local-host restrictions | [TEST] Hosted, look-alike, `0.0.0.0`, `a.localhost`, IPv4-mapped IPv6, userinfo/fragment confusion all refused. Local forms accepted. |
| Encoded-host bypass | [TEST] `%`-encoded hosts refused for both classes (raw authority check). Non-canonical IPv4 forms are accepted because they normalise to 127.0.0.1 (R-5). |
| Hosted-reference detection | [TEST] All 13 patterns detect planted samples; gaps in R-2/R-3. |
| `--remote` blocking | [TEST] Wrapper refuses `--remote` and `--remote=…`; scanner detects it including inside JSON arrays. Prefix/case variants are rejected by the CLI itself. |
| Service-role identifier detection | [TEST] Identifier, string literal and template forms flagged; fragment/concatenation/dynamic-import bypasses not flagged (R-4). |
| Scanner self-detection | [TEST] Real repository (111 files, including the scanner, patterns, wrapper, tests, ESLint config, lockfile) passes; copies of the scanner sources pass in a temp scan. |
| Accidental exclusions or ignored files | [FACT] Every scanned file is git-visible; no ignored file is scanned. Text files in scope but **not scanned**: `.prettierignore`, `.prettierrc.json`, `styles/*.css` (3). Excluded by design: docs and Markdown (17), `legacy/` (9), binary/asset paths (31, including SVG text files under `public/assets/`). |
| `tsconfig`/ESLint exclusions hiding app files | [FACT] No. Type-checked file set identical (80 files); ESLint ignores are unchanged except new rules (`tests/**`, `legacy/**` ignored as before). |

## 6. Potential vulnerabilities and hidden risks [RISK]

| ID | Finding | Severity | Exploit path | Suggested fix (needs approval) |
|---|---|---|---|---|
| R-1 | Wrapper uses a **blocklist**; remote-only commands (`functions deploy`, `backups`, `domains`, `sso`, `postgres-config`, `snippets`, `storage`, `seed`, `bootstrap`, `inspect`) and `--workdir`/`--profile` pass through. | Low–Medium | Only via calling `run-supabase.mjs` directly with such arguments; the prescribed npm scripts use fixed local commands. A hosted action would still need a login or token. | Replace with an **allowlist** of local commands (`start`, `stop`, `status`, `init`, `services`, `db reset`, `db lint`, `db query`, `test db`, `gen types`, `migration new`) and refuse `--workdir`/`--profile`. |
| R-2 | Scanner scope is an **allow-list of directories**; any new root file (for example a future `proxy.ts`, `middleware.ts`, `instrumentation.ts`), `styles/`, public text files and `*.md` under `.github/` are not scanned. | Medium (future) | A hosted URL or token added in an unscanned location passes `db:guard`. | Scan **all git-tracked and untracked-not-ignored text files** (`git ls-files -co --exclude-standard`) minus explicit exclusions; keep `*.md` only under `docs/` and root docs. |
| R-3 | Pattern gaps: `${{ secrets['X'] }}`, `secrets: inherit`, strings split across concatenation, UTF-16 files. | Low | Workflow secret references that evade the regex. | Add bracket and `inherit` patterns; decode UTF-16 BOM files; splitting remains a documented limit. |
| R-4 | Lint rule is a speed bump: fragment joins, concatenation, `{...process.env}`, dynamic `import()` of the admin path are not flagged. | Low | Deliberate evasion in reviewed code. | Add an `ImportExpression` selector for the admin path; keep review as the real control; later, a server-only boundary for the privileged client. |
| R-5 | URL guard accepts WHATWG-normalised forms (`http://2130706433:…`, `0x7f.1`, `127.1`, `127.0.0.1:54321\@evil.example`, `:054321`). All resolve to loopback under WHATWG (which `fetch`/supabase-js use), but another parser could read `\@` differently. | Low | Parser differential in a future consumer that is not WHATWG-based. | Require the written host to be literally one of the allowed spellings and reject backslashes and leading-zero ports. |
| R-6 | `assert-local` CLI mode discovers variables by name heuristics; a URL in an unusually named variable is not checked unless passed with `--require`. | Low | A future script reads an unchecked variable. | Each future script calls `assertLocal([...exact names])`; add a test per script. |
| R-7 | Telemetry: CLI default is enabled; opt-out variables set by the wrapper, effect not observable offline; a few help/status/init commands ran before the opt-outs. | Low (privacy) | Usage events to PostHog (third party, not a Supabase project). | `supabase telemetry disable` on this machine [DECISION]. |
| R-8 | `supabase/.temp/cli-latest` is created by the CLI (empty). Only `project-ref` fails the scan; other link-state files a future CLI may write are not checked. | Low | Undetected link state if the CLI changes file names. | Re-verify link-state files when Docker is available. |

No way was found for a **hosted** database or API URL to pass the guard, for the config parser to be tricked into accepting a non-local port, or for `tsconfig`/ESLint exclusions to hide application files.

## 7. Unverified assumptions [ASSUMPTION]
- The CLI rejects abbreviated or upper-case forms of **every** flag (verified on `init --force` only).
- The telemetry opt-out environment variables are honoured.
- A real `npm ci` succeeds (dry run only).
- The Docker-free suites pass on Linux (executed on Windows only).
- How the **local** CLI implements `auto_expose_new_tables` (see `B1_REPORT.md` §9.2).
- Everything that needs Docker: runner and roles, default ACLs, migrations, pgTAP, API tests, `db:reset`, types, CI database job.

## 8. Decisions requiring your approval [DECISION]
1. **Fix R-1 to R-5?** (wrapper allowlist; scanner scope inversion; extra patterns; dynamic-import lint selector; strict host spelling). Each changes previously approved B1 tooling.
2. **D-3 privilege strategy and `auto_expose_new_tables`:** unchanged; decide after local observation with Docker.
3. **Static CI** (`B1_REPORT.md` §9.3): add now or later, and action pinning (major versions vs commit SHA).
4. **Telemetry:** run `supabase telemetry disable` on this machine?
5. **Docker:** install Docker Desktop with WSL 2, or nominate another machine.
6. Open handoff items: D-4 (key names), D-5 (visual tests out of CI), D-6 (commit generated types), D-7 (branch protection), D-10 (CODEOWNERS).
