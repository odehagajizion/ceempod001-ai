# Ceempod Landing Page

Static HTML/CSS landing page for Ceempod. This is the starting point for the Ceempod platform.

## Project status

**Phase 0 (foundation and safety) is complete. Phase 1 has not started.**

| Item | Status |
|---|---|
| Git repository, baseline preserved (tag `baseline-original`) | Done |
| F-01 button text colour, F-02 loopback-only dev server, F-03 duplicate id, F-04 `<main>` + skip link, F-05 working mobile menu | Fixed |
| F-16 missing `body{margin:0}` (found during Phase 0) | Fixed |
| F-06 dead links | 4 repointed (`#capability`, `#venture` to `#ecosystem`; `#guild` to `#paths`; `#about` to `#why`). 8 remain placeholders: see `docs/phase0/F-06-dead-links-proposal.md` |
| Visual regression screenshots (desktop, tablet, mobile, menu open) | In place |
| Next.js application, Supabase, deployment | **Not started** (later phases) |

The full technical audit is in `LANDING_PAGE_TECHNICAL_AUDIT.md`.

## Requirements
- Node.js 18 or newer
- A browser with internet access (fonts come from Google Fonts)

## Run the site
```bash
npm run dev
```
Open http://localhost:3000. The server only listens on `127.0.0.1` (your own computer). To reach it from a phone on your Wi-Fi, set `HOST=0.0.0.0` deliberately (PowerShell: `$env:HOST="0.0.0.0"; npm run dev`). Change the port with `PORT`.

The site itself needs **no dependencies**; you can also open `index.html` directly.

## Run the tests (optional, needs one dev dependency)
The test scripts use Playwright (the only dependency, a devDependency).
```bash
npm install
npx playwright install chromium     # one-time browser download
npm run test:checks                 # layout/overflow, accessibility, links, menu, contrast
npm run test:visual                 # compare screenshots with the stored baselines
npm test                            # both
```
**Visual baselines are per operating system** because font rendering differs. The committed baselines were generated on Linux (`tests/screenshots/linux/`). On Windows, run this once to create your own baseline, then use `npm run test:visual` as normal:
```bash
npm run test:visual:update
```
Run `test:visual:update` again only when you intentionally change the design. Fonts are blocked during tests so results do not depend on the network. If the test finds a difference, the new render is saved in `tests/screenshots/_actual/` (not committed).

## Project structure
```
ceempod-landing/
├── index.html                      Whole page (skip link, header, <main>, footer)
├── css/styles.css                  Tokens, components, responsive rules
├── js/nav.js                       Tablet/mobile menu toggle (only JavaScript in the page)
├── assets/                         Logo SVGs and favicon
├── server.mjs                      Zero-dependency local server
├── tests/
│   ├── checks.mjs                  Functional/accessibility/link/overflow checks
│   ├── visual.mjs                  Screenshot regression
│   ├── lib.mjs                     Shared helpers
│   ├── known-placeholder-links.json  Known dead links (F-06)
│   └── screenshots/<platform>/     Baseline screenshots
├── docs/phase0/                    Phase 0 evidence and the F-06 proposal
├── LANDING_PAGE_TECHNICAL_AUDIT.md
└── package.json
```

## Git
- `baseline-original` tag: the page exactly as first exported (before Phase 0). Compare with `git diff baseline-original`.
- Line endings are normalised by `.gitattributes`.

## Fonts and external services
Plus Jakarta Sans and Inter load from Google Fonts. No other services, APIs, keys or environment variables (other than the optional `PORT`/`HOST`).

## Known limitations
See the audit and `docs/phase0/`. Notably: 12 placeholder links (F-06), the Get Started buttons are not wired to anything yet, and the product mockups use sample content labelled "Illustrative concept".
