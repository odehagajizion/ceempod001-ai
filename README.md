# Ceempod

Foundation of the Ceempod platform: the public marketing site and, in later phases, the signed-in application.
Next.js (App Router), React and TypeScript.

## Project status

**Phase 2 batches A1–A3 (design system, app shell, interaction patterns) are merged into `main` (pull request #1). Batch B1 (local database tooling) is in progress on `phase-2/b1-database-tooling`. No product backend exists yet.**

| Item | Status |
|---|---|
| Phase 0: baseline, fixes, link repoints, tests | Done (`LANDING_PAGE_TECHNICAL_AUDIT.md`, `docs/phase0/`) |
| Phase 1: Next.js + React + TypeScript, landing page ported | Done and closed (`PHASE_1_IMPLEMENTATION_REPORT.md`) |
| Phase 2B: engineering readiness plan | Approved (`docs/phase2/PHASE_2B_ENGINEERING_READINESS.md`) |
| A1: tokens in one place, self-hosted fonts, UI primitives, `/design` | Done (`docs/phase2/BATCH_A_REPORT.md`) |
| A2: five-destination app shell, route renames, redirects | Done. Routes are **placeholders only**: no auth, no data, no forms |
| A3: consequential action, history, state panel, policy placeholders | Done |
| Supabase, database, auth, deployment, Pod Engine, AI | **Not started** (gated; see the readiness plan §9.2) |

## Requirements
- Node.js 22.18 or newer (tested on Node 24). The unit tests use Node's built-in TypeScript support.
- No internet access is needed to run the site: fonts are self-hosted.

## Run it
```bash
npm install
npm run dev          # http://localhost:3000 (development)
npm run build        # production build
npm run start        # serve the production build on http://localhost:3000
```
Both `dev` and `start` listen on `127.0.0.1` only (Phase 0, F-02), so the server is not reachable from your network.

Useful pages: `/` (landing), `/home` (app shell), `/design` (internal design-system reference, not linked, noindex).

The original static page is kept as the visual reference:
```bash
npm run legacy       # Phase 0 static page on http://localhost:3000
```

## Quality checks
```bash
npm run typecheck
npm run lint
npx playwright install chromium   # one-time browser download for the tests
npm run build                     # the browser tests run against the production build
npm test                          # unit + checks + app + visual
npm run test:parity               # landing vs Phase 0 page with real fonts (needs internet for the legacy page)
```
- `test:unit`: state machine and append-only history logic (`tests/unit`, Node's test runner).
- `test:checks`: landing page: overflow at 12 widths, structure, keyboard and skip link, dead links, mobile menu, contrast, axe, placeholder routes. `TARGET=legacy` runs it against the Phase 0 page.
- `test:app`: app shell and design system: five-destination nav, redirects, sidebar / icon rail / tab bar, account menu, 44 px targets, keyboard behaviour of dialogs, tabs and confirmation, axe, no external requests.
- `test:visual`: screenshots of the landing page and the app shell, compared pixel by pixel. **Baselines are per operating system** (`tests/screenshots/win32/`; `linux/` is from Phase 0 and predates self-hosted fonts). Regenerate only for an intended design change: `npm run test:visual:update`.
- `test:parity`: renders the Phase 0 page (Google Fonts) and the Next.js page (self-hosted fonts) and requires 0 differing pixels.
- Known exceptions: `tests/known-placeholder-links.json` (8 placeholder links, F-06), `tests/known-axe-issues.json` (empty).

## Database (Phase 2 B1)
The database is developed and tested **only** on a disposable local Supabase stack. In this project that stack runs **inside GitHub Actions** (the `database` and `controls` CI jobs); Docker is not installed on development machines. No script talks to a hosted Supabase project, and none should be pointed at one.

- **Schemas:** `public` (reached through the API, always with row-level security and explicit grants), `private` and `audit` (closed to `anon` and `authenticated`).
- **Deny by default (decision D-3):** objects that the migration role (`postgres`) creates get no automatic privileges for PUBLIC, `anon` or `authenticated`. Every migration grants what it needs. See `supabase/migrations/`.
- **CLI wrapper:** every package script that uses the Supabase CLI goes through `scripts/db/run-supabase.mjs`. It runs the link-state check (L1–L4: link files, hosted-credential variables, `config.toml` identity, stored CLI login), an allowlist of local subcommands, and the GitHub-hosted runner verification. Engine commands (`start`, `stop`, `status`, `db lint`, `db reset`, `test db`, `gen types`) run only on that runner. These are **script-level safeguards**: they do not stop anyone from running the CLI by hand.

| Script | What it does |
|---|---|
| `db:migration:new <name>` | Creates an empty migration file (works anywhere). |
| `db:link-state` | L1–L4 check on its own. |
| `db:start`, `db:stop`, `db:status` | Local stack (runner only). `status` shows a safe summary, never keys. |
| `db:export-env` | CI only: puts the local URLs and keys into the job environment, keys masked. |
| `db:reset` | Rebuilds the local database from migrations, then creates the fixture accounts. Needs `CEEMPOD_CONFIRM_LOCAL_RESET=reset-local-database` every time. |
| `db:seed` | Creates the ten synthetic `@example.test` fixture accounts through the local Auth admin API. Test fixtures only: not Ceempod identities, no roles. |
| `db:lint` | Database lint, shown through an allowlist. |
| `db:test` | Link-state, pgTAP run 1 (`supabase/tests/database`, T1–T9), run 2 (`supabase/tests/post-run`, the probes are gone), the TEST policy fixture (onboarding cannot finish without published policies), then Vitest `tests/db/api` (V1, V2, V7 informational). |
| `db:types`, `db:types:check` | Writes `lib/supabase/database.types.ts` from the local database / fails on drift (D-6). |
| `db:guard` | Scans the repository for hosted-project references (runs in CI). |
| `test:guards` | Tooling tests that need no database (V3–V6, V8, wrapper). |

The service-role key may appear only in `scripts/db/seed-test-users.mjs`, `scripts/db/export-local-env.mjs` and the test setup `tests/db/api/setup.mjs` (lint rule and V3). It is never in `app/`, `lib/` or `components/`, and never in a `NEXT_PUBLIC_` variable.

## Project structure
```
app/                       Routes (App Router)
  layout.tsx               Root layout: <html>, self-hosted fonts, tokens, metadata
  (marketing)/             / (landing page)
  (auth)/                  /sign-up, /sign-in (placeholders)
  (onboarding)/            /onboarding (placeholder, outside the shell)
  (app)/                   /home /learn /discover /pods /inbox, /profile /settings/* /notices, /guild, /community
  (internal)/design/       Design-system reference (noindex)
  not-found.tsx            404 page
components/
  ui/                      Primitives: Button, fields, Dialog/Sheet, ConfirmDialog, Tabs, LiveRegion, StatusChip, Card, ...
  patterns/                ConsequentialAction, HistoryTimeline, StatePanel, PolicyPlaceholder (+ pure logic modules)
  app-shell/               AppShell, PrimaryNav, AccountMenu
  layouts/                 FocusedLayout (auth, onboarding, 404)
  brand/, icons/, placeholder/
features/                  marketing/landing (the landing page), design-system (/design demos)
lib/                       routes.ts (route registry), viewer.ts (signed-out until batch C1), site.ts
styles/                    tokens.css (single source of tokens), fonts.css (self-hosted), landing.css
public/                    assets/ (logos), fonts/ (Inter, Plus Jakarta Sans + OFL licences)
legacy/static-landing/     Phase 0 static page, kept as the visual reference
tests/                     unit/, checks.mjs, app.mjs, visual.mjs, legacy-parity.mjs
docs/                      phase0/, phase1/, phase2/ (readiness plan, batch reports, evidence)
```

## Git
- `baseline-original` tag: the page exactly as first exported (before Phase 0).
- `main`: the platform (Phase 1 and Phase 2 A1–A3 merged). Remote: `origin` = github.com/odehagajizion/ceempod001-ai (private).
- Line endings are normalised by `.gitattributes`.

## Notes
- `AGENTS.md` is written by `next dev` (Next.js 16.4). Next re-creates it if it is deleted.
- No environment variables, API keys or external services are used. Fonts are self-hosted (SIL OFL 1.1, licences in `public/fonts/`).
