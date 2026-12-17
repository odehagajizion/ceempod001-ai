# Phase 1, step 2: closing two access gaps

Status: built, not merged and not applied to any hosted database. The founder approved the Phase 1 brief and this step on
17 December 2026. Nothing here opens registration, switches the fee on, or adds entitlements (that is step 3).

## What changes

| Function | Before | Now |
| --- | --- | --- |
| `submit_venture`, `resubmit_venture` | Any signed-in person | Finished onboarding, account not closing, current declarations made (`private.require_onboarded()`) |
| `complete_onboarding` | Declarations needed only once the policies were published | Refused until the Terms, Privacy and Age policies are published and declared |

Migration: `20261217130000_p1_close_access_gaps.sql`. It replaces three functions with the same signatures. No table, row
or privilege changes. Applicants can still read applications they already sent.

In the app, `/ventures/apply` asks people to finish setting up first, and onboarding explains when it cannot finish
because the policies are not published.

## Effect to know about

Until the policies are published, nobody new can finish onboarding on any database with this migration, including the
pilot. That is intended. Members who already finished are unaffected.

## Not covered here (step 3)

- Unpaid organisation contacts can still enter the app area and browse Pod cards (`list_open_pods`).
- Payment is still checked once, at onboarding.
- Switching the fee off still lets people onboard free.

## Tests

- `150_ventures.test.sql`: no session, unfinished onboarding, closing account, declarations due, all in place.
- `090_onboarding.test.sql`: policies unpublished, published but not declared, declared.
- `280_joining_fee.test.sql`: the fee rules still hold with the policies published.
- `tests/db/api/ventures.test.mjs`: the same refusal through the real local API.
- `tests/payments.mjs`: the venture page for paid and unpaid people who have not set up.

`npm run db:test` now publishes the TEST policy versions after the pgTAP runs, because the API tests finish onboarding.

## Undoing it

Re-create the three functions from `20261204120000_e1_ventures.sql` and `20261217120000_p1_joining_fee.sql` in a new
migration. No data needs restoring.
