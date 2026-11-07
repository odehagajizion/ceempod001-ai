# Ceempod

Foundation of the Ceempod platform: the public marketing site and, in later phases, the signed-in application.
Next.js (App Router), React and TypeScript.

## Project status

**Phase 1 (Next.js foundation) is complete, reviewed, merged into `main` and closed. Phase 2 has not started and needs approval.**

| Item | Status |
|---|---|
| Phase 0: baseline, F-01/F-02/F-03/F-04/F-05/F-16 fixes, 4 approved link repoints, tests | Done (see `LANDING_PAGE_TECHNICAL_AUDIT.md`, `docs/phase0/`) |
| Next.js + React + TypeScript app | Done |
| Landing page ported to React components | Done. Pixel-identical to the Phase 0 page (see `PHASE_1_IMPLEMENTATION_REPORT.md`) |
| Route structure for the app (sign-up/in, onboarding, dashboard, profile, discover, capability, ventures and pods, community, inbox, guild) | **Placeholders only.** No auth, no data, no forms |
| Supabase, database, auth, deployment, Pod Engine, AI | **Not started** (later phases, need approval) |

Full details: `PHASE_1_IMPLEMENTATION_REPORT.md`.

## Requirements
- Node.js 20.9 or newer (tested on Node 24)
- Internet access for Google Fonts (the page still renders with fallback fonts without it)

## Run it
```bash
npm install
npm run dev          # http://localhost:3000 (development)
npm run build        # production build
npm run start        # serve the production build on http://localhost:3000
```
Both `dev` and `start` listen on `127.0.0.1` only (Phase 0, F-02), so the server is not reachable from your network.

The original static page is kept as the visual reference:
```bash
npm run legacy       # Phase 0 static page on http://localhost:3000
```

## Quality checks
```bash
npm run typecheck
npm run lint
npx playwright install chromium   # one-time browser download for the tests
npm run build                     # the tests run against the production build
npm test                          # checks + visual regression against the Next.js app
```
- `TARGET=legacy` runs the same tests against the Phase 0 page (PowerShell: `$env:TARGET="legacy"; npm test`).
- `tests/checks.mjs`: overflow at 12 widths, structure, keyboard/skip link, dead links, mobile menu, contrast, axe-core accessibility, placeholder routes.
- `tests/visual.mjs`: full-page screenshots at 1440/768/390 plus open-menu states, compared pixel by pixel with the baselines.
- **Visual baselines are per operating system.** `tests/screenshots/win32/` was generated from the Phase 0 page on Windows; `tests/screenshots/linux/` is from Phase 0. Regenerate only when the design changes on purpose: `TARGET=legacy npm run test:visual:update`, or from the app once it diverges intentionally.
- Known exceptions: `tests/known-placeholder-links.json` (8 placeholder links, F-06) and `tests/known-axe-issues.json` (empty since the Phase 1 cleanup; the unchanged legacy page still fails it by design).

## Project structure
```
app/                     Routes (App Router)
  layout.tsx             Root layout: <html>, fonts, metadata, design tokens
  (marketing)/           Public site: / (landing page)
  (auth)/                /sign-up, /sign-in (placeholders)
  (app)/                 Member and guild areas (placeholders), wrapped in AppShell
  not-found.tsx          404 page
components/              Shared UI: brand/Logo, icons/Icon + IconSprite, app-shell, placeholder
features/marketing/landing/  The landing page: sections/, header, footer, FAQ, content/
lib/                     routes.ts (route registry), site.ts (site metadata)
styles/                  landing.css (Phase 0 CSS + approved heading fix), tokens.css (:root tokens for new UI)
public/assets/           Logos and favicon
legacy/static-landing/   Phase 0 static page, kept as the visual reference
tests/                   Playwright checks and visual regression
docs/                    phase0/ and phase1/ evidence
```

## Git
- `baseline-original` tag: the page exactly as first exported (before Phase 0).
- `main`: the platform (Phase 1 merged). `phase-1/nextjs`: the Phase 1 branch. Remote: `origin` = github.com/odehagajizion/ceempod001-ai (private).
- Line endings are normalised by `.gitattributes`.

## Notes
- `AGENTS.md` is written by `next dev` (Next.js 16.4). Next re-creates it if it is deleted.
- No environment variables, API keys or external services are used, other than Google Fonts.
