# L3a: closing an account (as built)

**Branch:** `phase-2/l3a-account-closure`, based on R-26b (`46fa268`).

**Spec:** `CEEMPOD_L3_CLOSURE_PRIVACY_REQUESTS_SPEC_DRAFT.md`, approved by the founder on 5 December 2026. This batch implements L3-2 to L3-7, L3-11 and L3-12 for closure. L3b (export) and L3c (privacy requests) come next. No legal effect is claimed; the 30-day period and the wording still need **[counsel]** confirmation.

## For members

- **Where:** Settings → **Close your account** (`/settings/close-account`).
  - The page says what is **erased**, what is **kept for other members** (R-26, R-26b), what is **not removed automatically** (text others wrote), and **when** it happens.
  - It also lists what the member is responsible for now: Pods they lead with others, reviews or appeals assigned to them.
- **To ask:**
  - an optional note, "Anything else you want removed?";
  - **the password, entered again**, which is checked by a separate client so the member's session is untouched, and counted against the sign-in limit;
  - a confirmation tick, then a confirm dialog.
  - With an authenticator app, the database also requires an MFA session; the member is sent to the MFA step and back.
- **For 14 days the account is closing:**
  - Everything the member shared becomes private (saved, so it can be restored), and Pod suggestions are turned off.
  - Every member action that needs a set-up member is refused, as are direct messages.
  - A banner on every page says so, with a link to **Cancel closure**. Cancelling restores what they had shared; Pod suggestions stay off until they turn them on.
- **Access log:** "Asked to close your account" and "Cancelled the closure of your account".

## For Guild leads

- **Where:** **Account closures** (`/guild/closures`), in the Guild tools, for a Guild lead with MFA.
  - Requests are shown oldest first, with their status: cooling off until a date, or ready, with days left to the 30-day target (highlighted near the end and when overdue).
  - The page shows anything the member asked to have removed, and their open items.
- **Carry out closure:** after the 14 days only, with a confirmation and an optional note on what was handled by hand. A Guild lead can't carry out their own closure.
  - It deletes the account through the R-26 and R-26b path: shared work is kept for others, and personal data is erased.
  - The request keeps only dates, counts and the note; the member id and their list are cleared.
  - It is audited as `account.closed`, with counts.

## Data (`20261213120000_l3a_account_closure.sql`)

- `members.closing_at` and `private.closure_requests`, with one open request per member and no API access.
- `private.require_onboarded()` now also refuses a closing account; `private.can_send()` refuses direct messages to or from one.
- Functions:
  - members: `get_my_closure`, `request_account_closure`, `cancel_account_closure`;
  - Guild lead: `get_closure_queue`, `carry_out_closure`.
- All of them are in the allow-lists, and the generated types are updated.

## Tests

| Suite | Coverage |
|---|---|
| Database: `260_account_closure` (32) | The 14-day date; one open request; shared rows become private and suggestions go off; the freeze (goals, skills, re-enabling suggestions) while the member can still read; others no longer see what was shared; cancelling restores exactly what was shared. MFA is required with an authenticator app. **Queue:** members and a Guild lead without MFA are refused; the queue shows the removal list. Carrying out is refused before 14 days, then deletes the account and keeps only dates, counts and the note; audited; done only once. |
| Unit: `closure.test.ts` | 14 and 30 days are the same in the database and the wording; no legal claims; defensive parsing; open items. |
| Browser (real local stack): Profile PR-9 | A wrong password is refused; the right one closes the account. The banner shows on Home, the access log records it, and the closing page offers cancel. Cancelling removes the banner. Axe finds no serious issues. |

Carrying out a closure in the browser needs a Guild lead's MFA code and 14 days to pass; the database tests cover it.

## Test infrastructure

The local Auth service allows 30 sign-ins per 5 minutes from one address. The browser suites now come close to that, so the local runner and CI wait 5 minutes before the Reports suite.
