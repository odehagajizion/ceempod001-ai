# B1 completion: database harness, deny by default, CI, and the C1 real-Supabase checklist

| | |
|---|---|
| Branch / PR | `phase-2/b1-completion-ci`, stacked on `phase-2/c1-auth` (PR #2) |
| Environment | **GitHub-hosted Actions runners with a disposable local Supabase stack** (approved decision). No hosted Supabase project was used; the production-labelled project was not touched; Docker was not installed on developer machines. |
| Evidence | CI run `42839529698` on commit `e4b6086` (both jobs green). Every result below comes from that run unless marked otherwise. |

## 1. What was built
- **Engine gate (finding F-2, positive verification):**
  - `scripts/db/engine-context.mjs` `runnerEngineVerification` allows engine commands only on a GitHub-hosted Linux runner:
    - `CI`, `GITHUB_ACTIONS` and `RUNNER_ENVIRONMENT=github-hosted` set;
    - no `DOCKER_HOST` or `DOCKER_CONTEXT`;
    - `docker` on PATH;
    - a local Unix socket;
    - no Docker or Podman finding.
  - One documented exception: an installed `podman` executable is accepted, because the CLI falls back to it only when docker is missing and the child is pinned to the Docker socket.
  - Engine commands get `DOCKER_HOST=unix:///var/run/docker.sock`.
  - Everywhere else they stay refused, and the static `active` flags are unchanged.
  - `db reset` and `gen types` stay disabled.
- **Output:**
  - `db:test` shows only TAP result lines (`tapSummary`).
  - `db:lint` shows allowlisted findings: function, level, SQLSTATE, bounded message (`lintSummary`). **This closes the B1 lint-output reviewer decision:** findings are visible, and nothing else from the CLI is.
- **Database:**
  - migration `supabase/migrations/20261110120000_b1_schemas_deny_by_default.sql`;
  - seed `supabase/seed.sql` (two password-less `example.test` identities);
  - pgTAP `supabase/tests/b1_deny_by_default.test.sql`.
- **CI** `.github/workflows/ci.yml`, read-only permissions and no repository secrets:
  - `checks` job: typecheck, lint, format, unit, rules, guards, hosted-reference guard, build, browser-bundle secret scan, app suite, route/accessibility checks;
  - `database` job: `db:start`, `db:status`, `db:lint`, `db:test`, the C1 checklist, and always `db:stop`.
  - The visual suite is not in CI: its baselines are Windows-only.
- **C1 checks:**
  - `scripts/db/ci-local-env.mjs` passes only the local API and mail URLs and the **public** key (masked) to `tests/c1-real-supabase.mjs`.
  - Results are kept as a CI artifact (`c1-real-supabase-results`).
- **`.env.example`:** placeholders only.

## 2. CI results (run 42839529698, commit e4b6086)
| Suite | Result |
|---|---|
| typecheck, lint, format | passed |
| unit | 63 passed, 0 failed |
| rules | 65 passed, 0 failed |
| guards | 550 passed, 0 failed |
| hosted-reference guard | no hosted references |
| build | passed |
| browser-bundle secret scan | clean |
| app (Linux, first run) | 554 passed, 0 failed |
| route / accessibility checks | 50 passed, 0 failed, 0 warnings |
| `db:start` / `db:status` / `db:stop` | done (status shows only allowlisted local URLs; 5 fields withheld) |
| `db:lint --level warning --fail-on error` | no findings |
| `db:test` (pgTAP) | **17 tests, all passed** (`Result: PASS`); **20 after D-3** (run 42843666382, commit `aa77801`) |
| C1 checklist | **13 passed, 0 failed, 2 inconclusive, 1 not run** |

**Deny by default.** The pgTAP tests prove:
- `anon` and a signed-in member without grants **cannot read** a table in `public`, `private` or `audit` (permission denied);
- an RLS table with a grant but no policy returns **0 rows** to both;
- `private` and `audit` give API roles no `USAGE`;
- new public tables get no automatic grants;
- every table in the three schemas has RLS;
- **D-3** (added in `aa77801`): with `auto_expose_new_tables = false`, even `service_role` gets no automatic grant on a new table, and a new function is not executable by `anon` or `authenticated`.

## 3. C1 real-Supabase checklist (V1–V16)
| # | Result | Evidence (from the run) |
|---|---|---|
| V1 | Pass | `amr` methods `["recovery"]`; `/reset-password` shows the form |
| V2 | Pass | refresh 200; recovery timestamp kept (through the Auth API) |
| V3 | Pass | ordinary session: "This link has expired", no form; direct post → 303 `reason=link-expired` |
| V4 | Pass | link opened in another browser → `link-expired`, no session |
| V5 | Pass | reused link → `link-expired`. Expiry after 1 hour not exercised |
| V6 | Pass | "Confirm your email address first" before confirming; `/onboarding` after the link |
| V7 | Pass (after fix) | confirmed and unconfirmed addresses get the same screen; password reset for an existing address inside the email interval and for an unknown address gives identical answers |
| V8 | Pass | app link returns to `http://127.0.0.1:3000/auth/callback` despite forged headers; a direct request for `evil.example` is redirected to `http://127.0.0.1:3000/` |
| V9 | Pass | rotations 200, 200; old token reused after its replacement was used → 400 `refresh_token_already_used`; the latest token still works (the session is kept, not revoked) |
| V10 | Pass | signed-out browser at `/sign-in`, the other browser still at `/home` |
| V11 | Pass | other device sent to `/sign-in`; this device stays; old password refused; new password works |
| V12 | Inconclusive | no 429 after 45+ sign-ins: the local stack does not enforce `sign_in_sign_ups` |
| V13 | Inconclusive | 180 refreshes, all 400, no 429: the local stack does not enforce `token_refresh` |
| V14 | Not run | `Sb-Forwarded-For` needs an Auth server flag that `config.toml` (CLI 3.0.0) does not expose |
| V15 | Pass | `invalid_credentials` (wrong and unknown), `weak_password`, `email_not_confirmed`; the app shows the same-password message |
| V16 | Pass (after fix) | through the app: 613 vs 614 ms (gap 1 ms). The Auth API directly: 73 vs 3 ms (information) |

**Failures found and resolved in this batch:**
- **V7 (app defect):**
  - **Problem:** Supabase answers a second email to an *existing* account within its interval with 429 `over_email_send_rate_limit`. Sign-up showed "Too many attempts", and password reset would have too, revealing which addresses have accounts.
  - **Fix:** that code now gets the neutral "Check your email" answer (`features/account/actions.ts`).
- **V16 (app defect):**
  - **Problem:** a wrong password for a real account was measurably slower (about 60 ms against 2 ms).
  - **Fix:** every failed sign-in now takes at least 600 ms (`FAILED_SIGN_IN_MIN_MS`).
- **V9 (test design):** Supabase deliberately accepts a reused token while its replacement has never been used. The check now uses the real reuse sequence.
- **App suite on Linux (test timing):** three "error summary receives focus" checks now wait up to 3 s for focus to move after the re-render.

## 4. Security review
- **No secret is read or written:**
  - the CI helper takes only the publishable or anon key, masks it, and never reads secret, service-role or JWT values;
  - both job logs contain no key: searches for `sb_publishable_`, `eyJhbGci`, `service_role` and `sb_secret_` find only the scan command's own pattern text;
  - the browser bundle scan is clean;
  - the workflow uses no repository secret and has read-only permissions.
- **Disposable test data:**
  - test identities are random `example.test` addresses with random passwords, existing only in the runner's stack;
  - seed identities have no password;
  - fixtures in pgTAP are rolled back.
- **Nothing weakened:**
  - RLS and grants were not loosened;
  - no test was skipped or relaxed (V9 and V16 were corrected to test the right thing; V16 is now stricter).
- **Residual:** the Auth API itself still answers known addresses more slowly. Browsers cannot reach it (its URL and key are server-only), but anyone who learns both could measure it directly.

## 5. B1 acceptance
- **Readiness plan §9.3 B1: met.**
  - local database (disposable, in CI);
  - migrations folder;
  - schema conventions;
  - seeded test data;
  - database test harness;
  - CI;
  - `.env.example` with no secrets;
  - "`npm run db:test` runs in CI";
  - the deny-by-default test.
- **Not done from the earlier, more detailed B1 plan** (B1_REPORT.md §140, §158, §267):
  - activating `db:reset` (with its confirmation safeguard) and `db:types`;
  - its Vitest API checks V1–V3/V6/V7 and the exact pgTAP T1–T9 list (that plan's handoff text is not in the repository);
  - `export-local-env.mjs`;
  - a README database section.
- **Decision D-3: settled** (approved 10 November 2026):
  - `auto_expose_new_tables = false` in `supabase/config.toml`;
  - a new migration `20261110160000_b1_d3_function_execute.sql` revokes `PUBLIC`'s automatic `EXECUTE` on new functions. This needs an unscoped revoke: a schema-scoped one, as in the first migration, cannot remove a global default.
  - Both effects are observed by the database tests in CI (run 42843666382: 20 tests passed).
  - **Consequence for B2:** every table, sequence and function needs an explicit grant, including for `service_role`.

## 6. Remaining for B2 and later
- **B2 blockers:**
  - GAP-13 (who grants and revokes roles);
  - GAP-17 (who reads the full audit trail).
- **Hosted pilot project still to verify:** V12 and V13 (real limits and their per-IP keying), V14 (visitor IP forwarding), and GAP-26 email (custom SMTP).

## 7. B1-C: conformance to the B1 database tooling handoff rev 8 (17 November 2026)
Approved by the product owner on 17 November 2026 (build-control decision R-01: B1R8 recommendations for D-2 and D-4 to D-12, full D-3, B1-C before B2). Branch `phase-2/b1-completion-ci` (PR #3).

All database evidence below comes from **GitHub Actions** on disposable local stacks. **No local database evidence exists**: Docker is not installed on the development machine (approved environment decision). The local section lists only what ran without a database.

### 7.1 CI evidence
| Run | Commit | Jobs | Result |
|---|---|---|---|
| 44088795342 | `fd45e2a` | checks, database, evidence | all success: pgTAP run 1 **8 files, 116 tests, PASS**; run 2 **12 tests, PASS**; inventories recorded |
| 44092241449 | `543c5ce` | static, database, browser, controls | all success (details below) |

**Run 44092241449, `database` job:**
- `db:link-state`: "L1-L4 clean";
- `db:export-env`: local API and mail catcher on `127.0.0.1`; publishable and service keys masked;
- `db:reset` with the confirmation, then `db:seed`: "10 local fixture accounts ready";
- `db:test`: link-state clean; run 1 **8 files, 116 tests, PASS**; run 2 **12 tests, PASS**; Vitest `tests/db/api` **7 tests passed** (V1 and V2 for the anonymous client and for a real session of `amara.member@example.test`; V7 informational: each probe name answered HTTP 404, **not evidence**);
- `db:types`: wrote the types, and the drift check matched (the committed file `lib/supabase/database.types.ts` is that run's output, an empty `public` surface).

**Run 44092241449, `controls` job** (negative evidence; control fixtures copied into the runner's workspace in place of the migrations, never committed as migrations):
- **T9 positive control.** Without the D-3 changes, T9 **failed 14 of 44** assertions, each on a real image default:
  - 1(a): no global function row, so PUBLIC keeps EXECUTE;
  - 1(c): schema-specific grants in `public` on tables and on sequences;
  - 1(d): the probe function is executable by PUBLIC;
  - 2(a)/2(b): the new table, sequence and function in `public`, and the new function in `private` and in `audit`.
- **Per schema:** in `private` and `audit` the image ships **no schema-specific entry** for tables or sequences, so there was nothing for the control to fail on there. That is recorded, and **no control is claimed** for those combinations.
- **Run-2 mutation check:** with `public._rls_probe` deliberately left in place, run 2 **failed exactly that assertion** (1 of 12). So the cleanup check can fail.

### 7.2 Roles and default privileges (§6.3 steps 1, 2 and 6)
| Role | Verified as | Evidence |
|---|---|---|
| Migration role | `postgres` (current_user and session_user) | scratch probe migration, evidence job |
| Object-creating role | `postgres` (owner of the probe table, sequence and function) | same |
| Test-runner role | `postgres`; can SET ROLE `postgres` = t, `supabase_admin` = f | inventory, every run |
| Extension-installation role | `supabase_admin` (pgtap, pgcrypto, uuid-ossp, pg_stat_statements, supabase_vault) | inventory |
| Studio SQL editor role | **not verified** (Studio is not used; no hosted access) | open limitation |

**Default ACL before** (stack without the real migrations): 27 rows, **0 global**. For `postgres` in `public`:
- tables: `anon`/`authenticated` MAINTAIN, REFERENCES, TRIGGER, TRUNCATE;
- sequences: `anon`/`authenticated` UPDATE;
- `service_role` entries on both;
- the built-in default gives PUBLIC EXECUTE on new functions.

**Default ACL after:** one global row (functions: the owner only, PUBLIC removed). There is no `anon`, `authenticated` or PUBLIC entry at the global level, or in `public`, `private` or `audit`.

**Memberships:** `anon` and `authenticated` are members of no role. `authenticator` and `postgres` are members of `anon`, `authenticated` and `service_role`.

**Changes, per level:**
- **3a (existing functions):** the after-migration inventory found no product function in `public`, `private` or `audit`. Nothing to revoke.
- **3b-1:** `20261110160000` (global function revoke for PUBLIC).
- **3b-2:** no other global entry for `postgres`. Nothing more to change. **The global allow-list is empty.**
- **3c-1 (`public`):** `20261117120000` revokes ALL on tables, sequences and functions from `anon`, `authenticated` and PUBLIC, as three statements.
- **3c-2 and 3c-3 (`private`, `audit`):** no image entry. The statements in `20261110120000` and `20261117120000` (sequences) are defence in depth. **The schema-specific allow-list is empty.**
- **`service_role` entries are kept,** preserved outside B1 scope (B3 completes `audit`).
- **Other owners:** `supabase_admin` default entries are not changed by B1. T9 lists any that reach PUBLIC, `anon` or `authenticated` in the managed schemas (1(e)), and none did.

**T9 coverage matrix:** role `postgres` × {`public`, `private`, `audit`} × {table, sequence, function}: **all 9 tested**.

### 7.3 Tests now in place
- **pgTAP run 1** (`supabase/tests/database`):
  - 010 T7, T4;
  - 020 T1, T2 (ACL and effective);
  - 021 T8 unit cases and real check;
  - 025 T5, T6;
  - 030 T3 a–i, including the positive control (i);
  - 031 T8 self-test;
  - 040 T9;
  - 050 the earlier deny-by-default acceptance file.
- **Run 2** (`supabase/tests/post-run/900`): mechanism **M1**, a separate CLI invocation started after run 1 returned. Every probe is absent. This is T3 step j.
- **Vitest** `tests/db/api`: V1, V2, V7 (informational).
- **Guards** (no database): V3 service-key containment, V6 export script, V8 link-state L1–L4 (L4 fails, D-12), plus the earlier V4, V5 and wrapper tests.
  - Local result (Windows, no database): **11 files, 584 tests passed**.
  - The `static` job runs the same tests in CI.

### 7.4 Scripts and safeguards added
- **`link-state.mjs`** (L1–L4):
  - L1's deny-list holds the link files only (CI shows a local start writes only `cli-latest`);
  - L4 cannot see an OS keyring login.
- **`db:reset`** runs only on the verified runner, and only with `CEEMPOD_CONFIRM_LOCAL_RESET=reset-local-database` set each time.
- **`seed-test-users.mjs`** creates the fixture accounts through the local Auth admin API. `seed.sql` no longer writes `auth.users`.
- **`export-local-env.mjs`** (replaces `ci-local-env.mjs`). D-4 mapping: `API_URL`→`CEEMPOD_LOCAL_API_URL`; the publishable key→`CEEMPOD_LOCAL_PUBLISHABLE_KEY`; the secret key→`CEEMPOD_LOCAL_SERVICE_ROLE_KEY`. The `C1_LOCAL_*` names are kept for the C1 checklist. Every status URL must be local, and both keys are masked.
- **`db:types` and `db:types:check`** (D-6).
- **CI jobs** `static`, `database`, `browser` and `controls` (D-7), on Node 22.

These are **script-level safeguards, not a technical prevention mechanism** against someone running the CLI by hand.

### 7.5 Local evidence (no database)
- typecheck, lint, `format:check`, `test:unit`, `test:rules`, `test:guards` (584 tests) and `db:guard`: all pass on Windows.
- **`npm audit` (AC-9, 17 November 2026):**
  - `--omit=dev` (what the app ships): **0 vulnerabilities**.
  - Full audit, including dev dependencies: **7 moderate, 0 high, 0 critical.** All seven trace to one advisory, GHSA-g3hv-75wg-m249: a `minimatch` denial of service through glob-pattern amplification.
  - It is reached transitively through the `typescript-eslint` lint toolchain (6 `@typescript-eslint/*` packages plus `minimatch`). That code runs only at lint time on developer and CI machines and is not shipped.
  - **Fixed on 17 November 2026** with `npm audit fix`, at the product owner's request. Only `package-lock.json` changed:
    - `typescript-eslint` and the `@typescript-eslint/*` packages went from 8.72.1 to 8.73.0;
    - their nested `minimatch` went from 10.2.6 to 11.0.9;
    - there were two patch bumps;
    - `package.json` is unchanged.
  - After the fix, the full `npm audit` found **0 vulnerabilities**. Typecheck, lint, format, unit, rules, guards, `db:guard` and the build all pass locally.

### 7.6 Still open after B1-C
- **Branch protection** requiring `static` and `database` on `main`: a GitHub setting for the product owner (D-7).
- **Studio SQL editor role:** not verified.
- **API-path RLS tests on real tables:** start with the first product table (B2). This is a known B1 limit.
