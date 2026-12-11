# C2.1: per-skill self-assessment and one skill catalogue (plan, 25 November 2026)

Prepared to follow L2 immediately, on its own branch (`phase-2/c2-1-skills`). **Not started in code.**

## Founder decisions this plan implements
- **Three levels:** Exploring, **Practising** (British spelling, as in the app) and Demonstrated.
- **Two separate records, never mixed:**
  - **self-assessed** (the member's own);
  - **reviewed** (the existing D3 path, unchanged).
- **One catalogue.** Each skill has: *I want to learn this*, *I can contribute this* (either or both), and an optional self-assessed level.
- **Self-assessed "Demonstrated"** is allowed and always labelled self-assessed. Up to 3 optional evidence links, never required.
- Members update their skills at any time; changes keep a history.
- Private by default; shared only through the existing visibility model.
- No automated matching (R-19 stays); the Pod coverage display comes next.

## Proposed catalogue (smallest sensible list)
The 8 existing skill keys stay exactly as they are: learning goals, evidence, reviewed levels and Pod focus skills already use them. Renaming them would break recorded data. Two disciplines are added, and the separate "learning" list folds into the one catalogue:

| Key | Label | Notes |
|---|---|---|
| `writing` | Writing and content | existing |
| `design` | Design (UX, UI, visual) | existing; absorbs "Product design" from the learning list |
| `front_end` | Front-end development | existing |
| `back_end` | Back-end development | existing; with front-end, absorbs "Building apps" |
| `data` | Data and analysis | existing; absorbs "Data analysis" |
| `research` | Research | existing; absorbs "User research" |
| `marketing` | Marketing and communications | existing |
| `project_help` | Project coordination and leadership | existing key, label clarified; absorbs "Leading a team" |
| `product` | Product management | **new** |
| `business` | Business and entrepreneurship | **new** (strategy, operations, finance basics) |

That's 10 skills: no duplicates and nothing too granular. The 5 old "learning" keys map onto the catalogue as shown, so any existing answers carry over as *I want to learn this*. Adding `product` and `business` to `private.onboarding_list('skills')` also makes them available to learning goals, evidence, reviews and Pod focus skills.

> **As built (C2.1):** not done this way. The C2.1 instruction keeps D3's review, evidence, appeal and progression rules unchanged, and `onboarding_list('skills')` feeds D1 goals and evidence, D3 levels and Pod focus skills. So C2.1 adds its own `private.skill_catalogue()` (the 8 keys plus `product` and `business`) and leaves the shared list at 8. Making the two new skills available to goals, evidence, reviews or Pods is a separate decision. See `C2_1_SKILL_ASSESSMENT.md`.

## Data model (one migration)
- **`public.member_skills`:**
  - member, skill, `wants_to_learn`, `can_contribute`, `self_level` (exploring / practising / demonstrated, or none), `links` (up to 3 https addresses, only with a level), `updated_at`;
  - one row per skill; at least one flag set;
  - written only through security-definer functions; members read their own.
- **`private.member_skill_events`:** append-only history of each change (from and to; source: onboarding or profile).
- **Profile and onboarding functions** gain the per-skill payload. The global `experience` question is no longer asked; its column is kept for existing data. The old `skills` and `learning` arrays are migrated into `member_skills` and then no longer written.
- **Visibility:** the existing *Skills* profile row (default "Only me") covers the self-assessed data. The existing *Skill levels* row stays for reviewed levels. `get_member_profile` returns self-assessed skills only when the *Skills* row is visible to the viewer.

## Screens
- **Onboarding step 3 ("Your skills"):** for each skill, two checkboxes (*Learn*, *Contribute*) and, when either is ticked, an optional level, with one plain line explaining each level. Links appear only after choosing a level. The whole step stays optional, and newcomers can pick "Exploring" everywhere.
- **Profile, Skills section:** the same controls, editable any time. Self-assessed levels show as "Self-assessed: Practising"; reviewed levels as "Reviewed: Demonstrated". They are never merged.

## Tests
- **pgTAP:** flags and levels per skill; links only with a level, at most 3, https only; history on every change; visibility respected; D3 unaffected (a self-assessment never creates a reviewed level).
- **Unit:** catalogue and labels; parsers.
- **App and real-stack:** onboarding and profile flows; the accessibility checks.

## Then (phase 3): Pod coverage and beginner-friendly Pods (no automated matching)
- **The Pod page shows, for each focus skill:** members contributing it, members learning it, and the gap ("No one contributes Design yet"). Counts include **only members whose skills are visible to the Pod** (My Pods or All members), so private data is never exposed or inferred in a 3-person Pod.
- **"Welcomes beginners":** a founder setting, plus a Discover filter. No scores and no rankings.

## Landing page: truthful wording (recommendation)
The "Intelligent Pod Engine" section describes features that don't exist yet. Suggested replacement copy for the pilot:

> **Pods built around people, not algorithms (for now)**
> In the pilot, you browse Pods by focus skill and time commitment, and ask to join with a short note. The Pod's founder decides. As Pods grow, each one will show which skills members bring and which they are learning, so gaps are easy to see. Automated team suggestions are planned for later; they will be explained, optional and respectful of what you choose to share.

This needs your approval: changing the landing page also means re-baselining its pixel-parity test.
