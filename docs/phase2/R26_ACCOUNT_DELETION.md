# R-26: shared work after account deletion (24 November 2026)

**Founder decision (approved):** Ceempod must not automatically delete an entire shared Pod, project or collaborative record solely because one member deletes their account. Where there is a lawful basis to preserve shared work, and the rights of the remaining collaborators permit it, the shared material may be preserved while the departing member's personal information and attribution are removed or anonymised where appropriate. Personal data that is no longer necessary is erased, subject to legal obligations, legitimate retention grounds and other people's rights. Account deletion does not transfer intellectual property to Ceempod or to the remaining collaborators.

**Branch:** `phase-2/r26-account-deletion`, local only, stacked on L1. **Migration:** `supabase/migrations/20261205120000_r26_account_deletion.sql`. **Test:** `supabase/tests/database/160_account_deletion.test.sql` (41 assertions).

> **Status: verified locally (25 November 2026), not yet in CI.** Run on Docker Desktop, through the project's wrappers with the local-engine verification (branch `phase-2/local-engine-verification`), on a fresh `db:reset`:
> - Every migration applied, including this one.
> - `db:lint`: clean.
> - pgTAP: **971 tests in 30 files pass**, including `160_account_deletion` (41/41) and the never-run tests of #19–#21.
> - Post-run 30/30, API 38/38, post-API 4/4, evidence 1/1, concurrency 12/12.
> - The first run caught two problems: a regression here (the E2b `leave_pod` step that unassigns a leaver's unfinished tasks had been dropped; fixed, and test W-8 passes again) and two mistakes in the new test (fixed).
> - **`db:types:check` reports drift, but not from this migration:** the 10 functions of #20 (Guild people) and #21 (ventures) were never added to `lib/supabase/database.types.ts`. Regenerating belongs on those branches.
> - **Not run locally:** the real-stack browser suites (`test:*-real`) and the CI-only fixture suites.

## How an account is deleted today (confirmed from the code)
- **No deletion flow exists.** There is no delete-account screen, server action, API call, function or background job anywhere in the app. The member-facing closure and erasure flow is L3.
- **The only path is an operator deleting the Auth user.** That cascades to `public.members` (`ON DELETE CASCADE`) and from there to every table that references the member.

| Data | Before this migration | After it (verified locally by `160_account_deletion`) |
|---|---|---|
| Profile, onboarding, goals, evidence, skill levels, activity signals, conduct acceptance, notices, blocks | Erased (cascade) | Unchanged: erased |
| Their messages, including in Pod conversations | Erased (cascade) | Unchanged: erased. Personal messages are not kept merely because they sit in a shared Pod. |
| Direct conversations they are in | Erased, including the other person's messages | Unchanged: erased (see "Not resolved") |
| **A Pod they founded, with other members** | **The whole Pod erased**: other members' tasks, check-ins and the Pod conversation | **Kept for the remaining members.** The Founder reference is removed; **nobody is made Founder**; pending requests are declined ("The Pod's Founder left Ceempod."); the Pod is hidden from Discover and takes no new requests; Founder-only actions are refused to everyone. |
| A Pod they founded, alone | Erased | Erased (nobody to keep it for) |
| A Pod without a Founder, when its last member leaves or is deleted | (not possible before) | Erased, and audited (`pod.erased`) |
| Their Pod memberships, check-ins | Erased | Unchanged: erased |
| Tasks they created or were assigned, and Pod overview edits | Kept; reference set to null | Unchanged |
| **Reviews they wrote for other members** | **Erased** (cascade from the reviewer) | **Kept with the member they were written for**; the reviewer reference is removed |
| Reviews they were assigned and had not sent | Erased | Declined exactly as `decline_review` does; the evidence is released back to the queue |
| Appeals they were assigned to decide | **Deletion failed** | Returned to "filed" for a Guild lead to reassign |
| Appeals they decided | **Deletion failed** | Kept with their outcome; the decider reference is removed |
| Roles they granted or revoked; reviews or appeals they assigned; join requests they decided | **Deletion failed** (no delete rule) | Kept; their reference is removed |
| Venture applications they made | Erased (cascade) | Unchanged: erased. These are single-applicant records. |
| Venture notes they wrote; reports they made or were the subject of | Kept; reference set to null | Unchanged |
| Audit trail | Kept forever; member ids remain | Unchanged, plus an `account.deleted` system event (counts only) |

**Guards:** every append-only or immutable table keeps its rules. The only new allowance is narrow. Inside a cascade (`pg_trigger_depth() > 1`), an UPDATE may **only** set the named member reference to null (`private.only_detached`). Direct updates are still refused, and the test checks this. Several Founder checks used `founder_id <> me`; with no Founder that would be null and let anyone through, so they now use `is distinct from`.

**App change:** the access log describes `pod.erased` ("A Pod you were the last member of was erased").

## The founder's safeguards, and how each is met
| Safeguard | How |
|---|---|
| Replacing a name with "Former Member" is not anonymisation if the person is still identifiable | References are removed, not relabelled. **Free text others wrote can still name the person** (task titles, review text, other people's messages). That cannot be removed automatically; see "Not resolved". |
| Personal messages are not kept indefinitely because they relate to a shared project | Their messages are still erased with the account. |
| Other members' legitimate contributions are not deleted without assessment | Shared Pods are kept for the remaining members; reviews written for others are kept. |
| No silent transfer of ownership, IP or commercial rights | Nobody is made Founder. The Pod record holds no IP or commercial rights; members' own agreements govern those (Terms §6). |
| Where shared material cannot be kept, document the handling | See the next section. |
| Audit and legal records kept only for justified periods, with restricted access | The audit trail is not readable by any API role. **Its retention period is not implemented** (it is append-only by design, R-02): L5. |

## Where shared material cannot be kept, or the decision is not taken
- **Direct conversations** are erased with either participant, including the other person's messages. Keeping them would need a decision on the remaining participant's rights against the departing person's. This is a candidate for counsel and the founder.
- **Free text naming the person** (task titles, review text, check-ins and messages by others) is kept as written. Removing it needs a human review step (L3 erasure workflow), not an automatic rule.
- **Founder succession:** a founderless Pod keeps working for its members, but nobody can accept new members or close it. Whether a remaining member may take over is a product decision that has not been taken. A Founder who simply leaves is still blocked while others are in the Pod (R-23, unchanged).
- **Audit events** keep member ids indefinitely, against the Retention policy's 12-month target. They need a retention design (L5).
- **Backups and processors:** nothing here reaches backups or providers. That is operational (Retention §10, §12).

## Still required (not done here)
1. **CI:** the database tests pass locally (above). They should also pass in CI before merge, once Actions minutes return. Before that, the generated types for #20 and #21 need regenerating on those branches.
2. **L3:** the member-facing deletion request, identity check, confirmation and the human review of free text. Apply it to the development project, then production, only with approval.
3. **Migration order:** it is stacked on #19 → #20 → #21 → K → L1. It deploys after them.

## Database testing approach (founder decision)
- **Local:** Docker Desktop and the Supabase CLI, through the existing wrappers (`npm run db:start`, `db:reset`, `db:test`). They refuse any command outside their allow-list and any hosted project. This now works on a Windows machine with Docker Desktop, after the per-shell opt-in `CEEMPOD_LOCAL_ENGINE=docker-desktop` (positive local-engine verification, finding F-2, on branch `phase-2/local-engine-verification`).
- **The separate development Supabase project, for controlled remote integration tests:** the current tooling is local-only by design. `db:guard` fails on any hosted reference in the repository, and the CLI policy refuses commands that are not allowed. Using the development project means a deliberate, reviewed change to that tooling: for example, its project reference and keys only in local environment files, never committed; an explicit allow-list of that one project; and production still refused. **This has not been changed**, because it needs approval.
- **Production stays separate:** nothing here contacts or changes any hosted project.
