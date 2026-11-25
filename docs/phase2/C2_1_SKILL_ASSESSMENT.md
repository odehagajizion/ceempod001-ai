# C2.1: skill self-assessment (as built)

> **Updated by C2.2** (`C2_2_UNIFIED_SKILLS.md`): there is now one catalogue of 10 skills, used by goals, evidence, reviewed levels and Pods as well. The separate catalogue described below is now an alias of the shared list.

Branch `phase-2/c2-1-skills`, based on L2 (`c07f54d`). Plan: `C2_1_SKILLS_PLAN.md`.

## What a member can do

- For each of 10 skills, tick **I want to learn this**, **I can contribute this**, or both. Each box works on its own.
- Optionally give a **self-assessed** level: Exploring, Practising or Demonstrated. "Not saying" is the default.
- With a self-assessed Demonstrated, optionally add up to 3 https evidence links. Links are never required, and they never block sign-up or onboarding.
- Set skills during onboarding (step 3, "Skills and interests"; the step can still be skipped). Change them at any time on `/profile` under **Your skills**.
- See every change on `/profile` (the last 50, newest first): what was added, changed or removed, and where (during setup, on the profile, or carried over from earlier setup answers).

## Rules

| Rule | Where it is enforced |
|---|---|
| The 8 existing skill keys are unchanged. `product` (Product management) and `business` (Business and entrepreneurship) are added. | `private.skill_catalogue()` and `SKILL_CATALOGUE` in `lib/skills.ts` |
| The shared list `private.onboarding_list('skills')` stays at 8, so D1 goals and evidence, D3 reviewed levels and Pod focus skills are unchanged. | migration (not redefined); pgTAP 180 and unit `skills.test.ts` |
| A self-assessed level is never a reviewed level. Nothing writes `private.skill_level_events`, and every display says "self-assessed". | `save_my_skills`; pgTAP 180 (D3 untouched); `describeSkills` |
| Learn or contribute (or both); each skill at most once; only the three levels; links (at most 3, https, distinct) only with Demonstrated; no unknown fields. | table checks, `save_my_skills` (validates the whole list first), `validateMemberSkills` (same rules in the browser and server action) |
| Full history: every add, change and removal (before and after), never edited or deleted. History leaves only with the account (R-26). | `private.member_skill_events` with immutable triggers |
| Audit: `skills.updated` names the skills only. The access log shows "Changed your skills". | `save_my_skills`, `lib/access-log.ts` |
| Private by default: other members see self-assessed skills only when the member shares the **Skills** profile row. | `get_member_profile` (the `self_assessed` list inside the Skills row); RLS on `member_skills` (own rows only) |
| No automated matching, ranking or recommendations. Nothing else reads `member_skills`. | by construction |
| After onboarding, changes need the usual member checks, including the L2 declarations once policies are published. | `private.require_onboarded()` |

## Existing answers

A one-off carry-over (`private.carry_over_legacy_skills()`, run once by the migration) turns earlier answers into the new list:

- "Skills you have" becomes *can contribute*.
- "What you want to learn" becomes *wants to learn*:
  - User research → Research;
  - Product design → Design;
  - Data analysis → Data;
  - Building apps → Front-end and Back-end;
  - Leading a team → Project help.

No level is invented. Members who already have a list are left alone. The old `onboarding_answers.skills` and `learning` columns stay unchanged. Onboarding and the profile form still post them as they were, but they are no longer shown for editing.

## Not in C2.1

- Pod coverage and E3 have not started.
- `product` and `business` are not offered for learning goals, evidence, reviewed levels or Pod focus skills. Adding them there is a separate decision.
- The landing-page Pod Engine copy and its visual baseline are untouched.

## Tests

| Suite | Coverage |
|---|---|
| Database | `supabase/tests/database/180_member_skills.test.sql` (37): shape and grants, every validation rule, history and immutability, audit, D3 untouched, privacy (RLS and the shared row), onboarding source, carry-over mapping, and the L2 gate after onboarding. Allow-lists updated: 020, 025, 040 and API `surface.test.mjs`. |
| Unit | `tests/unit/skills.test.ts`: catalogue, levels, validation, payload, untrusted JSON, form reading, wording and history. |
| Browser (real local stack) | `tests/onboarding-real-supabase.mjs`, OB-3 and OB-6: a bad link is refused with a focused summary, then saved. The profile shows self-assessed wording; editing works and the history grows. axe finds no serious issues on the skills step or the editor. |
