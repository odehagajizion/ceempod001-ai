# Ceempod B1: remediation of independent-review findings F-1, F-3 and F-5

**For independent review. B1 is not complete.** Database work stays blocked: Docker is not installed.
**Branch:** `phase-2/b1-database-tooling`, HEAD `2fbccf9` (base). **Nothing committed, pushed, merged or deployed.**
**Source of the findings:** `docs/phase2/B1_STAGE3_REVIEW_HANDOFF.md` §8. That handoff embeds the source **as it was before this remediation**. It was not regenerated; this report supersedes its descriptions of F-1, F-3 and F-5.
**Date:** 2026-11-08.

---

## 1. Exact changed-file inventory (this remediation)

No tracked file changed in this round. `git diff --numstat HEAD` is identical to before: the 7 B1 configuration and documentation files listed in the handoff §2. All changes are to untracked B1 files.

| File | Status | Lines before → after | Finding |
|---|---|---|---|
| `scripts/db/cli-policy.mjs` | modified | 417 → 443 | F-1 (reviewed version binding); F-5 (`status` takes no flags) |
| `scripts/db/run-supabase.mjs` | rewritten | 43 → 113 | F-5 (output is never passed through unfiltered) |
| `scripts/db/output-safety.mjs` | **new** | 150 | F-5 (redaction and safe status summary) |
| `scripts/db/hosted-patterns.mjs` | modified | 70 → 127 | F-3 |
| `tests/db/guards/run-supabase.test.mjs` | modified | 402 → 526 | F-1 tests (+28); `status` allowlist test changed to "flags refused" |
| `tests/db/guards/check-no-hosted-coverage.test.mjs` | modified | 227 → 330 | F-3 tests (+40) |
| `tests/db/guards/output-safety.test.mjs` | **new** | 333 | F-5 tests (41) |
| `docs/phase2/B1_REVIEW_REMEDIATION_REPORT.md` | **new** | – | this report |
| `docs/phase2/B1_REPORT.md` | modified | +1 line | status pointer to this report |

Unchanged:
- Application code (`app/`, `components/`, `features/`, `lib/`), `styles/`, `public/` and `legacy/`.
- `eslint.config.mjs`. The wider service-role lint rule is preserved: no false positive was found, and `npm run lint` is clean.
- `supabase/config.toml`, including `auto_expose_new_tables` and D-3.
- `package.json`, `package-lock.json` and the dependencies.
- The environment-variable refusal policy (`dangerousEnvNames`).

Generated or temporary: `supabase/.temp/cli-latest` (empty, still from `supabase init` at 08:18; no `project-ref`), plus `.next/`, `next-env.d.ts` and `tsconfig.tsbuildinfo` (build output). Probe scripts and outputs are in the session scratchpad, outside the repository.

---

## 2. F-1: CLI version enforcement

**Before:**
- `verifyCli` compared the `package.json` pin with the installed launcher package, the platform package and the binary's `--version` output.
- Any exact pin was trusted. If the pin and the install were both bumped (for example to 3.1.0), a CLI whose behaviour had never been reviewed ran under the 3.0.0 allowlist.
- The only `3.0.0` in `cli-policy.mjs` was in a comment.

**After:**
- `export const REVIEWED_CLI_VERSION = '3.0.0'` is defined in `cli-policy.mjs`. Its comment states that changing it is a reviewed code change, made together with a re-check of the allowlist, the refused flags and the environment list.
- `verifyCli` now fails closed unless **all four** equal `REVIEWED_CLI_VERSION`:
  1. the `package.json` pin (still required to be exact `x.y.z`); a different pin is refused with "pinned Supabase CLI X has not been reviewed (reviewed version: 3.0.0)…";
  2. the installed `supabase` package version;
  3. the `@supabase/cli-<platform>-<arch>` package name and version;
  4. the binary's own `--version` output.

  Any failure to read the version (non-zero exit, exception, empty or decorated output) is refused.
- The version read is injectable (`readVersion`) **for tests only**; `prepareRun` never passes it. There is no option to override the reviewed version.
- **Order:** the reviewed-version check runs before any package or binary inspection, and before the binary is started.

**Tests added (28)**, in `run-supabase.test.mjs`, "F-1: execution is bound to the reviewed CLI version". They use fake package trees in temporary folders:
- **Consistency:** `REVIEWED_CLI_VERSION` is exact and equals the repository pin.
- **Accepted:** a complete tree at the reviewed version whose binary reports it.
- **Version change** (pin, install and binary agree): 3.0.1, 3.1.0, 4.0.0 and 2.99.0 are each refused as "has not been reviewed". `prepareRun` refuses 3.1.0 before running anything.
- **Mismatch:** launcher 3.0.1; platform package 3.0.1; wrong platform package name; binary reports 3.0.1; binary missing. All refused.
- **Unknown or unverifiable:**
  - `--version` output `''`, `v3.0.0`, `3.0.0-beta.1`, `3.0.0 (dev)`, `unknown`, `null` or `undefined`; a throwing version read;
  - pins `^3.0.0`, `~3.0.0`, `latest`, `3.0`, `>=3.0.0`, `*` or missing;
  - a launcher package without a version.

  All refused.

---

## 3. F-3: GitHub Actions secrets scanning

**Before:** only `${{ secrets.X }}` and `${{ secrets['X'] }}` with `secrets` first in the expression, and an unquoted `secrets: inherit` at the start of a line. Missed: quoted or flow-mapping inherit, `toJSON(secrets)`, and secrets after other expression content.

**After** (`hosted-patterns.mjs`, all applied to `.github/workflows/**` only; the earlier patterns are kept):

1. **`workflow-inherited-secrets` (widened):**
   - quoted or unquoted key and value (`secrets: inherit`, `secrets: "inherit"`, `secrets: 'inherit'`, `"secrets": inherit`);
   - flow mappings (`{ secrets: inherit }`, also when not the last entry);
   - list items and trailing comments;
   - case-insensitive.

   The value must be exactly `inherit`; mismatched quotes are not matched.
2. **`workflow-secrets-context-reference` (new):** a matcher function, applied to each line:
   - **Expressions:** every `${{ … }}` on the line (an unclosed one runs to the end of the line), plus the value of an `if:` line, which may omit the braces.
   - **Allowed reference:** `secrets.GITHUB_TOKEN` and `secrets['GITHUB_TOKEN']` are removed first, in any case.
   - **Strings:** single-quoted expression strings (GitHub's string syntax, `''` escapes) are blanked.
   - **Detection:** any remaining standalone `secrets` word is a finding, case-insensitive (GitHub context names are case-insensitive). That covers `toJSON(secrets)`, `fromJSON(toJSON(secrets))`, `${{ secrets }}`, `format('{0}', secrets.X)`, `a && secrets.X`, `a || secrets.X`, `secrets.GITHUB_TOKEN || secrets.X`, a second expression on the same line, `secrets[format(...)]` and `SECRETS.X`.
   - **Property access anywhere:** any `secrets.` or `secrets[` on the line (after removing `GITHUB_TOKEN`) is also a finding. This covers continuation lines of multi-line expressions.
   - **Not matched:** a property named `secrets` (`github.event.inputs.secrets`), longer identifiers (`my_secrets_count`), the word inside an expression string, and `secrets:` mapping keys in `workflow_call` definitions.
3. **Output unchanged:** findings report `file:line` and the pattern name only. The matched text is never printed or returned.

**Tests added (40)**, in `check-no-hosted-coverage.test.mjs`, "F-3: GitHub Actions secrets forms":
- 9 positive and 6 negative inherit cases;
- 15 positive and 8 negative secrets-context cases;
- workflow-only scope: the same lines in `scripts/notes.yml` and `.github/actions/a/action.yml` are not flagged by these patterns;
- an output test that plants a marker in a workflow and runs the scanner CLI with `--verbose`. Output contains `file:line` and both pattern names, but neither the marker nor the expression text. `JSON.stringify(scan())` contains no marker.

All earlier scanner tests (V5: 20; Stage 3 coverage: 14) still pass.

---

## 4. F-5: credentials in CLI output (`db:status` and other commands)

### 4.1 Investigation (no Docker, no hosted contact)
1. **Implementation inspected:** `db:status` = `node scripts/db/run-supabase.mjs status`. The wrapper ran `spawnSync(bin, args, { stdio: 'inherit' })`, so all CLI output went straight to the terminal or the CI log, unfiltered.
2. **What CLI 3.0.0 prints:** established by searching the installed binary (`node_modules/@supabase/cli-windows-x64/bin/supabase.exe`) read-only, without running `status`. The status renderer defines these groups:
   - "Development Tools": Studio, Mailpit, MCP;
   - "APIs": Project URL, REST, GraphQL, Edge Functions;
   - "Database": `URL` (`n.dbUrl`);
   - "Authentication Keys": `Publishable` (`n.publishableKey`) and `Secret` (`n.secretKey`);
   - "Storage (S3)": `URL`, `Access Key` (`n.storageS3AccessKeyId`), `Secret Key` (`n.storageS3SecretAccessKey`), `Region`.

   The `key` kind only changes the colour (`Co(n, process.stdout)`); the value is printed in full.

   The binary also contains the env/JSON output names `ANON_KEY`, `SERVICE_ROLE_KEY`, `JWT_SECRET`, `PUBLISHABLE_KEY`, `SECRET_KEY`, `S3_PROTOCOL_ACCESS_KEY_ID`, `S3_PROTOCOL_ACCESS_KEY_SECRET` and `DB_URL`.
3. **Conclusion:** yes. Through `db:status`, the local secret (service-role-equivalent) key, the publishable key, the database URL **with its password**, and the S3 access key and secret reached the terminal. With `-o env` or `-o json`, the anon key, service-role key and JWT secret did too. **`db:start` was also affected:** the CLI prints the same status table after starting (inferred from the shared renderer; not observed, because that needs Docker).

   All of these are the well-known defaults of a local stack, not hosted credentials. But they break the B1 rule that service-role credentials never appear in logs.

### 4.2 Change
- **Policy:** `status` now takes **no flags**. `-o env|json|pretty`, `--output=…` and `--override-name` are refused, because they would print keys.
- **`status` (safe summary):**
  - The wrapper itself runs `status -o json` and captures stdout (up to 1 MB; larger output is not shown, exit 1).
  - It prints only `NAME: value` lines.
  - Fields whose name contains `secret`, `key`, `token`, `password`, `passwd`, `jwt`, `credential`, `private` or `cert` are always `[hidden]`.
  - URL fields are reduced to `scheme://host:port/path`, with no credentials, query or fragment; an unparseable URL is `[hidden]`.
  - Other values are shown only if they are numbers or booleans, or short (≤ 64 characters) plain text that redaction leaves unchanged. Everything else is `[hidden]`.
  - Output that is not a JSON object, such as the pretty table, is **not shown at all**, and the exit code becomes 1 if the CLI returned 0.
  - stderr goes through line redaction.
- **Every other command** (`start`, `stop`, `db lint`, `migration new`, `--version`, `--help`):
  - stdout and stderr are piped through a line-buffered redactor. Lines end at `\n`, `\r\n` or `\r`, so progress output still appears line by line. stdin is still inherited.
  - `redactText` removes JWTs; `sb_secret_…` and `sb_publishable_…` keys; `sbp_…` tokens; credentials in any `scheme://user:pass@` URL; hex values of 32+ characters; opaque tokens of 40+ characters that contain a letter and a digit; and the value of any line that starts with a label naming a credential (`Label: value`, `NAME=value`, `│ Label │ value │`, JSON `"name": "value"`).
- **Exit codes** are passed through. The spawn still uses `shell: false`, the allowlisted environment and the verified binary.

### 4.3 Tests added (41), `tests/db/guards/output-safety.test.mjs`
The tests use a **stand-in CLI**: a Node script in a temporary folder, whose output comes from a fixed JSON plan. It prints credential-shaped marker values in the layouts CLI 3.0.0 uses. The wrapper's real output path (`execute`) is exercised end to end. Every leak check uses one pattern that matches all markers.

- **`status`:**
  - `cliArgsFor` always uses JSON;
  - the six output-flag forms are refused;
  - a JSON status with all 17 known fields prints URLs safely and every credential field as `[hidden]`;
  - pretty-table output on stdout is not shown at all (exit 1);
  - a failing status (the no-Docker case) keeps its exit code and shows only redacted errors;
  - oversized output is not shown.
- **Other commands:**
  - `start` printing the status table, env lines, JSON, `\r` progress, labelled lines on stderr, and a final line without a newline leaks nothing, while ordinary lines and safe table rows are kept;
  - a secret split across three output chunks is still redacted;
  - exit codes are passed through.
- **`redactText`:** 18 sensitive forms are redacted (each table row, env, JSON, labelled lines, a bare JWT, a token, the default-style JWT secret, postgres and http URL credentials, long hex). 10 ordinary lines are left unchanged (start/stop messages, the Docker error, migration and error messages, safe table rows, a long Windows path, a new-migration path, `3.0.0`).
- **Safe values:** credential-named fields are hidden whatever their value, including camelCase names. URLs lose credentials, query and fragment. Short plain values only. Nested and camelCase JSON is handled. Non-object JSON shows nothing.

The `run-supabase.test.mjs` test "status with each output format and an override" was replaced by "status with no flags only (F-5: output flags are refused)".

### 4.4 Evidence that credentials are not printed
A demonstration with the stand-in CLI and placeholder values (`PLACEHOLDER…`) went through the real `execute` path. Saved in the scratchpad as `demo/demo-out.txt`.

```
--- BEFORE (Stage 3 wrapper: stdio inherit, raw CLI output) ---
Started supabase local development setup.
│ Project URL │ http://127.0.0.1:54321 │
│ URL         │ postgresql://postgres:PLACEHOLDERpw@127.0.0.1:54322/postgres │
│ Publishable │ sb_publishable_PLACEHOLDER0123456789 │
│ Secret      │ sb_secret_PLACEHOLDER0123456789 │
│ Secret Key  │ 0123456789abcdef0123456789abcdef0123456789abcdef │
│ Region      │ local │
--- AFTER: db:start (line redaction) ---
Started supabase local development setup.
│ Project URL │ http://127.0.0.1:54321 │
│ URL         │ postgresql://[redacted]@127.0.0.1:54322/postgres │
│ Publishable │ [redacted] │
│ Secret      │ [redacted]
│ Secret Key  │ [redacted]
│ Region      │ local │
--- AFTER: db:status (safe summary from status -o json) ---
db:status: local stack status (keys, secrets, passwords and URL credentials are never shown):
  ANON_KEY: [hidden]
  API_URL: http://127.0.0.1:54321
  DB_URL: postgresql://127.0.0.1:54322/postgres
  JWT_SECRET: [hidden]
  S3_PROTOCOL_ACCESS_KEY_SECRET: [hidden]
  S3_PROTOCOL_REGION: local
  SECRET_KEY: [hidden]
  SERVICE_ROLE_KEY: [hidden]
```

Further checks:
- The real wrapper still prints `3.0.0` for `--version` through the redactor, refuses `status -o env` with `flag "-o" is not allowed for "status"`, and refuses `db reset` as not enabled.
- A search of every saved regression output for the marker strings used in this session found none.

### 4.5 Remaining F-5 limitations
- **JSON format not observed:** the real `status -o json` layout of CLI 3.0.0 has not been seen, because that needs a running stack. Field names come from the binary. The summary is safe by default for unexpected shapes: unknown fields are shown only if they are short plain text. If the layout is not a JSON object, nothing is shown.
- **`start` table inferred:** that `start` prints the status table is inferred from the shared renderer. Its output is redacted line by line either way.
- **Heuristic redaction:** for commands other than `status`, a credential printed with no label, no URL form and no recognisable token shape could pass. One example would be a short password on its own line. Redaction can also over-hide, for example a lint message after "foreign key …:" or a filename of 40+ characters mixing letters and digits without `/`.
- **Exception scripts:** a future `export-local-env.mjs`, which needs `status -o env` to write `.env.local`, cannot use the wrapper's `status`. It will need its own reviewed path when it is written. It is Docker-blocked.

---

## 5. F-4: PostgreSQL URL validation: assessment

**Verdict:** for the URL string itself, database-class validation is safe on the evidence available. No accepted non-canonical form was found.

The strict grammar is the only canonical-host check for this class. WHATWG treats `postgres:` hosts as opaque text, so its agreement check confirms only the structural split.

Additional probes this session (`checkUrl`, class `database`):

| Form | Result |
|---|---|
| `postgres` user, with or without password, `127.0.0.1`/`localhost`/`[::1]`, port 54322, `/postgres` | accepted |
| percent-encoded password (`p%40ss%2Fx`) | accepted; it only affects credentials, never the host |
| multiple hosts `127.0.0.1:54322,evil.example:5432` (a libpq feature) | refused (host:port not canonical) |
| `?hostaddr=…`, `?host=…`, `?options=…` | refused (not allowed) |
| `?sslmode=disable&sslmode=disable` | refused (repeated) |
| empty query `?` | refused |
| socket paths (`%2Ftmp`, empty host with `?host=/tmp`) | refused |
| missing port; `/postgres/`; `//postgres` | refused |
| zone ID `[::1%25lo]`; trailing dot `127.0.0.1.` | refused |
| `@` inside the user name (two `@`) | refused (ambiguous authority) |

**Remaining limits (outside the URL string; not fixed):**
1. **Environment and config files:** client libraries also read the environment and files. libpq reads `PGHOSTADDR`, `PGSERVICE`, `PGSERVICEFILE`, `PGSSLMODE` and `~/.pgpass`. node-postgres fills missing fields from `PG*` variables. The wrapper refuses `PG*`, but `assertLocal` checks only the URL string it is given. Future seed and test scripts (Docker-blocked) should refuse `PG*` variables as the wrapper does. This is tracked with F-10.
2. **`localhost` resolution:** `localhost` is accepted, and its resolution depends on the OS hosts file. `127.0.0.1` or `[::1]` avoid this.
3. **Untested parsers:** the guard was not tested against libpq or node-postgres parsers themselves (no database available). Agreement is checked only against WHATWG.

---

## 6. F-2 and F-6 to F-10: status and effect on enabling database commands

All are **open** and were not changed in this round.

| ID | Risk | Blocks enabling database commands? |
|---|---|---|
| **F-2** Docker context from config files (`DOCKER_CONFIG`/home `config.json` `currentContext`) | Low–medium. A remote Docker context would run the "local" stack, and destructive commands, on another engine. | **Yes, for activating `db reset` and `test db`.** The Docker context must be verified as local (for example the active context and endpoint) before any destructive command is enabled. Not a blocker for `start`/`stop`/`status` once Docker exists, though it should be checked then. |
| **F-6** Only `supabase/.temp/project-ref` is checked as link state | Low | **Should be resolved before activating `gen types` and `test db`**: check what CLI 3.0.0 writes on link once Docker is available. Remote flags are refused anyway. |
| **F-7** Credentials stored in the home folder are readable by the child | Low; remote use is blocked by the argument policy | No |
| **F-8** Ignored `.env*` files outside the root and `supabase/` are not scanned | Low | No |
| **F-9** No binary hash; time-of-check/time-of-use window between version check and run | Low; needs local write access to `node_modules` | No |
| **F-10** `urlVariables` does not recognise `PGHOST` or `SUPABASE_HOST`-style names | Low | **Before the seed and test scripts are written:** they should refuse `PG*` variables, as in F-4 limit 1 |

---

## 7. Regression results (all run in this round, after the changes)

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no problems (wider service-role rule unchanged) |
| `npm run format:check` | all matched files use Prettier style |
| `npm run db:guard` | discovery `git`, 154 files in scope, 0 environment files, 24 binary files listed, **no hosted references found** |
| `npm run test:guards` | 6 files, **428/428** passed |
| `npm run test:rules` | **65/65** |
| `npm run test:unit` | 12/12 |
| `npm run build` | exit 0 |
| `npm run test:checks` | 47 passed, 0 failed, 0 warnings |
| `npm run test:app` | 75 passed, 0 failed |
| `npm run test:visual` | all screenshots match |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit` | 8 moderate (the same `minimatch` advisory through `eslint-config-next`; unchanged) |

Guard tests per file:

| File | Tests |
|---|---|
| `assert-local-canonical.test.mjs` | 69 |
| `assert-local.test.mjs` | 30 |
| `check-no-hosted.test.mjs` | 20 |
| `check-no-hosted-coverage.test.mjs` | 54 (14 + **40 F-3**) |
| `output-safety.test.mjs` | **41 (F-5)** |
| `run-supabase.test.mjs` | 214 (186 + **28 F-1**) |
| **Total** | **428** (previously 319; +109) |

Environment: Node v24.21.0, Vitest 5.1.0, Windows 11 (win32-x64).

---

## 8. Confirmations

- **Hosted Supabase:** no hosted project was contacted, logged in to, linked or targeted, and no remote command was run.
- **CLI runs:** the only Supabase CLI executions were `--version`, by the R-1 and F-1 suites and the wrapper's own verification. Refused calls never start the binary. `status`, `start`, `stop`, `db lint`, `db reset`, `test db` and `gen types` were not run against the real CLI. F-5 was tested with a stand-in Node script.
- **Database:** no database was started, reset, migrated, seeded or used for type generation.
- **Docker and system:** no Docker or WSL installed or started; no system settings changed; no packages installed.
- **Git:** no remote touched. No commit, push, pull request, merge, branch change or stash. Git was used read-only (`branch`, `rev-parse`, `status`, `diff`, `ls-files`), plus `git init`/`git add` inside temporary test folders.
- **Deployment:** none.
- **Scope:** no application feature, UI, product behaviour or unresolved product policy changed (D-3 and `auto_expose_new_tables` unchanged). The environment refusal policy was not weakened. The wider lint rule was preserved.
- **B1:** not complete. Stopped here for independent review.
