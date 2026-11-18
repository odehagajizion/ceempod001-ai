# Ceempod B1: F-5 output security, final remediation (N-1 to N-6)

**For independent review. B1 is not complete.** Database work stays blocked: Docker is not installed.
**Repository:** `C:/Users/Admin/Downloads/Ceempod Technologies Limited/Approved/ceempod-landing-phase0/ceempod-landing`
**Branch:** `phase-2/b1-database-tooling`, HEAD `2fbccf9` (base). **Nothing committed, pushed, merged or deployed.**
**Findings reference:** `docs/phase2/B1_POST_REMEDIATION_INDEPENDENT_REVIEW.md` §3–§4. That package embeds the output code **as it was before this round**. It was not regenerated; this report supersedes its description of the output controls.
**Date:** 2026-11-08.

---

## 1. Design change in one paragraph

Before, every command except `status` was passed to the terminal through a line-by-line redactor. `status` was shown by hiding fields whose names looked sensitive, a blocklist. The review showed that both could leak, and that the line splitter was quadratic.

**Now the CLI's own output is never displayed.**
- **`status`:** the response is parsed with size and depth limits. Only an explicit allowlist of 11 fields is shown, each value validated and rebuilt from checked parts. Everything else is discarded and never named.
- **Every other command:** stdout and stderr are only counted and scanned (in linear time) for a fixed set of diagnostic phrases. The wrapper prints fixed messages and, at most, fixed hints, never the matched text.
- **`--version`:** printed from the binary verification.
- **`--help`:** the wrapper's own help.
- **`migration new`:** reports new files from the filesystem, not from the CLI's output.

No redaction remains on any display path. The old `redactText` and `createLineRedactor` were deleted.

---

## 2. Exact changed files (this round)

No tracked file changed: `git diff --numstat HEAD` still lists only the 7 B1 configuration and documentation files. All changes are to untracked B1 files.

| File | Lines before → after | Change |
|---|---|---|
| `scripts/db/output-safety.mjs` | 150 → 308 | **Rewritten.** `parseBoundedJson`, `jsonDepthExceeds`, `STATUS_FIELDS` allowlist, `safeLocalUrl`, `statusSummary`/`statusFailure`, `DIAGNOSTICS`, `createOutputMonitor`, `createBoundedCollector`, `EXIT`, `normalizeExit`. Removed `redactText`, `createLineRedactor`, `safeStatusValue`, `safeStatusLines`, `safeUrl`. |
| `scripts/db/run-supabase.mjs` | 113 → 208 | **Rewritten.** Output policy as above. `stdin: 'ignore'`. Launch errors settle once with 127. Heartbeat. `--version`/`--help` answered by the wrapper. `outputMode`, `wrapperHelp`. |
| `scripts/db/cli-policy.mjs` | 443 → 443 | One line: `prepareRun` also returns the verified `version` |
| `tests/db/guards/output-safety.test.mjs` | 333 → 640 | **Rewritten:** 64 tests (previously 41) |
| `tests/db/guards/run-supabase.test.mjs` | 526 → 528 | N-6: "link state and binary verification" group timeout 60 s; the real-binary assertion reports `verifyCli`'s reason |
| `tests/db/guards/assert-local.test.mjs` | 158 | N-6: "CLI never prints a URL value" group timeout 60 s |
| `tests/db/guards/check-no-hosted.test.mjs` | 135 | N-6: "scanner" group timeout 60 s |
| `tests/db/guards/check-no-hosted-coverage.test.mjs` | 330 | N-6: three groups that run `scan()` (which starts Git) get a 60 s timeout |
| `docs/phase2/B1_F5_FINAL_REMEDIATION_REPORT.md` | new | this report |
| `docs/phase2/B1_REPORT.md` | +1 line | status pointer |

Unchanged: everything else, including the allowlist of commands and flags, the environment refusal policy, F-1 version binding, the scanner, the lint rules, `supabase/config.toml`, the application, UI and product behaviour.

---

## 3. Findings: original, change, evidence, limitations, blocking

| ID | Original finding | Exact change | Test evidence (`output-safety.test.mjs` unless stated) | Remaining limitations | Blocks enabling a database command? |
|---|---|---|---|---|---|
| **N-1** | Status summary hid fields by a blocklist of names; `DB_PASS`, `PG_PW`, `AUTH` were shown | `STATUS_FIELDS` allowlist: `API_URL`, `REST_URL`, `GRAPHQL_URL`, `FUNCTIONS_URL`, `STORAGE_S3_URL`, `MCP_URL`, `STUDIO_URL`, `MAILPIT_URL`, `INBUCKET_URL`, `DB_URL`, `S3_PROTOCOL_REGION`. Unknown fields are counted, never named. URL values must match a strict raw grammar (canonical local host and port spelled exactly, plain path, no user info except `DB_URL`, no query, fragment, backslash, whitespace or non-ASCII). WHATWG must agree with each part, and the display is rebuilt from the checked parts. `DB_URL` is shown without credentials. The region must match `^[a-z0-9-]{1,32}$`. No known field present → withheld, exit 70. Own properties only (`__proto__` ignored). | "N-1: status is displayed only through an allowlist" (5 tests): `DB_PASS`, `PG_PW`, `AUTH`, `password`, `token`, unknown nested objects, a camelCase `api.key`, a secret used as a field name, `__proto__`/`constructor`, and "allowlist holds no credential name". "N-1: displayed values are validated and rebuilt" (19 tests): 15 withheld URL forms (credentials, user only, query, empty query, fragment, backslash, non-local host, **encoded host**, missing port, **dot segment**, encoded path, space, non-ASCII, scheme, length), rebuilt forms, `DB_URL` variants, non-string values. | The field names come from the CLI 3.0.0 binary. The real `status -o json` key style has **not been observed** (needs Docker). If the keys differ, `db:status` shows nothing and exits 70: it fails closed. | No (security). **Usefulness:** `db:status` may show nothing until the real format is verified with Docker. |
| **N-2** | Line redaction was heuristic and missed key=value in the middle of a line, one-line JSON, PEM and unlabelled values | **Redaction removed.** For `start`, `stop`, `db lint`: stdout and stderr are never displayed. Only fixed messages: "starting…", "done.", "still running (Ns).", "failed (exit code N). CLI output is not displayed (X bytes on stdout, Y on stderr)." Plus fixed `DIAGNOSTICS` hints (Docker missing, Docker not running, stack not running, port in use); matched text is never printed. `migration new` lists new files in `supabase/migrations` that match `^[0-9]{14}_[a-z0-9_]+\.sql$`, and counts others without names. | "stand-in CLI: nothing the CLI prints is displayed" (12 tests). The CLI prints credentials in **every format**: status table, env with CRLF, pretty JSON, one-line JSON, PEM block, unlabelled lines, `password=` in the middle of a line, a 70 KB single line, `\r` progress, no final newline. This goes on stdout and stderr, whole and in 7-byte chunks, and in an uncaught exception. Each test checks no marker **and** that every printed line matches one of the wrapper's fixed line formats (`onlyWrapperLines`). | **`db:lint` now shows only pass/fail and byte counts, not lint findings.** Showing findings safely needs the CLI 3.0.0 lint output format, which needs a database. Until then a developer must read findings by running the CLI by hand. This is a functional trade-off for the reviewer to accept or change. Hints are pattern-based: a phrase the CLI words differently gives no hint (no data is shown either way). | No (security). See the reviewer decision in §8. |
| **N-3** | 10,000-level nested JSON crashed the wrapper (`RangeError` in a recursive flatten) | `parseBoundedJson`: maximum **256 KiB** (CLI status is about 20 short fields), whitespace trimmed, then `jsonDepthExceeds` (iterative, linear, string- and escape-aware) refuses depth > **8** (expected depth 1) **before** `JSON.parse`. Parser errors are mapped to fixed codes, never messages. The recursive flatten was removed; only top-level own fields are read. The collector stores up to 256 KiB, then counts only and reports overflow, which withholds with "exceeded 256 KiB". | "N-3: malformed, oversized and deeply nested responses" (18 tests): depth 8 parses, 9 is refused; 10,000 and 100,000 levels refused in < 2 s without throwing; brackets inside strings don't count; > 256 KiB refused; 14 malformed forms (truncated, trailing text, two documents, leading banner, table, env, array, string, number, null, empty, whitespace, single quotes, NUL) each give one fixed line with no echo. End to end: 100,000-level nesting gives exit 70; oversized output in 4 KiB chunks gives exit 70. | The limits are the developer's estimate, not a measurement: the real response has not been seen. | No |
| **N-4** | Quadratic line splitter: 32 KiB took 4.3 s; 32 KiB in chunks took 102 s | No line splitting. `createOutputMonitor` adds byte counts and tests the fixed patterns on a 512-character sliding window, so work is linear and memory constant. `createBoundedCollector` stores chunks in an array and joins once. **No output is truncated:** nothing is displayed; status overflow is reported explicitly. | "N-4" (4 tests): 16 MiB in one chunk and in 512 B chunks within bounds; a 16× input costs < 64× time; a phrase split across chunks is still found; collector limits. End to end: 8 MiB single line in 64 KiB chunks completes < 20 s. Measurements in §5. | Hints only look at the last 512 characters plus the current chunk, so a diagnostic phrase longer than 512 characters would be missed (all fixed phrases are under 100). | No |
| **N-5** | A missing binary returned exit code `-4058` | `EXIT` and `normalizeExit`: 0 success; 1 policy refusal; 1–255 the CLI's own code; **70** status withheld as unexpected; **127** launch failure or no valid exit code; **128+n** signal n. The `error` event settles immediately with 127 and prints only the error code (never path or arguments); a later `close` is ignored. | "N-5: documented exit codes" (3 tests): every mapping, including −4058 → 127, 256 → 127, SIGTERM → 143, SIGKILL → 137; a missing binary gives exactly `db:status: the CLI could not be started (ENOENT).` and exit 127 with the marker path not printed; a folder as binary gives 127. | Exit 1 is shared by a policy refusal and a CLI failure with code 1; the printed message tells them apart. An exception thrown by the wrapper itself before `execute` (for example a missing `node_modules` folder during `realpathSync`) ends as Node's own unhandled rejection with exit 1 and a stack trace (file paths only, no CLI data). | No |
| **N-6** | The real-binary version test used Vitest's 5 s default; it timed out twice | All guard groups that start processes (real CLI, Node subprocesses, Git through `scan()`) get `{ timeout: 60000 }`. In-process groups keep the 5 s default, so real hangs there still fail fast. `verifyCli` limits its own `--version` spawn to 30 s, so a hung binary fails **inside** the test with a reason (`expect(r, r.reason).toMatchObject({ ok: true })`), not as a Vitest timeout. The F-1 version logic stays deterministic (fake trees, injected version). | Five separate runs of the real-binary test all passed; three timed runs: 1578, 1502, 1764 ms. Full suite runs: 451/451 (twice in this round). | The real-binary test still depends on starting the CLI. A stall over 30 s fails with "CLI reported an unexpected version". | No |

**F-1 to F-10** are unchanged by this round (status as in the post-remediation package §3):

| ID | Status |
|---|---|
| F-1 | resolved |
| F-2 | **open**; blocks `db reset` and `test db` |
| F-3 | resolved |
| F-4 | assessed; seed and test scripts must refuse `PG*` |
| F-5 | **now resolved by this redesign**, with the limitations above |
| F-6 | **open**; blocks `gen types` and `test db` |
| F-7 | open, low; no block |
| F-8 | open, low; no block |
| F-9 | open, low; no block |
| F-10 | **open**; blocks seed and test scripts |

N-7 (the B1 branch's upstream is `origin/main`) is not in this round's scope and is unchanged.

---

## 4. Output paths considered (stdout, stderr, exceptions)

| Path | `db:status` | `db:start`, `db:stop`, `db:lint` | `db:migration:new` |
|---|---|---|---|
| CLI stdout | bounded collector → `statusSummary` → allowlisted, rebuilt values only | counted and scanned for hints; **never displayed** | counted and scanned; never displayed; created files read from disk |
| CLI stderr | counted and scanned for hints; never displayed | same | same |
| CLI exit code | normalised; 0 with unusable output becomes 70 | normalised and reported in a fixed message | normalised |
| CLI stdin | closed (`'ignore'`): a prompt cannot wait invisibly | same | same |
| Launch failure (sync throw or `error` event) | fixed message with error code only; 127 | same | same |
| Status parse failure, oversize or depth | one fixed line, no input; 70 | – | – |
| Wrapper policy refusal | `run-supabase: <reason>`: names, versions, fixed text; never values (Stage 3 tests) | same | same |
| Version check output | captured by `verifyCli`; never printed; `--version` prints the verified constant | same | same |
| Heartbeat | – | fixed text with elapsed seconds | – |
| Exception inside the wrapper | parse paths cannot throw on untrusted input (tested). A failure writing to the terminal (for example a closed pipe) or a stream error would surface as Node's stack trace, which contains no CLI data. | same | same |

---

## 5. Performance measurements (N-4)

Run in this round: `node --max-old-space-size=4096 perf.mjs` (session scratchpad), Node v24.21.0, Windows 11. The "before" rows load the removed `createLineRedactor` from the exact source embedded in the previous review package.

```text
### Before: removed createLineRedactor (no newline in the input)
single chunk   8 KiB    278.9 ms
single chunk   16 KiB   1141.7 ms
single chunk   32 KiB   4360.6 ms
512 B chunks   8 KiB    1603.9 ms
512 B chunks   16 KiB   12284.9 ms

### After: createOutputMonitor (stdout/stderr of every command except status)
single chunk   32 KiB   1.0 ms
single chunk   1 MiB    5.7 ms
single chunk   16 MiB   69.0 ms
single chunk   64 MiB   265.5 ms
  512 B chunks 32 KiB   0.7 ms
  512 B chunks 16 MiB   166.5 ms
65536 B chunks 16 MiB   109.3 ms
65536 B chunks 64 MiB   348.7 ms

### After: createBoundedCollector (status stdout; stores up to 256 KiB, then counts only)
64 KiB chunks  256 KiB  2.7 ms
64 KiB chunks  16 MiB   45.0 ms

### After: end to end through execute() with a stand-in CLI writing one line, no newline, 64 KiB chunks
start          1 MiB    295 ms (exit 0)
start          8 MiB    292 ms (exit 0)
start          32 MiB   460 ms (exit 0)
start          128 MiB  1081 ms (exit 0)
```

**Reading:**
- The old splitter's time grows about 4× for each doubling of input: 279 → 1,142 → 4,361 ms. Chunked input was far worse: 16 KiB in 512 B chunks took 12.3 s.
- The new monitor grows about linearly: 1 MiB 5.7 ms; 16 MiB 69 ms; 64 MiB 266 ms in one chunk; 64 MiB in 64 KiB chunks 349 ms.
- End to end through a real child process, 1 → 128 MiB (128×) takes 295 → 1,081 ms, dominated by process start-up and pipe transfer.

---

## 6. Test commands and results (run in this round)

The full run started at 2026-11-08T14:08:11+01:00 and finished at 14:15:29, with Node v24.21.0 and Vitest 5.1.0.

| Command | Exit | Result |
|---|---|---|
| `npm run test:guards` | 0 | **451 passed (451)**, 6 files, 30.45 s |
| `npm run test:rules` | 0 | 65/65 |
| `npm run test:unit` | 0 | 12/12 |
| `npm run typecheck` | 0 | no output |
| `npm run lint` | 0 | no output (no problems) |
| `npm run format:check` | 0 | "All matched files use Prettier code style!" |
| `npm run db:guard` | 0 | discovery `git`, 154 files, 0 local environment files, 24 binary files listed, "no hosted references found" |
| `npm run build` | 0 | "Compiled successfully in 4.6s" |
| `npm run test:checks` | 0 | 47 passed, 0 failed, 0 warnings |
| `npm run test:app` | 0 | 75 passed, 0 failed |
| `npm run test:visual` | 0 | all screenshots match (8 byte-identical) |
| `npm audit` | 1 | 8 moderate (the same `minimatch` advisory through `eslint-config-next`; unchanged) |
| `npm audit --omit=dev` | 0 | 0 vulnerabilities |

**Guard tests per file:**

| File | Tests |
|---|---|
| `run-supabase.test.mjs` | 214 |
| `assert-local-canonical.test.mjs` | 69 |
| `output-safety.test.mjs` | **64** (previously 41) |
| `check-no-hosted-coverage.test.mjs` | 54 |
| `assert-local.test.mjs` | 30 |
| `check-no-hosted.test.mjs` | 20 |
| **Total** | **451** (= 428 − 41 + 64) |

**Other runs in this round:**
- `npx vitest run --project db tests/db/guards`: 451/451 (an earlier full run in this round).
- The real-binary test alone (`-t "the real CLI binary is verified"`): 5 of 5 passed, then 3 timed runs (1578, 1502, 1764 ms).
- Wrapper smoke run: `--version` gives `3.0.0`, exit 0; `--help` gives the wrapper help, exit 0; `status -o env` is refused, exit 1; `db reset` is refused as not enabled, exit 1.

**Development note (honest record):**
- The first run of the rewritten F-5 suite had 5 failures. Two were **real gaps in the new URL check**, both fixed before the results above:
  - an encoded host (`%31%32%37.0.0.1`), which WHATWG decodes;
  - a dot segment (`/a/../b`), which WHATWG collapses.

  The raw text is now checked before parsing.
- Three were mistakes in the tests: a regex precedence error, a label character class, and a nesting input that hit the size limit first.

---

## 7. Evidence that credentials are not printed
- Every end-to-end test plants markers in every format and asserts that no marker appears in the wrapper's stdout or stderr. `onlyWrapperLines` asserts that **every** printed line matches one of the wrapper's fixed formats, so new CLI text cannot appear unnoticed.
- No raw-output path exists in `run-supabase.mjs`: the only writes are fixed strings, validated status lines, filesystem-derived migration names, hints from the fixed table, and error codes.
- A search of every regression output saved in this round for `MARKER` and `LEAK` found none.

---

## 8. What remains unproven, and a reviewer decision
**Cannot be proven without a running local stack** (unchanged from the post-remediation package §4.4):
- the real `status -o json` keys;
- what `start` prints when piped;
- whether the CLI writes credentials to files, Docker container settings or the console device directly;
- real error wording (it affects hints only).

**Decision for the reviewer: `db:lint` output.** With raw output withheld, `db:lint` reports only success or failure. Options:
1. Accept this until the lint format can be observed, then add an allowlisted lint formatter.
2. Treat `db lint` as an exception that may show raw output. This contradicts "never display raw output", so it is not recommended without a format check.

---

## 9. Confirmations
- **Docker and WSL:** not installed or started.
- **Supabase:** not started; no hosted connection, login or project linking. The only real CLI execution was `--version`, by the test suites and the wrapper's verification. `status`, `start`, `stop`, `db lint` and `migration new` were exercised only through stand-in Node scripts.
- **Database:** no migrations, seeds, resets or type generation.
- **Application:** no feature, UI, product-behaviour or product-policy change.
- **Git:** no commit, push, PR, merge or deployment. `.git/FETCH_HEAD` is still dated 07:58:34. Git was used read-only in the repository, plus `git init`/`git add` inside temporary test folders.
- **B1:** not complete. Stopped here for independent review.
