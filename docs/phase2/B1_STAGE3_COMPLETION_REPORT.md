# Phase 2, Batch B1, Stage 3: security remediation completion report

**For independent review. B1 is not complete.** Stage 3 remediation (R-1 to R-5) is implemented and tested locally. Database work stays blocked: Docker is not installed.
**Branch:** `phase-2/b1-database-tooling` (base `2fbccf9`). **Nothing committed, pushed, merged or deployed.**
**Authority:** Stage 3 Security Remediation Authorization (Decisions 1–5, mandatory safeguards, order R-5 → R-1 → R-2/R-3 → R-4 → regression). Design: `docs/phase2/B1_STAGE3_REMEDIATION_PROPOSAL.md`.
**Date:** 2026-11-08.

---

## 1. Exact changed-file list

Working tree compared with `2fbccf9`. B1 files from earlier stages are included; **bold** marks files created or changed in Stage 3.

**Modified tracked files (7)**
| File | +/− | Stage 3 change |
|---|---|---|
| `.gitattributes` | +4 / −0 | none (B1 Stage 1) |
| `.gitignore` | +6 / −0 | none |
| `README.md` | +2 / −2 | none |
| **`eslint.config.mjs`** | +85 / −0 | R-4: plugin, case-insensitive pattern, application-code block, exemptions |
| `package-lock.json` | +1454 / −28 | none (no dependency added in Stage 3) |
| `package.json` | +15 / −2 | none |
| `tsconfig.json` | +1 / −1 | none |

**New untracked files (23)**
| File | Lines | Stage 3 |
|---|---|---|
| `.prettierignore`, `.prettierrc.json` | 11, 8 | – |
| `docs/phase2/B1_REPORT.md` | 265+ | status pointer to this report |
| `docs/phase2/B1_CODE_REVIEW_PACKAGE.md` | 2069 | – (Stage 2 snapshot, not regenerated) |
| `docs/phase2/B1_STAGE3_REMEDIATION_PROPOSAL.md` | 432 | – |
| **`docs/phase2/B1_STAGE3_COMPLETION_REPORT.md`** | this file | new |
| **`scripts/db/assert-local.mjs`** | 239 | R-5 rewrite |
| **`scripts/db/check-no-hosted.mjs`** | 266 | R-2/R-3 rewrite |
| **`scripts/db/cli-policy.mjs`** | 417 | R-1 new |
| **`scripts/db/hosted-patterns.mjs`** | 70 | R-3: 3 patterns added |
| `scripts/db/local-config.mjs` | 56 | – |
| **`scripts/db/run-supabase.mjs`** | 43 | R-1 rewrite (thin launcher over `cli-policy.mjs`) |
| **`scripts/lint/ceempod-plugin.mjs`** | 311 | R-4 new (local ESLint rules, no dependency) |
| `supabase/.gitignore`, `supabase/config.toml` | 8, 423 | – (`auto_expose_new_tables` unchanged) |
| **`tests/db/guards/assert-local-canonical.test.mjs`** | 176 | R-5 new |
| `tests/db/guards/assert-local.test.mjs` | 158 | – |
| **`tests/db/guards/check-no-hosted-coverage.test.mjs`** | 227 | R-2/R-3 new |
| **`tests/db/guards/check-no-hosted.test.mjs`** | 135 | old wrapper tests removed (moved to `run-supabase.test.mjs`); self-scan list extended |
| **`tests/db/guards/run-supabase.test.mjs`** | 402 | R-1 new |
| **`tests/db/helpers/hosted-samples.mjs`** | 51 | `flags`, `envNames` exports; R-3 samples |
| **`tests/rules/service-role.test.mjs`** | 239 | R-4: 37 tests added |
| `vitest.config.ts` | 19 | – |

Not in the list: ignored output (`node_modules/`, `.next/`, `tsconfig.tsbuildinfo`, `next-env.d.ts`) and `supabase/.temp/cli-latest`. That last file is empty, was written by `supabase init` at 08:18, and is unchanged; there is no `project-ref` file.

No application, landing-page, UI, product or `supabase/config.toml` file changed in Stage 3.

---

## 2. Implementation per finding

### R-5: URL guard (Decision 5), `scripts/db/assert-local.mjs`
- **The original input is validated before any parser runs** (`parseStrict`): printable ASCII only, no backslash, no `#`, no `@` in API URLs, at most one `@` in database URLs with a restricted user-info character set, and a strict `scheme://authority/path?query` shape.
- **Host:port must match exactly:** `127.0.0.1`, `localhost` or `[::1]`, then a port with no leading zero and a value ≤ 65535. Everything else is refused: uppercase, decimal, hex, short or zero-padded IPv4, `0.0.0.0`, subdomains, IPv4-mapped IPv6, zone IDs and percent-encoding.
- **Port** must equal the port for that service in `supabase/config.toml` (API, Studio and mail for API-class URLs; db for database-class URLs). The config parser fails closed.
- **Schemes:** `http`/`https` for API-class URLs, `postgres`/`postgresql` for database URLs. Everything else is refused.
- **Paths:** the API base is `''` or `/`. Service paths must match `^(/[A-Za-z0-9._~-]+)*/?$` with no dot segments. The database path must be exactly `/postgres`. Query: none for API URLs; for database URLs only `sslmode=disable`, with no repeats.
- **Independent cross-check** (`parsersAgree`): the WHATWG `URL` result must agree with the strict parse on protocol, hostname, port, user name, password, path, query and fragment. Any disagreement refuses.

### R-1: CLI wrapper (Decision 2 and Decision 4), `scripts/db/cli-policy.mjs` and `run-supabase.mjs`
- **Explicit allowlist** of commands, flags and values. Active commands:
  - `start` with `-x/--exclude` and a list of known container names;
  - `stop`;
  - `status` with `-o env|json|pretty` and `--override-name` checked by regex;
  - `db lint` with schema ⊆ {public, private, audit}, `level` and `fail-on`;
  - `migration new` with one name matching `^[a-z0-9][a-z0-9_]{0,62}$`.

  `--version` and `--help` are accepted only on their own.
- **Refused:**
  - unknown commands;
  - remote and global flags (`--remote`, `--db-url`, `--linked`, `--project-ref`, `--password`/`-p`, `--workdir`, `--profile`, `--yes`, `--debug`, `--experimental`, `--network-id`, `--dns-resolver`, `--agent`, `--output-format`, `--log-level`, `--wizard`, `--completions`);
  - `--`, control characters, repeated or malformed flags, missing values and extra positionals.
- **Pre-defined but inactive (Decision 4):**
  - `db reset` takes no flags and is marked destructive;
  - `test db` paths must resolve (realpath) inside `supabase/tests`;
  - `gen types` is limited to `--lang typescript`, `--schema public` and `--query-timeout` of 1–120 s.

  Every call to them is refused with "defined but not enabled (requires Docker and verified database prerequisites)". No npm script calls them, and none was run.
- **Environment (Decision 2), refused, not stripped:**
  - any `SUPABASE_*` variable except `SUPABASE_TELEMETRY_DISABLED`, which covers `SUPABASE_CLI_BINARY_OVERRIDE`;
  - `PG*`, `DATABASE_URL` and `DOCKER_CONTEXT`;
  - `DOCKER_HOST` unless it is a local named pipe or Unix socket.

  The refusal prints names and reasons only.
- **Child environment:** built from an explicit allowlist (system paths, temp folders, profile folders, locale, terminal, Docker local settings, `CI`). `SUPABASE_TELEMETRY_DISABLED=1` and `DO_NOT_TRACK=1` are forced. Nothing else is inherited.
- **Link state:** the run is refused if `supabase/.temp/project-ref` exists.
- **Binary verification:** the run fails closed unless all of these hold:
  - the `supabase` package version equals the exact pin in `package.json`;
  - the platform package `@supabase/cli-<os>-<arch>` has the expected name and version;
  - the binary's realpath is inside `node_modules`;
  - `--version` prints the pinned version.

  The wrapper runs the platform binary directly, so the npm launcher and its override variable are bypassed.
- **No shell:** `spawnSync(bin, args, { shell: false, windowsHide: true, cwd: ROOT, env: childEnv })`. Errors print codes only.
- **Local data:** `stop` passes no `--no-backup`. `db reset` is inactive.

### R-2 and R-3: scanner (Decision 1), `scripts/db/check-no-hosted.mjs` and `hosted-patterns.mjs`
- **Discovery:** inside Git, `git ls-files -z --cached --others --exclude-standard`. That covers tracked files plus untracked files that are not ignored, so root files (`proxy.ts`, `middleware.ts`), `styles/`, `public/`, `.github/**` (including Markdown) and new top-level folders are included automatically. Outside Git, a filesystem walk with the same exclusions is used.
- **Local `.env*` files** at the repository root and in `supabase/` are always scanned, even when Git ignores them. For these, the report shows the **file name and category only, with no line number**.
- **Documented exclusions** are printed on every run: `docs/`, root-level `*.md`, `legacy/`, `node_modules`/`.git`, `.next`, and `supabase/.temp`/`.branches` (link state is checked separately).
- **Encodings:** UTF-8, UTF-8 with BOM, UTF-16LE/BE with BOM, and UTF-16 without BOM (heuristic: ≥ 90 % NUL bytes at odd or even offsets). Other files are binary: they are listed with a reason, not skipped silently. Unreadable files are reported by error code and fail the run.
- **New patterns:**
  - bracket notation for Supabase-named secrets (any file);
  - bracket notation for any secret other than `GITHUB_TOKEN` (workflows);
  - `secrets: inherit` (workflows).
- **Split strings:** each line is also scanned after `'a' + 'b'` joins (single quotes, double quotes, backticks). Findings record `pass: raw|joined`.
- **Output never includes matched text** or file contents.

### R-4: lint controls (Decision 3), `eslint.config.mjs` and `scripts/lint/ceempod-plugin.mjs`
- **Case-insensitive pattern:** the restricted text pattern is now `SERVICE_?ROLE` with the `i` flag, so it also catches `service_role` and `serviceRole`. This is wider than before (see §9).
- **`ceempod/no-restricted-static-string`** (everywhere): evaluates text that is known when the file is read and reports the outermost matching expression. That covers `+` concatenation, `[...].join(sep)`, `.concat(...)`, templates whose parts are all known, and `const` variables in the same file.
- **`ceempod/no-restricted-module`:**
  - Everywhere: the admin module through `import`, `export … from`, `import()`, `require()` and assembled specifiers.
  - In application code, also: `scripts/db` and `@/scripts` (database tooling), and `import()`/`require()` with a specifier that is not known when the file is read (`requireStatic`).
- **`ceempod/no-dynamic-env`** (application code: `app/`, `components/`, `features/`, `lib/`, `proxy.ts`, `middleware.ts`, `instrumentation*.ts`): only `process.env.NAME` or `process.env['NAME']` with a fixed name. Flagged:
  - computed names and assembled template names;
  - spread, `Object.*`, `JSON.stringify`, aliasing, destructuring, `for…in` and passing `process.env` as an argument;
  - `process` aliased or destructured;
  - `globalThis/global/window/self.process`;
  - importing or requiring `process` or `node:process`.
- **Exemptions by exact path:**
  - `seed-test-users.mjs` and `export-local-env.mjs`: both text rules are off;
  - `eslint.config.mjs`: the assembled-text rule is off, because the file builds the pattern from fragments.

  The admin-module rule stays on in all of them.
- Existing core rules (`no-restricted-imports`, `no-restricted-syntax`) are kept, so the original 28 tests are unchanged.

---

## 3. New tests and actual results

| Suite | Before Stage 3 | After | Result |
|---|---|---|---|
| `assert-local.test.mjs` (V4) | 30 | 30 | pass |
| `assert-local-canonical.test.mjs` (R-5) | – | 69 | pass |
| `run-supabase.test.mjs` (R-1) | – | 186 | pass |
| `check-no-hosted.test.mjs` (V5) | 34 (20 + 14 wrapper) | 20 | pass (the 14 wrapper tests were replaced by the R-1 suite) |
| `check-no-hosted-coverage.test.mjs` (R-2/R-3) | – | 14 | pass |
| **`test:guards` total** | 64 | **319** | **319/319 pass** |
| `test:rules` (`service-role.test.mjs`) | 28 | **65** | **65/65 pass** |

Correction to the Stage 2 package: it states 31 V4 tests, but its own recorded run lists 30. No test was removed.

The R-1 tests cover the command and flag allowlist, every inactive command, refused remote and global flags (including abbreviated and uppercase forms), dangerous variable names, the child environment, link state, binary verification against faked package trees, and end-to-end runs that print no values.

The R-2/R-3 tests use temporary Git repositories. They cover tracked, untracked, ignored and environment files; documented exclusions; the filesystem fallback; the real repository compared with `git ls-files`; four text encodings; binary listing; bracket, inherited and joined patterns; and leak checks through the CLI.

The R-4 tests cover six forms of assembled text, case variants, six admin-module forms, four tooling-import forms across five application paths, non-static specifiers, 15 forms of `process.env` and `process` access across five application paths, allowed fixed-name reads, application-code-only scope, and documented limits.

A timeout of 60 s was set on the four test groups that start processes or Git (`describe(..., { timeout: 60000 })`). Under full parallel load, starting the real CLI took longer than Vitest's 5 s default (the test took 5.06 s on its own). No assertion was changed.

---

## 4. Before-and-after adversarial results

The Stage 2 probe script was re-run with identical inputs. Only the API calls changed: `validateArgs` instead of `refusalReason`, and `ceempod/*` rule IDs counted as flags. Outputs are in the session scratchpad (`probes-out.txt` before, `probes-after-out.txt` after).

| Area | Probe | Before | After |
|---|---|---|---|
| URL (API) | decimal `2130706433`, short `127.1`, hex `0x7f.1` | ACCEPTED | refused (not canonical) |
| | uppercase `LOCALHOST` | ACCEPTED | refused |
| | backslash `127.0.0.1:54321\@evil` | ACCEPTED | refused (backslash) |
| | leading-zero port `054321` | ACCEPTED | refused |
| | user info `127.0.0.1:54321@evil` | refused | refused (credentials not allowed) |
| | `[::1]` | ACCEPTED | ACCEPTED (canonical, intended) |
| URL (DB) | fragment `#x` | ACCEPTED | refused (fragment) |
| | uppercase `LOCALHOST` | ACCEPTED | refused |
| | encoded path `%70ostgres` | ACCEPTED | refused (path must be `/postgres`) |
| | `[::1]` | ACCEPTED | ACCEPTED (canonical, intended) |
| Scanner | bracket secrets; `secrets: inherit`; `.github/*.md`; root `proxy.ts` and `middleware.ts`; `styles/`; `public/robots.txt`; ignored `.env.local`; UTF-16; split concatenation | MISSED (10) | DETECTED (10) |
| Wrapper | `functions deploy`, `seed buckets`, `storage ls`, `inspect db locks`, `backups`, `domains`, `sso`, `postgres-config`, `snippets`, `bootstrap`, `migration list/repair`, `--workdir`, `--profile`, `--rem`, `--REMOTE` | ALLOWED (16) | refused (16) |
| Wrapper env | `SUPABASE_CLI_BINARY_OVERRIDE`, `SUPABASE_DB_URL`, `SUPABASE_WORKDIR`, `SUPABASE_PROFILE`, `PGHOST`, `DATABASE_URL`, TCP `DOCKER_HOST`, `DOCKER_CONTEXT` | not checked | all 8 refused; `SUPABASE_TELEMETRY_DISABLED` and `PATH` pass |
| Lint | fragments join; concatenation; `{...process.env}`; lowercase identifier; dynamic `import()` of admin; `require()` of admin | MISSED (6) | FLAGGED (6) |

Probes that were already refused or detected before are unchanged (database options/service/host parameters, `sslmode=require`, the config-parser tricks, `--remote` in a JSON array, uppercase domain, `supabase/functions`).

---

## 5. CLI environment-isolation evidence

Run on this machine with planted variables `FAKE_SECRET_X`, `AWS_SECRET_ACCESS_KEY`, `NODE_OPTIONS` and `SUPABASE_TELEMETRY_DISABLED=0`:

```
parent var count 116 -> child var count 25
child names: APPDATA, COMSPEC, DO_NOT_TRACK, HOME, HOMEDRIVE, HOMEPATH, LOCALAPPDATA, NUMBER_OF_PROCESSORS, OS, PATH, PATHEXT, PROCESSOR_ARCHITECTURE, PROGRAMFILES, ProgramData, ProgramFiles(x86), ProgramW6432, SUPABASE_TELEMETRY_DISABLED, SYSTEMDRIVE, SYSTEMROOT, TEMP, TERM, TMP, USERNAME, USERPROFILE, WINDIR
FAKE_SECRET_X in child: false | AWS_SECRET_ACCESS_KEY in child: false | NODE_OPTIONS in child: false
forced: 1 1
```

Wrapper refusals (values were planted marker strings):

```
$ SUPABASE_DB_URL=postgresql://u:<marker>@evil:5432/x PGPASSWORD=<marker> node scripts/db/run-supabase.mjs status
run-supabase: refusing: environment variables that could redirect or authenticate the CLI are set: PGPASSWORD (libpq connection variable), SUPABASE_DB_URL (Supabase CLI configuration or credential variable). Unset them and retry.   [exit 1]
$ SUPABASE_CLI_BINARY_OVERRIDE='C:\<marker>.exe' node scripts/db/run-supabase.mjs --version
run-supabase: refusing: ... SUPABASE_CLI_BINARY_OVERRIDE (...). Unset them and retry.   [exit 1]
$ node scripts/db/run-supabase.mjs db reset
run-supabase: command "db reset" is defined but not enabled (requires Docker and verified database prerequisites)   [exit 1]
$ node scripts/db/run-supabase.mjs --version
3.0.0   [exit 0]
```

---

## 6. Scanner coverage inventory and exclusions

Real repository: **discovery `git`; 150 files in scope; 0 local environment files; 24 binary files listed** (`.woff2` fonts and `.png` visual baselines); **0 findings; exit 0**. A test asserts that every Git-visible file outside the documented exclusions is in scope.

| Covered | How |
|---|---|
| Tracked files and untracked files that are not ignored, anywhere in the repository | `git ls-files --cached --others --exclude-standard` |
| `.env`, `.env.*`, `supabase/.env`, `supabase/.env.*`, even when Git ignores them | direct listing; file name and category only |
| Text in UTF-8, UTF-8 BOM, UTF-16LE/BE (with BOM or heuristic) | `decode()` |

| Excluded or not scanned | Reason |
|---|---|
| `docs/`, root-level `*.md` | documentation names forbidden commands on purpose |
| `legacy/` | frozen Phase 0 static page |
| `node_modules/`, `.git/`, `.next/` | third-party code, Git internals, build output |
| `supabase/.temp/`, `supabase/.branches/` | CLI state; `project-ref` is checked separately |
| Ignored files that are not `.env*` (e.g. `tsconfig.tsbuildinfo`) | outside the source tree by design |
| Binary files | listed with a reason (`binary file type` or `binary content`) |

---

## 7. Evidence that no secret values are exposed

- **Scanner:** the CLI test plants marker values in `.env.local` and `supabase/.env.production`. Output names the file as `(environment file)` with categories, has no `file:line`, and contains neither the marker nor the hosted URL. `JSON.stringify(scan())` contains no marker. A second test proves ordinary findings show `file:line` and pattern, never the matched text.
- **Wrapper:** end-to-end tests plant markers in `SUPABASE_CLI_BINARY_OVERRIDE`, the access-token variable and `PGPASSWORD`. Exit code is 1 and no marker appears. See §5 for the manual run.
- **Regression outputs:** `grep -r LEAK` over all saved outputs of this run found nothing.
- **Errors:** scanner and wrapper errors print `e.code` only, never messages that could contain paths or values.

---

## 8. Existing regression results (this run)

| Check | Result |
|---|---|
| `typecheck` | exit 0 |
| `lint` (`eslint .`, new rules on) | exit 0, 0 problems |
| `format:check` | all files use Prettier style |
| `db:guard` | no hosted references found |
| `test:unit` | 12/12 |
| `test:checks` | 47 passed, 0 failed, 0 warnings |
| `test:app` | 75 passed, 0 failed |
| `test:visual` | all screenshots match (byte-identical) |
| `test:rules` | 65/65 |
| `test:guards` | 319/319 |
| `build` | exit 0 |
| `npm audit --omit=dev` | 0 vulnerabilities (unchanged) |
| `npm audit` | 8 moderate, the same `minimatch` advisory through `eslint-config-next` (unchanged; no fix applied) |

---

## 9. Remaining limitations and Docker blockers

**Limitations, by area**
1. **URL variable coverage:** `urlVariables` does not recognise names such as `PGHOST`, `SUPABASE_HOST` or `SUPABASE_API_ENDPOINT` (unchanged from Stage 2). The wrapper refuses those variables, but `assertLocal` in test code only checks the names it recognises.
2. **Scanner:**
   - It is text matching. Splits across lines, encoded or obfuscated text, and binary files are not detected.
   - Environment files are looked for only at the root and in `supabase/`, not in nested folders.
   - Ignored non-environment files are not scanned.
3. **Lint:**
   - Values built at run time are not evaluated: arrays held in variables, function results, imported constants, `eval`/`new Function`.
   - `tests/` and `legacy/` are not linted.
   - The application-code list (`APP_FILES`) is explicit. A new top-level application folder (for example `src/`) must be added to it.
   - `next.config.ts` is not treated as application code.
4. **Lint pattern width:** `SERVICE_?ROLE` with the `i` flag now also flags `service_role` and `serviceRole`, which may appear legitimately in future JavaScript about Postgres roles. Today there are no such uses (lint is clean).
5. **Wrapper:**
   - Refusing every `SUPABASE_*` variable may conflict with a future CI database job that exports the service-role key for `db:test`. That needs a decision when those commands are activated.
   - `--override-name` is accepted once per call.
   - Credentials the CLI stores in the user's home folder are not controlled. Remote use is blocked by the argument policy instead.
   - Binary verification checks versions and paths, not a hash; download integrity relies on the npm lockfile.
6. **Telemetry:** the opt-out variables are forced in the child. Whether the binary honours them cannot be verified without network monitoring. `supabase telemetry disable` was **not** run (still awaiting approval).

**Docker blockers (unchanged):** runner and role verification; default-ACL inspection; the baseline migration; pgTAP T1–T9; Vitest V1–V3, V6, V7; the fixture seed and `export-local-env.mjs`; activating `db reset`, `test db` and `gen types`; the CI database job; and the acceptance criteria that depend on them (B1_REPORT §9.4).

**Decisions that may be needed later (none blocks this report):** item 5 (environment policy for a CI database job), item 4 (keep the wider pattern or not), the folder list in item 3, and the open items carried from B1_REPORT §9.4 (static CI, telemetry, D-3 and `auto_expose_new_tables`, D-4 to D-10). D-3 and `auto_expose_new_tables` were not changed.

---

## 10. Confirmations

- No hosted Supabase service was contacted, linked, logged in to, migrated or queried. Neither the old production-labelled project nor the new hosted project was used. No hosted users were created.
- The only Supabase CLI runs in Stage 3 were `--version` (through the wrapper and its tests) and refused calls, which never start the binary. Network traffic was not monitored, so it cannot be confirmed whether `--version` makes any outbound request of its own. The run was in the controlled environment with telemetry opt-outs forced.
- No Docker, WSL, system-setting, global-configuration or dependency change.
- No Git operation that changes history or remotes: no commit, push, merge, branch change or stash. Git was used read-only (`status`, `diff`, `ls-files`, `rev-parse`), plus `git init`/`git add` **inside temporary test folders only**.
- No deployment.
- B1 is **not** complete. Returned for independent review before any further authorisation.
