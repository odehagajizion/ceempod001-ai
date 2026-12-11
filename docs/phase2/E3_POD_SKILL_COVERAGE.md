# E3: Pod skill coverage and integrity (as built)

Branch `phase-2/e3-pod-skill-coverage`, based on C2.2 (`b363125`).

**Scope:** approved by the founder on 25 November 2026, as "Parts A and B". It was proposed because the only written E3 scope is the Pod Engine (`PHASE_2B_ENGINEERING_READINESS.md`). That scope stays unbuilt: it is blocked by GAP-01, GAP-02 and GAP-11, and ruled out by R-19.

There is no matching, ranking, suggestions or scores, and the skill catalogue and reviewed-level rules are unchanged.

## A. Integrity: the "My Pods" audience

Since E2a, the database has shown a profile row shared with **My Pods** to current members of a Pod that both members belong to (`private.shares_pod`). The app still said otherwise:

| Where | Before | Now |
|---|---|---|
| Audience hint (`lib/profile.ts`) | "Pods are not live yet, so for now this means only you." | "Current members of Pods you belong to. When you leave a Pod, its members no longer can." |
| Confirmation before sharing with My Pods (`lib/profile.ts`) | "…Pods are not live yet, so for now nobody else can…" | "Current members of Pods you belong to will be able to see your [row]. When you leave a Pod, its members no longer can…" |
| Profile preview as a Pod member (`ProfileScreen.tsx`) | "Pods are not live yet, so for now nobody else sees this view." | "Current members of your Pods see this view." |

The database rule itself is unchanged. It is now recorded as a comment on `public.get_member_profile`.

The comment inside that function's body still has the old wording. Changing it would mean redefining the whole function, so it was left. The function comment and this document are the current description.

There is no screen for viewing another member's profile yet. These rows reach Pod members through the member's name on Pod pages and through the profile function itself.

## B. Skill coverage on the Pod page

The Pod page's Overview tab has a new **Skills in this Pod** panel. Only current members see it, because it uses the same rule as `get_pod`: anyone else gets "no such Pod".

- **What it shows:** for each focus skill, in the Pod's order, how many members **can contribute** it and how many are **learning** it. For example, "1 can contribute, 2 learning" or "No one contributes it yet". These come from C2.1 self-assessments.
- **Who is counted:** only current members who share their **Skills** row with My Pods or All members, which is data every Pod member may already read. A member who keeps Skills private is never counted, so the counts reveal nothing new.
  - The panel says how many members are counted ("Counted from the 2 of 3 members who…") and links to the privacy settings.
- **What it never shows:** names, self-assessed levels, evidence links, reviewed levels, a score or a suggestion.
- **Data:** one new read-only function, `public.get_pod_skill_coverage(p_pod uuid)`.
  - It writes nothing and changes no data.
  - It is callable by signed-in members only, and was added to the function allow-lists (025, 040 and the API surface; no new table, so 020 is unchanged).

## Tests

| Suite | Coverage |
|---|---|
| Database | pgTAP `200_pod_skill_coverage.test.sql` (21). **Coverage:** counts by skill, private members excluded, the Pod's order, no names, ids, levels or links, and every member sees the same counts. Leavers stop being counted and lose access; non-members, unknown Pods and calls without a session get "no such Pod". **My Pods:** current shared-Pod members see a My Pods row; non-members and former members don't; private rows stay private; a leaver's rows are hidden from the Pod. |
| Unit | `pod.test.ts`: defensive parsing (unknown skills dropped; counts capped at the number sharing) and wording. `account.test.ts`: the My Pods wording never says "not live" or "nobody". |
| Browser (real local stack) | `pods-real-supabase.mjs` PD-4: the panel shows for a Pod member, with no names and no serious axe issues. Non-members still get 404. |
