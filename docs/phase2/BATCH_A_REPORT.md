# Phase 2, Batch A report: A1 design system, A2 app shell, A3 interaction patterns

**Date:** 8 November 2026
**Branch:** `phase-2/a-foundation`, created from `main` at `cf22d03`. **Not committed yet.** Revised after the final review (§7).
**Plan:** `docs/phase2/PHASE_2B_ENGINEERING_READINESS.md`. This batch implements its §9.3 batches A1–A3, which were approved.
**Boundaries kept:**
- No backend, Supabase, database, authentication or deployment.
- **No new packages:** dependencies are unchanged. `package.json` changed only in scripts and `engines` (Node ≥ 22.18); `package-lock.json` changed only in its matching root `engines` field.
- No unresolved-policy behaviour.
- `legacy/` unchanged.

## 1. What was built

### A1: design system primitives
- **Tokens in one place.**
  - `styles/tokens.css` is the single source.
  - The landing page's `.lp` colour tokens now read the same values (`--indigo: var(--cp-indigo)`, …).
  - Added semantic aliases: status colour pairs (each at least 4.5:1), spacing, radius, the 44 px target size, elevation and motion. Motion is 0 under reduced-motion.
  - Two global utilities: `.cp-skip-link` (off-screen until focused, then visible) and `.cp-target-link` (a standalone link with a 44 px target).
- **Self-hosted fonts.** The site no longer contacts Google (Phase 1 limitation B1).
  - `styles/fonts.css` reproduces the exact Google Fonts stylesheet the site loaded: Inter v20 and Plus Jakarta Sans, same subsets, weights, unicode ranges and `font-display: swap`. Only the URLs point to `/fonts/`.
  - 11 WOFF2 files (≈ 278 KB in total; browsers only download the subsets they need), plus the SIL OFL 1.1 licence texts, are in `public/fonts/`.
  - The Latin files are preloaded, and font files get `Cache-Control: immutable`.
  - **Deviation from the plan:** the plan suggested `next/font`. `next/font` renames font families, which would have meant editing 39 rules in `landing.css` and the logo SVG. Plain `@font-face` keeps the family names unchanged, needs no new dependency, and let the change be proven pixel-identical (§3).
- **Primitives** (`components/ui/`):
  - `Button` / `ButtonLink`;
  - `TextField`, `TextareaField`, `SelectField`, `Checkbox`, `RadioGroup` (visible labels, required/optional stated, hint and error linked with `aria-describedby` and `aria-invalid`);
  - `Dialog` (native `<dialog>`: page inert, Escape closes, focus returns), plus a sheet variant (right panel on wide screens, content-height bottom sheet on phones);
  - `ConfirmDialog` (Cancel focused first; confirm button names the action);
  - `Tabs` (WAI-ARIA, arrow, Home and End keys);
  - `LiveRegionProvider` / `useAnnounce`;
  - `StatusChip` (text + icon, never colour alone), `Card`, `Skeleton`, `EmptyState`, `ErrorState`, `Avatar`;
  - `AppIcon`.
- **`/design`:** an internal reference page (noindex, not linked) demonstrating every primitive and pattern with labelled sample data. Nothing on it saves or sends anything.

### A2: app shell and routes
- **One shell, three layouts** (`components/app-shell/`):
  - sidebar at 1024 px and wider;
  - icon rail with visible short labels at 600–1023 px;
  - bottom tab bar under 600 px.
  - The same markup at every size; CSS changes the layout.
- **Navigation:** exactly **Home, Learn, Discover, My Pods, Inbox**, with `aria-current="page"` on the current destination.
- **Account menu:** a disclosure, not an ARIA menu, holding Profile, Privacy settings, Access log and Notices. Its placement is **provisional** (readiness plan GAP-09).
- **Guild entry:** shown only to viewers with a Guild role. `lib/viewer.ts` honestly returns "not signed in, no roles" until batch C1, so it is hidden. Nothing reads cookies or query strings to fake a role.
- **Routes** (`lib/routes.ts` is the registry):
  - new placeholders: `/home`, `/learn`, `/pods`, `/settings/privacy`, `/settings/access-log`, `/notices`;
  - `/onboarding` moved outside the shell;
  - `/community` kept but deferred and out of the navigation;
  - permanent **308** redirects: `/dashboard`→`/home`, `/capability`→`/learn`, `/ventures`→`/pods`.
- **`FocusedLayout`:** shared by sign-in/up, onboarding and the 404 page. This fixes the Phase 1 review note about the 404 page borrowing the auth stylesheet.

### A3: interaction patterns (`components/patterns/`)
- **`ConsequentialAction`:** explanation before, explicit confirmation, and a visible status after (also announced to screen readers).
  - **It does not create a history entry itself.** Recording the entry is the job of the `perform` operation it runs: later a Server Action that writes the history and audit record in the same transaction. On `/design`, `perform` is a local simulation and records nothing.
  - Logic: `consequential-action-state.ts`, a pure state machine in which confirmation cannot be skipped and double submission is impossible.
- **`HistoryTimeline`:** append-only, newest first.
  - Superseded entries stay unchanged and are marked "Superseded", with links both ways (44 px targets).
  - The `/design` sample follows the approved reversal journey (handoff journey 6): decision, reversal requested with a reason, reversal approved by a second Guild approver, original marked Superseded. The model does not decide which other entries may supersede; that is a product decision.
  - Times are shown in a required, explicit time zone.
  - Logic: `history-model.ts`, which rejects duplicate ids, unknown targets, self-supersession, double supersession, superseding a later entry, and invalid timestamps.
- **`StatePanel`:** consistent loading, empty, error and ready states.
- **`PolicyPlaceholder` / `ReviewerOpsPlaceholder`:** clearly marked "Policy not decided", "Awaiting legal and safety review" or "Operating decision pending" notices. **They contain no controls.**

## 2. Acceptance criteria (readiness plan §9.3)

| Batch | Criterion | Result |
|---|---|---|
| A1 | Landing screenshots unchanged except the approved font re-baseline | **Met.** The re-baseline is fully explained: with real fonts on both sides the landing page is **0 pixels** different from the Phase 0 page at 1440, 768 and 390 (`tests/legacy-parity.mjs`). The old baselines used fallback fonts; the new page heights equal the real-font heights exactly (evidence: `a1-rebaseline-before.txt`). |
| A1 | Each component: axe 0 serious, keyboard path, focus return | **Met.** axe: 0 violations of any severity on `/design`, `/home`, `/settings/access-log` and `/onboarding` at 1440 and 390, and `/home` at 768. Keyboard tests for dialog, sheet, confirmation, tabs and consequential action. |
| A1 | Shown on a noindex `/design` route | **Met** |
| A1 | 44 px targets | **Met after correction.** The first version of this report overstated this. Standalone links ("Back to the Ceempod home page", the history links) were 17–20 px tall, and the test wrongly treated every link inside a `<p>` as inline. Now fixed (§7), and the test only exempts links inside a sentence. Every button, field, tab and standalone link is at least 44 px on `/home`, `/design`, a placeholder page, `/sign-in` and the 404 page, at desktop and phone sizes; checkbox and radio rows are at least 44 px tall. Inline links within sentences keep the WCAG 2.5.8 inline exception. |
| A1 | No Google Fonts requests | **Met.** Zero requests to any external origin on `/`, `/home` and `/design`. |
| A2 | Nav shows exactly Home, Learn, Discover, My Pods, Inbox; Community not in nav | **Met** |
| A2 | Old paths redirect (308) | **Met** (all three) |
| A2 | Shell passes axe at 1440 / 768 / 390; `aria-current` correct | **Met.** One real defect was found and fixed during testing: on phones the account button had lost its accessible name. Skip links on `/home`, `/sign-in` and `/design` are the first tab stop and visible when focused (the `/design` one was not, before §7). |
| A2 | No horizontal overflow | **Met** at 320, 360, 390, 599, 600, 768, 1023, 1024 and 1440 on `/home`, `/design` and `/settings/privacy`. |
| A3 | Demos on `/design` | **Met** |
| A3 | Confirmation cannot be skipped by keyboard | **Met.** Unit-tested in the state machine, and Cancel is focused first. |
| A3 | Status announced via live region | **Met.** The browser test waits for "Notice sent" in the polite live region. |
| A3 | Unit tests for the state logic | **Met.** 12 tests on Node's built-in runner; no new dependency. |

## 3. Verification (full output: `docs/phase2/a-verification.txt`)

Final run after the corrections in §7: 8 November 2026, Windows 11, Node 24.21.0, Chromium (Playwright 1.63.0), clean build.

| Check | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 problems |
| `npm run build` | 18/18 static pages |
| `npm run test:unit` | 12 passed, 0 failed |
| `npm run test:checks` (landing + routes) | 47 passed, 0 failed, 0 warnings |
| `npm run test:app` (A1–A3) | 75 passed, 0 failed (63 before the corrections; new checks: skip links, preview notice at 3 sizes, 44 px targets on 5 pages × 2 sizes) |
| `npm run test:visual` | 8/8 byte-identical (5 landing + 3 app shell) |
| `npm run test:parity` | 0 differing pixels vs the Phase 0 page at all 3 sizes; Next.js makes 0 Google requests (legacy makes 3) |
| `npm audit --omit=dev` | 0 vulnerabilities (dev-only advisory unchanged: 8 moderate, one minimatch advisory) |
| Lockfile vs `package.json` engines | Both `>=22.18` |
| `legacy/` | unchanged |

**Visual checks by eye:** `/home` at 1440, 768 and 390; `/design`; the confirmation dialog; the filter sheet on desktop and phone. Two layout faults were found and fixed this way:
- the bottom sheet filled 85% of the phone screen around a short form;
- the Learn icon read as a plain square.

## 4. Files

- **New:**
  - `components/ui/*` (9 components + CSS Modules, `index.ts`);
  - `components/patterns/*` (4 components, 2 pure logic modules, CSS);
  - `components/app-shell/{PrimaryNav,AccountMenu}.tsx`;
  - `components/layouts/FocusedLayout.*`;
  - `features/design-system/*`;
  - `app/(internal)/design/page.tsx` + layout;
  - `app/(onboarding)/layout.tsx`;
  - 6 placeholder pages;
  - `lib/viewer.ts`;
  - `styles/fonts.css`;
  - `public/fonts/*` (11 WOFF2 files + 2 licences);
  - `tests/app.mjs`, `tests/legacy-parity.mjs`, `tests/unit/*.test.ts`;
  - 3 app-shell baselines;
  - `docs/phase2/*`.
- **Changed:**
  - `app/layout.tsx` (fonts);
  - `app/(app)/layout.tsx`, `app/(auth)/layout.tsx`, `app/not-found.tsx`;
  - `components/app-shell/AppShell.*`, `components/placeholder/PlaceholderPage.tsx`;
  - `lib/routes.ts`;
  - `next.config.ts` (redirects, font caching);
  - `styles/tokens.css`, `styles/landing.css` (token references only, plus the header comment);
  - `tests/checks.mjs`, `tests/visual.mjs`;
  - `package.json` (scripts; `engines` Node ≥ 22.18 for the TypeScript unit tests);
  - `README.md`;
  - the 5 landing baselines (approved re-baseline);
  - `package-lock.json` (root `engines` only, to match `package.json`);
  - `components/patterns/history-model.ts`, `HistoryTimeline.tsx`, `patterns.module.css`, `app/(internal)/layout.tsx`, `tests/unit/history-model.test.ts` (corrections in §7).
- **Removed:**
  - `app/(app)/{dashboard,capability,ventures}/page.tsx` (redirected instead);
  - `app/(auth)/auth.module.css` (replaced by `FocusedLayout`).
- **Moved:** `app/(app)/onboarding` → `app/(onboarding)/onboarding`.

## 5. Limitations and open items
- **GAP-09 (navigation entry points)** is still open. The account-menu placement for Profile, Privacy, Access log and Notices is provisional and easy to change.
- **Only Chromium was tested.** Native `<dialog>` needs Safari 15.4+ or Firefox 98+. Cross-browser testing still needs approval to download the WebKit and Firefox test browsers (readiness plan B3).
- **The Linux baselines** (`tests/screenshots/linux/`, from Phase 0) predate self-hosted fonts and are stale. A Linux CI job must generate its own, as the readiness plan's CI section describes.
- **`test:parity` needs internet access**, because the Phase 0 page still loads Google Fonts by design.
- **Placeholder pages** still inherit the landing page's Open Graph title (Phase 1 review note). They are noindex; to be addressed when the pages get real content.
- **`/design` is publicly reachable** (noindex, unlinked) and contains only sample content.
- **Nothing is protected**, because there is no authentication; `/guild` is reachable by URL and shows only its placeholder. That changes in batches C1/B2.

## 6. Policy check
No unresolved policy is implemented as behaviour. Undecided items appear only as `PolicyPlaceholder` notices with no controls. All user-visible copy was re-checked against handoff rev 3:
- **Onboarding:** described only as "a five-step onboarding", with the profile private by default (both approved).
- **Discover:** described only as finding "beginner tasks and ventures" (approved). Nothing implies a way to join (GAP-12).
- **Sample checkboxes on `/design`:** neutral; they do not represent a visibility audience (GAP-21) or any setting.
- **History sample:** an approved reversal; no appeal is shown superseding a review.

## 7. Corrections after the final review
| # | Issue found in review | Correction |
|---|---|---|
| 1 | `/design` skip link stayed invisible when focused (1×1 px) | Uses `.cp-skip-link`: visible at the top when focused (measured 184×42 px) |
| 2 | Standalone links under 44 px: placeholder and 404 "Back to the Ceempod home page" (20 px), history links (17 px) | `.cp-target-link` gives them a 44 px target |
| 3 | `tests/app.mjs` exempted every link inside a `<p>` | Exempts only links inside a sentence (their block has other text); target check extended to a placeholder page, `/sign-in` and the 404 page |
| 4 | History sample showed an upheld appeal superseding the original review | Replaced with the approved reversal journey; section text and model comments match the handoff; unit-test fixtures neutralised |
| 5 | Onboarding placeholder listed invented steps | "A five-step onboarding after you sign up. Your profile stays private by default." |
| 6 | Lockfile engines `>=20.9` vs `package.json` `>=22.18` | Lockfile root `engines` updated (a one-line diff); `npm install --dry-run` proposes no further changes |
| 7 | This report overstated the consequential-action history entry and the 44 px coverage | Corrected (§1, §2) |
| 8 | Readiness plan copy said it was saved outside the repository | One sentence updated to record that it was copied into `docs/phase2/`; otherwise identical to the approved file |
| minor | Sample checkbox "Let Pod members see my skills" (GAP-21) | Replaced with neutral sample options |
| minor | "Ventures you could join" (GAP-12) | "Find beginner tasks and ventures." |
| minor | "Nothing is functional yet" notice hidden on tablet and phone | A compact notice at the top of the content on tablet and phone; exactly one is visible at each size (tested) |

**Screenshot changes from the corrections:** the 3 app-shell baselines were regenerated (desktop: the back link moved into its 44 px target, 0.19% of pixels; tablet and phone: the compact notice added). The 5 landing baselines stayed byte-identical. Before/after evidence: `a-corrections-visual-before.txt`.

## 8. Next steps (need your approval)
1. Review and commit this batch; open a pull request for `phase-2/a-foundation`.
2. Gates for batch B (readiness plan §9.2):
   - **G-1:** local-only database first, or the new Supabase project;
   - **G-2:** the dependency list.
3. Answer or defer the open gaps, especially GAP-01, 03, 05, 09, 12 and 23.
