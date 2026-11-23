# K release readiness: engineering half (23 November 2026)

**Scope:** the engineering half of batch K.
- CSP and security headers;
- WCAG 2.2 AA along real user journeys;
- cross-browser testing;
- a performance baseline;
- a security review.

**Not in scope (founder decisions):** the legal half of K (R-26: privacy notice and terms, age rule, erasure and retention), R-22 names, R-25 email provider, and approval of the E1 + H3 decisions V-1 to V-10.

**Branch:** `phase-2/k-release-readiness`, stacked on E1 (#21) → Guild people (#20) → Fb (#19).

**Verification limits:**
- GitHub Actions minutes are exhausted, so nothing here has a CI result.
- There is no Docker locally, so no database tests ran.
- Every result below is a local run on Windows, against the production build and the local auth stand-in (`tests/auth-stub.mjs`).

## 1. Content-Security-Policy and headers

**What the browser actually loads** (inventory of the code):
- its own scripts and styles;
- self-hosted fonts (`/fonts`);
- its own images and one `data:` image (the MFA QR code);
- requests to its own origin only.

Supabase is called from the server only, and there is no browser client. There are no third-party scripts, frames, fonts or analytics.

**Policy** (`lib/security/csp.ts`, set per request in `proxy.ts`):

| Directive | Value | Why |
|---|---|---|
| `script-src` | `'self' 'nonce-…' 'strict-dynamic'` | Fresh nonce per request. Next.js applies it to its own scripts. No `'unsafe-inline'`; no `'unsafe-eval'` outside development. |
| `style-src` | `'self' 'nonce-…'` | Next.js's own `<style>` elements carry the nonce. |
| `style-src-attr` | `'unsafe-inline'` | **The one documented exception.** React renders `style={{…}}` props as HTML style attributes (58 places), and nonces cannot apply to attributes. Style attributes cannot run script. Removing them is a later hardening item. |
| `img-src` | `'self' data:` | The MFA QR code is a `data:` SVG. |
| `font-src`, `connect-src`, `manifest-src`, `worker-src`, `default-src` | `'self'` | No other origin is used. |
| `object-src`, `frame-src`, `base-uri` | `'none'` | |
| `form-action` | `'self'` | Server actions post to the same origin. |
| `frame-ancestors` | `'none'` | Same as `X-Frame-Options: DENY`, which is kept. |
| `upgrade-insecure-requests` | only when `SITE_URL` is https | Local test servers are http. |

**Per-request rendering:** `app/layout.tsx` calls `await connection()`. Next.js can only put the nonce on a page while rendering it, and static pages would ship scripts without it. This changed six routes from static to rendered per request: `/`, `/_not-found` and four `/design` previews. The landing page's content is unchanged. Its cost is in §4.

**Other headers** (`next.config.ts`):
- `Permissions-Policy` (camera, microphone, geolocation, payment, usb and browsing-topics all off; none are used);
- `Cross-Origin-Opener-Policy: same-origin`;
- `Strict-Transport-Security: max-age=63072000; includeSubDomains`.

Already present: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and no `X-Powered-By`.

**Production and preview deployments:**
- The policy is the same on both. On https it adds `upgrade-insecure-requests`.
- **Vercel's preview toolbar (vercel.live) is not allowed**, so on preview deployments it is blocked by the policy. That is intended: allowing it would open scripts, frames and connections to a third party. If you want the toolbar, turn it off per project in Vercel instead, or decide separately to allow it on previews only.
- The live preview behaviour was **not** checked from here (no deployment was made, by rule).

## 2. Accessibility (WCAG 2.2 AA)
**Already covered by the app suite** (`tests/app.mjs`):
- axe with `wcag2a/aa`, `wcag21a/aa` and `wcag22aa` on every page at 1440 and 390 px;
- 44 px targets;
- no sideways scrolling at 320 px.

**New: `tests/a11y-journeys.mjs`.**
- axe at each journey state:
  - sign-in errors and the wrong-password alert;
  - sign-up validation and "check your email";
  - the forgot-password confirmation;
  - every venture step, its error summary and the "not sent" state;
  - the confirmation dialog and the filter sheet.
- Plus three checks axe cannot do alone:
  - **2.4.7** visible focus on every Tab stop;
  - **2.4.11** focus not hidden behind the sticky header;
  - **1.4.12** text spacing at 390 px.

**Code review against the WCAG 2.2 criteria axe cannot check:**
- **3.3.8:** password and one-time-code fields carry `autocomplete`, and nothing blocks paste.
- **2.5.7:** there is no dragging anywhere.
- **3.2.6:** Help sits in the same place in every account menu.
- **3.3.7:** onboarding and resubmission keep earlier answers.

**Result:** no verified violation was found, so no fix was needed. Journeys that need the database (onboarding steps, Pods, messages, reviews) are checked by the real-stack browser checks in CI, which include axe.

## 3. Cross-browser
| Engine | CSP and headers (`npm run test:csp`) | Accessibility journeys (`npm run test:a11y`) |
|---|---|---|
| Chromium 1243 | **12 of 12 passed** | **19 of 19 passed** |
| WebKit 2359 | **12 of 12 passed** | **19 of 19 passed** |
| Firefox 155 (Playwright 1543) | **unavailable on this machine** | **unavailable on this machine** |

**Firefox:** it was downloaded with approval, but Windows refuses to run it here ("Permission denied", even when started directly). That is an execution policy on this machine, and it was **not** bypassed. All three engines are now in the CI browser job, so Firefox runs there once Actions is available.

**Note on one WebKit run:** a contrast failure on the primary button was a sampling artifact. axe measured a frame of its 150 ms colour transition, back from "Sending…" to enabled, and frames in the middle of it drop to 1.3 to 3.1 : 1. The settled colours pass: normal 7.07 : 1, hover 9.10 : 1, disabled 4.94 : 1. The audit now runs with reduced motion, as the app suite does (the design tokens set transitions to 0 s), and passes in both engines.

**Final local results on this branch** (the tree committed with this report):
- typecheck and lint pass; unit 148, rules 65, guards 602; db:guard clean; build passes;
- **app suite 495 passed, 0 failed, 0 skipped; checks 51 passed.**

## 4. Performance baseline (Chromium, local, medians)
**Method:** cold loads, each in a new browser context (`tests/perf-baseline.mjs`); compare runs with each other, not with field data.
- **Before K** (pre-K files rebuilt): 5 runs per page.
- **After K:** 7 runs per page.

| Page | TTFB before → after | FCP before → after | JS (both) |
|---|---|---|---|
| `/` | 46 → 88–113 ms | about 1.2 s both | 145 KB |
| `/sign-in` | 65 → 23–37 ms | 460 → 656–796 ms | 151 KB |
| `/home` | 93 → 58–76 ms | 828 → 832–896 ms | 149 KB |
| `/pods` | 70 → 56 ms | 404 → 720–756 ms | 156 KB |
| `/ventures/apply` | 75 → 69–70 ms | 516 → 828–1036 ms | 156 KB |

Layout shift is 0.000 on every page; bytes and request counts are unchanged.

**Where the first-paint difference comes from** (A/B on the same build, 9 loads each, one header stripped at a time):

| Page | All headers | Without COOP | Without CSP |
|---|---|---|---|
| `/pods` | 816 ms | 564 ms | 752 ms |
| `/ventures/apply` | 816 ms | 584 ms | 856 ms |
| `/sign-in` | 668 ms | 424 ms | 612 ms |

- **The CSP itself costs nothing measurable.**
- **About 250 ms comes from `Cross-Origin-Opener-Policy`.** Chromium starts a fresh browser process for the page, and every test load starts in a new, blank context, where that swap always happens. Real visitors coming from another site already get a new process from Chrome's site isolation, and navigation within Ceempod does not swap. So the cost is probably specific to the test setup.
- **Kept**, for the security benefit. Revisit only if real-user field data shows slow first loads.
- **The landing page now renders per request:** about +40–70 ms to first byte locally. Acceptable for the pilot.
- **No optimisation was made.** Nothing measured needs it.

## 5. Security review
| Area | Finding | Status |
|---|---|---|
| Headers | No CSP, Permissions-Policy, COOP or HSTS | **Fixed** (§1) |
| Server actions | All 12 action files check the session through `requireViewer` (directly or through a shared helper), except `signInAction` (public by design) and `markReadAction` | `markReadAction` had no app-level session check or throttle (the database refused anonymous calls anyway). **Fixed:** signed-in only, with its own limit (`readMarksPerAccount`, 120 a minute) |
| Redirects | Every user-supplied `next` goes through `safeNext`; other redirects build same-site paths | No issue |
| Keys | No service-role key in app code; the publishable key is server-only; CI scans the browser bundle | No issue |
| Session | The cookie is HttpOnly, SameSite=Lax, and Secure in production; the server trusts `getUser`/`getClaims` (verified), never the cookie alone; refresh happens in the proxy | No issue |
| Authorization and RLS | Enforced in the database by security-definer functions; tables have no API grants; the T2, T5, T6 and T9 allowlist tests | No new issue. **#20 and #21 database tests have never executed** |
| Dependencies | `npm audit`: 0 vulnerabilities (production and all) | No issue |
| Rate limits | In memory, per server instance | **Open** (the shared-limiter decision) |
| Hosted | `service_role` table rights and `rls_auto_enable()` (earlier hosted audit) | **Open** (not to be changed without approval) |

## 6. Open items
- **CI:** a full run when Actions is available. It covers the databases of #20 and #21, plus Firefox.
- **Hardening:** replace the 58 style props with classes, then drop `style-src-attr 'unsafe-inline'`.
- **Vercel preview toolbar:** decide whether to disable it or allow it on previews only.
- **The legal half of K (R-26),** plus R-22 and R-25.
