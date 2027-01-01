# P1: the one-off joining fee (Paystack)

Founder decisions, 17 December 2026: Paystack; Individuals pay once, after confirming their email address; registering an
organisation is free for now. The fee is **NGN 2,000**.

## What happens

1. Sign-up says what joining costs before anyone types anything.
2. After confirming their email address, an individual sees the joining fee page and pays on Paystack's own page.
3. On return, Ceempod asks Paystack whether that payment succeeded. Only then can they set up a profile and go in.

Coming back from Paystack proves nothing by itself. If someone pays and closes the page, "Check my payment" or "Pay"
finds the payment; nobody is charged again while an earlier payment is unfinished or cannot be checked.

Members who finished onboarding before the fee was switched on never pay. An organisation's contact person pays only to
take part as a member, otherwise choosing "organisation" would be a way round the fee.

## How a payment is trusted

- The amount and reference come from the database, never from the browser.
- The app's server asks Paystack, then signs the answer with a key known only to the server and the database. The
  database refuses anything unsigned, or whose amount, currency or mode differs. Members cannot mark themselves as paid.
- One unfinished payment at a time. To start another, the app must name every unfinished payment it has just checked with
  Paystack; the database refuses if a different one was started meanwhile (a double click, two tabs), and a unique index
  holds even if that check were wrong. The earlier one is marked `replaced`. If its money arrives after all, it still
  counts, or is marked `duplicate` if they had already paid.
- Test payments never count once the fee is in live mode.
- Ceempod stores the amount, times, Paystack's payment number and its own reference. Never card or bank details.
- Payment records are never deleted, not even all at once. When an account is deleted, its record stays without the
  person; the audit trail keeps the payment reference next to the old member id.

## What is off

Applying the migration changes nothing for anyone: the fee is off and there is no signing key. Sign-up stays closed until
ALL of these are true: `PAYMENTS_READY` is true, the server has a Paystack LIVE key
and a signing key, and the policies are published.

## Switching it on (operator)

1. Vercel, app project: set `PAYSTACK_SECRET_KEY` and `PAYMENT_SIGNING_KEY` (32 to 200 random characters). Use a test
   key with test deployments only.
2. Supabase SQL editor, with the same signing key:

   ```sql
   update private.joining_fee_settings set signing_key = '<the same key>', mode = 'test', enabled = true;
   ```

3. Pay once with one of Paystack's published test cards, cancel once, and pay once without returning to the site.
4. To go live, a reviewed change sets `PAYMENTS_READY = true`. The operator sets the live key and `mode = 'live'`.

Changing the signing key: switch the fee off, change both places, switch it on. Unfinished payments are checked again
with the new key. Changing the amount: a reviewed change to both a new migration and
`lib/payments/format.ts`. Unfinished payments keep the amount they were started with.

## Refunds

Proposed, not yet confirmed by the founder or reviewed by the lawyer: a full refund if someone is charged twice, or pays
and cannot get access; anything else is the founder's decision. Refunds are made in the Paystack dashboard. To find
second payments:

```sql
select reference, provider_id, amount_kobo, paid_at from private.joining_payments where status = 'duplicate';
```

## Limits of this version

- No Paystack webhook. Receiving one needs a database door open to visitors, which the security rules do not allow.
  Someone who pays and never returns stays unpaid in Ceempod until they come back; Paystack's dashboard shows them.
- Someone who leaves a Paystack page open, starts again, and then pays on both pages is charged twice. Paystack cannot be
  stopped from here: the second payment is marked `duplicate`, to be refunded.
- If an account is deleted while a payment is unfinished and that payment then succeeds, Ceempod cannot record it. It
  shows only in Paystack's dashboard, under the same reference.
- A refund made in Paystack does not change the record in Ceempod or close the account.
- Only tested against a stand-in for Paystack. Step 3 above is still needed.

## Needed before launch

- The refund rule.
- The lawyer's review of the fee, refunds, and sending a member's email address to Paystack. The Terms, Privacy Policy
  and Retention drafts do not mention any of these yet.
- A Paystack business account approved for live payments.
