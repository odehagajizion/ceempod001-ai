# C1 / GAP-25: Authentication security readiness for a controlled pilot

| | |
|---|---|
| Status | Investigation and proposal. **The §5 pilot thresholds were approved on 2026-11-09** and are applied (§2.1, §5). The architecture (§4) and every other proposal are **not approved yet**. |
| Branch / baseline | `phase-2/c1-auth`, investigated at `57e03ff` (PR #2) |
| Scope | Rate limits and the auth controls around them, needed before a **controlled pilot** (a small, known cohort; not a public launch) |
| Not in scope | Rate limits for messages and reports (also GAP-25, batch F), the age policy (R-11), MFA build-out (R-10) |
| Environment | Docker unavailable: **nothing here has been run against real Supabase Auth**. The production-labelled project was not used. |

Each statement is labelled:
- **[VERIFIED]**: checked in this repository's code, configuration or tests at `57e03ff`, or in the installed library code;
- **[DOCUMENTED]**: stated by Supabase documentation or source, but not tested here;
- **[RECOMMENDATION]**: proposed, needs approval;
- **[DECISION]**: needs a decision from the product or operations owner;
- **[UNVERIFIED]**: needs the real-Supabase checks in §6.

---

## 1. What GAP-25 asks for

From `docs/phase2/PHASE_2B_ENGINEERING_READINESS.md`:

- **GAP-25** (§3): "Rate-limit **thresholds** for messages, reports and sign-in". Category: abuse controls [OPS]. It blocks C1 and F.
- **C1 acceptance** (§10): "rate limits (GAP-25) … rate limit triggers".
- **R-10** (account takeover, Guild roles especially): "Rate-limited sign-in (GAP-25), email verification, strong password policy; MFA for all Guild roles [REC, needs approval]; session timeout for Guild".
- **Operational dependencies** (§12): "rate-limit thresholds (GAP-25)". The email provider and domain (GAP-26) and hosting are listed separately.

GAP-25 is a **thresholds** decision owned by operations. The plan never specified the storage, the proxy trust model or the monitoring, so those are proposed here too.

---

## 2. What is implemented now [VERIFIED]

### 2.1 Ceempod's own limits (`lib/auth/throttle.ts`, used in `features/account/actions.ts`)

**Approved pilot thresholds,** applied after this investigation (2026-11-09). The values at `57e03ff` were 10 failures per 15 min per account, 30 per 15 min per visitor address, 3 emails per hour per address, and 10 per hour per visitor address.

| Bucket | Limit | Counts | Key | Effect when exceeded |
|---|---|---|---|---|
| `signInPerAccountClient` | 10 per 15 min | failed sign-ins (wrong credentials only) | email and visitor IP together (email alone when no trusted header is set) | "Too many attempts", and the auth service is not asked; a successful sign-in clears this address's count |
| `signInPerAccount` | 50 per 60 min | failed sign-ins for one email, from all addresses | email, trimmed and lower-cased, SHA-256 | same; not cleared by a sign-in |
| `signInPerClient` | 50 per 15 min | failed sign-ins, any account | visitor IP from the trusted header | same |
| `emailPerAccount` | 3 per 60 min | sign-up and reset requests together | email | "Too many attempts", and no email is requested |
| `emailPerClient` | 60 per 60 min | sign-up and reset requests together | visitor IP | same |

- **Sliding window,** counted in **process memory** (`globalThis`, at most 50,000 keys, oldest dropped first). Keys are hashed, so no email or IP is held as text.
- **No visitor address without configuration:** the IP comes only from `AUTH_CLIENT_IP_HEADER`, which must be one of `x-forwarded-for`, `x-real-ip`, `x-vercel-forwarded-for`, `cf-connecting-ip` or `fly-client-ip`. For a list, the **last** entry is used, and it must parse as an IP address. Without the setting, the per-client buckets are off.
- **Labelled in code** as the approved pilot thresholds, to be reviewed after two pilot weeks. A public launch needs its own decision.
- **Not limited by Ceempod:** password update (it already requires a reset-link session less than 15 minutes old), sign-out, session refresh, and the callback.

### 2.2 Other controls in place
- **Generic and neutral answers:**
  - sign-in gives one message for a wrong password and an unknown address;
  - reset says "if there is an account" and gives the same answer either way;
  - sign-up gives an existing address the same "check your email" answer as a new one.
  - The auth service's own error text is never shown.
- **Password policy:**
  - minimum 12 characters, maximum 72 bytes, checked in the browser and on the server (`lib/auth/policy.ts`);
  - a password change needs a fresh recovery session (`amr` "recovery", under 15 minutes), and all other sessions are signed out afterwards.
- **Sessions:**
  - checked with the auth service (`getUser`) in the proxy and in the data access layer;
  - HttpOnly, SameSite=Lax cookies, Secure in production.
- **Email links:**
  - built only from `SITE_URL`;
  - the callback accepts only a PKCE code;
  - with missing or invalid settings, protected pages and the callback answer **503** and nothing redirects.

### 2.3 Tests that cover this
- **Unit tests** (`tests/unit/auth.test.ts`): the exact pilot values, account-and-address keys, window, clear, null subject, address parsing (last entry, non-IP rejected), and the recovery-window rules.
- **App tests** (`tests/app.mjs`, "c1 pilot sign-in and email limits"):
  - with no trusted address, the 11th sign-in for an account is refused without calling the auth service, and a different account is unaffected;
  - 10 failures from one address pause only that address for that account, and the owner signs in from another address;
  - 50 failures from five addresses pause the account everywhere;
  - the 51st failure from one address is refused, and a different address is unaffected;
  - the 4th reset request for one address in an hour is refused;
  - 60 emails from one address in an hour are allowed, and the 61st is refused.
- **All against the local stand-in** (`tests/auth-stub.mjs`), not Supabase.

### 2.4 Supabase's own limits and settings (`supabase/config.toml`, local stack only)

The values are as investigated at `57e03ff`. Three rows were changed after approval; their new value is shown in brackets.

| Setting | Local value | Note |
|---|---|---|
| `rate_limit.sign_in_sign_ups` | 30 per 5 min per IP | **Keyed by the caller's IP. The caller is always Ceempod's server** (§3.1) |
| `rate_limit.token_refresh` | 150 per 5 min per IP | same |
| `rate_limit.token_verifications` | 30 per 5 min per IP | same |
| `rate_limit.email_sent` | 2 per hour | Built-in mail only; needs custom SMTP (GAP-26) |
| `email.enable_confirmations` | **false** (now **true**) | Must be **true** for the pilot: sign-up neutrality depends on it |
| `email.max_frequency` | 1s (now 60s) | Minimum gap between emails to one user |
| `email.secure_password_change` | false | — |
| `minimum_password_length` | 6 (now 12) | The app enforces 12, but Supabase's own API accepts 6 |
| `auth.sessions` (timebox, inactivity) | not set | Needed for the R-10 Guild session timeout (a paid-plan feature [DOCUMENTED]) |
| `auth.captcha` | not set | — |
| `auth.mfa.totp` | disabled | R-10 |
| `site_url` / `additional_redirect_urls` | `http://127.0.0.1:3000` / `https://127.0.0.1:3000` | The hosted values must be exact (§6) |

The hosted project's settings are configured separately in the dashboard and were **not inspected**: they are on the production-labelled project.

---

## 3. Security review of rate limiting

### 3.1 Supabase's per-IP limits all fall on Ceempod's server [VERIFIED code path; DOCUMENTED Supabase behaviour]
Every auth call is made server-side (`createServerClient` in actions, proxy and callback), so the auth service sees **one address for all users** (or a handful, one per server instance).
- **Sign-in and sign-up:** 30 per 5 min is shared by everybody. A pilot onboarding session ("everyone create your account now") or one attacker can exhaust it, and then every user sees "Too many attempts".
- **Token refresh:** 150 per 5 min is shared by everybody.
  - In `@supabase/auth-js` 2.119 a 429 is **not** treated as temporary: only 5xx statuses are (`lib/fetch.js`, `NETWORK_ERROR_CODES`).
  - When a refresh fails with a non-temporary error and the access token has already expired, the session is removed (`GoTrueClient._callRefreshToken`).
  - **So hitting the shared refresh limit signs real users out.** The proxy then shows them "Your session ended".
- **Forwarding the visitor's IP:** Supabase's auth server (GoTrue) source has an `Sb-Forwarded-For` header for this. It is off by default and enabled by a server setting (`GOTRUE_SECURITY_SB_FORWARDED_FOR_ENABLED`) [DOCUMENTED, source only]. Whether hosted projects can enable it, and on which plan, is **[UNVERIFIED]**.
- **Severity for the pilot:** high for availability, low for confidentiality.

### 3.2 Per-account sign-in limit
- **Limit (at `57e03ff`):** 10 failures per 15 min allows at most about 960 guesses a day against one account. With a 12-character minimum, online guessing is impractical. The real risk is **credential stuffing** (reused passwords), which a per-account limit only slows.
- **Gap: targeted lockout (at `57e03ff`).** Anyone can pause any account's sign-in by sending 10 wrong passwords every 15 minutes. The key is the email, regardless of where the attempts come from. A Guild member could be kept out indefinitely (§3.9).
- **Since `18d3b32` (approved pilot thresholds):**
  - Failures are keyed by account and visitor address together, so one address can no longer lock an account. This needs a trusted address header; without one, every visitor shares one key, and 10 failures still pause the account.
  - Failures from many addresses can still pause it, through the account-wide limit of 50 per hour.
- **Gap: reset doesn't unlock.** A successful password reset does not clear the failures, so the rightful owner stays paused after resetting.

### 3.3 Per-client IP limit
- **Off unless configured:** effective only when `AUTH_CLIENT_IP_HEADER` names a header the host overwrites (§3.8). Without it, nothing limits one address trying many accounts (credential stuffing) beyond Supabase's shared server-IP limit.
- **Shared networks:** a campus, office or event network puts many legitimate users behind one IP. The approved pilot limit, 50 failures in 15 minutes, is unlikely to be reached by honest users even then, because only failures count.

### 3.4 Sign-up email limits
- **Per address:** 3 per hour also limits "email bombing" a victim through sign-up.
- **Per visitor IP:** at `57e03ff`, 10 per hour **would have blocked a pilot onboarding event** where 20 to 50 people create accounts from one venue network. The approved pilot limit is 60 per hour.
- **Built-in mail:** Supabase's built-in mail is limited to 2 emails per hour for the whole project [DOCUMENTED; `email_sent = 2` locally]. Custom SMTP (GAP-26) is a **hard prerequisite** for any pilot that uses email confirmation.

### 3.5 Password-reset email limits
- **Shared bucket:** reset and sign-up share the per-address bucket. That is reasonable, because both send email to the same inbox.
- **Answers stay identical:** the reset answer is the same for unknown and known addresses, including when limited. The limit is keyed on the address typed, not on whether an account exists.

### 3.6 Account enumeration
- **Sign-in:** neutral [VERIFIED].
- **Reset:** neutral [VERIFIED].
- **Sign-up:** neutral **only if email confirmation is on** [VERIFIED in the stand-in; UNVERIFIED in Supabase]. With confirmation off, a new address is signed in immediately, which differs from an existing one.
- **"Email not confirmed":** only reachable with the correct password, so it reveals nothing to someone who doesn't know it.
- **Rate-limit messages:** keyed on the typed address, so they don't reveal existence.
- **Timing:** response-time differences between known and unknown addresses are **[UNVERIFIED]**. That depends on the auth service.

### 3.7 Several server instances, and restarts [VERIFIED]
- **Per instance:** the limits live in one process's memory.
  - With N instances, each counts separately, so the real limit is roughly N times the configured one.
  - On serverless hosting, instances are short-lived and numerous, so in-memory limits are close to ineffective.
- **Restarts:** every deploy or restart forgets all counts.
- **Acceptable only if:** the pilot runs as a **single long-lived Node process** and Supabase's limits are working as a backstop (§3.1).

### 3.8 Proxy trust and IP spoofing [VERIFIED code]
- **Arbitrary headers are refused:** only names on a fixed list are accepted, and the value must be an IP. Without the setting, the per-client limit is off rather than trusting a client-supplied header.
- **Why the last `X-Forwarded-For` entry:** it is the one the nearest proxy added, which defeats a forged first entry when exactly **one** trusted proxy appends.
- **Risks:**
  - **Spoofing:** if the host doesn't set or overwrite the header, an attacker controls it. They then get a fresh per-client budget per request, and can also exhaust another address's budget.
  - **Shared bucket:** with two appending proxies (for example a CDN in front of a load balancer), the last entry is the CDN's address, so all users share one bucket.
- **The right setting depends on the hosting topology** (§12 operational dependency: hosting) [DECISION].

### 3.9 Lockout as a denial of service
- **Per account:** the per-account bucket makes targeted lockout cheap (§3.2).
- **Per address:** the per-client bucket can be used against a shared network, by failing 30 times from a venue's NAT.
- **The approach should be:** **slow down or challenge, don't lock out**, and always leave the owner a way in (reset).

### 3.10 Logging, monitoring and incident response [VERIFIED: none exists]
- **No events recorded:** throttle hits, auth failures, Supabase 429s and password changes are not logged.
- **No metrics, alerts or runbook.**
- **Supabase's audit log:** Supabase Auth keeps an audit log (`auth.audit_log_entries`) [DOCUMENTED]. Ceempod reads none of it.
- **No way to respond:** without these, an attack or a lockout wave during the pilot would go unnoticed until users complain, and there would be no evidence to act on.

---

## 4. Recommended architecture [RECOMMENDATION]

The current design (Ceempod's own limits in front of Supabase's) stays. It changes in four places. None of them needs a new runtime dependency or a service-role client in request paths.

1. **Counts in Postgres, not memory.**
   - **Table:** a table in a non-exposed schema, `security.auth_attempts(bucket, key_hash, at)`.
   - **Function:** one `SECURITY DEFINER` function, `security.auth_attempt(bucket, key_hash, max, window, record)`, returning blocked or allowed.
   - **Access:** `EXECUTE` granted only to the role the server's publishable-key client uses. No table access, so no row is ever readable.
   - **Housekeeping:** a periodic delete of old rows.
   - **Result:** shared across instances, survives restarts, and fits the plan's "privileged operations as database functions" rule.
   - **Depends on the database batch** (B1, blocked by Docker).
   - **Alternatives:** a managed key-value store such as Redis. That is faster, but it adds a service and a dependency, so it is not proposed.
2. **Pass the visitor's IP to Supabase.** Send `Sb-Forwarded-For` with the visitor IP the app already trusts, **if** §6 confirms that hosted Supabase honours it. Otherwise, ask Supabase to raise `sign_in_sign_ups` and `token_refresh` for the project, keeping Ceempod's own per-client limits as the real control.
3. **Key per-account limits by (account, IP), with a softer account-wide ceiling.** The keys and the ceiling were applied with the approved pilot thresholds in `18d3b32`. Clearing limits after a reset and the CAPTCHA challenge are still proposals.
   - **(account, IP):** 10 failures per 15 min is a pause for that address only.
   - **Account-wide:** a higher ceiling (§5) across all addresses, after which every attempt for that account needs a challenge (CAPTCHA, if approved) or is paused.
   - **Reset:** a successful password reset clears every bucket for that account.
4. **Record security events.**
   - **What:** structured log lines with no email, IP or password in clear text (keyed hashes only) for: throttle triggered, sign-in failed, Supabase 429, reset requested, password changed, other sessions signed out.
   - **Alerts:** a burst of failures; any Supabase 429 (it means the shared server IP is being limited, §3.1); many accounts paused at once.
   - **Runbook:** a short incident page (§7).

**CAPTCHA:** Supabase supports hCaptcha and Turnstile [DOCUMENTED]. Adding one means a third-party script, a privacy-notice change and a CSP entry (R-17). It's worth it for a public launch, but **optional for a controlled pilot** [DECISION].

---

## 5. Pilot thresholds [APPROVED 2026-11-09]

These assume a cohort of at most a few hundred people and onboarding sessions on shared venue networks.

**Applied:**
- **App-side rows:** `lib/auth/throttle.ts`, tested in `tests/unit/auth.test.ts` and `tests/app.mjs`.
- **Local Supabase rows** (`minimum_password_length`, `enable_confirmations`, `max_frequency`): `supabase/config.toml`. They are not run yet (Docker unavailable).

**Not applied yet:**
- **Hosted pilot project:** the same values must be set in its dashboard.
- **The two Supabase limit rows,** which depend on §4.2 (raise the limits, or forward the visitor IP): still [DECISION].
- **`email_sent`:** depends on GAP-26.
- **"Challenge" instead of pause:** only if CAPTCHA is approved. Until then, the account-wide limit pauses.

| Bucket | At `57e03ff` (provisional) | Approved for pilot | Reasoning |
|---|---|---|---|
| Failed sign-ins per (account, IP) | 10 / 15 min (per account) | **10 / 15 min** | Stops guessing from one place; a typo-prone person never reaches 10 |
| Failed sign-ins per account, all IPs | — | **50 / 60 min**, then pause (or challenge, if CAPTCHA is approved) | Limits distributed guessing without letting one address lock the owner out |
| Failed sign-ins per visitor IP | 30 / 15 min | **50 / 15 min** | Room for a busy venue NAT; only failures count |
| Emails per address (sign-up + reset) | 3 / 60 min | **3 / 60 min** | Prevents email bombing; a real person rarely needs a fourth |
| Emails per visitor IP | 10 / 60 min | **60 / 60 min** | Allows an onboarding session of about 50 people on one network |
| Supabase `email.max_frequency` | 1s (local) | **60s** | A second backstop against repeated emails to one inbox |
| Supabase `minimum_password_length` | 6 | **12** | Matches the app, so the service enforces it too |
| Supabase `email.enable_confirmations` | false (local) | **true** | Required for neutral sign-up and R-10's "email verification" |
| Supabase `sign_in_sign_ups`, `token_refresh` | 30, 150 per 5 min | **Raise, or forward the visitor IP** (§4.2) | They currently apply to Ceempod's server, not to visitors |
| Supabase `email_sent` | 2 / hour | **Custom SMTP** (GAP-26); limit per provider | The built-in limit makes confirmation unusable |

**Note on standards:** NIST SP 800-63B allows at most 100 consecutive failed attempts per account before an account-level lockout. The approved thresholds stay well under that while avoiding hard lockout.

**Keep watching:** these numbers should be reviewed after the first two pilot weeks against the security-event logs (§4.4).

---

## 6. Real Supabase verification checklist [UNVERIFIED: all items]

Run against a **local** Supabase stack (`npm run db:start`, once Docker is available), never the production-labelled project. Use the app built with `SUPABASE_URL=http://127.0.0.1:54321`, the local publishable key and `SITE_URL=http://127.0.0.1:3000`. Read email from the local mail catcher (Mailpit/Inbucket, port 54324). Record evidence (the request, response status, decoded token claims with signatures removed, screenshots) for each item.

| # | Check | Steps | Pass when |
|---|---|---|---|
| V1 | Recovery `amr` | Request a reset → open the email link → decode the access token's `amr` | It contains `{ "method": "recovery", "timestamp": <issue time> }`; `/reset-password` shows the form |
| V2 | `amr` survives refresh | Set `jwt_expiry` to 60 → open a reset link → wait 70 s → load `/reset-password` | Still shows the form (same `amr`), and only within 15 min of the link |
| V3 | Ordinary session refused | Sign in with a password → `/reset-password`; also post the form directly | "This link has expired"; the post redirects to sign-in with `reason=link-expired`; the password is unchanged |
| V4 | PKCE | Open a reset or confirm link in a **different browser** from the one that requested it | Refused (`link-expired`); no session |
| V5 | Link reuse and expiry | Open a link twice; open one after `otp_expiry` | Both refused |
| V6 | Email confirmation | `enable_confirmations = true` → sign up → sign in before confirming → confirm → sign in | "Confirm your email" first; after the link, onboarding opens |
| V7 | Sign-up neutrality | With confirmations on, sign up with a confirmed address and with an unconfirmed address | The same screen as a new address; no email to the confirmed one |
| V8 | Redirect allow-list | Set `site_url`/`additional_redirect_urls` to `http://127.0.0.1:3000/**` only; post forgot-password with forged `Origin`/`X-Forwarded-Host`; also call `/auth/v1/recover` directly with `redirect_to=https://evil.example` | The email link always returns to 127.0.0.1:3000; `evil.example` never appears |
| V9 | Refresh rotation | Short `jwt_expiry` → load a page after expiry → reuse the **old** refresh token after `refresh_token_reuse_interval` | The new token is written to the cookie; the old one is refused, and (per Supabase's reuse detection) the session family is revoked |
| V10 | Revocation | Sign in on two browsers → sign out on one → load a page on it | Signed out there; the other stays signed in (`scope: local`) |
| V11 | Password change signs others out | Sign in on browser A → reset on browser B → load a page on A | A is sent to sign-in; B stays signed in |
| V12 | Supabase limits | Send more than `sign_in_sign_ups` attempts in 5 min | 429 and "Too many attempts"; confirm whether the limit is per server IP (expected) |
| V13 | Refresh 429 effect | Lower `token_refresh` to about 5 → expire tokens → load pages until 429 | Confirms whether users are signed out (§3.1) |
| V14 | Visitor IP forwarding | If supported: enable `Sb-Forwarded-For` → send two visitor IPs | Limits counted per visitor, not per server |
| V15 | Error codes | Wrong password, unknown user, weak password, existing user, same password, rate limit | Each maps to the intended fixed message (`classifyAuthError`) |
| V16 | Timing | 50 sign-ins each with a known and an unknown address | No consistent, exploitable gap |

**Separately, for the hosted pilot project** (not production-labelled, and only after approval):
- repeat V1, V4, V6, V8 and V12;
- confirm the dashboard values in §5.

---

## 7. Risks and mitigations

| Risk | Likelihood / impact (pilot) | Mitigation | Status |
|---|---|---|---|
| Shared server-IP limit locks everyone out of sign-in or sign-up (§3.1) | High / High | §4.2, raise the limits, alert on 429 | Open |
| Refresh 429 signs users out (§3.1) | Medium / High | §4.2; V13 to confirm | Open |
| Built-in mail limit blocks confirmation (§3.4) | High / High | Custom SMTP (GAP-26) | Open, blocked by GAP-26 |
| Limits ineffective with several instances or after restarts (§3.7) | Depends on hosting / Medium | Single instance for the pilot, or §4.1 | Open |
| Targeted lockout of an account (§3.9) | Medium / Medium (High for Guild) | §4.3; reset clears; MFA for Guild (R-10) | Open |
| IP header spoofing or a misconfigured header (§3.8) | Medium / Medium | Set only after the hosting topology is confirmed; test with a forged header | Open |
| Credential stuffing | Medium / High | Per-IP and account-wide limits; "leaked password" check if the plan provides it [DOCUMENTED]; MFA for Guild | Partly mitigated |
| Sign-up enumeration if confirmation is off | Medium / Low | `enable_confirmations = true` (V6, V7) | Open (configuration) |
| Unnoticed attack, no evidence | Medium / Medium | §4.4 events, alerts, runbook | Open |
| `amr` differs in real Supabase, blocking every reset | Low / High | V1, V2 before the pilot | Open |

**Incident runbook (outline):**
1. **Confirm:** check the security-event alert and Supabase's auth logs.
2. **Contain:**
   - block the source at the hosting firewall if it is one source;
   - raise thresholds temporarily if legitimate users are affected;
   - for a compromised account, sign out all its sessions (an admin action, run by an operator, never from request paths) and require a reset.
3. **Notify:** tell affected members.
4. **Review:** a post-incident review that updates §5.

---

## 8. Dependencies and implementation order

| Step | Work | Needs | Owner |
|---|---|---|---|
| 0 | Approve or adjust §4 (§5 was approved on 2026-11-09); decide on CAPTCHA (yes / not for the pilot) | — | Product and operations [DECISION] |
| 1 | Choose hosting and confirm its proxy chain, and so which IP header to trust | Hosting decision (§12) | Operations [DECISION] |
| 2 | Choose the email provider and domain (GAP-26); configure SMTP with SPF/DKIM/DMARC (R-21) | GAP-26 | Operations [DECISION] |
| 3 | Make Docker available; run V1 to V16 locally; fix anything they show | Docker | Engineering |
| 4 | Harden `supabase/config.toml` (confirmations, `max_frequency`, `minimum_password_length`, `site_url`/redirects) and record the same values for the hosted pilot project | Steps 0 and 3 | Engineering |
| 5 | Shared limiter in Postgres (§4.1); reset clears (§4.3). The (account, IP) keys and the account-wide ceiling are already applied (`18d3b32`) | Database batch (B1/B2), step 0 | Engineering |
| 6 | Pass the visitor IP to Supabase, or raise its limits (§4.2) | V14 result; hosted plan | Engineering and operations |
| 7 | Security events, alerts, runbook (§4.4, §7) | Hosting log destination | Engineering and operations |
| 8 | MFA and session timeout for Guild roles (R-10) | Approval; plan features | Product, then engineering |

**Minimum for a controlled pilot:** steps 0 to 4, step 6, and step 7's alerts. Step 5 can follow if the pilot runs one long-lived instance. Step 8 is required before any Guild role is granted to a pilot member.

---

## 9. Summary: verified, recommended, undecided

**Verified in this repository:**
- **The approved pilot thresholds** (§2.1, §5) are implemented and pass their tests against the local Auth stand-in. They have **not** been tested against real Supabase Auth.
- **Neutral answers** (§2.2).
- **The visitor address** is taken only from a configured header's last entry.
- **Counts are per process** and lost on restart.
- **Every auth call** comes from the server's IP.
- **auth-js 2.119** treats a 429 on refresh as final and drops the session once the access token has expired.
- **The local `config.toml`** values in §2.4.

**Approved and applied (2026-11-09):**
- the §5 pilot thresholds in the app;
- the three local Supabase settings in `supabase/config.toml`.

**Recommended (needs approval):**
- the architecture changes (§4), including the Postgres-backed shared limiter and clearing limits after a password reset;
- how to handle Supabase's per-IP limits on the hosted project (§4.2);
- the verification checklist (§6);
- the order (§8).

**Undecided:**
- thresholds for a public launch (the pilot values are approved);
- CAPTCHA;
- hosting and its IP header;
- the email provider (GAP-26);
- MFA and session timeout for Guild roles (R-10);
- whether the hosted plan supports `Sb-Forwarded-For`, session time-boxing and leaked-password checks.

**Not verified (Docker unavailable):** everything in §6. In particular, no claim here about Supabase's `amr`, PKCE, the redirect allow-list, refresh-token reuse detection or real rate limits has been tested.
