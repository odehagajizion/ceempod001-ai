# F-06: dead links, proposed destinations (proposal only, no links were changed)

**Update:** the four approved repoints (`#capability`, `#venture`, `#guild`, `#about`) were applied after this proposal. The other eight rows are unchanged.

12 internal anchors point at sections that do not exist. Nothing below has been changed in Phase 0; approve, amend or reject each row.
`tests/checks.mjs` fails if a *new* dead link appears (allow-list: `tests/known-placeholder-links.json`).

| Anchor | Where it appears | Proposed destination | Implies a new page/feature? | Proposed timing |
|---|---|---|---|---|
| `#capability` | "Explore Capability Development" link (section 5), footer "Capability Development" | `#ecosystem` (existing section "Two systems, one ecosystem") | No | Safe to repoint now, then a real page later |
| `#venture` | "Explore Venture Building" link, footer "Venture Building" | `#ecosystem` | No | Safe to repoint now |
| `#guild` | "Learn About Guild" link (audience cards), footer "Guild" | `#paths` (audience cards that introduce the Guild) | No (a Guild page later) | Safe to repoint now |
| `#about` | Primary nav "About", footer "About Ceempod" | `#why` ("Why Ceempod") as an interim; dedicated `/about` page later | Yes (page) | Interim now; `/about` in Phase 1 or 2 |
| `#signin` | Nav "Sign In", footer "Sign In" | `/sign-in` (unified auth) | **Yes, requires auth** | Leave as placeholder until Phase 3 |
| `#idea` | Footer "Bring an Idea" | `/ideas/new` (signed-in) | **Yes, a product feature** | Phase 4 |
| `#opportunities` | Footer "Explore Opportunities" | `/opportunities` | **Yes, a product feature** | Phase 5 |
| `#guidelines` | Footer "Community Guidelines" | `/community-guidelines` | Yes (policy page) | Phase 5 (before community opens) |
| `#help` | Footer "Help & Support" | `/help` or a support email/form | Yes (page/process) | Phase 5 to 7 |
| `#privacy` | Footer "Privacy Policy" | `/privacy` | Yes (legal page) | Before any data is collected (Phase 3 at the latest); needs legal review |
| `#terms` | Footer "Terms of Service" | `/terms` | Yes (legal page) | Same as above |
| `#cookies` | Footer "Cookie Policy" | `/cookies` | Yes (legal page) | Same as above |

Not dead, for reference: "Get Started" links to `#start` (the final call-to-action panel). Its real destination will be `/sign-up` (Phase 3).

Recommended handling in the meantime: repoint the three no-risk anchors (`#capability`, `#venture`, `#guild`) and the interim `#about` once you approve; leave the rest as visible placeholders so they are not mistaken for finished pages.
