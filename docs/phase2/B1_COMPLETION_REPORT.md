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
