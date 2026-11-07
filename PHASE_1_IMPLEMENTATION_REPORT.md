# Phase 1 Implementation Report: Migration to Next.js, React and TypeScript

**Date:** 7 November 2026 (final; corrected after the Phase 1 review)
**Repository:** private GitHub repository `odehagajizion/ceempod001-ai` (local clone: `ceempod-landing-phase0/ceempod-landing`)
**Branch:** `phase-1/nextjs` (Phase 1 commit `73d92ee`), created from Phase 0 at `2bd62f7` and **merged into `main`** after review (section 12).
**Status:** **Phase 1 is closed.** The work is reviewed, merged and backed up on GitHub. **Phase 2 has not started.** Supabase was not connected, nothing was deployed, and no packages were added or upgraded during the cleanup or review.

Labels used in this report:
- **[TESTED]** implemented and verified by a command or test; the output is quoted here or saved in `docs/phase1/`.
- **[PLACEHOLDER]** the structure exists, but there is no working functionality behind it.
- **[RECOMMENDATION]** a suggestion only. Nothing was built.

---

## Final status at a glance

| Area | Status |
|---|---|
| Next.js 16.4.5 + React 19.3.1 + TypeScript 5.9.3 foundation | **Done** [TESTED] |
| Landing page ported to React | **Done.** Byte-identical screenshots against the Phase 0 page [TESTED] |
| Approved accessibility corrections (heading order, `aria-label` on `div`) | **Done**, no visual change [TESTED] |
| Automated checks | **47 passed, 0 failed, 0 warnings** [TESTED] |
| 11 application routes | **[PLACEHOLDER]** only: no auth, no data, no forms |
| Supabase, auth, database, deployment, Pod Engine, AI, CI | **Not started** |
| Committed / backed up | **Yes.** Committed, pushed to GitHub and merged into `main` (section 12) |
| Independent review | **Done.** Fresh clone from GitHub passes everything; DOM identical except the 26 approved changes (section 12) |

---

## 0. Pre-work inspection

| Check | Finding |
|---|---|
| Git status and commits | `main` was clean, with 7 commits from `0bd402b Baseline` to `2bd62f7 fix(F-06)`, plus tag `baseline-original`. |
| Phase 0 changes present | **Yes**, all present: F-01, F-02, F-03, F-04, F-05, F-16, the 4 approved repoints, tests and Linux baselines. |
| Original usable as visual reference | **Yes.** Kept unchanged in `legacy/static-landing/` (moved with `git mv`, so its history is kept). Run it with `npm run legacy`. `git diff -- legacy` is empty apart from the move. |
| Two copies of the project (**resolved**) | At inspection, the GitHub repository (`odehagajizion/ceempod001-ai`) had neither phase, only the original export (byte-identical to tag `baseline-original`). It was resolved without a force-push: the GitHub history was merged in with strategy "ours" (`3057215`), then `main`, `phase-1/nextjs` and `baseline-original` were pushed. The unpushed local branch `fix/button-colours` in the old `ceempod-landing` folder is superseded by Phase 0's F-01 fix and was not pushed. |

## 1. Architecture and framework versions

| Component | Version | Notes |
|---|---|---|
| Next.js | 16.4.5 | App Router; Turbopack for dev and build |
| React / React DOM | 19.3.1 | |
| TypeScript | 5.9.3 | `strict`, `noUncheckedIndexedAccess`. TypeScript 7.0 (the new native compiler) exists but was not used: Next.js type checking is built against the 5.x API. |
| ESLint | 9.39.5 + `eslint-config-next` 16.4.5 | See section B5 for its end-of-life status |
| Node.js (tested) | 24.21.0 | Next.js 16 requires Node 20.9 or later |

How it works:
- **All 12 routes (`/` plus 11 placeholders) are prerendered as static HTML** at build time, together with Next.js's built-in `_not-found` and `_global-error` pages (14 static pages in total). There is no server-side data, API route or proxy.
- The landing page is made of **React Server Components**. Only the header is a Client Component, because the mobile menu needs state. The FAQ uses native `<details>`, so it works without JavaScript.
- **Styling:** the Phase 0 stylesheet lives in `styles/landing.css`, scoped under `.lp` and loaded only by the `(marketing)` layout. Its only change since Phase 0 is the approved heading fix (section A1). New UI uses **CSS Modules** with `:root` tokens from `styles/tokens.css`.
- **Fonts:** the same Google Fonts request as Phase 0 (see B1).
- **Security headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and no `X-Powered-By`. No CSP yet (see B2).

## 2. Project structure

```
app/
  layout.tsx                 Root: <html lang="en">, fonts, default metadata, tokens.css
  not-found.tsx              404 page
  (marketing)/               /  (landing page; loads styles/landing.css)
  (auth)/                    /sign-up, /sign-in            [PLACEHOLDER], noindex
  (app)/                     /onboarding /dashboard /profile /discover /capability
                             /ventures /community /inbox /guild   [PLACEHOLDER], noindex, AppShell
components/                  brand/Logo, icons/Icon + IconSprite, app-shell/, placeholder/
features/marketing/landing/  LandingPage, SiteHeader (client), SiteFooter, FaqSection,
                             sections/ (16 components), content/ (navigation.ts, faq.ts)
lib/                         routes.ts (route registry), site.ts (site metadata)
styles/                      landing.css (Phase 0 CSS + approved heading fix), tokens.css
public/assets/               Logos and favicon
legacy/static-landing/       Phase 0 page, unchanged (visual reference)
tests/                       checks.mjs, visual.mjs, lib.mjs, known-*.json, screenshots/{linux,win32}
docs/phase0/, docs/phase1/   Evidence
```

Decisions:
- **Three route groups.** Sign-up and sign-in are public pages but should carry neither the marketing stylesheet nor the app shell.
- **`features/<name>/`** holds product features; `components/` holds UI shared across features.
- **`lib/routes.ts`** is the single route list. The app navigation, the placeholder pages and the route test all read it.
- **"Ventures and Pods" is one route** (`/ventures`) and **Guild is `/guild`** for now. Splitting or role-gating them is a later product decision.
- **No `src/` folder.** The `@/*` import alias points at the project root.

## 3. Files created, changed and preserved

**Preserved, moved unchanged:** `index.html`, `css/styles.css`, `js/nav.js`, `server.mjs`, `assets/*` → `legacy/static-landing/`.
**Preserved in place:** `LANDING_PAGE_TECHNICAL_AUDIT.md`, `docs/phase0/*`, `tests/known-placeholder-links.json`, `tests/screenshots/linux/*`, `.gitattributes`.

**Changed:** `package.json` (Next/React, scripts, Node `>=20.9`), `.gitignore` (Next build output), `README.md`, `tests/lib.mjs` (`TARGET=next|legacy`), `tests/checks.mjs` (links read from the served HTML; axe section; route section), `tests/visual.mjs` (pixel diff on mismatch).

**Created:** `app/**`, `components/**`, `features/**`, `lib/**`, `styles/**`, `public/assets/**`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `package-lock.json`, `tests/known-axe-issues.json`, `tests/screenshots/win32/*` (5 baselines), `docs/phase1/*` (evidence logs), this report, and `AGENTS.md` (written automatically by Next.js; see B6).

**Changed in the cleanup:** `styles/landing.css` (7 selector lines + header comment), `features/marketing/landing/sections/{how-it-works,evidence,why,values}.tsx` (`h4`→`h3`), `.../sections/ecosystem.tsx` (`role="img"`), `tests/known-axe-issues.json` (now empty), `README.md`, this report, `docs/phase1/*`.

## 4. Landing-page migration details

A one-off script converted each `<section>` of the original HTML mechanically: `class`→`className`, `style` strings→objects, SVG attributes→camelCase, and `<svg class="ico"><use…>`→`<Icon/>`. It refused to run if any attribute remained unconverted, so the copy is verbatim. The header, footer, FAQ and logo were written as components, with their content in `content/*.ts`.

| Requirement | Result |
|---|---|
| Content, layout, colours, typography, illustrations, logos | **[TESTED]** Byte-identical screenshots (section 8) |
| Responsive behaviour | **[TESTED]** No horizontal overflow at 12 widths (320–1920 px) |
| FAQ | **[TESTED]** 12 items, first 2 open by default; all 12 toggle open and closed in the browser |
| Mobile menu | **[TESTED]** Open; close on link click, Escape (focus returns to the button) and outside click; reset at desktop width |
| Skip link, `<main>`, one `h1`, unique ids, `lang` | **[TESTED]** |
| All sections render | **[TESTED]** All 17, in the original order |
| 4 approved repoints | **[TESTED]** Kept |
| 8 placeholder links (`#signin`, `#idea`, `#opportunities`, `#guidelines`, `#help`, `#privacy`, `#terms`, `#cookies`) | Unchanged, and **not** pointed at the new routes. A test fails if the landing page links to an unfinished route. |
| Assets | **[TESTED]** No failed requests at any width; favicon and logos return 200 |

## 5. Routes established

| Path | Status | Planned phase (audit §11.2, **proposed, not approved**) |
|---|---|---|
| `/` | **Live** [TESTED] | n/a |
| `/sign-up`, `/sign-in` | [PLACEHOLDER] | Phase 3 |
| `/onboarding`, `/profile` | [PLACEHOLDER] | Phase 3 |
| `/dashboard` | [PLACEHOLDER] | Phase 3 onwards |
| `/ventures` (Ventures and Pods), `/inbox` | [PLACEHOLDER] | Phase 4 |
| `/discover`, `/community`, `/guild` (Guild Command Centre) | [PLACEHOLDER] | Phase 5 |
| `/capability` | [PLACEHOLDER] | Not yet scheduled |
| any other path | 404 [TESTED] | n/a |

Every placeholder page shows "Placeholder: not available yet", the area's purpose and the proposed phase. It has **no forms, inputs, fake sign-in or sample user data** and is `noindex, nofollow`; a test checks this for each route. **The `(app)` area is not protected:** anyone can open `/dashboard`. That is acceptable only because the pages contain nothing.

---

## A. Accessibility corrections (approved)

### A1. Heading hierarchy: done [TESTED]
**Problem:** in four sections the titles went straight from `h2` to `h4`: the 7 How It Works steps, the 6 evidence items, the 6 Why Ceempod cards and the 6 values (25 headings).
**Fix:** those 25 headings are now `h3`. The page outline is now 1 `h1`, 16 `h2`, 32 `h3`, 0 `h4`, with no skipped levels.
**Keeping the look identical:** without CSS changes they would have taken the larger `h3` style. Seven selectors in `styles/landing.css` were adjusted so these `h3`s get exactly the rules the `h4`s had, including the mobile size and the bullet dot on values. They are marked `/* a11y heading fix */`. No colour, size or spacing value was changed.
**Evidence of no visual change:**
- The computed font size, line height, weight, letter spacing, margin, display, font family, colour, `::before` dot and **position and size** of all 25 headings are identical to the legacy page at **10 widths** (320, 390, 599, 600, 768, 1023, 1024, 1280, 1440, 1920 px).
- All 5 regression screenshots are still **byte-identical** to the Phase 0 page.

### A2. `aria-label` on a plain `div`: done [TESTED]
**Problem:** `<div class="avs" aria-label="Pod members">` (the avatar row in the "Your venture" mockup). ARIA does not allow a label on an element with no role, so screen readers may ignore it (axe: `aria-prohibited-attr`, serious).
**Fix:** `role="img"` was added. The four avatars are purely decorative (their icons are already `aria-hidden`), so the row is best announced as one image named "Pod members". `role="group"`, which I suggested earlier, would announce a group with nothing readable inside it. The markup is otherwise unchanged and there is no visual change.
`tests/known-axe-issues.json` is now empty, so any serious or critical axe finding fails the checks. The legacy reference page, which is deliberately unchanged, still shows both issues (`docs/phase1/checks-legacy.txt`). That confirms the fixes are what removed them.

### A3. The 48 contrast items axe marks "needs review"

**Correction to the earlier report.** I wrote that the project's contrast check "measured all 378 visible text elements as passing". That was accurate for what it measures, but it does **not** cover these 48 items:
- The project check (`tests/checks.mjs`, section 5) walks every visible HTML text node, works out its background by walking up its ancestors' background colours, and computes the WCAG ratio (4.5:1, or 3:1 for large text).
- It **skips** text inside `<svg>` (41 of the 48 items), and text whose background comes from a CSS image or gradient (7 items, all in the hero, which has a radial gradient).
- So the 378 are the plain HTML text on solid backgrounds, and the 48 are exactly the cases neither tool could measure automatically. I have now measured them separately (below).

**Why axe cannot decide them** (desktop, 1440 px):

| axe reason | Count | Elements |
|---|---|---|
| Overlapped by another element | 18 | SVG labels drawn on top of shapes: hero illustration labels (You, Research, Design, Writing, Strategy), the Venn diagram (People, Learning, Meaningful work, their sub-labels, Ceempod), the "You" centre of the step ring, and the cross-pod pills (Shared knowledge, Peer feedback, Mentorship, Complementary expertise, Joint project opportunities) |
| Element contains an image node | 16 | SVG text: header and footer logo wordmarks ("ceem", "pod"), the hero labels Front-end and Data, the 7 step-ring labels (Discover…Grow), and the 3 pod names under the cross-pod diagram |
| Background gradient | 7 | Hero text over the radial gradient: eyebrow, `h1`, the highlighted "what you can build.", lead, paragraph, micro line, illustration caption |
| Content too short to judge | 7 | The step-ring numbers 1–7 |

At 390 px axe lists 34 items, because the mobile cross-pod diagram has fewer labels. At 1440 px my run counted 49, because the "Contributing" legend in the Guild mockup also appeared once.

**How I measured them** [TESTED] (`docs/phase1/contrast-needs-review.txt`): for each item, I hid the text, screenshotted exactly its area with real fonts loaded, and compared the text colour with **every** background pixel.
- **Worst-pixel pass:** 44 of 49 (desktop) and 30 of 34 (mobile) pass even against the single worst pixel in their box.
- **The rest:** for these 9 cases I took the glyph-tight box and looked at the real background colours. In every case the failing "worst pixel" was a neighbouring shape inside the box, not the background behind the text: the amber dot before the eyebrow and micro line, an indigo circle next to "Research", and the edge of the "ceem" glyph next to the footer "pod". Against their real backgrounds:

| Element | Text colour | Real background | Ratio | Needed |
|---|---|---|---|---|
| Hero eyebrow | #4338E8 | white to #F9FAFF | 6.85–7.07 | 4.5 |
| Hero "what you can build." | #4338E8 | white to #F8F9FF | 6.68–7.07 | 3 (large) |
| Hero micro line | #4B5870 | white to #F4F5FF | 6.55–7.17 | 4.5 |
| "Research" label | #10152D | white / #F5F6FF | ≥16.3 | 4.5 |
| Footer logo "pod" | #B9B5FF | #10152D | 9.52 | logo, exempt |
| **Hero illustration caption** | **#64748B** | **#FBFCFF to white** | **4.61–4.76** | **4.5** |

**Conclusion:** no measured failures. No colours were changed.

**Remaining uncertainty / needs manual review:**
1. **Hero illustration caption** ("Illustrative preview of the Ceempod experience", 12.5 px slate): it passes, but with only about 0.1 of margin (4.61:1 at 1440 px). It sits on the hero gradient, which is darkest at its centre; if it sat on the gradient's darkest colour (#EEF0FF) it would measure about 4.19:1 and fail. It was measured at 390, 768 and 1440 px only. **Manual check recommended** at other desktop widths, and in a design review if the gradient or caption position ever changes.
2. **Very small SVG text on mobile.** The Venn sub-labels render at about **9.1 px** at 390 px (13.5 px at desktop). Contrast passes (6.10:1), but text that small is hard to read. That is a legibility and design question, not a WCAG contrast failure.
3. **Exemptions used in the judgement.** Logo wordmarks are exempt from WCAG 1.4.3. The hero illustration is marked decorative (`aria-hidden`), so its labels are arguably incidental. Both were still measured and pass.
4. **Not covered:** hover and focus states, Windows High Contrast / forced-colors mode, and browsers other than Chromium.

---

## B. Technical limitations

### B1. Google Fonts loaded externally
- **What happens:** every visitor's browser requests `fonts.googleapis.com` (CSS) and `fonts.gstatic.com` (font files), exactly as in Phase 0.
- **Privacy / legal:** each visit sends the visitor's IP address and user agent to Google. In the EU/UK this is personal data; a German court (LG München, 2022) found embedding Google Fonts without consent unlawful. That matters before launch and before any privacy policy is written (audit F-09).
- **Performance and reliability:** two extra connections to third-party origins plus a render-blocking stylesheet. If Google is blocked (some networks and countries), the page falls back to system fonts; it stays usable but looks different.
- **Security:** a future CSP has to allow both Google origins.
- **[RECOMMENDATION] (Phase 2):** self-host. `next/font` is built into Next.js and needs **no new dependency**: it downloads the fonts at build time and serves them from the site. It assigns its own font-family names, so `landing.css` would need to reference a CSS variable instead of `'Inter'`, and the screenshots must be re-baselined once as a deliberate, reviewed change. Alternatively, `@fontsource` packages keep the family names unchanged but are a new dependency (needs approval).

### B2. No Content-Security-Policy
- **Today:** only the three basic headers (section 1). A CSP is the main defence that limits what an injected script could do. The risk is low now (static pages, no user input, no auth), but it becomes important in Phase 3.
- **Constraint found in the Next.js 16.4.5 docs** (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`): the strict, nonce-based CSP requires **dynamic rendering**, which would give up the current fully static pages. The alternatives are a CSP that allows `'unsafe-inline'` scripts (static-friendly, but weaker) or the **experimental** hash-based Subresource Integrity mode (`experimental.sri`), which keeps static generation.
- **[RECOMMENDATION]:** add it in Phase 3, once the real origins are known:
  - **Marketing pages:** stay static, with `script-src 'self' 'unsafe-inline'` (or SRI hashes once stable). Also `default-src 'self'`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`, `font-src 'self' https://fonts.gstatic.com` (just `'self'` after B1), `img-src 'self' data: blob:`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`.
  - **Signed-in `(app)` area:** dynamically rendered anyway, so use a per-request nonce via `proxy.ts` (Next 16's name for middleware) with `'strict-dynamic'`, and add the Supabase URL to `connect-src`.
  - Start with `Content-Security-Policy-Report-Only` to catch breakage before enforcing.

### B3. Browser coverage
- **Tested:** Chromium only (Playwright 1.63.0, headless) plus the Chromium-based browser pane. Chrome and Edge share this engine.
- **Not tested:** **Safari / WebKit** (all iPhone and iPad browsers use it; this is the biggest gap, given the mobile menu and SVG text), **Firefox**, and real devices.
- **Specific risk areas:** the CSS `:is()` selector added in A1 (supported in Safari 14+ and Firefox 78+), `overflow-x: clip` (Safari 16+), SVG `<use href>` sprites, `<details>` styling, `100vh` on iOS, and font rendering, which differs per engine. So screenshot baselines must be per browser, not just per OS.
- **[RECOMMENDATION]:** Playwright already supports Firefox and WebKit; it only needs their browser binaries (`npx playwright install firefox webkit`, about 200 MB). I did **not** download them, because you asked for no new dependencies without approval. With approval: run `checks.mjs` in all three engines, make per-engine visual baselines from the legacy page as was done for Chromium, and do one manual pass on a real iPhone and Android phone.

### B4. No CI: proposed GitHub Actions workflow
No workflow file was added, because a workflow in `.github/workflows/` runs as soon as it is pushed. Proposed `.github/workflows/ci.yml` [RECOMMENDATION]:

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    env:
      NEXT_TELEMETRY_DISABLED: 1
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run build
      - run: npx playwright install --with-deps chromium
      - run: npm run test:checks
      # Visual: render the Phase 0 reference page and the Next.js app on the same machine and compare.
      # (Baselines are per OS; this avoids committing CI-specific images.)
      - run: TARGET=legacy node tests/visual.mjs --update
      - run: TARGET=next node tests/visual.mjs
      - run: npm audit --omit=dev --audit-level=high
      - if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: visual-diff
          path: tests/screenshots/_actual/
```
Notes: Node 22 LTS matches `engines`; Node 24 was used locally. The two visual steps make the legacy page the permanent reference until a deliberate redesign, at which point the comparison switches to stored baselines. The audit step covers runtime dependencies only (they are clean today); dev-tool advisories are covered in B5. The pinned action versions should be confirmed when the workflow is added. **Prerequisite:** the repository must be on GitHub (risk R1).

### B5. ESLint 9 end-of-life and the exact audit findings
- **ESLint 9.39.5** is installed. npm marks it deprecated: "This version is no longer supported." npm tags it `maintenance`; `latest` is **10.14.0**.
- **Why it stays on 9 for now:** `eslint-config-next` 16.4.5 accepts `eslint >=9`, but three of its plugins only declare support up to ESLint 9: `eslint-plugin-react` (`^9.7`), `eslint-plugin-jsx-a11y` (`^9`) and `eslint-plugin-import` (`^9`). Moving to ESLint 10 now would break or force peer-dependency overrides. **Re-check when Next.js ships a config whose plugins support ESLint 10.** ESLint is a development tool only and is not shipped to visitors.
- **`npm audit`, exact findings:** 8 entries, all **moderate**, 0 low/high/critical. They are **one advisory** counted along the dependency chain:
  - **GHSA-g3hv-75wg-m249**: "minimatch has potential denial of service via globparts amplification"; affects `minimatch >=7.0.0 <11.0.1`.
  - Vulnerable copy: `minimatch@10.2.6`, reached via `eslint-config-next@16.4.5` → `typescript-eslint@8.72.1` → `@typescript-eslint/typescript-estree@8.72.1`.
  - The 8 entries: `minimatch`, `@typescript-eslint/typescript-estree`, `@typescript-eslint/utils`, `@typescript-eslint/type-utils`, `@typescript-eslint/parser`, `@typescript-eslint/eslint-plugin`, `typescript-eslint`, `eslint-config-next`.
  - The other `minimatch` copy (3.1.5, used by ESLint itself and the react/import/a11y plugins) is not affected by this advisory.
  - `npm audit --omit=dev` (what visitors' browsers and the server run): **0 vulnerabilities**.
- **Is there a fix?** Not upstream yet: the latest `@typescript-eslint/typescript-estree` (8.72.1) still asks for `minimatch ^10.2.2`. npm's suggested "fix" is a **downgrade** to `eslint-config-next@15.5.29`; it was **not applied**. An npm `overrides` entry forcing `minimatch@11` is possible but is a package change outside what was approved.
- **Real-world risk: low.** The issue is a slowdown triggered by malicious glob patterns. Here minimatch only reads the project's own lint configuration on a developer's machine or in CI, and it is never exposed to visitors or user input.

### B6. The auto-generated `AGENTS.md`
- **Where it comes from:** `next dev` in Next.js 16.4 writes it, in `node_modules/next/dist/server/lib/generate-agent-files.js`. It re-creates the block if it is removed. It can be disabled with `agentRules: false` in `next.config.ts`.
- **What it says:** one short block telling AI coding assistants that this Next.js version may differ from what they learned, and to read the version-matched docs in `node_modules/next/dist/docs/` before writing code. **Nothing project-specific:** no Ceempod structure, conventions, commands or rules.
- **Useful?** Moderately. The pointer is genuinely useful: those bundled docs supplied the CSP facts in B2 (for example, that nonce-based CSP requires dynamic rendering, and that middleware is now called `proxy`). It is no substitute for project instructions.
- **Worth knowing:** the same generator can also add a second block when `experimental.agentFeedback` is turned on. That block asks AI assistants to report anonymised Next.js feedback by running a networked command. It is **not enabled** here, and I recommend leaving it off.
- **[RECOMMENDATION]:** keep and commit the file, as Next.js expects. In Phase 2, add a short project section **outside** the managed block: commands, route-group rules, "do not edit `legacy/`", visual-test workflow, and the no-Supabase/no-deploy boundaries.

---

## 6. Dependencies (exact installed versions)

| Package | Version | Type |
|---|---|---|
| next | 16.4.5 | runtime |
| react | 19.3.1 | runtime |
| react-dom | 19.3.1 | runtime |
| typescript | 5.9.3 | dev |
| @types/react | 19.3.0 | dev |
| @types/react-dom | 19.3.0 | dev |
| @types/node | 22.20.5 | dev |
| eslint | 9.39.5 | dev (end-of-life, see B5) |
| eslint-config-next | 16.4.5 | dev |
| playwright | 1.63.0 | dev (from Phase 0) |
| @axe-core/playwright | 4.14.0 | dev |
| pixelmatch | 7.0.0 | dev |
| pngjs | 7.0.0 | dev |

That is 350 packages in total including sub-dependencies, locked in `package-lock.json`. **No packages were added, removed or upgraded during the cleanup.** Audit: runtime 0 vulnerabilities; development 8 moderate entries from a single advisory (B5).

## 7. Test results (final, after the cleanup)

Windows 11, Node 24.21.0, Chromium via Playwright 1.63.0.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | **[TESTED]** 0 errors |
| Lint | `npm run lint` | **[TESTED]** 0 errors, 0 warnings |
| Production build | `npm run build` | **[TESTED]** Compiled; 14/14 static pages (12 routes + built-in `_not-found` and `_global-error`) |
| Dev server | `npm run dev` | **[TESTED]** Ready on 127.0.0.1:3000; no console errors or hydration warnings |
| Checks (layout at 12 widths, structure, keyboard, links, assets, menu, contrast, axe, routes) | `npm run test:checks` | **[TESTED]** **47 passed, 0 failed, 0 warnings** (`docs/phase1/checks-next.txt`) |
| axe-core (WCAG 2.0/2.1/2.2 A+AA) | part of the checks | **[TESTED]** 0 violations of any severity on `/` at 1440 and 390 px, `/dashboard` and `/sign-in` |
| Visual regression vs Phase 0 page | `npm run test:visual` | **[TESTED]** 5/5 **byte-identical** (`docs/phase1/visual-next-vs-legacy.txt`) |
| Heading styles vs Phase 0 page | ad-hoc Playwright run | **[TESTED]** 25 headings identical in style and position at 10 widths |
| "Needs review" contrast items | ad-hoc Playwright run | **[TESTED]** No failures; 1 narrow pass (A3) (`docs/phase1/contrast-needs-review.txt`) |
| FAQ, assets, heading outline in the browser | dev server | **[TESTED]** 12/12 toggle; assets 200; outline 1/16/32/0, no jumps |
| Reference: same checks on the legacy page | `TARGET=legacy` | 38 passed, 2 failed, 1 warning: the two axe failures and the heading warning are exactly the issues fixed in A1/A2 (`docs/phase1/checks-legacy.txt`) |

Earlier result, unchanged by the cleanup: with real web fonts loaded, full-page desktop and mobile showed **0 differing pixels** (`docs/phase1/visual-with-webfonts.txt`).
Note: the very first `test:visual --update` run failed once at a screenshot step and could not be reproduced; every run since has passed.

## 8. Visual comparison evidence

1. **Windows baselines from the Phase 0 page:** `tests/screenshots/win32/` was generated from the legacy page; a repeat run matched exactly, so they are deterministic. The committed Phase 0 baselines are Linux renders and cannot be compared byte for byte on Windows.
2. **Next.js against those baselines, after the cleanup:** desktop 1440, tablet 768 and mobile 390 (full page), plus tablet and mobile with the menu open. **All 5 byte-identical.** The test blocks Google Fonts, as in Phase 0, so it does not depend on the network.
3. **With real web fonts:** 0 differing pixels at desktop (1440×18557) and mobile (390×27817).
4. **Heading fix:** identical computed style and geometry for all 25 changed headings at 10 widths.

Conclusion: in Chromium on Windows, the Next.js page is pixel-identical to the Phase 0 page, including after the accessibility corrections. Other browsers are untested (B3).

## 9. Remaining warnings and limitations

- **Automated warnings:** none (47/0/0).
- **Manual review:** the hero illustration caption's narrow contrast margin, and the 9 px Venn sub-labels on mobile (A3).
- **Placeholders:** 11 app routes and 8 landing-page links remain placeholders by design.
- **Limitations:** fonts from Google (B1), no CSP (B2), Chromium only (B3), no CI (B4), ESLint 9 end-of-life plus one dev-only advisory (B5).
- **Two token sources:** `.lp` tokens in `landing.css` and `:root` `--cp-*` tokens must be kept in sync until Phase 2 merges them.
- **Placeholder app navigation** has no `aria-current` and scrolls sideways on tablets. That is fine for placeholders; it is to be designed in Phase 2.

## 10. Outstanding risks

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | ~~Work existed only on one computer~~ **Resolved.** Phase 0 and Phase 1 are on GitHub (private), merged into `main`. | n/a | Remaining housekeeping: the old local `ceempod-landing` folder (with the superseded `fix/button-colours` branch) is redundant and can be deleted by you. |
| R2 | `(app)` routes are publicly reachable | None today (empty); serious once real data exists | Auth guard is the first task of Phase 3 |
| R3 | Untested in Safari/WebKit and Firefox | Mobile menu or SVG rendering issues on iPhones would go unnoticed | B3, with approval for browser downloads |
| R4 | Google Fonts privacy exposure | Legal and privacy issue before launch | Self-host in Phase 2 (B1) |
| R5 | No CSP | Weaker defence once auth and user content arrive | Phase 3 (B2) |
| R6 | No CI | Regressions can be merged unnoticed | Add the B4 workflow once on GitHub |
| R7 | Dev-tool advisory, ESLint end-of-life | Low (developer machines/CI only) | Re-check with each Next.js release (B5) |
| R8 | Planned phases for routes are proposals | Expectations could form around unapproved dates | Labelled "proposed, not yet approved" on every placeholder page |

## 11. Recommended next steps for Phase 2 (design system) [RECOMMENDATION]

Requires your approval:
1. ~~Resolve R1: commit and push.~~ Done.
2. Merge the tokens into `styles/tokens.css`, protected by the byte-identical visual test.
3. Extract shared components (`Button`, `Card`, `Section`, `Eyebrow`, `Badge`, `Avatar`, `Accordion`, form primitives for Phase 3), typed and accessible.
4. Self-host the fonts with `next/font` and re-baseline once, as a reviewed visual change.
5. Design the real app shell: responsive navigation, `aria-current`, signed-out state, role-aware Guild entry.
6. Add cross-browser testing (needs approval for the WebKit/Firefox downloads) and the CI workflow.
7. Add a project section to `AGENTS.md`.

Not to be started without separate approval: Supabase (new account and project), auth, database tables or migrations, Vercel deployment, the Pod Engine and AI features.

## 12. Phase 1 review and closure

**Review (7 November 2026), carried out on the PR branch `phase-1/nextjs` at `73d92ee`:**

| Check | Result |
|---|---|
| **Fresh clone from GitHub + clean `npm ci`** (reproducibility, independent of this computer) | Typecheck passes, including **before** the first build (the gitignored `next-env.d.ts` is not needed). Lint clean. Build: 14/14 static pages. Checks: **47 passed, 0 failed, 0 warnings.** Visual: **5/5 byte-identical** to the committed baselines. Working tree clean afterwards. |
| **Element-by-element DOM comparison** with the Phase 0 page (covers what screenshots cannot see: closed FAQ answers, link targets, `aria-label`s) | 1,297 elements on each page. **Only 26 differ, all approved:** 25 headings `h4`→`h3`, and `role="img"` added to the "Pod members" row. All text, links and attributes are otherwise identical. |
| **Code review** of the 42 hand-written files (about 1,100 lines) | No defects. No `dangerouslySetInnerHTML`, `eval` or environment variables; event listeners are cleaned up; placeholders contain no forms or fake functionality. |
| **Report accuracy** | Corrected in this revision: stale "uncommitted / no remote" status, and the route count (12 routes, not 13; 14 static pages include Next.js's `_not-found` and `_global-error`). |

**Minor notes, carried into Phase 2** (no action needed for Phase 1):
- `app/not-found.tsx` imports the `(auth)` group's stylesheet; give it its own module.
- Placeholder pages inherit the landing page's Open Graph title (they are `noindex`, so the effect is small); set per-page Open Graph metadata.

**Merge:** `phase-1/nextjs` was merged into `main` with a normal merge commit (no force-push) and pushed to GitHub.

**Phase 1 is formally closed.** Phase 2 requires your separate approval; see section 11.
