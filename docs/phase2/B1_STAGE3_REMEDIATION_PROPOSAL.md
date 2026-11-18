# Ceempod Phase 2 B1, Stage 3: security remediation proposal (R-1 to R-5)

**Date:** 8 November 2026
**Status:** proposal for review. **No code has been changed.**
**Branch:** `phase-2/b1-database-tooling` at `2fbccf9`, uncommitted.
**Based on:**
- `docs/phase2/B1_CODE_REVIEW_PACKAGE.md` §5–§6 (the probes that found R-1 to R-5);
- new evidence gathered for this proposal: CLI help for every command in scope, the CLI binary's environment variables, and feasibility experiments for R-3 and R-4 (§7).

**Out of scope (unchanged):**
- D-3 and `auto_expose_new_tables`;
- static CI;
- Docker;
- any hosted Supabase connection;
- commits, pushes, merges and deploys.

Labels: **[FACT]** verified, **[TEST]** executed, **[ASSUMPTION]** unverified, **[DECISION]** needs approval.

---

## Summary

| ID | Finding | Proposed correction (one line) | Files |
|---|---|---|---|
| R-1 | Wrapper uses a blocklist | Explicit allowlist of local commands, each with its permitted flags, values and positional arguments. Deny everything else. Strip environment variables that can redirect the CLI. Refuse when link state is present. | `scripts/db/run-supabase.mjs`, new `scripts/db/cli-policy.mjs`, `tests/db/guards/run-supabase.test.mjs` (new; wrapper tests move out of `check-no-hosted.test.mjs`) |
| R-2 | Scanner covers a fixed list of directories | Git-aware discovery: all tracked files plus untracked-not-ignored files, plus ignored local `.env*` files. Documented exclusions only. | `scripts/db/check-no-hosted.mjs`, `tests/db/guards/check-no-hosted.test.mjs` |
| R-3 | Pattern and encoding gaps | Patterns for bracket secrets and `secrets: inherit`; a second matching pass over concatenation-joined text; UTF-8/UTF-16 decoding with byte-order-mark and heuristic detection; binary files listed rather than silently skipped | `scripts/db/hosted-patterns.mjs`, `scripts/db/check-no-hosted.mjs`, `tests/db/helpers/hosted-samples.mjs`, tests |
| R-4 | Lint rule can be bypassed | Add selectors for dynamic `import()`, `require()`, dynamic and bulk `process.env` access (app code only). Add a small in-config rule that statically evaluates literal concatenation, templates and `[...].join()`. Document what lint cannot catch, and the controls that cover it. | `eslint.config.mjs`, `tests/rules/service-role.test.mjs` |
| R-5 | URL guard accepts non-canonical forms | A strict raw parser that accepts only canonical spellings (`127.0.0.1`, `localhost`, `[::1]`; a decimal port with no leading zero), with no backslash, no fragment and no API user-info. Then require the WHATWG parser to agree, and fail closed on any disagreement. | `scripts/db/assert-local.mjs`, `tests/db/guards/assert-local.test.mjs` |

Supporting updates after implementation:
- `docs/phase2/B1_REPORT.md` and a regenerated `docs/phase2/B1_CODE_REVIEW_PACKAGE.md`;
- `package.json` only if a new test file needs a script (it does not: `test:guards` already globs `tests/db/guards`).

No new dependency is needed for any finding.

---

## R-1: Supabase CLI wrapper

### 1. Root cause
`run-supabase.mjs` decides by **denial**: it refuses a fixed set of first commands, the word `push`, and four flags, and allows everything else.

Three things follow:
- **Unlisted commands pass.** The Stage 2 probes confirmed that remote-only or hosted-capable commands pass: `functions deploy`, `backups`, `domains`, `sso`, `postgres-config`, `snippets`, `storage`, `seed`, `bootstrap`, `inspect`, `migration repair`. So do the global flags `--workdir` and `--profile`.
- **It validates single tokens, not combinations.** For example, `stop --no-backup` (deletes data volumes) passes.
- **It passes the full parent environment to the CLI.** The CLI binary reads about 80 `SUPABASE_*` variables [FACT, from the binary]. Several of them can plausibly redirect or authenticate a command without any flag: `SUPABASE_DB_URL`, `SUPABASE_POSTGRES_URL`, `SUPABASE_API_URL`, `SUPABASE_PROJECT_ID`, `SUPABASE_PROJECT_HOST`, `SUPABASE_PROFILE`, `SUPABASE_WORKDIR`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_REMOTES_*`, `SUPABASE_OTLP_ENDPOINT`/`SUPABASE_OTLP_HEADERS`, `SUPABASE_CA_SKIP_VERIFY`. The npm launcher also honours **`SUPABASE_CLI_BINARY_OVERRIDE`**, which replaces the CLI binary with any executable [FACT, read in `node_modules/supabase/dist/supabase.js`]. What each variable does is undocumented, so none may be assumed safe.

### 2. Proposed correction
Move the policy into a pure, testable module `scripts/db/cli-policy.mjs`. It exports `validate(args)` → `{ ok, reason }` and `childEnv(parentEnv)` → env. `run-supabase.mjs` becomes a thin runner.

**Allowlist.** Only these commands are accepted, with only the listed flags and values. Flag names and values come from the CLI 3.0.0 `--help` output [FACT].

| Command | Used by | Permitted flags and arguments | Explicitly refused although the CLI supports it |
|---|---|---|---|
| `start` | `db:start` | `--exclude`/`-x <list>`, where every item is in the verified container list (`gotrue, realtime, storage-api, imgproxy, kong, mailpit, postgrest, postgres-meta, studio, edge-runtime, logflare, vector, supavisor`) | `--ignore-health-check` (not needed) |
| `stop` | `db:stop` | none | `--no-backup` (deletes volumes), `--all` (other projects), `--project-id` |
| `status` | `db:status`, future export script | `--output`/`-o` ∈ {`env`, `json`, `pretty`}; `--override-name <key>=<NAME>` with key matching `^[a-z]+(\.[a-z_]+)+$` and NAME matching `^[A-Z][A-Z0-9_]*$` | other output formats |
| `db lint` | `db:lint` | `--schema`/`-s` with a comma list ⊆ {`public`, `private`, `audit`}; `--level` ∈ {`warning`, `error`}; `--fail-on` ∈ {`none`, `warning`, `error`} | `--remote` |
| `migration new` | `db:migration:new` | exactly one positional name matching `^[a-z0-9][a-z0-9_]{0,62}$` | everything else |
| `db reset` | future `db:reset` | none | `--remote`, `--sql-paths`, `--version`, `--last`, `--no-seed` (add only when a script needs it) |
| `test db` | future `db:test` | zero or more positional paths. Each must resolve, with `..` normalised, to inside `supabase/tests/`, must exist, and must not be a symlink that leaves that folder. | `--remote` |
| `gen types` | future `db:types` | `--lang typescript`; `--schema`/`-s` ⊆ {`public`}; `--query-timeout <n>s` with n from 1 to 120 | `--remote`, other languages and schemas |
| `--version`, `--help` | diagnostics | only as the sole argument | n/a |

**Denied by default:**
- Every other command and subcommand. From the CLI's own command list that includes: `backups`, `bootstrap`, `branches`, `completion`, `config`, `domains`, `encryption`, `feedback`, `functions`, `gen signing-key`/`bearer-jwt`, `init`, `inspect`, `issue`, `link`, `login`, `logout`, `migration list`/`repair`/…, `network-bans`, `network-restrictions`, `notebooks`, `orgs`, `postgres-config`, `projects`, `pull`, `secrets`, `seed`, `services`, `snippets`, `sso`, `ssl-enforcement`, `storage`, `telemetry`, `db push`/`pull`/`dump`/`diff`/`query`/`start`/`advisors`/`schema`.
- **All global flags:** `--workdir`, `--profile`, `--yes`, `--debug`, `--experimental`, `--network-id`, `--dns-resolver`, `--agent`, `--output-format`, `--log-level`, `--wizard`, `--completions`.
- **Any remote-targeting flag in any form**, as defence in depth even though no allowlisted entry permits it: `--remote`, `--remote=…`, `--db-url`, `--linked`, `--project-ref`, `--password`/`-p`.
- **Malformed input:**
  - the `--` separator;
  - a repeated flag;
  - a flag value given in a form the command does not declare;
  - a positional argument where none is allowed;
  - any argument containing control characters.

**Combination checks.** A command's arguments are parsed against its own specification as a whole:
- order-independent;
- each flag at most once;
- values validated per flag;
- positional count enforced.

So `stop --no-backup`, `db reset --version 1` and `status -o yaml` are refused even though each token is valid somewhere.

**Environment.** The child environment is the parent environment **minus**:
- every `SUPABASE_*` variable, including `SUPABASE_CLI_BINARY_OVERRIDE` and `SUPABASE_ACCESS_TOKEN`;
- every libpq variable (`PG*`, for example `PGHOST`, `PGPASSWORD`);
- `DATABASE_URL`.

**Plus** `SUPABASE_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1`.

The wrapper prints the **names** (never values) of any variables it removed. Docker-related variables (`DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CONFIG`) are kept, because the stack needs them. Whether to also set `SUPABASE_NO_UPDATE_NOTIFIER=1` is listed as an [ASSUMPTION]: the variable exists in the binary but its effect is undocumented.

**Link state.** Before running anything, the wrapper refuses if `supabase/.temp/project-ref` exists (shared constant from `hosted-patterns.mjs`).

**Binary.** The wrapper runs the pinned CLI at `node_modules/supabase/dist/supabase.js` with `cwd` = repository root. It never takes the path from the environment.

### 3. Security rationale
- An allowlist fails closed for new or undocumented commands, including any the CLI adds in a future version.
- Validating whole combinations prevents dangerous local options and flag smuggling.
- Stripping the environment removes the one channel that bypasses argument validation entirely: a redirecting or binary-replacing variable.
- **The control remains script-level.** Anyone can still run the CLI directly. The B1 report keeps saying so.

### 4. Regression tests (`tests/db/guards/run-supabase.test.mjs`)
- **Every permitted command:**
  - with no flags (where valid);
  - with each permitted flag, in both `--flag value` and `--flag=value` forms (only where the CLI documents both);
  - with each permitted value;
  - with flags in different orders.
- **Every denied command from the list above**, plus an invented unknown command and a future-looking subcommand (`db wipe`).
- **Each refused flag on every permitted command:** `--remote`, `--remote=x`, `--db-url x`, `--linked`, `--project-ref x`, `-p x`, `--workdir ..`, `--profile x`, `--yes`, `--debug`.
- **Combination refusals:**
  - `stop --no-backup`, `stop --all`, `db reset --version 1`, `status -o yaml`;
  - `start -x unknown-container`, `db lint -s auth`, `gen types --lang go`, `gen types -s private`;
  - `migration new` with no name, two names, `../x` or uppercase;
  - `test db ../outside`, `test db supabase/tests/../../x`, a symlink escaping the folder;
  - a repeated flag, a stray `--`, control characters.
- **`--version` and `--help`:** accepted alone, refused combined with a command.
- **`childEnv`:**
  - removes `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_URL`, `SUPABASE_CLI_BINARY_OVERRIDE`, `PGHOST`, `PGPASSWORD`, `DATABASE_URL`;
  - keeps `PATH`, `DOCKER_HOST`, `USERPROFILE`/`HOME`;
  - sets both telemetry variables;
  - its notice lists names only, not values.
- **Link state:** the runner refuses when a temporary repository copy contains `supabase/.temp/project-ref`. This is tested through an injectable root, not by touching the real repository.
- **The real npm scripts' fixed arguments all validate**, read from `package.json` so the test fails if a script drifts.

### 5. False-positive and compatibility risks
- **Future B1 steps** (`db:reset`, `db:test`, `db:types`, the export script) must fit the allowlist. The entries above are pre-defined from verified help output, but their arguments are not exercised until Docker is available. An entry may need adjusting then, by an explicit, reviewed policy change.
- **Developer environment:** stripping `SUPABASE_*` and `PG*` could surprise a developer who relies on them for another project. Mitigation: the printed notice names what was removed.
- **Docker variables:** Docker Desktop on Windows may need variables not listed [ASSUMPTION]. The policy keeps the whole environment except the stripped families, which minimises that risk.
- **The CLI's own config resolution** (`supabase/config.toml`, `supabase/.env`) is not changed by the wrapper. A hosted value placed in `supabase/.env` would be caught by R-2, which scans ignored `.env*` files.

### 6. Files to change
- `scripts/db/cli-policy.mjs` (new): allowlist, parser, `validate`, `childEnv`.
- `scripts/db/run-supabase.mjs`: use the policy, refuse on link state, print stripped-variable names.
- `tests/db/guards/run-supabase.test.mjs` (new).
- `tests/db/guards/check-no-hosted.test.mjs`: remove the existing wrapper block (moved to the new file).

---

## R-2: Hosted-reference scanner coverage

### 1. Root cause
`check-no-hosted.mjs` builds its file list from a fixed list of directories (`SCAN_DIRS`) and root files (`SCAN_ROOT_FILES`). Anything outside them is invisible:
- **Today:** `styles/*.css`, `.prettierrc.json` and `.prettierignore`.
- **Future:** any root file (for example `proxy.ts`, `middleware.ts`, `instrumentation.ts`), any new top-level directory, and text files under `public/`.
- **Also:** the `*.md` exclusion applies everywhere, so `.github/*.md` is excluded.
- **Ignored local files** such as `.env.local` and `supabase/.env` are never scanned, although the handoff requires that hosted credentials not be stored in this project's environment files.

### 2. Proposed correction
**Git-aware discovery:**
- **Primary source:** `git ls-files -z --cached --others --exclude-standard`, run in the scanned root. That covers all tracked files and all untracked files that are not ignored, so new files are included automatically.
- **Additionally,** ignored files matching `.env`, `.env.*`, `supabase/.env`, `supabase/.env.*` (found with a direct directory check, not from Git). These are the only ignored files scanned, because they are where a hosted URL or token would realistically be pasted. `.env.example` is already tracked.
- **Fallback** when the root is not a Git work tree (temporary test folders, an exported archive): a filesystem walk with the same exclusions. The output states which discovery mode was used.
- **Link-state check:** `supabase/.temp/project-ref` existence, unchanged.

**Exclusions** (each one documented in the code and printed in the summary):

| Exclusion | Reason |
|---|---|
| `docs/**` and root-level `*.md` (`README.md`, `AGENTS.md`, `LANDING_PAGE_TECHNICAL_AUDIT.md`, `PHASE_1_IMPLEMENTATION_REPORT.md`) | Documentation must be able to name the forbidden commands. **`.github/**/*.md` is no longer excluded** (pull-request templates are workflow-adjacent). |
| `legacy/**` | Frozen Phase 0 page, no database code (unchanged) |
| Binary content | Detected by extension (`png, jpg, gif, webp, ico, woff, woff2, ttf, otf, pdf, zip, gz`) **and** by content (NUL bytes after encoding detection, see R-3). **SVG is treated as text**, so `public/assets/*.svg` is now scanned. Every skipped binary file is counted and listed in a `--verbose` summary, so nothing is silently skipped. |
| `node_modules/`, `.next/`, `supabase/.temp/`, `supabase/.branches/` | Never returned by Git (ignored); stated explicitly for the fallback walk |

`package-lock.json` stays **in** scope. No current file needs a new exclusion: a feasibility run over all 117 Git-visible text files gave 0 findings [TEST, §7].

### 3. Security rationale
- Discovery by "everything Git knows about, minus reasons" fails closed for new locations. A file can only escape the scan through a reviewed change to the exclusion list.
- Scanning ignored `.env*` files catches the most likely real-world leak: a hosted URL or token pasted into a local env file.

### 4. Regression tests
- **In a temporary Git repository (`git init` in the OS temp folder):**
  - (a) a hosted reference in a **tracked** root file (`proxy.ts`) is found;
  - (b) one in an **untracked, not-ignored** file is found;
  - (c) one in an **ignored** non-env file (for example `build/out.txt` with `build/` ignored) is **not** scanned, which is documented behaviour;
  - (d) one in ignored `.env.local` and in `supabase/.env` **is** found;
  - (e) `styles/x.css`, `public/robots.txt` and `public/assets/x.svg` are scanned;
  - (f) `.github/pull_request_template.md` is scanned; `docs/x.md` and root `README.md` are not;
  - (g) a newly created file in a new top-level directory is included without any configuration change.
- **Fallback mode** (non-Git temporary folder): the same expectations, with the mode reported in the output.
- **Real repository:** the discovered file count is at least the number of tracked text files minus exclusions (computed in the test from `git ls-files`), and the scan has 0 findings.
- **Binary listing:** a PNG and a NUL-containing file are counted as skipped and named in verbose output.

### 5. False-positive and compatibility risks
- **Developer `.env.local` files** are now scanned. A developer who keeps a hosted URL there, for another purpose, will see `db:guard` fail. That is intended under handoff §5.1(b), but it is a behaviour change [DECISION 1].
- **Git dependency:** discovery needs `git` on `PATH`. It is present locally and on GitHub runners; the fallback covers its absence.
- **More files scanned** (SVGs, CSS): negligible performance cost, and 0 current findings.

### 6. Files to change
- `scripts/db/check-no-hosted.mjs`: discovery, exclusion table, ignored `.env*` handling, verbose binary listing, mode reporting.
- `tests/db/guards/check-no-hosted.test.mjs`: temporary-Git-repository and fallback tests.

---

## R-3: Scanner detection

### 1. Root cause
- **Patterns only cover dot-notation secrets.** `${{ secrets.X }}` is caught, but bracket notation (`${{ secrets['X'] }}`) and reusable-workflow inheritance (`secrets: inherit`) are not.
- **Matching is one line at a time on raw text,** so a string split by concatenation (`'https://x.supabase' + '.co'`) is missed.
- **Files containing NUL bytes are skipped as binary,** so a UTF-16 text file is never scanned.

### 2. Proposed correction
1. **Bracket notation (workflow files):** flag `${{ secrets[...]`, with the same rules as dot notation. Allowed only when the bracketed name is exactly `GITHUB_TOKEN`. Also flag a bracketed name starting with `SUPABASE` in any file.
2. **Inherited secrets (workflow files):** flag `secrets: inherit` anywhere in `.github/workflows/`. It passes every repository secret to a reusable workflow, which bypasses the "only `GITHUB_TOKEN`" rule.
3. **Split strings:** run a **second matching pass** on a normalised copy of each line, where adjacent string literals joined by `+` are merged (`'…' + '…'`, `"…" + "…"`, `` `…` + `…` `` become one string). Findings from that pass are labelled `(after joining split strings)`. A feasibility run over the 117 Git-visible text files gave **0** findings, so no false positives today [TEST].

   **Deliberately not attempted:**
   - **Concatenation across lines.** It would need multi-line parsing, and the false-positive risk grows.
   - **Evaluating `[…].join()`.** The guard's own sources depend on fragment arrays to avoid self-detection, so evaluating joins would flag the scanner itself.
   - **Variables or computed strings.**

   These stay a documented limit of text matching. The lint rule (R-4) and code review cover code-level evasion.
4. **Encodings:**
   - **UTF-8**, with or without byte-order mark: decoded.
   - **UTF-16LE and UTF-16BE**: decoded when the file starts with the byte-order mark (`FF FE` / `FE FF`), or, without one, when at least 90% of odd-position (LE) or even-position (BE) bytes in the first 4 KB are NUL.
   - **Other content with NUL bytes:** binary, skipped and listed (R-2).
   - **Not decoded (documented):** UTF-32, compressed files, base64 payloads, or anything inside archives.

### 3. Security rationale
- **Bracket notation and `secrets: inherit`** are the two standard ways to reach repository secrets that the current pattern misses.
- **The joined-string pass** closes the most common accidental split, such as a URL broken across two literals for line length, at no measured false-positive cost.
- **Decoding UTF-16** removes a blind spot that some Windows editors and tools create without anyone noticing.

### 4. Regression tests
- **Bracket notation:** `${{ secrets['DEPLOY'] }}`, `${{secrets["X"]}}` and `${{ secrets[ 'X' ] }}` are flagged; `${{ secrets['GITHUB_TOKEN'] }}` passes; `secrets['SUPABASE_KEY']` is flagged in any file.
- **Inherit:** `secrets: inherit` is flagged in `.github/workflows/x.yml`. `secrets: inherited-values` and a YAML comment line `# secrets: inherit` in a non-workflow file are not.
- **Joined strings:** single-quote, double-quote and template forms are each flagged; a split across two lines is **not** flagged (documented limit test). The real repository still gives 0 findings.
- **Encodings:** a UTF-16LE file with byte-order mark, UTF-16BE with byte-order mark and UTF-16LE without byte-order mark are all flagged. A UTF-8 file with byte-order mark is flagged. A PNG is skipped and listed. A random-binary file with NULs is skipped and listed.
- **Self-scan:** copies of the updated scanner, patterns and helper still pass.

### 5. False-positive and compatibility risks
- **Joined-string pass:** could merge unrelated literals in a line such as `'supabase' + '.co' + …` that is legitimately documentary. Code is the only place this pass runs (docs are excluded), and 0 findings exist today.
- **`secrets: inherit`:** it is a legitimate GitHub feature. Flagging it means a future reusable workflow needs an explicit, reviewed exception.
- **UTF-16 heuristic:** a binary file with many NULs at alternating positions could be decoded as text. The result is only extra scanning, not a missed file.

### 6. Files to change
- `scripts/db/hosted-patterns.mjs`: bracket and inherit patterns, all fragment-built.
- `scripts/db/check-no-hosted.mjs`: decoding, the joined-string pass, labelling.
- `tests/db/helpers/hosted-samples.mjs`: new fragment-built samples.
- `tests/db/guards/check-no-hosted.test.mjs`: the new cases.

---

## R-4: Service-role lint rule

### 1. Root cause
The rule matches **syntax that literally contains** `SERVICE_ROLE` (identifier, string literal, template element) and **static import declarations** of the admin path. ESLint's `no-restricted-imports` does not cover dynamic `import()`, and core rules do not evaluate expressions.

So these are missed [TEST, Stage 2 probes]:
- fragment joins: `['SUPABASE','SERVICE','ROLE','KEY'].join('_')`;
- concatenation: `'SUPABASE_SERVICE_' + 'ROLE_KEY'`;
- whole-environment access: `{ ...process.env }`, `Object.entries(process.env)`, `process.env[k]`;
- dynamic `import('@/lib/supabase/admin')`.

`require()` is caught only incidentally, by another rule.

### 2. Proposed correction
**Detectable by ESLint and added** (each verified in a feasibility run [TEST, §7]):
1. `no-restricted-syntax` selectors, applied everywhere ESLint lints:
   - `ImportExpression` whose source is a literal or an expression-free template matching the admin path;
   - `CallExpression` of `require` with a literal argument matching the admin path.
2. **App code only** (`app/`, `components/`, `features/`, `lib/`), `no-restricted-syntax`:
   - **dynamic environment access:** `process.env[<non-literal>]`;
   - **bulk environment access:** `{ ...process.env }`, `Object.keys/values/entries/assign(…process.env…)`, `JSON.stringify(process.env)`.

   Next.js only inlines static `process.env.NAME` reads into client code, so dynamic and bulk access has no legitimate use in app code. It is the main way to reach the key without naming it.
3. **A local rule defined inside `eslint.config.mjs`** (an inline plugin, no new dependency): `ceempod/no-service-role-string`. It statically evaluates string-valued expressions made only of literals and reports when the result contains `SERVICE_ROLE`:
   - string literals and expression-free templates;
   - `+` concatenation of those;
   - `[<literals>].join(<literal>)`.

   It applies everywhere ESLint lints, with **exact-path exemptions** for:
   - the two existing exception scripts;
   - `eslint.config.mjs` itself, which must construct the name to configure the rules. This is the only new exemption, and it is a configuration file, not runtime code.

**Not reliably detectable by ESLint** (documented, covered by other controls):

| Bypass | Why lint cannot catch it | Control |
|---|---|---|
| Name built from variables or function results (`[a, 'ROLE'].join('_')`, `prefix + suffix`) | Needs data-flow analysis | Rule 2 blocks dynamic and bulk `process.env` access in app code, so a computed name cannot be used to read the environment there; plus code review |
| `import(variable)` of the admin path | Value unknown statically | The admin module does not exist yet. When created (a later batch), it gets `import 'server-only'` and a review requirement [future decision] |
| Indirect use: other code importing a helper exported from an exception script | Lint sees only the import of a script, not the key | Proposed test: no file outside `scripts/db/` and `tests/` may import from `scripts/db/` (a lint `no-restricted-imports` pattern, detectable). Added as part of this fix. |
| Reading environment files directly (`fs.readFileSync('.env.local')`) | Not syntax-identifiable without heuristics | App-code rule flagging literal `.env` paths passed to `fs` calls (cheap, low false-positive); plus review |
| Tests (`tests/**` is not linted) | Pre-existing ESLint ignore | Handoff V3 and review |

### 3. Security rationale
- The added checks close every bypass shown in the probes that is statically decidable.
- The app-code environment restrictions remove the channel through which undetectable name-building would matter.
- The table above states plainly that lint is a speed bump and names the control for each remaining case, so no one relies on lint for what it cannot do.

### 4. Regression tests (`tests/rules/service-role.test.mjs`)
- **Flagged:**
  - `import('@/lib/supabase/admin')`, `` import(`@/lib/supabase/admin`) ``, `require('../lib/supabase/admin')`;
  - concatenation (two and three parts, mixed quotes);
  - `[literals].join('_')`, and `.join()` with the default separator producing the name;
  - `process.env[k]`, `{ ...process.env }`, `Object.entries(process.env)`, `JSON.stringify(process.env)` in each app directory;
  - importing from `scripts/db/` in app code.
- **Not flagged:**
  - `process.env.NEXT_PUBLIC_SUPABASE_URL` in app code;
  - `process.env[k]` in `scripts/other.mjs` (not app code);
  - the two exception scripts;
  - `eslint.config.mjs`;
  - ordinary code.
- **Documented limits** (asserted to be not flagged, so a change in behaviour is noticed): `import(variable)` and `[a, 'ROLE'].join('_')`.
- **The real repository lints clean.**

### 5. False-positive and compatibility risks
- **Dynamic and bulk environment rules** could block a legitimate future pattern in app code, such as an environment-validation helper that iterates keys. That helper would then live in a reviewed, exempted file [DECISION 3].
- **The inline rule** adds about 40 lines of configuration code that must be maintained. It reports only fully static strings, so its false-positive risk is minimal.
- **The `scripts/db/` import ban in app code** is new, but nothing imports from there today.

### 6. Files to change
- `eslint.config.mjs`: new selectors, app-code block, inline plugin rule, `scripts/db` import pattern, exemption.
- `tests/rules/service-role.test.mjs`: the new cases.

---

## R-5: URL guard

### 1. Root cause
`assert-local.mjs` validates the **WHATWG-normalised** URL (`new URL()`), and adds a raw check only for `%`. WHATWG normalisation rewrites several non-canonical inputs into `127.0.0.1` for `http`/`https`:
- decimal `2130706433`, hex `0x7f.1`, short `127.1`;
- a backslash treated as a path separator (`127.0.0.1:54321\@evil.example`);
- leading-zero ports (`054321`).

So these are accepted [TEST]. They do resolve to loopback under WHATWG, which `fetch` and supabase-js use, but another parser (libpq, a shell tool, a future library) could read the same string differently. The guard also accepts upper-case hosts and fragments, and for non-special schemes it relies on parser behaviour that differs between URL classes.

### 2. Proposed correction
Validate the **string as written** with a strict grammar, then require the WHATWG parser to **agree**. Refuse on any mismatch.

1. **Character checks:** printable ASCII only; no whitespace or control characters; **no backslash anywhere**; no `#` (fragments refused for both classes).
2. **Scheme:** exactly `http://` or `https://` (API class), or `postgres://` / `postgresql://` (database class), **lower case**, followed by `//`. `http:/x`, `http:x` and `HTTP://` are refused.
3. **Authority:**
   - **API class:** the authority must not contain `@`, so user-info of any kind is refused.
   - **Database class:** at most one `@`. User-info must match `^[A-Za-z0-9._~!$&'()*+,;=%-]+(:[A-Za-z0-9._~!$&'()*+,;=%-]*)?$` (RFC 3986 characters, with percent-encoding allowed inside credentials only). Anything else is refused.
4. **Host, canonical spellings only:** exactly `127.0.0.1`, `localhost` or `[::1]`, in lower case. Refused:
   - other IPv4 notations (decimal, hex, octal, short, leading zeros such as `127.000.0.1`);
   - IPv6 spellings other than `[::1]` (`[0:0:0:0:0:0:0:1]`, `[::ffff:127.0.0.1]`, zone ids such as `[::1%25lo]`);
   - `LOCALHOST`;
   - `localhost.` and `localhost.localdomain`;
   - percent-encoding;
   - internationalised names.
5. **Port:** required; matches `^[1-9][0-9]{0,4}$` (no leading zero, no sign); at most 65535; equal to the configured port for the service.
6. **Path:**
   - **Base API variables:** empty or `/`.
   - **Other API-class service variables** (for example a GraphQL or functions URL from `status`): `^(/[A-Za-z0-9._~-]+)*/?$`, with no `..` segment and no percent-encoding.
   - **Database:** exactly `/postgres`.
7. **Query:**
   - **API class:** refused.
   - **Database class:** the allow-list stays (`sslmode=disable` only), with each key appearing at most once.
8. **Agreement check:** `new URL(value)` must succeed, and its `protocol`, `hostname` (with brackets handled), `port`, `username`, `password` and `pathname` must equal what the strict parser extracted. Any disagreement refuses. That makes a parser-differential attack fail closed.
9. **Output:** unchanged. Never the value, only the variable, class, reason and canonical `host:port`.

### 3. Security rationale
- Accepting only canonical spellings removes the whole class of alternate-representation and parser-differential tricks. The guard no longer depends on how any particular library normalises URLs.
- The agreement check means that if the strict grammar and WHATWG ever disagree, for example because of a future Node change, the result is a refusal, not an acceptance.

### 4. Regression tests (`tests/db/guards/assert-local.test.mjs`)
Each case is tested for both classes where meaningful.

- **Refused:**
  - **IPv4:** decimal, hex, octal, short and leading-zero forms; `0.0.0.0`.
  - **IPv6:** `[::ffff:127.0.0.1]`, `[0:0:0:0:0:0:0:1]`, `[::1%25lo]`.
  - **Host spellings:** `LOCALHOST`, `localhost.`, `localhost.localdomain`, `a.localhost`, an internationalised look-alike, percent-encoded host.
  - **Backslash:** before `@`, before the path, in the path.
  - **User-info:** in API URLs (`u@`, `u:p@`, `127.0.0.1:54321@evil.example`); in database URLs, two `@` and characters outside the allowed set.
  - **Fragments:** API and database.
  - **Scheme forms:** `HTTP://`, `http:/`, `http:`, `ftp://`, `file://`, `ws://`.
  - **Ports:** missing, `0`, `65536`, `054321`, `+54321`, wrong port per service.
  - **Paths:** a base API path other than `/`; `..` in a service path; an encoded path; any database name other than `postgres` (including `%70ostgres`).
  - **Database query:** `sslmode=require`, repeated `sslmode`, `host`, `hostaddr`, `options`, `service`, `passfile`.
  - **Combined:** an API scheme in a database variable, and the reverse.
- **Accepted:** `http://127.0.0.1:<api>`, `http://localhost:<api>/`, `http://[::1]:<api>`, the Studio and mail ports for their variables, `postgresql://postgres:postgres@127.0.0.1:<db>/postgres`, `postgres://postgres@localhost:<db>/postgres?sslmode=disable`.
- **Agreement:** a unit test mocks a strict-parse result that disagrees with WHATWG and expects refusal.
- **Leak tests:** kept; CLI output never contains the value or password.

### 5. False-positive and compatibility risks
- **Upper-case hosts and fragments** were accepted before and are now refused. The CLI's own output is expected to use lower-case `127.0.0.1` URLs without fragments. That is an [ASSUMPTION] until `supabase status -o env` can be run with Docker; if it differs, the guard refuses (safe) and the allowlist is adjusted by review.
- **Database passwords** containing characters outside the RFC 3986 set must be percent-encoded. The local default (`postgres`) is unaffected.
- **Service paths** for `status` variables are constrained. A path shape the CLI emits that the grammar rejects would surface as a refusal at the first Docker run (fail closed).

### 6. Files to change
- `scripts/db/assert-local.mjs`: strict raw parser, canonical host table, port and path rules, agreement check.
- `tests/db/guards/assert-local.test.mjs`: the cases above.

---

## 6. Implementation order (after approval)
1. **R-5:** URL guard. Self-contained.
2. **R-1:** CLI policy and wrapper. Its link-state check reuses the scanner constant; its environment stripping is independent.
3. **R-2 and R-3:** scanner discovery, decoding and patterns, together, because they share the file-reading path.
4. **R-4:** lint additions, last, because they lint the files changed in steps 1–3.
5. **Re-run everything:**
   - Docker-free suites: rules, guards, format, typecheck, lint, `db:guard`;
   - existing site checks: build, unit, checks, app, visual;
   - the Stage 2 probe script, expected to flip every "ACCEPTED"/"MISSED" finding listed here to refused or detected, except the documented limits;
   - then update `B1_REPORT.md` and regenerate `B1_CODE_REVIEW_PACKAGE.md`.

Each step is reviewable on its own. Nothing is committed without separate authorisation.

## 7. Evidence gathered for this proposal [TEST]
- **CLI 3.0.0 help** for `start`, `stop`, `status`, `db lint`, `db reset`, `test db`, `gen types`, `migration new`, `migration list` and `services`: flags and values as listed in R-1. `stop` has `--no-backup`, `--all` and `--project-id`; `migration list` has `--remote` and `--password`/`-p`.
- **CLI binary:** reads about 80 `SUPABASE_*` environment variables (list in the Stage 3 working notes). The npm launcher reads `SUPABASE_CLI_BINARY_OVERRIDE`.
- **CLI flag parsing:** abbreviated and upper-case flags are rejected (`init --forc`, `init --FORCE` exit 1), tested in a temporary folder.
- **R-3 feasibility:**
  - joined-string normalisation over 117 Git-visible text files: **0 findings**;
  - it detects `'https://x.supabase' + '.co'`;
  - the bracket and inherit regexes match the intended cases and not `inherited-not`;
  - UTF-16LE with byte-order mark decodes correctly.
- **R-4 feasibility** (ESLint 9 with an override config; no repository change):

| Case | Result |
|---|---|
| Dynamic `import()` with a literal | detected |
| `require()` with a literal | detected |
| Concatenation of literals | detected |
| `[literals].join()` | detected |
| `process.env[k]` | detected |
| `{...process.env}` | detected |
| `Object.entries(process.env)` | detected |
| Static `process.env.NEXT_PUBLIC_…` | correctly not flagged |
| `` import(`…`) `` template | **missed** by the trial selector; the proposal adds a template-source selector, to be confirmed in implementation |
| `import(variable)` and join with variable parts | **missed** (documented limits) |

## 8. Decisions requiring your approval [DECISION]
1. **R-2:** scan ignored local `.env*` files (developer `.env.local` and `supabase/.env`) and fail on hosted references there?
2. **R-1:** strip `SUPABASE_*`, `PG*` and `DATABASE_URL` from the CLI's environment (recommended), or refuse to run when any is set?
3. **R-4:** forbid dynamic and bulk `process.env` access in app code (`app/`, `components/`, `features/`, `lib/`)?
4. **R-1:** pre-define allowlist entries for the not-yet-built `db reset`, `test db` and `gen types` now (recommended, with verified flags), or add each only with its npm script?
5. **R-5:** refuse upper-case hosts and fragments, a compatibility change from current behaviour?
6. **Overall:** approve implementation in the order in §6.
