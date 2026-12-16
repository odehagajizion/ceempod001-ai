# R1: registration audit and design (16 December 2026)

Written before any R1 code, from the repository at `45d4dc9`. No hosted project was contacted. What was built and tested is in `R1_REGISTRATION_REPORT.md`.

## Versions in use

Next.js 16.4.5 (App Router), React 19.3.1, TypeScript 5.9.3, supabase-js and auth-js 2.119.0, `@supabase/ssr` 0.12.7, Supabase CLI 3.0.0, PostgreSQL 17 (local stack). Vitest 5.1, Playwright 1.63, pgTAP.

## What already exists and is reused

| Area | Where | State |
| --- | --- | --- |
| Sign-up, sign-in, reset | `features/account/actions.ts`, `AuthPanel.tsx` | Server actions only; the browser never talks to Supabase. Neutral answers, so addresses cannot be discovered |
| Email-link callback | `app/auth/callback/route.ts` | PKCE code only. Returns to `SITE_URL`, never to a request header |
| Sessions | `proxy.ts`, `lib/supabase/proxy.ts`, `lib/viewer.ts` | HttpOnly cookies; every request re-checked with Supabase Auth; HTTP 429 does not sign people out |
| Rate limits | `lib/auth/throttle.ts` | Sign-in, sign-up and reset emails, MFA. In memory, for one server process |
| Passwords | `lib/auth/policy.ts` | 12 to 72 characters, no composition rules. A change needs a recent reset link |
| Age, Terms, Privacy | `public.policy_acceptances`, `record_policy_declarations()` | Versioned, immutable, needs a confirmed email |
| Roles | `public.role_assignments`, `authz.has_role()` | Separate rows, audited grants, Guild roles need MFA. Never read from metadata |
| One account per identity | `public.members.id` is `auth.users.id` | Enforced by the primary key |
| Deletion and closure | R-26, L3a migrations | Cascade from `auth.users` |

## What is missing

1. Account category. There is none.
2. Organisations. There is no organisation table, role, queue or approval process.
3. Google sign-in. No code and no configuration.
4. CAPTCHA. No code and no configuration. The C1 readiness report left it as an open decision.
5. Resending the confirmation email.
6. A Ceempod-branded email template.
7. Account suspension by the Guild. There is no such function. Supabase Auth can ban a user from its dashboard.

## Risks found

| # | Risk | Severity | R1 action |
| --- | --- | --- | --- |
| A1 | The `on_auth_user_created` trigger creates a member and a profile when the sign-up is submitted, **before** the email is confirmed | High | Create them when the email is confirmed |
| A2 | If "Confirm email" were switched off in Supabase, the app would let an unconfirmed person straight in | High | The app refuses the session |
| A3 | Supabase CAPTCHA applies to **every** password sign-in, including the password re-check when closing an account | Medium | That form passes a token too |
| A4 | The content security policy blocks Turnstile | Medium | Allow Cloudflare's one origin, only when a site key is set |
| A5 | A Google sign-in creates an account even when sign-up is closed | Medium | Google is offered only while sign-up is open |
| A6 | Someone can register another person's address with their own password; if the owner then opens the link, the address is confirmed | Medium | Not introduced here. See the report, "Remaining risks" |
| A7 | Limits are counted per server process; on a serverless host each instance counts alone | Medium | Unchanged. Needs a shared store before public launch |
| A8 | A Google-only account has no password, and closing an account asks for one | Low | The person can set one with "Forgot your password?" |

## Design

- **One application, one sign-in.** `/sign-up` asks for the category first, then shows that category's form.
- **Category is self-declared and grants nothing.** It is stored once, after the email is confirmed, by one database function. No role depends on it.
- **Details typed before confirmation never reach the database.** They wait in an encrypted, HttpOnly cookie for two hours, tied to the email address. If the cookie is missing, the person fills in the form once more after confirming. Nothing is put in `user_metadata`.
- **Learner and Builder stay descriptions.** They are in the wording only, not stored and not a role.
- **An organisation registration is an application.** It is stored as `pending`, belongs to the person who sent it, and gives no access.

## Mapping to the schema

| Need | Decision |
| --- | --- |
| One profile per user | Already enforced: `members.id`, `profiles.member_id` |
| Category, full name | Two new columns on `public.members`. The full name is readable by its owner only and is separate from the public display name |
| Organisation details | One new table, `public.organisation_registrations` |
| Organisation roles and membership | **Not created.** They belong to the approval workflow, which has not been specified. Unused role tables would be guesswork |
| Age, Terms, Privacy | Existing table and function, unchanged |

## Proposed migration

One additive migration, `20261216120000_r1_registration.sql`. It drops no table, column or row.

1. Add `members.account_category` and `members.full_name`. Members who finished onboarding become `individual`.
2. Replace `handle_new_auth_user()` so it acts only on a confirmed email; add a trigger for the moment of confirmation.
3. Add `organisation_registrations` with row-level security (own rows, read only) and a guard that refuses every status change until an approval process exists.
4. Add `complete_registration()`: needs a confirmed email, the three declarations and a valid category. It runs once and takes the person from the session.
5. `complete_onboarding()` records `individual` when no category was chosen.

## Constraints that apply

- Database checks run only on the disposable stack in GitHub Actions. They are **unverified** until a pull request runs them.
- Sign-up stays closed until the Terms, Privacy and Age policies are published. R1 does not change that.
