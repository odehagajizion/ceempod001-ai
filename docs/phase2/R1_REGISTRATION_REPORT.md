# R1: registration as an Individual or an Organisation. Report

16 December 2026, branch `feat/secure-registration`, from `45d4dc9`. The audit is in `R1_REGISTRATION_AUDIT.md`.

**Not production-ready.** The app side is built and tested against a local stand-in. The database side is written but has
not run yet: it runs only in GitHub Actions. Google, CAPTCHA and real email need your setup, then a real test.
No hosted Supabase project was contacted or changed.

## 1. Audit findings

| | Finding | Now |
|---|---|---|
| A1 | A member and a profile were created at sign-up, before the email was confirmed | Created when the email is confirmed |
| A2 | With "Confirm email" off in Supabase, the app would have let an unconfirmed person in | The app refuses that session |
| A3 | Supabase CAPTCHA covers every password check, including closing an account | All those forms send a token |
| A4 | The content security policy would have blocked Turnstile | Its one address is allowed, only when a site key is set |
| A5 | Google creates an account even when sign-up is closed | Google is offered only while sign-up is open |
| A6 | Someone can register another person's address with their own password | Remaining risk, section 13 |
| A7 | The app's own limits are counted per server process | Remaining risk, section 13 |
| A8 | A Google-only account has no password, and closing an account asks for one | The person first sets one with "Forgot your password?" |

## 2. Registration flow

1. `/sign-up` asks how to join: Individual or Organisation.
2. The form for that choice, or Continue with Google.
3. Email sign-up: "Check your email". Nothing is stored in Ceempod's tables yet. What was typed waits in an encrypted,
   HttpOnly cookie for two hours.
4. The link confirms the address. In the same browser, registration completes by itself.
5. Google, and anyone without that cookie: `/register/complete`, where they check the details and tick the three
   declarations.
6. An individual goes to onboarding. An organisation goes to its status page, "Waiting for review".

Sign-up stays closed until the Terms, Privacy Policy and Age Policy are published, as before R1.

## 3. Individual

Full name, email, password (12 or more characters), 18+, Terms, Privacy. The full name is private and is never used as the
display name. Nobody is asked to be a "Learner" or a "Builder": those words are a description and give no access.

## 4. Organisation

Name, kind (five choices), official email, contact person, position, optional website, description. With email sign-up the
official email is the sign-in address. The registration is stored as **pending**, and pending gives no access. The contact
person has an ordinary member account.

**Not built, because no process has been approved:** approving, rejecting or suspending an organisation; organisation
owners, colleagues and invitations; organisation projects. The database refuses every change to a registration, so nobody
can approve one by accident. A person who already has an account cannot add an organisation yet.

## 5. Google sign-in status

Code built: PKCE, Supabase's own state check, an unconfirmed address refused, cancelled and failed visits handled.
**Off** until `GOOGLE_SIGN_IN=on`. Never tried with real Google.

## 6. Email confirmation status

Required in the app and in the database function. There is a "Send the link again" button: three emails an hour for one
address, sign-up and reset included, with the same answer for every address. Branded confirmation and reset emails are in
`supabase/templates/`. Hosted projects do not read those files. No real email was sent.

The link signs a person in only in the browser where they started. In another browser the address is still confirmed, and
they sign in and finish the last step there.

## 7. CAPTCHA status

Turnstile is built into sign-up, sign-in, password reset, resend and account closing. **Not active.** It needs the keys
and the Supabase setting. The tests used a stand-in for Cloudflare's script.

## 8. One email, one identity

Supabase Auth keeps one user for each address and links a Google identity to it when the address is confirmed. Ceempod's
member row uses that user's ID as its key, so a second profile is impossible. Registration happens once: a repeated or
simultaneous call returns the first answer.

## 9. Roles and permissions

`members.account_category` is what a person says they are. It is set once and no rule grants anything from it. Roles stay in
`role_assignments`, which only the existing audited functions write. Provider profile data is used for one thing: suggesting
a name the person can change.

## 10. Migration

`20261216120000_r1_registration.sql`. It adds and replaces; it drops nothing. Members who finished onboarding become
"individual". Members who had not finished are asked once, when they next continue.

## 11. Access rules (RLS)

New table `organisation_registrations`: a member reads only their own rows, and nobody writes to it directly. One new
function, `complete_registration`, for signed-in people only; it acts only on the caller. It is SECURITY DEFINER, like the
app's other write functions, because members have no write access to these tables; its search path is fixed. No existing
policy changed.

## 12. Tests

Run on 16 December 2026, on this computer, in Chromium, against a local stand-in for Supabase, Google and Cloudflare:

| Check | Result |
|---|---|
| Build, type-check, lint | Passed |
| Registration journeys (new) | 62 passed |
| App suite | 556 passed |
| Accessibility journeys | 21 passed |
| Content security policy | 12 passed |
| Page checks | 50 passed, 1 warning (links from the landing page to app.ceempod.com) |
| Unit tests | 212 passed |
| Repository rules and guards | 65 and 620 passed |
| Search of the browser bundle for server secrets' names | None found |

Not run: WebKit and Firefox, and the visual comparison. CI runs the first two for accessibility and the security policy.

**Not verified: every database rule.** `270_registration.test.sql` (46 checks), `920_registration_concurrency.test.sql`
(8 checks) and the updated older suites are written and have not run. `lib/supabase/database.types.ts` was edited by hand
and CI compares it with the real schema. Supabase's security advisors were not run, because they need a hosted project.

| Asked for | Where | State |
|---|---|---|
| Pages and redirects, both categories, Google, resend, CAPTCHA refusal | `tests/registration.mjs` | Passed, against the stand-in |
| Under 18, Terms recorded, invalid category, metadata, RLS, one profile | pgTAP 270 | Waiting for CI |
| Simultaneous registration | pgTAP 920 | Waiting for CI |
| Pending organisation cannot start a project | pgTAP 270 | Waiting for CI. True today because onboarding is required |
| Organisation invitations, admin approval, organisation roles | None | Those features do not exist |
| Suspended accounts | None new | Only Supabase's own ban exists |

## 13. Security: remaining risks

- **Someone else's address (A6).** A stranger can register your address with their password. If you open that link, your
  address is confirmed and the stranger's password may work. The email says to ignore it if it was not you. Resetting the
  password removes the stranger's access to new sign-ins.
- **Limits per server process (A7).** With several servers each one counts alone. Supabase's own limits still apply. A shared
  store is needed before a public launch.
- **No "suspend this person" feature** for Ceempod staff.
- **No required second step (MFA) for organisation contacts.** Nothing to protect until organisations can act; require it
  with the approval work.
- **Privacy Policy.** Its text must cover the full name and the organisation details before sign-up opens.

## 14. Manual setup

Do this on the development project first. Never put a secret in GitHub or in a `NEXT_PUBLIC_` variable.

1. **Google Cloud:** create an OAuth client (web). Its redirect address is
   `https://<project-ref>.supabase.co/auth/v1/callback`.
2. **Supabase, Google provider:** paste the client ID and secret, and switch it on. Then set `GOOGLE_SIGN_IN=on` in the app.
3. **Supabase, email provider:** "Confirm email" on.
4. **Supabase, redirect addresses:** the site address, and `<site>/auth/callback` with its query (`<site>/auth/callback**`).
5. **SMTP:** your own email sender, with SPF, DKIM and DMARC on the sender domain.
6. **Email templates:** paste `confirmation.html` and `recovery.html`. Also switch on the "password changed" notice.
7. **Cloudflare Turnstile:** create a widget for the site's domain.
8. **CAPTCHA:** put the secret key in Supabase and the site key in `TURNSTILE_SITE_KEY` **in the same step**. One without
   the other blocks sign-in or leaves the check inactive.
9. **Passwords:** minimum 12; leaked-password protection on (needs the Pro plan).
10. **Supabase rate limits:** check the email, sign-in and token limits.
11. **App:** set `REGISTRATION_SECRET` to 32 or more random characters.
12. **MFA:** decide the rule for organisation owners when the approval process is designed.
13. **Migration:** must be applied **before** the new app version goes live. The app reads the new column.

## 15. Blockers

1. Database tests must pass in CI.
2. The three policies must be published.
3. The setup above, then a real test with Google, Turnstile and an inbox.
4. The brief names a separate development Supabase project. Which one that is has not been confirmed.
5. How organisations are approved has to be decided.
