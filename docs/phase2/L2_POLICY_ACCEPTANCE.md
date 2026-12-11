# L2: sign-up declarations and policy acceptance (25 November 2026)

**Branch:** `phase-2/l2-policy-acceptance`, local only, stacked on `phase-2/local-engine-verification`.
**Spec:** Legal, Privacy and Community Compliance §5, plus the founder decisions of 24 and 25 November 2026.

Not pushed, merged, published or deployed. **No policy is published.**

## What it does

**Three separate declarations,** never one generic consent, each tied to its own policy, in the spec's wording:

| Declaration | Policy | Recorded as |
|---|---|---|
| "I confirm that I am 18 years of age or older." | Age and Eligibility | `age_18_plus`, accepted |
| "I have read and agree to Ceempod's Terms of Service." | Terms of Service | `terms_agreement`, accepted |
| "I have read Ceempod's Privacy Policy and understand how my personal data is processed." | Privacy Policy | `privacy_acknowledgement`, **acknowledged**: recorded separately; not consent to every processing activity |

**Fail closed:**
- Sign-up is **closed** until the Terms, the Privacy Policy and the Age and Eligibility Policy all have a published version in force. The sign-up page shows "Sign-up is not open yet…", and the server action refuses as well.
- **Nothing is published today, so sign-up is closed.**
- The database refuses to record declarations while those policies are unpublished.

**At sign-up** (when open):
- Three unticked boxes, plus links to each policy with its version.
- The server action checks every box (only the form's own value counts) and that each version shown is still the one in force. A direct request can't skip them.
- No account is created otherwise.

**After email confirmation:**
- Declarations are **recorded only once the email address is confirmed**. The spec forbids trusting user metadata as proof, and there is no session before confirmation.
- The member confirms them in onboarding's last step ("Your email address is confirmed, so your declarations can now be recorded…"). Onboarding cannot finish without them.

**Existing members:**
- When the policies are first published, or a new version asks members to act (`member_action_required`), onboarded members are sent to `/legal/accept` before the app.
- A clarification (no member action) doesn't ask anyone again. A Privacy Policy update stays an acknowledgement, not consent.

**Server-side enforcement:**
- `private.require_onboarded()`, which every member action calls, refuses without the current declarations once the policies are published.
- `complete_onboarding()` likewise.
- The app's gate only decides what to offer; if the status can't be read, the database still refuses.

**Records** (`public.policy_acceptances`):
- One row per declaration: account, policy, **exact version**, declaration, kind, source (`signup` or `reacceptance`), the **SHA-256 of the published text**, and the time.
- Immutable: no update or delete, even by the owner, except when the account itself is deleted (R-26).
- Members read only their own; nobody writes directly.
- A later version never overwrites an earlier record, so history is kept.
- Audited (`policy.declared`, versions only).
- `/settings/legal` shows the member's own records.

**Publication** (`private.policy_publications`):
- A version is published by a **reviewed migration** inserting its row: version, dates, SHA-256 of the text, and whether members must act.
- No API role can read or write it; rows never change.
- A unit test fails unless the versions published in `lib/legal/policies.ts` and in migrations match exactly. The registry also refuses to publish a version until legal review is recorded as completed (L1).

## The TEST policy fixture (tests only)
Sign-up is closed while nothing is published. So, to test the open sign-up, automated tests "publish" **three clearly labelled test texts** (version 0.1, "Test fixture: not a Ceempod policy"):
- **App:** `lib/legal/test-fixture.ts`, active **only** when `CEEMPOD_TEST_POLICY_FIXTURE=on` **and** `SUPABASE_URL` is a loopback address (127.0.0.1, localhost or ::1). A deployment points at a hosted project, so it can never appear there; a unit test covers this.
- **Database:** `supabase/tests/policy-fixture` (CI-only, the disposable local stack). It has the same SHA-256 as the app's texts, checked by a unit test, and records the declarations for the seeded fixture accounts.
- **CI:** runs it after the database tests and before the browser checks. The test server's default turns it on; the app suite's L1 section starts a second server with it **off**, to keep proving the real, unpublished state.

## Decision to confirm (founder)
**While nothing is published, existing accounts are not blocked:** there is nothing they could declare.
- The fail-closed control is at registration: no new account can be created.
- Blocking existing accounts too would lock everyone out, the founder's account included, until publication.
- To block them as well, say so; it is a one-line change in `private.declarations_ok`.

## Evidence (local, Docker Desktop, 25 November 2026)

| Check | Result |
|---|---|
| Fresh `db:reset`; `db:lint` | clean |
| pgTAP (all files) | **1,004 tests in 31 files pass**, including `170_policy_acceptance` 33/33 |
| Post-run, API, post-API, evidence | 30/30, 38/38, 4/4, 1/1 |
| Generated types | match (regenerated for the new table and two functions) |
| Bootstrap race (after a reset) | 12/12 |
| Unit tests | 167/167 |
| Guards | 620/620; `db:guard` clean |
| Typecheck, lint, build | pass |
| App suite | **552 passed, 0 failed** (new L2 section; the L1 section runs on a fixture-off server and confirms sign-up is closed) |
| CSP, Chromium and WebKit | 12/12 each |
| Accessibility journeys, Chromium and WebKit | 19/19 each |
| **Real-stack browser suites, CI order, TEST policy fixture on** | **all 12 pass**: MFA 5, C1 13 (2 inconclusive and 1 not run, as before: local Auth limits), onboarding 5 (records the declarations), profile 7, Learn 4, review 10, Pods 6, workspace 6, messaging 7, reports 7, Guild people 6, ventures 6 |

**pgTAP `170_policy_acceptance` covers:**
- closed and fail-closed behaviour;
- each box, and stale versions;
- enforcement on member actions;
- three distinct records, row security and immutability;
- audit;
- a clarification versus a material change, and re-acceptance with history kept;
- the onboarding requirement and the confirmed-email requirement.

**Security allow-lists extended (for review):**
- members may read `policy_acceptances` (their own rows);
- members may call `record_policy_declarations` and `get_my_policy_status`.

These are the database tests 020, 025 and 040 and the API surface list.

**Found and fixed during testing:**
- The sign-up form first pulled the policy registry, and a Node crypto import, into the browser bundle; the CSP blocked its `eval`. The wording now lives in a client-safe module, and no policy text reaches the browser.
- The accept page treated an *unknown* onboarding state as unfinished.

## Not in L2
- Optional, withdrawable consents (none are used yet).
- Notifying members of a policy change (needs the notices work).
- Data-retention and Community and Safety acknowledgements (the spec requires none at sign-up).
- Account closure (L3).
