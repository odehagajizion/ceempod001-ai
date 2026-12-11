# C2.2: one skill catalogue (as built)

Branch `phase-2/c2-2-unified-skills`, based on C2.1 (`ac7474d`), which is based on L2 (`c07f54d`).

C2.2 replaces the C2.1 decision to keep Product and Business for self-assessment only. All 10 skills now work everywhere skills are used.

## The catalogue

| # | Key | Label |
|---|---|---|
| 1 | `writing` | Writing |
| 2 | `design` | Design |
| 3 | `front_end` | Front-end |
| 4 | `back_end` | Back-end |
| 5 | `data` | Data |
| 6 | `research` | Research |
| 7 | `marketing` | Marketing |
| 8 | `project_help` | Project help |
| 9 | `product` | Product management (new) |
| 10 | `business` | Business and entrepreneurship (new) |

The 8 original keys are unchanged and keep their order. New skills are only ever added at the end.

## One source, no divergence

- **Database:** `private.onboarding_list('skills')` is the only definition. Every rule reads it:
  - D1: `learning_goals.focus_skill` and `evidence.skill`;
  - D3: `skill_level_events.skill`, and `levels_json`, which lists one row per catalogue skill;
  - E2a: `pods.focus_skills`, through `choices_ok`;
  - C2.1: `member_skills` and `save_my_skills`, through `private.skill_catalogue()`, which is now just an alias of the shared list.
- **App:** `SKILL_OPTIONS` in `lib/onboarding.ts` is the only TypeScript list. The other names point to that same list, not copies of it:
  - Learn and review: `SKILLS` in `lib/learn.ts`;
  - Pods and Discover: `FOCUS_SKILLS` in `lib/pod.ts`;
  - C2.1: `SKILL_CATALOGUE` in `lib/skills.ts`.
- **Checks that keep them equal:**
  - `tests/unit/onboarding.test.ts` compares `SKILL_OPTIONS` with the latest definition of the list in the migrations, values and order;
  - `tests/unit/pod.test.ts` and `skills.test.ts` assert the aliases are the same object;
  - pgTAP 190 asserts `skill_catalogue() = onboarding_list('skills')`.

## What changed

| Area | Change | Rules unchanged |
|---|---|---|
| D1 learning goals | Product and Business can be chosen as a goal's skill. | One active goal; ownership; validation. |
| Evidence | Evidence can be submitted for both skills. | Validation, locking, RLS, reviewer assignment by the Guild lead, conflict checks. |
| D3 reviewed levels | Both skills are listed and start at Exploring. | They rise only through a review that meets the standard, one step at a time. No automatic demotion; appeals unchanged. A self-assessed level never raises a reviewed one. |
| Review screen | For these two skills only, a short note under "Rubric and decision" describes what evidence of the skill can look like (`SKILL_GUIDANCE` in `lib/review.ts`). | The 4 criteria, the ratings and the decision are unchanged. There is no score and no extra criterion. Wording approved by the founder on 25 November 2026. |
| Pods and Discover | Both skills can be Pod focus skills, and the Discover filter offers them. | 1 to 3 focus skills; no matching, ranking or recommendations. |
| C2.1 self-assessment | No behaviour change: it already offered all 10. | Learn and contribute boxes; self-assessed levels; optional links; history; private by default. |

### Why the review guidance exists

The four general criteria cover the same ground for every skill. But "It shows the skill named" is harder to read for product and business work, which is mostly plans and decisions rather than something built. The note helps reviewers read that criterion consistently. It is shown to reviewers only; members see the same criteria in their review.

Showing the note to members on the Learn evidence form is a possible follow-up. It isn't done here, to keep UI changes minimal.

## Data

- **The migration** (`20261208120000_c2_2_unified_skills.sql`) is additive. It redefines the list function with two more keys and makes `skill_catalogue()` an alias. No row is written, renamed or converted. No reviewed level is created. No self-assessed level is copied into a reviewed one.
- **Reversal:** this is manual. Redefine the list without the two keys, but only after confirming that no row uses them. Otherwise the check constraints would no longer hold for those rows.
- **Checked on a populated local database:** see the report for the before-and-after comparison.

## Tests

| Suite | Coverage |
|---|---|
| Database | pgTAP `190_unified_skills.test.sql` covers the catalogue, D1, evidence, D3 (including the self-assessment separation), reviewer permissions and Pods. `110_skill_levels` now expects 10 skills. `180_member_skills` now asserts that the catalogue is the shared list. |
| Unit | `onboarding`, `pod` and `skills` tests (catalogue identity and the reviewer guidance). |
| Browser (stand-in server) | `app.mjs`: the Discover filter offers all 10 skills and keeps a Business filter; the Pod form offers both new skills. |
| Browser (real local stack) | `pods-real-supabase.mjs` PD-7: a Pod with both new skills; Discover finds it under Business and not under Design; axe finds no serious issues. |
