> **Superseded (2026-11-08):** this package is a historical record. Its embedded F-5 output source is obsolete. The current source-level review package is `docs/phase2/B1_POST_F5_INDEPENDENT_REVIEW.md`.

# Ceempod B1 Stage 3: independent review handoff

**Audience:** independent reviewer (ChatGPT). **Prepared by:** Claude Code, in the developer's local working tree, on 2026-11-08.
**Status:** Stage 3 (R-1 to R-5) is implemented in the working tree and **not committed**. B1 is **not complete**. Nothing in this handoff is a claim of independent verification: it reports the files and commands inspected and run here, and their actual output.

**About the brief:** the brief arrived cut off in section 5, at "Whether multiline string concatenation or", twice in a row. Sections 1–5 below follow the brief exactly as received. Section 5 completes the cut-off question with the natural reading, "…or encoded/obfuscated strings are detected". Sections 6–10 (R-4, regression, findings, limitations, confirmations) were added because a complete handoff needs them. They were not requested in the text received. If the full brief asked for something else, it is not covered yet.

**How to read the source:** every code block headed "complete source" is the file's exact content. It was inserted by a script that read the file from disk while this handoff was assembled, so it is not retyped or paraphrased. Line counts are given for each file.

---

## 1. Boundaries observed while preparing this handoff

- No application code was modified and no fixes were implemented. Findings in §8 are reported, not fixed.
- No packages were installed and no system settings were changed. Docker and WSL were not installed or started.
- No hosted Supabase project was contacted. No migrations were run. `db reset`, `test db` and `gen types` stayed inactive and were not run.
- No commit, push, PR, merge or deploy.
- No secret values are shown. In probe output, URL credentials are masked as `<userinfo>`. The only credentials in the embedded test sources are the well-known local Supabase defaults (`postgres:postgres`) and planted marker strings.
- The only file written in the repository by this task is this handoff document (`docs/phase2/B1_STAGE3_REVIEW_HANDOFF.md`). Probe scripts and outputs are in the session scratchpad, outside the repository.

---

## 2. Exact change inventory

**Commands run:**

```
git branch --show-current
git rev-parse HEAD
git merge-base HEAD origin/main
git status --porcelain=v1 -uall
git diff --name-status -M HEAD
git status --porcelain --ignored
```

| Item | Value |
|---|---|
| Current branch | `phase-2/b1-database-tooling` |
| HEAD | `2fbccf97a830dda2959a49390354cf137caa96bb` (no B1 commits exist; HEAD is the base) |
| Base commit | `2fbccf9`, which is `origin/main` as known locally (merge of PR #1, `phase-2/a-foundation`). No `git fetch` was run, so the remote may have moved. |
| Working tree | **Dirty**: 7 modified tracked files, 24 untracked files, 0 deleted, 0 renamed (`-M` reported none) |

**Modified tracked files (7), `git diff --numstat HEAD`:**

| File | Added | Removed |
|---|---|---|
| `.gitattributes` | +4 | −0 |
| `.gitignore` | +6 | −0 |
| `README.md` | +2 | −2 |
| `eslint.config.mjs` | +85 | −0 |
| `package-lock.json` | +1454 | −28 |
| `package.json` | +15 | −2 |
| `tsconfig.json` | +1 | −1 |

**Untracked (new) files (24), with line counts:**

| File | Lines |
|---|---|
| `.prettierignore` | 11 |
| `.prettierrc.json` | 8 |
| `docs/phase2/B1_CODE_REVIEW_PACKAGE.md` | 2069 |
| `docs/phase2/B1_REPORT.md` | 266 |
| `docs/phase2/B1_STAGE3_COMPLETION_REPORT.md` | 295 |
| `docs/phase2/B1_STAGE3_REMEDIATION_PROPOSAL.md` | 432 |
| `docs/phase2/B1_STAGE3_REVIEW_HANDOFF.md` | this file |
| `scripts/db/assert-local.mjs` | 239 |
| `scripts/db/check-no-hosted.mjs` | 266 |
| `scripts/db/cli-policy.mjs` | 417 |
| `scripts/db/hosted-patterns.mjs` | 70 |
| `scripts/db/local-config.mjs` | 56 |
| `scripts/db/run-supabase.mjs` | 43 |
| `scripts/lint/ceempod-plugin.mjs` | 311 |
| `supabase/.gitignore` | 8 |
| `supabase/config.toml` | 423 |
| `tests/db/guards/assert-local-canonical.test.mjs` | 176 |
| `tests/db/guards/assert-local.test.mjs` | 158 |
| `tests/db/guards/check-no-hosted-coverage.test.mjs` | 227 |
| `tests/db/guards/check-no-hosted.test.mjs` | 135 |
| `tests/db/guards/run-supabase.test.mjs` | 402 |
| `tests/db/helpers/hosted-samples.mjs` | 51 |
| `tests/rules/service-role.test.mjs` | 239 |
| `vitest.config.ts` | 19 |

**Generated or temporary (ignored by Git, not part of the change):**

- `.next/`
- `next-env.d.ts`
- `node_modules/`
- `supabase/.temp/`
- `tsconfig.tsbuildinfo`

- `supabase/.temp/` holds a single empty file, `cli-latest`, written by `supabase init` at 08:18 on 2026-11-08. There is no `project-ref` link file.
- `.next/`, `next-env.d.ts` and `tsconfig.tsbuildinfo` are build output.
- `git status --ignored` printed one warning, "Filename too long", for a deep path under `.next/server/route-cache/`. That path is build cache only.

**Generated but tracked as part of the change:**
- `supabase/config.toml` and `supabase/.gitignore` were generated by `supabase init`, then edited as documented in B1.
- `package-lock.json` was regenerated by the B1 dependency install. Stage 3 added no dependencies.

**Review documents in the working tree (all untracked):**
- `docs/phase2/B1_CODE_REVIEW_PACKAGE.md`: the Stage 2 snapshot. It is **outdated for Stage 3**: its source listings predate R-1 to R-5.
- `docs/phase2/B1_STAGE3_REMEDIATION_PROPOSAL.md`: the Stage 3 design.
- `docs/phase2/B1_STAGE3_COMPLETION_REPORT.md`: the Stage 3 completion report.
- `docs/phase2/B1_REPORT.md`: the B1 report, with a Stage 3 pointer.
- `docs/phase2/B1_STAGE3_REVIEW_HANDOFF.md`: this file, new.

**No application, landing-page, styling or product change.** All 7 modified tracked files are configuration or documentation (`.gitattributes`, `.gitignore`, `README.md` status line, `eslint.config.mjs`, `package.json`, `package-lock.json`, `tsconfig.json`). No file under `app/`, `components/`, `features/`, `lib/`, `styles/`, `public/` or `legacy/` appears in `git status`.

`eslint.config.mjs` adds lint rules for application code (§6). They affect linting only, not runtime behaviour, and `npm run lint` passes with 0 problems. The visual regression suite reported byte-identical screenshots earlier in this session (§7).

---

## 3. R-5: canonical URL guard

### 3.1 Complete source: `scripts/db/assert-local.mjs` (URL validation and parser agreement)

Complete source, `scripts/db/assert-local.mjs` (239 lines):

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

### 3.2 Complete source: `scripts/db/local-config.mjs` (the port source the guard depends on)

Complete source, `scripts/db/local-config.mjs` (56 lines):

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

### 3.3 Complete source: R-5 test file `tests/db/guards/assert-local-canonical.test.mjs`

Complete source, `tests/db/guards/assert-local-canonical.test.mjs` (176 lines):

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

The earlier V4 suite, `tests/db/guards/assert-local.test.mjs` (30 tests), also exercises this module. It was unchanged in Stage 3 and is embedded in §9.

### 3.4 "Both parser-agreement checks"
The guard parses every value **twice**, independently:
1. `parseStrict(value, cls)`: a hand-written grammar applied to the original string.
2. The WHATWG `URL` parser (`new URL(value)`).

There is **one** agreement function, `parsersAgree(value, strict)`, used for **both URL classes** (API and database). It requires the two parses to match on protocol, hostname, port text, user name, password, path, query and fragment (the fragment must be empty). If `new URL` throws, that counts as disagreement, and the error is swallowed so the input is never printed.

### 3.5 Accepted hosts and ports
- **Hosts:** exactly `127.0.0.1`, `localhost` or `[::1]`, matched by `CANONICAL_HOST_PORT`, which is case-sensitive.
- **Port:**
  - must be written in canonical form (`[1-9][0-9]{0,4}`, so no leading zero and no port 0), must be ≤ 65535, and must always be present;
  - must equal the configured port for the expected service in `supabase/config.toml`: API 54321, DB 54322, Studio 54323, mail 54324.
  - An API-class variable that is not the base URL (`service: 'any'`) may use the API, Studio or mail port.
- **Schemes:** `http` and `https` for API URLs; `postgres` and `postgresql` for database URLs. They must be lower case, because `STRICT_URL` only matches `[a-z]`.
- **API paths:** the base URL may have only `''` or `/`. Other API-class variables may have a plain service path (`^(/[A-Za-z0-9._~-]+)*/?$`) with no `.` or `..` segments.
- **Database:** the path must be exactly `/postgres`; the only query allowed is `sslmode=disable`, at most once.
- **Credentials:** never allowed in API URLs. In database URLs they are allowed only with a non-empty user name and the `USERINFO` character set, which includes `%` (percent-encoded passwords).

Actual probe results (`checkUrl`, this session):

```text
ACCEPTED | http://127.0.0.1:54321 | local
ACCEPTED | http://localhost:54321/ | local
ACCEPTED | http://[::1]:54321 | local
ACCEPTED | https://127.0.0.1:54321 | local
ACCEPTED | postgresql://<userinfo>@127.0.0.1:54322/postgres | local
ACCEPTED | postgres://<userinfo>@[::1]:54322/postgres?sslmode=disable | local
ACCEPTED | postgresql://127.0.0.1:54322/postgres | local
ACCEPTED | postgresql://<userinfo>@127.0.0.1:54322/postgres | local
refused  | http://127.0.0.1:80 | port does not match supabase/config.toml
refused  | http://[::1]:054321 | host or port is not in canonical local form
refused  | http://[0:0:0:0:0:0:0:1]:54321 | host or port is not in canonical local form
refused  | HTTP://127.0.0.1:54321 | malformed or ambiguous URL
refused  | postgresql://<userinfo>@127.0.0.1:54322/postgres | credentials contain characters that are not allowed
refused  | postgresql://<userinfo>@127.0.0.1:54322/postgres?sslmode | query parameter "sslmode" is not allowed
```

### 3.6 Raw input checks before parsing
In `parseStrict`, in this order, on the original string:
1. empty, or not a string → refused;
2. any character outside `\x21-\x7e` (spaces, tabs, control characters, non-ASCII) → refused;
3. any `\` → refused;
4. any `#` → refused (fragments);
5. `STRICT_URL` must match the whole string, `scheme://authority[/path][?query]` → otherwise refused;
6. the scheme must belong to the class;
7. `@` count: API > 0 → refused; database > 1 → refused; database = 1 → user info must match `USERINFO`;
8. host:port must match `CANONICAL_HOST_PORT` exactly, and the port must be ≤ 65535.

`checkUrl` then checks the port against the config, then path and query, and only after that calls `parsersAgree`.

### 3.7 IPv6 brackets
The only IPv6 form accepted is the literal text `[::1]`, brackets included, as part of `CANONICAL_HOST_PORT`. WHATWG reports `hostname` **with brackets** (`[::1]`) for both `http` and `postgresql` (verified in §3.8), and `parsersAgree` compares against `strict.host`, which also includes the brackets.

These are refused at the strict stage:
- `[0:0:0:0:0:0:0:1]`;
- IPv4-mapped forms (`[::ffff:127.0.0.1]`);
- zone IDs;
- `[::1]` with a leading-zero port.

### 3.8 Do both URL classes genuinely parse the same authority?
**Not in the same way. This is reported here as finding F-4 (§8).** Actual WHATWG output this session:

```text
http://127.0.0.1:54321 -> hostname=127.0.0.1 port=54321 user=
http://[::1]:54321 -> hostname=[::1] port=54321 user=
http://localhost:54321 -> hostname=localhost port=54321 user=
postgresql://<userinfo>@127.0.0.1:54322/postgres -> hostname=127.0.0.1 port=54322 user=<set>
postgresql://<userinfo>@[::1]:54322/postgres -> hostname=[::1] port=54322 user=<set>
postgresql://<userinfo>@LOCALHOST:54322/postgres -> hostname=LOCALHOST port=54322 user=<set>
postgresql://<userinfo>@2130706433:54322/postgres -> hostname=2130706433 port=54322 user=<set>
http://2130706433:54321 -> hostname=127.0.0.1 port=54321 user=
http://LOCALHOST:54321 -> hostname=localhost port=54321 user=
```

- **`http`/`https` are special schemes.** WHATWG normalises the host (lower case, decimal/hex IPv4 → dotted form, percent-decoding). So for API URLs, agreement is a real second opinion. Note that WHATWG on its own would turn `LOCALHOST` into `localhost` and `2130706433` into `127.0.0.1`. The strict grammar refuses those before agreement is reached.
- **`postgres`/`postgresql` are non-special schemes.** WHATWG treats the host as **opaque text**: no case folding, no IPv4 parsing, no decoding (`LOCALHOST` and `2130706433` pass through unchanged). For database URLs, agreement therefore only confirms the *structural* split (where user info, host, port, path and query begin and end). **The strict grammar is the only canonical-host check for database URLs.** No bypass was found in this session: every non-canonical database form tried was refused by the strict stage. But the "independent second parser" adds less for the database class than for the API class.

### 3.9 Rejection matrix (as implemented; each row has a test in §3.3 or §9)

| Form | API | DB | Rejected by |
|---|---|---|---|
| Credentials (`user:pass@`) | refused | allowed only with canonical host, configured port and `USERINFO` characters; empty user refused | `@` count / `USERINFO` |
| Fragment `#…`, including an empty `#` | refused | refused | raw `#` check |
| Backslash anywhere | refused | refused | raw `\` check |
| Encoded host (`%31%32%37.0.0.1`, `local%68ost`) | refused | refused | `%` cannot match `CANONICAL_HOST_PORT` |
| Decimal, hex, octal, short or zero-padded IPv4, `0.0.0.0` | refused | refused | `CANONICAL_HOST_PORT` |
| Uppercase or mixed-case host | refused | refused | `CANONICAL_HOST_PORT` (case-sensitive) |
| Other IPv6 spellings, mapped IPv4, zone IDs | refused | refused | `CANONICAL_HOST_PORT` |
| Subdomains (`a.localhost`), trailing dot | refused | refused | `CANONICAL_HOST_PORT` |
| Unexpected scheme (`ftp`, `ws`, `file`, `jdbc:postgresql`, `HTTP`) | refused | refused | `SCHEMES` / `STRICT_URL` |
| Missing, leading-zero, out-of-range or unconfigured port | refused | refused | `CANONICAL_HOST_PORT` / config comparison |
| Whitespace, control or non-ASCII characters | refused | refused | raw character check |
| Query string | refused | only `sslmode=disable`, once | `checkUrl` |
| Path other than allowed | refused | anything but `/postgres` refused (including `%70ostgres`) | `checkUrl` |

### 3.10 Test commands and actual results (this session)

```text
$ npx vitest run --project db tests/db/guards/assert-local-canonical.test.mjs
 Test Files  1 passed (1)
      Tests  69 passed (69)
   Duration  1.14s (import 41%, tests 26%, transform 20%, worker 13%)
exit code: 0
```

```text
$ npx vitest run --project db tests/db/guards/assert-local.test.mjs
 Test Files  1 passed (1)
      Tests  30 passed (30)
   Duration  1.65s (tests 79%, import 11%, transform 7%, worker 3%)
exit code: 0
```

---

## 4. R-1: Supabase CLI execution wrapper

### 4.1 Complete source: pure command-policy module `scripts/db/cli-policy.mjs`
This module holds the allowlist, environment validation (`dangerousEnvNames`), child-environment construction (`buildChildEnv`), link-state detection, binary and version verification (`pinnedCliVersion`, `verifyCli`) and the full pre-flight (`prepareRun`). The brief's separate items "environment validation", "child-process environment construction" and "binary/version verification" are all in this file; no other module implements them.

Complete source, `scripts/db/cli-policy.mjs` (417 lines):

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
  status: {
    active: true,
    flags: {
      output: { aliases: ['-o'], value: oneOf('env', 'json', 'pretty') },
      'override-name': {
        aliases: [],
        value: (v) => /^[a-z]+(\.[a-z_]+)+=[A-Z][A-Z0-9_]*$/.test(v),
      },
    },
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

/**
 * Locates and verifies the platform CLI binary inside the repository's node_modules, without using any
 * environment override. Returns { ok, bin, version } or { ok:false, reason }.
 * `runVersion` executes `<bin> --version` with the isolated environment and compares the output.
 */
export function verifyCli(
  root,
  { runVersion = true, platform = process.platform, arch = process.arch } = {},
) {
  let pinned;
  try {
    pinned = pinnedCliVersion(root);
  } catch (e) {
    return { ok: false, reason: e.message };
  }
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
      const r = spawnSync(real, ['--version'], {
        cwd: root,
        env: buildChildEnv(process.env),
        encoding: 'utf8',
        shell: false,
        windowsHide: true,
        timeout: 30000,
      });
      const out = (r.stdout || '').trim();
      if (r.status !== 0 || out !== pinned)
        return { ok: false, reason: `CLI reported an unexpected version (expected ${pinned})` };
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
  return { ok: true, bin: cli.bin, childEnv: buildChildEnv(env) };
}
```

### 4.2 Complete source: executable wrapper `scripts/db/run-supabase.mjs`

Complete source, `scripts/db/run-supabase.mjs` (43 lines):

```js
// Runs the pinned local Supabase CLI for the prescribed npm scripts (Phase 2 B1; hardened in Stage 3, R-1).
//
// Before anything runs (scripts/db/cli-policy.mjs):
//   1. The arguments must match an explicit allowlist of local commands, flags and values. Unknown
//      commands, global flags, remote flags and unsafe combinations are refused. `db reset`, `test db` and
//      `gen types` are defined but not enabled.
//   2. Execution is refused if the environment contains variables that could redirect or authenticate the
//      CLI (SUPABASE_*, PG*, DATABASE_URL, a non-local DOCKER_HOST, DOCKER_CONTEXT). Only names are reported.
//   3. Execution is refused if a hosted project link file exists.
//   4. The platform CLI binary is located inside node_modules (no environment override), checked against
//      the pinned version, and asked for `--version`; any mismatch refuses.
// The CLI then runs with an explicit environment allowlist (nothing else inherited), shell disabled,
// telemetry opt-outs set. This protects the npm scripts only: anyone can still run the CLI by hand.
//
// Usage: node scripts/db/run-supabase.mjs <supabase arguments...>
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';
import { prepareRun } from './cli-policy.mjs';

function main() {
  const args = process.argv.slice(2);
  const plan = prepareRun({ args, env: process.env, root: ROOT });
  if (!plan.ok) {
    console.error(`run-supabase: ${plan.reason}`);
    process.exit(1);
  }
  const result = spawnSync(plan.bin, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: plan.childEnv,
    shell: false,
    windowsHide: true,
  });
  if (result.error) {
    console.error(`run-supabase: could not start the CLI (${result.error.code ?? 'error'}).`);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
```

### 4.3 Complete source: R-1 test file `tests/db/guards/run-supabase.test.mjs`

Complete source, `tests/db/guards/run-supabase.test.mjs` (402 lines):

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
  test('status with each output format and an override', () => {
    ok(['status']);
    for (const o of ['env', 'json', 'pretty']) {
      ok(['status', '-o', o]);
      ok(['status', `--output=${o}`]);
    }
    ok(['status', '-o', 'env', '--override-name', 'api.url=NEXT_PUBLIC_SUPABASE_URL']);
    ok(['status', '--override-name=api.url=NEXT_PUBLIC_SUPABASE_URL', '-o', 'env']);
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

describe('link state and binary verification', () => {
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
    const r = verifyCli(ROOT);
    expect(r.ok).toBe(true);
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

The fragment-built sample values the tests import come from `tests/db/helpers/hosted-samples.mjs`, embedded in §5.4.

### 4.4 Every allowed command, flag and value

**Active commands.** Each flag takes exactly one value, may appear once, and may be written `--flag value` or `--flag=value`. Short aliases are accepted only on their own (`-x value`), not clustered.

| Command | Positionals | Flag (alias) | Allowed values | npm script |
|---|---|---|---|---|
| `start` | none | `--exclude` (`-x`) | comma-separated subset of `gotrue, realtime, storage-api, imgproxy, kong, mailpit, postgrest, postgres-meta, studio, edge-runtime, logflare, vector, supavisor`; not empty | `db:start` (no flags) |
| `stop` | none | none | none | `db:stop` |
| `status` | none | `--output` (`-o`) | `env`, `json`, `pretty` | `db:status` (no flags) |
| | | `--override-name` | `^[a-z]+(\.[a-z_]+)+=[A-Z][A-Z0-9_]*$` (for example `api.url=NEXT_PUBLIC_SUPABASE_URL`), once only | |
| `db lint` | none | `--schema` (`-s`) | comma-separated subset of `public, private, audit` | `db:lint` (no flags) |
| | | `--level` | `warning`, `error` | |
| | | `--fail-on` | `none`, `warning`, `error` | |
| `migration new` | exactly 1: `^[a-z0-9][a-z0-9_]{0,62}$` | none | none | `db:migration:new` (name supplied by the user) |
| `--version` | – | only as the single argument | – | – |
| `--help` | – | only as the single argument | – | – |

**Inactive commands (Decision 4).** These are defined, never enabled, and not run in this session.

| Command | Specification (applies only once activated) | Marked |
|---|---|---|
| `db reset` | no flags, no positionals | `destructive: true`, with the note that activation must add a separate confirmation safeguard |
| `test db` | 0–50 paths, each resolving (realpath, symlinks followed) inside `supabase/tests/` and existing | – |
| `gen types` | `--lang typescript`; `--schema` (`-s`) `public`; `--query-timeout` `1s`–`120s` | – |

**What prevents their execution:**
- `validateArgs` returns `{ ok:false, reason: 'command "…" is defined but not enabled (requires Docker and verified database prerequisites)' }` whenever `spec.active` is false.
- The only bypass is the `includeInactive` option. `prepareRun` calls `validateArgs(args, { root })` and never passes it, and `run-supabase.mjs` only calls `prepareRun`. So activation requires a source change to `COMMANDS` (`active: true`), which would be visible in review.
- No npm script calls these commands. This is tested: "every script that calls run-supabase.mjs validates".
- Remote-targeting flags are refused before command lookup (§4.5), so even an activated entry could not take `--linked` and similar flags.

### 4.5 How each threat is prevented

| Threat | Mechanism (all in `validateArgs` or `prepareRun`) |
|---|---|
| **Remote commands** | Only commands present in `COMMANDS` are accepted. Everything else is refused: `link`, `login`, `db push`, `functions deploy`, `secrets`, `projects`, `orgs`, `branches`, `backups`, `domains`, `sso`, `storage`, `inspect`, `migration list`/`repair`/`up`/`fetch`, `seed`, `config push`, `bootstrap` and any unknown command. |
| **Remote and global flags** | `REMOTE_OR_GLOBAL_FLAGS` is checked against every argument before command lookup (exact match or `flag=` prefix): the remote, db-url, linked and project-ref flags, `--password`, `-p`, `--workdir`, `--profile`, `--yes`, `--debug`, `--experimental`, `--network-id`, `--dns-resolver`, `--agent`, `--output-format`, `--log-level`, `--wizard`, `--completions`. The flag names are built from fragments in the source so the hosted scanner does not flag the file itself. |
| **Unknown flags, abbreviations, case variants** | A long flag must be a key of that command's `flags`. Abbreviations (`--rem`) and case variants (`--REMOTE`) are not keys, so they are refused. The CLI itself also rejects abbreviations (B1 Stage 2 evidence). |
| **Unsafe combinations and malformed input** | All of these are refused: `--` separator; empty arguments; control characters; repeated flags; missing values; values starting with `-`; clustered or `-x=` short flags (malformed); wrong positional counts; `--version`/`--help` combined with anything; flags not listed for that command. |
| **Redirecting environment variables** | `dangerousEnvNames(process.env)` refuses execution (Decision 2: refuse, not strip) if any of these is present: any `SUPABASE_*` except `SUPABASE_TELEMETRY_DISABLED` (this covers `SUPABASE_CLI_BINARY_OVERRIDE`, `SUPABASE_DB_URL`, `SUPABASE_WORKDIR`, `SUPABASE_PROFILE` and the access token); `PG[A-Z]*`; `DATABASE_URL`; `DOCKER_HOST` unless it is a local `npipe:` or `unix:` path; `DOCKER_CONTEXT`. Names are matched case-insensitively. Only names and reasons are printed. |
| **Inherited parent variables** | `buildChildEnv` copies **only** `CHILD_ENV_ALLOWLIST` names (matched case-insensitively), then forces `SUPABASE_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1`. The child receives `env: plan.childEnv`, not `process.env`. Evidence: 116 parent variables became 25 in the child (completion report §5). |
| **Arbitrary binary substitution** | The wrapper does **not** use the npm launcher (`node_modules/supabase/dist/supabase.js`, which honours `SUPABASE_CLI_BINARY_OVERRIDE`), `PATH`, `npx` or `require.resolve`. See §4.6. |
| **Linked-project execution** | Execution is refused if `supabase/.temp/project-ref` exists (`linkStatePresent`). Remote-targeting flags are refused, and `link` is not an allowed command. |
| **Shell interpretation** | `spawnSync(plan.bin, args, { shell: false, windowsHide: true, stdio: 'inherit', cwd: ROOT, env: plan.childEnv })`, and the same for the `--version` check. On Windows the target is a `.exe`, not a `.bat` or `.cmd`, so `cmd.exe` is never involved in argument parsing. |

**Order in `prepareRun`:** arguments → environment → link state → binary verification. The binary is therefore never started (not even for `--version`) when arguments, environment or link state are refused. A test proves this: "prepareRun refuses before touching the binary and reports names only".

### 4.6 How the CLI executable is verified
The mechanism is **an absolute path built from the repository root, plus package metadata and version checks**. It is not `require.resolve`, `PATH` lookup or the npm launcher.

1. `ROOT` comes from the location of `local-config.mjs` (`fileURLToPath(import.meta.url)` → `../..`), not from the current directory.
2. `pinnedCliVersion(ROOT)`: `package.json` `devDependencies.supabase` must be an exact `x.y.z` (currently `3.0.0`); a range such as `^3.0.0` is refused.
3. `node_modules/supabase/package.json` `version` must equal the pin.
4. The platform package `node_modules/@supabase/cli-<platform>-<arch>/package.json` (on this machine `cli-windows-x64`) must have exactly that `name` and the pinned `version`.
5. The binary path is `…/@supabase/cli-<suffix>/bin/supabase(.exe)`. Its `realpathSync` must be a regular file **inside the realpath of `node_modules`**, so a symlink pointing outside is refused.
6. That realpath is executed with `--version` in the isolated environment (30 s timeout). The trimmed output must equal the pin.
7. `run-supabase.mjs` then executes **that same realpath**.

**What it does not do:** it does not hash the binary (download integrity relies on npm's lockfile `integrity` at install time), and there is a time-of-check/time-of-use window between step 6 and the real run (§8, F-9).

### 4.7 What happens if the CLI version changes
| Change | Result |
|---|---|
| Installed package ≠ `package.json` pin (for example `npm install` resolved something else) | **Refused** ("installed supabase package X differs from pinned Y") |
| Platform package version ≠ pin | **Refused** |
| Binary `--version` output ≠ pin | **Refused** |
| `package.json` pin becomes a range | **Refused** |
| **Pin and install are both deliberately bumped to a new exact version, for example 3.1.0** | **Accepted.** The new binary would run under the allowlist written and verified for 3.0.0. Nothing in `cli-policy.mjs` ties the policy to a reviewed version: the only `3.0.0` in that file is in a comment (line 4, verified with `grep`). This falls short of the authorisation's "fail closed on unknown CLI versions or behavior". It is reported as finding **F-1**. The test named "a non-exact version pin is refused (fail closed on unknown versions)" only covers non-exact pins. |

### 4.8 Test command and actual result (this session)

```text
$ npx vitest run --project db tests/db/guards/run-supabase.test.mjs
 Test Files  1 passed (1)
      Tests  186 passed (186)
   Duration  8.14s (tests 97%, import 1%, transform 1%)
exit code: 0
```

---

## 5. R-2/R-3: hosted-reference scanner

### 5.1 Complete source: scanner `scripts/db/check-no-hosted.mjs`

Complete source, `scripts/db/check-no-hosted.mjs` (266 lines):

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

### 5.2 Complete source: patterns `scripts/db/hosted-patterns.mjs`

Complete source, `scripts/db/hosted-patterns.mjs` (70 lines):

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
  // Stage 3 (R-3): reusable workflows that inherit every repository secret.
  {
    name: 'workflow-inherited-secrets',
    re: new RegExp(`^\\s*${['secr', 'ets'].join('')}\\s*:\\s*${['inh', 'erit'].join('')}\\b`),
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
];

/** The file the CLI writes when a project is linked. Its existence fails the scan. */
export const LINK_STATE_FILE = [S, '.temp', ['project', '-ref'].join('')].join('/');
```

### 5.3 Complete source: tests
`tests/db/guards/check-no-hosted-coverage.test.mjs` (new in Stage 3):

Complete source, `tests/db/guards/check-no-hosted-coverage.test.mjs` (227 lines):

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

describe('R-3: encodings and binary files', () => {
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

describe('R-3: bracket secrets, inherited secrets, joined strings', () => {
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
```

`tests/db/guards/check-no-hosted.test.mjs` (V5; the Stage 2 wrapper tests were removed, and the self-scan file list was extended):

Complete source, `tests/db/guards/check-no-hosted.test.mjs` (135 lines):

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

### 5.4 Complete source: shared sample helper `tests/db/helpers/hosted-samples.mjs`

Complete source, `tests/db/helpers/hosted-samples.mjs` (51 lines):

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

### 5.5 Discovery
- **Tracked and untracked, non-ignored files:**
  - `gitFiles(root)` first runs `git rev-parse --show-toplevel`. It requires the toplevel's realpath to equal the root's realpath (compared case-insensitively). This stops a scan rooted in a subfolder from silently using the parent repository's listing.
  - It then runs `git ls-files -z --cached --others --exclude-standard`: tracked files (`--cached`) plus untracked files not excluded by `.gitignore`, `.git/info/exclude` or the global excludes file (`--others --exclude-standard`). Output is NUL-separated, so unusual filenames are safe.
  - `shell: false` is used throughout, with a 64 MB output buffer.
- **Outside a Git work tree,** or if `git` fails, a filesystem walk is used, with the same exclusions. In that mode ignored files **are** scanned, because `.gitignore` is not read.
- **Ignored `.env*` files:**
  - `localEnvFiles(root)` lists the root folder and `supabase/` directly, whatever Git says. Any regular file matching `^(supabase/)?\.env(\..+)?$` is added, for example `.env`, `.env.local`, `.env.production`, `.env.example`, `supabase/.env` and `supabase/.env.local`.
  - For these files, findings carry `line: null`, and output reads `<file> (environment file)  pattern "<name>"`.
  - **No line number and no matched text** are printed or returned for any file. The file list (`envFiles`) shows names only.
  - Tests plant marker values in env files and assert that neither the CLI output nor `JSON.stringify(scan())` contains them.
- **Not covered:** `.env*` files in other folders (for example `app/.env.local`) are found only if Git does not ignore them. When they are found, they are reported like ordinary files, with line numbers but still without matched text. This is limitation F-8.

### 5.6 Included and excluded
- **Included:** every discovered file not excluded below. That covers all extensions and all top-level folders, including root `proxy.ts` and `middleware.ts`, `styles/`, `public/` (text, SVG), `.github/**` (including Markdown), `supabase/**` (config, future migrations and functions) and newly created folders.
- **Excluded by `EXCLUSIONS`** (printed on every run):
  - `docs/` and root-level `*.md` (documentation names forbidden commands on purpose);
  - `legacy/`;
  - any `node_modules` or `.git` path segment;
  - `.next/`;
  - `supabase/.temp/` and `supabase/.branches/` (link state is checked separately).
- **Binary by extension (listed, not scanned):** `png jpg jpeg gif webp ico woff woff2 ttf otf pdf zip gz`.
- **Real repository this session:** discovery `git`, **152** files in scope, 0 local environment files, 24 binary files (fonts and screenshot baselines), 0 findings. The completion report said 150; the two added since are `scripts/lint/ceempod-plugin.mjs` and `tests/db/guards/check-no-hosted-coverage.test.mjs`. The handoff and completion report are under `docs/`, which is excluded.

### 5.7 UTF-16, binary and unreadable files
`decode(buf)`:
- UTF-8 BOM → UTF-8; `FF FE` → UTF-16LE; `FE FF` → UTF-16BE;
- no NUL byte → UTF-8;
- otherwise, in the first 4096 bytes, if ≥ 90 % of byte pairs have NUL at the odd offset → UTF-16LE, or at the even offset → UTF-16BE;
- otherwise binary.

Binary files are listed in `skipped` with the reason `binary file type` or `binary content`. The list is printed with `--verbose`; otherwise a count and a hint are printed.

Read errors are listed as `could not read <file> (<code>)` and **fail the run** (exit 1). Scanner crashes exit 2 with the error code only.

### 5.8 Patterns detected (names as reported)
Each one runs on every line, and again on the line after `'a' + 'b'` joins:

| Pattern | Scope | Matches |
|---|---|---|
| `cli-link-command`, `cli-login-command`, `cli-db-push-command` | all | product name + `link`/`login`; `db push` |
| `cli-linked-flag`, `cli-db-url-flag`, `cli-remote-flag` | all | the hosted-targeting CLI flags |
| `hosted-domain`, `hosted-dashboard` | all | hosted domain (case-insensitive); dashboard URL |
| `access-token-variable`, `db-password-variable` | all | the access-token and DB-password variable names |
| `project-reference` | all | a 20-letter ID after a project-ref flag or a `project_id = "…"` key |
| `secret-named-for-supabase` (×2) | all | `secrets.SUPABASE…` and **bracket** `secrets['SUPABASE…']` |
| `workflow-secret-other-than-github-token` | workflows | `${{ secrets.X }}` where X ≠ `GITHUB_TOKEN` |
| `workflow-secret-bracket-other-than-github-token` | workflows | `${{ secrets['X'] }}` / `["X"]` with any spacing, except `GITHUB_TOKEN` |
| `workflow-inherited-secrets` | workflows | a line `secrets: inherit` (unquoted) |
| link state | – | `supabase/.temp/project-ref` exists |

"Workflows" means files under `.github/workflows/`. The repository has no workflow files today (static CI is not yet implemented).

### 5.9 Multiline concatenation and encoded or obfuscated strings
**Not detected.** Joining works only on one line, for adjacent literals separated by `+`. Actual probes this session (temporary folders):

```text
DETECTED | secrets: inherit (unquoted) | workflow-inherited-secrets
MISSED   | secrets: "inherit" (quoted) | 
MISSED   | secrets: 'inherit' (single-quoted) | 
MISSED   | flow mapping { secrets: inherit } | 
MISSED   | ${{ toJSON(secrets) }} | 
MISSED   | ${{ format(..., secrets.X) }} | 
MISSED   | ${{ x && secrets.X }} | 
MISSED   | ${{ secrets.GITHUB_TOKEN }} (allowed) | 
MISSED   | hosted domain via template interpolation | 
MISSED   | hosted domain with \x escape | 
MISSED   | hosted domain base64 | 
DETECTED | nested env file app/.env.local | hosted-domain
```

- Multiline `'…' +\n '…'`: **missed** (covered by a documented-limit test in §5.3).
- Template interpolation, `\x` escapes and base64: **missed**. Any text built at run time is missed too. The repository's own guard sources rely on fragment-building for exactly this reason.
- Workflow forms **missed**, all new in this handoff and reported as finding F-3:
  - quoted `secrets: "inherit"` and `secrets: 'inherit'`;
  - flow mapping `{ secrets: inherit }`;
  - `${{ toJSON(secrets) }}` (dumps every secret);
  - secrets used anywhere other than first in the expression (`format('{0}', secrets.X)`, `a && secrets.X`).
- The "allowed" `${{ secrets.GITHUB_TOKEN }}` row reads MISSED because it is correctly *not* flagged.

### 5.10 Test commands and actual results (this session)

```text
$ npx vitest run --project db tests/db/guards/check-no-hosted.test.mjs
 Test Files  1 passed (1)
      Tests  20 passed (20)
   Duration  8.31s (tests 98%, import 1%, transform 1%)
exit code: 0
```

```text
$ npx vitest run --project db tests/db/guards/check-no-hosted-coverage.test.mjs
 Test Files  1 passed (1)
      Tests  14 passed (14)
   Duration  13.02s (tests 99%, import 1%)
exit code: 0
```

```text
$ npm run db:guard
db:guard: discovery: git; 152 files in scope in the repository, including 0 local environment file(s).
db:guard: not scannable (binary, listed not scanned): 24 (use --verbose to list).
db:guard: excluded: docs/: documentation may name forbidden commands; root-level Markdown documentation (README, AGENTS, audit and reports); legacy/: frozen Phase 0 static page, no database code; third-party code and Git internals; build output; CLI working state (link state is checked separately).
db:guard: no hosted references found.
exit code: 0
```

---

## 6. R-4: lint controls (added; not in the received brief text)

### 6.1 Complete source: `eslint.config.mjs`

Complete source, `eslint.config.mjs` (101 lines):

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

### 6.2 Complete source: `scripts/lint/ceempod-plugin.mjs`

Complete source, `scripts/lint/ceempod-plugin.mjs` (311 lines):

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

### 6.3 Complete source: `tests/rules/service-role.test.mjs`

Complete source, `tests/rules/service-role.test.mjs` (239 lines):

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

### 6.4 Summary
- **Pattern:** the core `no-restricted-syntax` selectors (identifier, string, template) now match `SERVICE_?ROLE` case-insensitively. This is wider than B1 Stage 1.
- **`ceempod/no-restricted-static-string`:** finds the same text when it is assembled from parts known when the file is read: `+`, `[…].join()`, `.concat()`, templates whose parts are known, and `const` variables in the same file. The outermost expression is reported.
- **`ceempod/no-restricted-module`:**
  - Everywhere: the admin module through `import`, `export … from`, `import()`, `require()` and assembled specifiers.
  - In application code, also `scripts/db/**` and `@/scripts/**`, and non-static `import()`/`require()` specifiers.
- **`ceempod/no-dynamic-env`:** application code only (`app/`, `components/`, `features/`, `lib/`, `proxy.ts`, `middleware.ts`, `instrumentation*.ts`). It allows only `process.env.NAME` or `process.env['NAME']` with a fixed name. Computed names, bulk or whole-object use, aliasing, destructuring, global-object access, and importing `process` are flagged.
- **Exemptions by exact path:**
  - the two B1 tooling scripts: both text rules off;
  - `eslint.config.mjs`: the assembled-text rule off.
- **Documented limits:** values built at run time; imported constants; `eval`; un-linted folders (`tests/`, `legacy/`); application folders not in the explicit list; `next.config.ts`.

### 6.5 Test command and actual result (this session)

```text
$ npm run test:rules
ℹ tests 65
ℹ suites 0
ℹ pass 65
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
exit code: 0
```

`npm run lint` exit 0 with no output, so no problems.

---

## 7. Regression results

**Re-run while preparing this handoff (2026-11-08):**

| Command | Result |
|---|---|
| `npm run test:guards` | 5 files, **319/319** passed |
| `npm run test:rules` | **65/65** passed |
| `npm run lint` | exit 0, no problems |
| `npm run typecheck` | exit 0 |
| `npm run format:check` | all matched files use Prettier style |
| `npm run db:guard` | no hosted references found (152 files) |

Raw output:

```text
$ npm run test:guards
 Test Files  5 passed (5)
      Tests  319 passed (319)
   Duration  15.55s (tests 97%, import 2%, transform 1%)
exit code: 0
```

**Run earlier in this session, during the Stage 3 completion step, and not re-run for this handoff.** No code changed after that run; only documentation was added.

| Command | Result |
|---|---|
| `npm run test:unit` | 12/12 |
| `npm run test:checks` | 47 passed, 0 failed, 0 warnings |
| `npm run test:app` | 75 passed, 0 failed |
| `npm run test:visual` | all screenshots match (byte-identical) |
| `npm run build` | exit 0 |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit` | 8 moderate (the same `minimatch` advisory through `eslint-config-next`; unchanged since before B1) |

Environment: Node v24.21.0, Vitest 5.1.0, Windows 11 (win32-x64).

---

## 8. Findings from preparing this handoff (reported, NOT fixed)

These were found by reading the sources and running read-only probes in temporary folders. None was fixed, because the brief forbids additional fixes. The severity labels are the preparer's suggestion; please confirm or adjust them.

| ID | Area | Finding | Suggested severity |
|---|---|---|---|
| **F-1** | R-1 | **The CLI version is bound to `package.json`, not to the reviewed policy.** A deliberate bump of both pin and install to a new exact version would run the new CLI under the 3.0.0 allowlist. Missing: a `VERIFIED_CLI_VERSION` constant in `cli-policy.mjs` that must equal the pin. | Medium: falls short of a mandatory safeguard ("fail closed on unknown CLI versions") |
| **F-2** | R-1 | **The Docker context from configuration files is not checked.** `DOCKER_HOST` and `DOCKER_CONTEXT` are checked as environment variables. But `DOCKER_CONFIG`, `HOME` and `USERPROFILE` are forwarded, and Docker's `config.json` `currentContext` can select a remote engine. Not exploitable today: there is no Docker on the machine. | Low–medium |
| **F-3** | R-3 | **Workflow secret patterns are incomplete:** quoted or flow-mapping `secrets: inherit`; `toJSON(secrets)`; secrets not first in a `${{ }}` expression (§5.9). No workflows exist yet. | Medium before static CI is added |
| **F-4** | R-5 | **The database-class parser agreement is structural only.** WHATWG treats `postgres:` hosts as opaque text (§3.8), so the strict grammar alone enforces the canonical host for database URLs. No bypass was found. | Low (informational) |
| **F-5** | R-1 | `db:status` runs `supabase status` with `stdio: 'inherit'`. Based on the CLI's documented behaviour, the output is expected to include the local stack's keys, including the local service-role key. This is **not verified here** (no Docker). It matters before `db:status` is used in CI logs. | Low (local demo keys), but relevant to the "no service-role in logs" rule |
| **F-6** | R-1, R-2 | Link-state detection checks only `supabase/.temp/project-ref`. Whether CLI 3.0.0 writes other link files (for example a pooler URL) was not verified. | Low |
| **F-7** | R-1 | Credentials the CLI stores in the user's home folder (after a manual `supabase login`) remain readable by the child (`HOME`/`USERPROFILE` are forwarded). Remote use is blocked by the argument policy instead. | Low (previously documented) |
| **F-8** | R-2 | Ignored `.env*` files outside the root and `supabase/` (for example `app/.env.local`) are not scanned. | Low |
| **F-9** | R-1 | No binary hash. There is a time-of-check/time-of-use window between `--version` verification and execution; this needs local write access to `node_modules`. | Low |
| **F-10** | R-5 | `urlVariables` does not recognise names like `PGHOST` or `SUPABASE_HOST` (carried over from Stage 2; the wrapper refuses those variables). | Low (previously documented) |

Probe outputs: `handoff-probes-out.txt` in the session scratchpad (not in the repository).

---

## 9. Supporting source not embedded above

`tests/db/guards/assert-local.test.mjs` (V4; unchanged in Stage 3):

Complete source, `tests/db/guards/assert-local.test.mjs` (158 lines):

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
```

`vitest.config.ts`:

Complete source, `vitest.config.ts` (19 lines):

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

`package.json` (scripts and pins):

Complete source, `package.json` (53 lines):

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

---

## 10. Remaining limitations, Docker blockers and confirmations

**Limitations:** §5.9, §6.4 and §8, plus completion report §9.

**Blocked by Docker (unchanged):**
- runner and role verification; default-ACL inspection; the baseline migration;
- pgTAP T1–T9; Vitest V1–V3, V6, V7;
- the fixture seed and `export-local-env.mjs`;
- activating `db reset`, `test db` and `gen types`;
- the CI database job;
- the acceptance criteria that depend on these.

**Open decisions carried from B1:** static CI; `supabase telemetry disable` (not run); D-3 privilege strategy and `auto_expose_new_tables` (both unchanged); D-4 to D-10.

**Confirmations (preparing this handoff):**
- No hosted Supabase service was contacted. The only CLI execution was `--version`, inside the R-1 test suite and the wrapper's own verification. Network traffic was not monitored.
- No Docker or WSL. No installs. No system or configuration changes.
- Git was used read-only: `branch`, `rev-parse`, `merge-base`, `status`, `diff`, `ls-files`, plus `git init`/`git add` inside temporary test folders created by the test suite.
- No commit, push, PR, merge or deploy.
- No secrets, tokens, environment values or private keys are included.

**Questions for the reviewer:**
1. Should F-1 (version binding) and F-3 (workflow patterns) be fixed before any commit, or tracked for the static-CI batch?
2. Should the wider lint pattern (`SERVICE_?ROLE`, case-insensitive) be kept?
3. Should the environment refusal policy (all `SUPABASE_*`) be revisited only when `db:test` and the CI database job are activated?
