# Ceempod Landing Page: Technical Audit

Audit date: 2026-11-07. Scope: the `ceempod-landing` project exactly as delivered in `ceempod-landing.zip`. This audit was read-only: no project files were changed, no packages installed, nothing deployed, and no Supabase project was contacted. This report is the only file added.

## How to read this report

| Tag | Meaning |
|---|---|
| **[VERIFIED]** | Observed directly: file contents, counts, or a headless-Chromium render/computation I ran. |
| **[ASSUMPTION]** | Believed true but not confirmed from the project. Needs your confirmation. |
| **[RECOMMENDATION]** | My opinion on what to do. Not a fact, and nothing has been done. |

Two limits on the evidence:
1. **[VERIFIED]** I audited the copy of the project in my workspace, which is identical to the ZIP I delivered. If you edited your local copy after unzipping, those edits are not covered.
2. **[VERIFIED]** This project was converted from a Design canvas into static HTML/CSS. Pixel-equivalence was checked against a reference page built from the *same* CSS, not against the canvas itself, and the canvas was never rendered in a real browser. So "matches the approved design" is not proven. Finding F-01 below is the kind of thing that check could not catch.

---

## Executive summary

- The project is a **single static page** (one HTML file, one CSS file, no JavaScript, no dependencies, no framework). It is small (about 13 KB HTML and 6 KB CSS gzipped) and clean to build on, but it is **not an application** and has no application scaffolding: no routing, state, data layer, auth, tests, linting, or build.
- The reusable value is the **design system and page content**: tokens, typography, 173 CSS classes, 24 SVG icons, the logo geometry and the section structure. That should be carried forward, not rebuilt.
- The audit found **one significant visual/accessibility defect (F-01)**: button text colours are overridden, so primary buttons show dark text on indigo and the CTA "Get Started with Ceempod" button shows white text on white. It should be fixed before this is used as a foundation.
- Other priority findings: the dev server listens on all network interfaces (F-02), a duplicate `id="top"` (F-03), no `<main>` landmark or skip link (F-04), and the mobile menu button does nothing, leaving phones with no navigation links (F-05).
- Recommended path: port to **Next.js (App Router) + TypeScript** with the existing CSS kept as-is at first, then layer Supabase auth and data in phases. See sections 10 and 11.

---

## 1. Framework, language, versions and dependencies

**[VERIFIED]**
- Framework: none. Plain HTML5 (`<!doctype html>`, `lang="en"`) and hand-written CSS.
- Language: HTML, CSS, and one ES-module Node script (`server.mjs`). No TypeScript, no JavaScript in the page.
- `package.json`: name `ceempod-landing`, version `1.0.0`, `private: true`, `"type": "module"`, `engines.node >= 18`, scripts `dev` and `start` (both `node server.mjs`). **Zero** `dependencies` or `devDependencies`. No lockfile (none needed today).
- Runtime dependencies in the browser: Google Fonts CSS (Inter 400-700, Plus Jakarta Sans 600/700/800) via `fonts.googleapis.com`.
- Node version used for my checks: v22.23.4. **[ASSUMPTION]** Your Windows machine runs Node 18 or newer, since the site starts there.
- Not a git repository (`.git` absent). Only `.gitignore` exists (`node_modules/`, `.env`, `.env.*`, `.DS_Store`).

## 2. Folder structure

**[VERIFIED]**
```
ceempod-landing/
├── .gitignore                  36 B
├── README.md                   2.6 KB
├── package.json                285 B   (no dependencies)
├── server.mjs                  1.5 KB  (31 lines, node:http static server)
├── index.html                  65,266 B, 745 lines  (whole page)
├── css/
│   └── styles.css              29,977 B, 475 lines  (all styles)
└── assets/
    ├── ceempod-lockup-dark.svg
    ├── ceempod-lockup-light.svg
    ├── ceempod-mark-white.svg
    ├── ceempod-mark.svg
    └── favicon.svg             (copy of ceempod-mark.svg)
```
There is no `src/`, `public/`, `components/`, `fonts/`, `js/` or `tests/` directory. `server.mjs` reserves `fonts` and `js` as servable paths but neither exists.

## 3. Entry points, routes and page components

**[VERIFIED]**
- Single entry point: `index.html`, served at `/` by `server.mjs`.
- Routes: only `/`. The server serves files only under an allowlist (`index.html`, `css/`, `assets/`, `fonts/`, `js/`) and returns 404 for everything else. There is no SPA fallback and no other pages.
- Page structure (one `<header>`, 17 `<section>`s, one `<footer>`):

| # | id | Content (from the markup) |
|---|---|---|
| - | `nav` | Sticky header: logo, 5 links, Sign In, Get Started, menu button |
| 1 | `top` | Hero with pod-ring illustration and project card |
| 2 | `problem` | The gap between learning and doing |
| 3 | `intro` | Introduction and Venn diagram |
| 4 | `how` | How it works: ring plus 7 steps |
| 5 | `ecosystem` | The two systems, with mockups |
| 6 | `beginner` | Beginner path ("No experience?") |
| 7 | `engine` | Pod Engine |
| 8 | `evidence` | Evidence of capability |
| 9 | `members` | Member profiles |
| 10 | `community` | Community feed |
| 11 | `crosspod` | Cross-pod collaboration |
| 12 | `paths` | Audience cards |
| 13 | `ai` | AI and human |
| 14 | `why` | Why Ceempod |
| 15 | `values` | Values |
| 16 | `start` | Final CTA panel |
| 17 | `faq` | 12-item FAQ |
| - | `foot` (footer class) | Four `<nav>` groups (Explore, Participate, Ecosystem, Legal) |

- "Components": there are none in the framework sense. Everything is hand-repeated markup. Visual component patterns exist only as CSS classes (`.btn`, `.card`, `.sec`, `.split`, `.step`, `.faq`, `.mock-*`, `.tab-i`, etc.).
- Interactions: the **only** interactive behaviour is the native `<details>/<summary>` FAQ (12 items). There is no JavaScript.

## 4. Styling system, tokens, fonts, icons, components

**[VERIFIED]**
- One global stylesheet, `css/styles.css`. 173 distinct class names are used in the HTML. No preprocessor, no CSS-in-JS, no utility framework.
- Design tokens are CSS custom properties, but declared on `.lp` (the page wrapper), **not on `:root`**:
  `--indigo #4338E8`, `--indigo-d #3328CB`, `--navy #10152D`, `--soft #F5F6FF`, `--amber #FFB020`, `--slate #64748B`, `--ink2 #4B5870`, `--line #E5E7EB`, `--tint #ECEDFE`, `--tint2 #D9DBFB`. Usage counts: `--indigo` 42, `--navy` 22, `--line` 22, `--ink2` 16, `--amber` 8, `--tint` 7, `--soft` 5, `--slate` 5, `--tint2` 3, `--indigo-d` 1.
- Tokens are not used everywhere: roughly 25 distinct hard-coded hex values remain in the CSS (for example `#6B4200`, `#EEF0FF`, `#C5CBE0`, `#B3B8F4`, `#FFF6E0`), and the HTML has 59 inline `style` attributes.
- Typography: Plus Jakarta Sans for h1-h4 (`68/46/26/19 px` on desktop, scaled down on tablet and mobile), Inter for body and UI (17 px base). Fonts load from Google Fonts with `display=swap`. Text inside SVG illustrations uses `font-family="Inter, Arial, sans-serif"`.
- Spacing and radii: no tokenised scale; values are literal (for example section padding 112/88/64 px by breakpoint, card radius 20-24 px).
- Icons: **24 inline SVG `<symbol>` definitions** in a single sprite at the top of `<body>` (merged from five design parts; duplicates were verified identical), referenced via `<use href="#i-…">`. Also a `podring` symbol that reuses the logo's pod-ring geometry. 133 `<svg>` elements in total, including illustrations.
- Hover and focus: 11 `:hover` rules, a global `:focus-visible` outline (3 px indigo, white inside indigo panels). 5 transitions, all short (0.15-0.2 s).
- Components that exist as CSS patterns and will be reused in the platform: buttons (primary, secondary, light, outline-on-indigo, small), cards, section/split layouts, eyebrow labels, step list, FAQ accordion, tag/pill chips, and a set of **product mockup components** (`.mock-*`, `.task`, `.ms`, `.tabs`/`.tab-i`) that depict future features.

## 5. Images, logos, assets and locations

**[VERIFIED]**
- No raster images and no `<img>` tags in the page. All visuals are inline SVG.
- `assets/` holds the four official logo SVGs plus `favicon.svg`. The only `assets/` reference in `index.html` is the favicon `<link>`. The nav and footer logos are **inlined** as SVG (2 inline lockups, viewBox `0 0 280 64`), so the files in `assets/` are not what the page displays.
- Hero, Venn, ring, cross-pod and CTA illustrations are hand-built inline SVG.
- No web fonts are self-hosted. No Open Graph/social image, no apple-touch-icon, no manifest.

## 6. Responsive behaviour and accessibility

### Responsive. **[VERIFIED]**
- `<meta name="viewport" content="width=device-width, initial-scale=1">` present.
- Breakpoints (media queries, `max-width` based): desktop default (designed at 1440, container max 1280), tablet 600-1023, mobile up to 599.
- Headless Chromium at 320, 390, 599, 768, 1024, 1440 and 1920 px: no horizontal overflow at any width, no failed local requests, no broken images, FAQ opens.
- Tablet and mobile switch grids to a single column, hide the desktop illustrations where designed, and swap wide diagrams for tall ones.
- Touch targets: buttons are 52 px high (44 px for small), menu button 44 x 44.

### Accessibility. **[VERIFIED]** unless noted
Good:
- `lang="en"`, one `<h1>`, 16 `<h2>`, 7 `<h3>`, 25 `<h4>`; named `<nav>` landmarks (`Primary`, `Explore`, `Participate`, `Ecosystem`, `Legal`); decorative SVGs `aria-hidden` (131), informative ones `role="img"` (6) with 17 `aria-label`s; native `<details>` for FAQ (keyboard operable); visible focus outline.

Problems:
- **F-01 (High).** Button text colour is wrong. See section 9.
- **No `<main>` landmark and no "skip to content" link.**
- **Duplicate id** `top` (wrapper and hero). See F-03.
- **No `prefers-reduced-motion` handling.** Impact is small (only short transitions and a 1 px hover lift).
- **Mobile navigation is non-functional.** Below 1024 px the nav links are hidden and the menu button has no behaviour (F-05).
- **[ASSUMPTION / not measured]** Colour contrast of `--slate #64748B` on `--soft #F5F6FF` and of small amber/indigo text on tinted backgrounds was not computed. Run an automated contrast pass (axe or Lighthouse) before relying on WCAG AA.
- Placeholder links (`#about`, `#signin`, `#privacy`, etc.) go nowhere (F-06).

## 7. Integrations, API calls, environment variables, configuration

**[VERIFIED]**
- No JavaScript in the page, therefore **no API calls, no forms, no tracking, no analytics, no cookies, no storage**.
- No `.env` files, no environment variables read by the page. `server.mjs` reads only `PORT` (default 3000).
- No config files of any kind (no tsconfig, eslint, prettier, vite/next config, CI, Dockerfile, `vercel.json`, etc.).
- Only external network dependency: Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`).
- No Supabase or any backend reference anywhere in the project (matches the constraint of this audit).

## 8. Scripts: dev, test, lint, build

**[VERIFIED]**

| Script | Present | Notes |
|---|---|---|
| `dev` | Yes | `node server.mjs` |
| `start` | Yes | Same as dev |
| `build` | **No** | None needed for static files; will be needed for Next.js |
| `test` | **No** | No unit, e2e or visual tests exist |
| `lint` / `format` | **No** | No ESLint/Stylelint/Prettier/HTMLHint |
| CI | **No** | |

The Playwright checks I ran (render at 7 widths, pixel comparison, overflow, request failures) were run from outside the project and are **not** included in it.

## 9. Security, performance and maintainability findings

### Findings table

| ID | Severity | Type | Finding |
|---|---|---|---|
| F-01 | **High** | Bug / a11y | **Button text colours are overridden.** `.lp a{color:inherit}` has higher specificity than `.btn-primary{color:#fff}`, `.btn-light{color:var(--indigo)}` and `.btn-outline-w`. Computed in Chromium: `.btn-primary` text is `rgb(16,21,45)` (navy) on `rgb(67,56,232)` (indigo), measured 2.54:1 contrast (corrected in Phase 0; the first estimate was 1.9:1), below WCAG AA 4.5:1. `.btn-light` ("Get Started with Ceempod" in the final CTA) is `rgb(255,255,255)` on `rgb(255,255,255)`, so its label is invisible. I confirmed this visually from screenshots. **Unknown:** whether the approved canvas looked the same; I never rendered it, but it used the same stylesheet, so it likely did. |
| F-02 | Medium | Security (dev) | `server.listen(port)` has no host, so Node binds to all interfaces. Anyone on the same Wi-Fi/LAN can reach the dev server. |
| F-03 | Low | Correctness | Duplicate `id="top"` (wrapper `div.lp` and `section.hero`). Invalid HTML; anchor behaviour is ambiguous. |
| F-04 | Medium | a11y | No `<main>` and no skip link. |
| F-05 | Medium | UX / a11y | `.nav-menu` button has no handler. At <=1023 px the nav links are hidden, so tablet/phone users have no section navigation (only the Get Started button). |
| F-06 | Medium | Content | Dead anchors: `#about`, `#signin`, `#venture`, `#opportunities`, `#privacy`, `#terms`, `#cookies`, `#guidelines`, `#guild`, `#help`, `#capability`, `#idea` do not exist in the page. |
| F-07 | Low | Security (hardening) | Dev server sends no security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`), no caching headers, no compression. Acceptable for local dev only. |
| F-08 | Low | Security (dev) | Path guard uses `file.startsWith(root)`; a sibling directory sharing the prefix (for example `…/ceempod-landing-old`) would pass that check, though the allowlist on the first path segment prevents exploitation today. Use `path.relative` or a trailing separator when this is touched. |
| F-09 | Low | Privacy | Google Fonts requests send visitor IPs to Google. **[ASSUMPTION]** This matters for your privacy posture and applicable data-protection rules; self-hosting fonts avoids it. |
| F-10 | Low | Performance | Two font families and 7 weights, render-blocking Google Fonts stylesheet, no font preload, no self-hosting. Otherwise page weight is very small (HTML 13.4 KB gz, CSS 6.2 KB gz). |
| F-11 | Low | Performance | Sticky nav uses `backdrop-filter`; two sticky elements (`.ringwrap`, `.stick`). Fine on modern devices; worth watching on low-end phones. |
| F-12 | Medium | Maintainability | Single 745-line HTML file with heavily repeated markup, 59 inline styles, and ~25 hard-coded colours outside the token set. |
| F-13 | Medium | Maintainability | **Global, unprefixed class names** (`.card`, `.step`, `.n`, `.p`, `.tabs`, `.split`, `.sec`, `.soft` …) and rules scoped under `.lp`. Tokens live on `.lp`, so any app page outside `.lp` gets no tokens. High collision risk once app UI is added. |
| F-14 | Medium | Maintainability | No tests, lint, CI or version control. Nothing guards the approved visual design against regressions. |
| F-15 | Info | Content | Product mockups (Guild dashboard, pod composition, profile card) are static illustrations with sample data. They are labelled "Illustrative concept" in the markup and must be replaced or kept clearly labelled once real features exist. |

### Performance summary. **[VERIFIED]**
Total transfer for the page, excluding fonts, is about 20 KB gzipped. No images, no JS. The main performance risks are the third-party font request (F-10) and, later, anything the platform adds. This is a strong baseline.

## 10. What needs to change to evolve this into the Ceempod SaaS application

### Keep (carry over with little or no change). **[RECOMMENDATION]**
- Design tokens, typography, spacing and the 173 class patterns.
- The icon sprite and logo/pod-ring geometry.
- All page copy and section structure (as the **marketing site**).
- Responsive rules and breakpoints.
- Native `<details>` FAQ.

### Fix first (small, before any migration). **[RECOMMENDATION]**
F-01 (button colours), F-03 (duplicate id), F-04 (`<main>` and skip link), F-05 (working mobile menu), F-02 (bind dev server to `127.0.0.1`), and decide the target of each dead link (F-06). These are low-risk edits, but they change the approved design (F-01 changes visible button text colour), so they need your sign-off.

### Must be added (nothing exists today). **[RECOMMENDATION]**
- Application framework and routing (marketing vs. authenticated app areas).
- TypeScript, linting, formatting, unit/e2e/visual tests, CI, and git.
- Component library extracted from the CSS patterns (typed, documented, accessible).
- Tokens promoted to `:root`, plus semantic aliases (`--color-bg`, `--color-text`, `--color-primary`, spacing and radius scales) so app screens can reuse them.
- Backend: auth, database, authorisation (row-level security), storage, email, realtime.
- Environment/config management and secrets handling.
- Real implementations for what the mockups depict (profiles, pods, projects/tasks, community, guild, matching).
- Legal/support pages the footer already links to (Privacy, Terms, Cookies, Guidelines, Help).
- Observability, error tracking, privacy-compliant analytics, accessibility and performance budgets.

### Do not rebuild. **[RECOMMENDATION]**
Do not redesign the visuals or rewrite the CSS up front. Port it 1:1, protect it with visual regression tests, and only then evolve.

---

## 11. Recommended architecture and phased plan

Everything in this section is a **[RECOMMENDATION]**; items marked *(assumption)* depend on choices you have not confirmed.

### 11.1 Target architecture

| Concern | Recommendation | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | One codebase for SEO-critical marketing pages (static/SSG) and the authenticated app (server components, route groups). Good Vercel/edge story. |
| Structure | One repo, route groups `(marketing)` and `(app)`; shared `components/` and `styles/` | Keeps the landing page intact and separate from app shells and auth. |
| Styling | Keep `styles.css` as the global base initially (tokens moved to `:root`). New app UI uses **CSS Modules**, or Tailwind driven by the same tokens *(assumption)* | Avoids a rewrite; allows incremental migration; stops class collisions. |
| Components | Extract from existing markup: `Button`, `Card`, `Section`, `Eyebrow`, `Accordion`, `Icon` (sprite), `Logo`, plus the mock components as presentational "preview" components | Reuses the design 1:1. |
| Backend *(assumption: Supabase, as you mentioned it)* | Supabase Postgres + Auth + Row Level Security + Storage + Realtime; typed client via generated types | Fits a pod/project/community product; RLS enforces per-pod and per-user access in the database. |
| Data model (first cut) | `profiles`, `skills`, `profile_skills`, `pods`, `pod_members`, `projects`, `tasks`, `milestones`, `contributions` (evidence), `posts`/`comments` (community), `opportunities`, `guilds`, `notifications` | Mirrors what the landing page promises. Final schema needs product review. |
| AI / matching | Start with rule-based suggestions (skills, availability, goals) behind an interface; add model-based matching later | Matches the page's "AI supports, humans decide" promise and avoids unverifiable claims. |
| Hosting *(assumption)* | Vercel + Supabase; separate preview/staging/production environments | Not decided. Please confirm. |
| Quality | ESLint, Prettier, `tsc`, Vitest, Playwright (e2e + visual snapshots), axe checks, GitHub Actions | Closes F-14. |
| Security | Secrets only in env vars, never committed; RLS on every table; CSP and security headers; rate limiting on auth/forms; dependency audit in CI | Closes F-07 class issues. |
| Privacy | Self-host fonts; cookie/consent only if analytics added; privacy policy and terms before collecting any user data | Closes F-09. |

### 11.2 Phased plan

| Phase | Goal | Main work | Exit criteria |
|---|---|---|---|
| **0. Safeguard** | Make the current work safe to build on | `git init`, commit the baseline; add Playwright screenshots (1440/768/390) of the current static page as the visual baseline; **with your approval** fix F-01/F-03/F-04/F-05/F-02 | Baseline committed; defects resolved or consciously accepted; screenshots stored |
| **1. Port to Next.js** | Same site, new foundation | Create Next.js + TS project; move tokens to `:root`; port sections to components 1:1; self-host fonts; metadata/OG tags; `<main>`, skip link, working mobile menu | Visual diff vs. Phase 0 baseline is zero (or approved differences only); Lighthouse a11y/perf at least the static page's level |
| **2. Design system** | Reusable UI for the app | Extract tokens (semantic aliases), `Button/Input/Card/Tabs/Badge/Modal/Toast/Avatar`; document in Storybook or a simple `/design` route *(assumption)*; migrate class names to modules | Components used by both landing and a sample app screen; no global class collisions |
| **3. Auth and profiles** | Users can sign up and own a profile | Supabase project (created only with your explicit go-ahead), auth methods *(you decide: email/password, magic link, Google)*, onboarding, profile editing, RLS | Sign-up/in/out works end to end; RLS policies tested; no secrets in repo |
| **4. Pods and projects (core)** | The product's heart | Create/join pods, projects, tasks, milestones, contributions, basic notifications | A user can form a pod and ship a tracked project; e2e tests pass |
| **5. Community and opportunities** | Network effects | Feed, comments, opportunities, guild dashboard (basic), moderation tooling | Posts and moderation working; abuse/rate limits in place |
| **6. Pod Engine** | Intelligent matching | Rule-based suggestions, then model-assisted; transparent explanations; human override | Suggestions measurable and explainable; no unverifiable claims on the marketing site |
| **7. Hardening and launch** | Production readiness | Legal pages, privacy review, a11y audit (WCAG 2.2 AA), performance budgets, observability, backups, load test, staged deploy | Checklist signed off; staging dry run passed |

Phases 0-2 involve **no backend** and can be done with very low risk. Phase 3 is the first step that touches external services.

### 11.3 Decisions needed from you (before I change anything)
1. **Approve fixing F-01 and the other small defects now (Phase 0), or leave the static page untouched?** F-01 changes visible button text colour.
2. **Framework:** go with Next.js + TypeScript, or do you prefer another (Vite + React, Remix, etc.)?
3. **Styling direction:** keep the existing CSS and add CSS Modules, or adopt Tailwind with the same tokens?
4. **Backend:** confirm Supabase, and say who creates and owns the project (I will not connect to any project without your explicit instruction).
5. **Hosting and domain**, and any data-residency or compliance requirements.
6. **SaaS model:** is this single-tenant community, or multi-organisation with billing/plans?
7. **Auth methods** and whether sign-up is open or invite-only at launch.
8. **Where should work happen:** keep this project folder, or create a new repo for the platform?

**No changes will be made until you approve.**
