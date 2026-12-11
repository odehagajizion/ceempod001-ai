# E3b: Pod suggestions, rules v1 (as built)

Branch `phase-2/e3b-pod-suggestions`, based on E3a (`b65d681`).

**Spec:** E3 Pod Engine spec v1 (`CEEMPOD_E3_POD_ENGINE_SPEC_DRAFT.md`), approved by the founder on 25 November 2026. This batch implements PE-2, PE-5 to PE-13, PE-15 and the screens in §5.

**Built behind the master switch, which stays OFF.** With it off, nothing is computed, shown or stored, and My Pods looks exactly as before. Decision R-19 (the pilot runs without the Pod Engine) stays in force. Turning the switch on is E3c: the fairness review (spec §6), your checks of the Privacy Policy and landing-page wording, and a recorded decision.

## How it works

1. **The member** turns "Pod suggestions" on (E3a) and shares rows with **All members**.
2. **The Founder** turns "Open to suggested members" on for a Pod (E3a).
3. **My Pods** shows **"Suggested Pods"**: up to 3 cards, each showing the Pod's public card, "Why we suggest it" and two actions.
   - **Ask to join:** sends an ordinary request, with a note and Learner/Builder, counted toward the usual limits.
   - **Not for me:** hides that Pod for 90 days, with an optional reason.
4. **The Founder** sees the request under "Requests to join", tagged **"Suggested by Ceempod"**, with **the same reasons**. They accept or decline as today. **Nothing joins anyone automatically.**

## Rules v1 (`private.suggestion_factors`, `private.suggestible_pods`)

- **Read:** only rows shared with **All members**. That means Skills (C2.1 learn and contribute choices, the self-assessed level, interests), Skill levels (D3) and Availability (hours). Rows set to Only me or My Pods, and learning goals (D1), are never read. For the Pod, only its public card plus the Founder's optional interests.
- **Factors:** each is Fits, Partly or We do not know.
  - learning intention;
  - contribution intention;
  - complementary skills;
  - shared interests;
  - commitment (hours against the Pod's weekly time, mapped as in spec §3.3).
  - A known non-fit is never shown as a label.
- **Skill development:** names the collaboration modes (same-skill, learning with others in this Pod, cross-skill; reworded by F-2 of the E3c review) and any shared levels, **as context only**. It is not counted, so levels never change which Pods are suggested or their order.
- **Eligible Pods:** an open Pod with a free seat and a Founder, open to suggestions, where the member is not already in it and has no pending or declined request. No block in either direction with anyone in the Pod, and not hidden in the last 90 days. The member must have consented, finished setup with declarations current, and be within the limits. The Pod must fit the member's learning or contribution.
- **Order:** by how many factors fit, then open seats, then the oldest Pod. At most 3. The rule is stated on screen. No count, score or label is returned or stored.

## Records

- **Snapshots:** each suggestion shown is stored in `private.suggestion_snapshots` (rules version and factors), at most once per Pod per day.
  - Snapshots are deleted after 90 days. Records older than that are purged each time anyone loads suggestions; **there is no scheduled job yet**.
  - They are also deleted at once when the member turns suggestions off, and when they delete their account.
  - Members can read their own snapshots (`get_my_suggestion_snapshots`).
- **Hides:** "Not for me" choices go in `private.suggestion_hides`, with the same 90-day and deletion rules.
- **Requests made from a suggestion:** their reasons are copied to `private.request_suggestions` (the Founder's record of that request). They are kept when the member later turns suggestions off.
- **Audit:** asking from a suggestion is audited as `suggestion.accepted` and shown in the access log. Views are not audited.

## Functions (signed-in members only)

| Function | Purpose |
|---|---|
| `get_my_pod_suggestions()` | The member's suggestions, if any. |
| `hide_pod_suggestion(pod, reason)` | "Not for me". |
| `request_to_join_from_suggestion(pod, note, label)` | Ask to join from a suggestion. Rechecks eligibility, then calls the ordinary `request_to_join`. |
| `get_pod_suggested_requests(pod)` | The Founder's view of tagged requests and their reasons. |
| `get_my_suggestion_snapshots()` | The member's own stored suggestions. |

`set_matching_consent` (E3a) now also deletes the member's snapshots and hides when they turn suggestions off. All five functions are in the allow-lists, and the generated types are updated.

## Local TEST switch

`supabase/tests/suggestion-fixture` turns the switch **on** in a disposable local stack only, using the same safeguards as the L2 policy fixture. CI runs it just before the Pods browser checks. **It is not the E3c decision**, and nothing here changes the switch anywhere else.

## Tests

| Suite | Coverage |
|---|---|
| Database | pgTAP `220_pod_suggestions.test.sql` (42). **Switch and consent:** switch off returns nothing and stores nothing; no consent means nothing. **What is read:** rows set to Only me or My Pods are never read; factor results; the commitment mapping; skill-development modes and levels; no score, rank, label or member id. **Fairness and records:** an Exploring member and a Demonstrated member with the same choices get the same Pods, order and factor results; output is deterministic; one snapshot per day; rules version recorded. **Exclusions:** hides and reason checks; blocks. **Asking and the Founder:** only a suggested Pod can be asked "from a suggestion"; asking never adds anyone; the Founder sees the tag and reasons; a decline is not suggested again; audit. **Limits:** setup and limit blocks. **Clean-up:** turning off deletes snapshots and hides, keeps sent requests' reasons, and refuses new asks; switching off again stops everything; account deletion removes records. |
| Unit | `suggestions.test.ts`: only three labels; reason wording; "we do not know" hints; levels as context; defensive parsing; at most 3; the Founder sees the same words. |
| Browser (real local stack, switch on by the TEST fixture) | Pods PD-8: no suggestion before sharing; after sharing and opting in, the Pod is suggested with "Fits" and its reason, with no ranks or names and no serious axe issues; asking doesn't make a member; the Founder sees the tag and the same reason and declines; it isn't suggested again; then everything is put back. |

## Not in E3b

- Switching on: E3c. The fairness review per spec §6, your Privacy Policy and landing-page checks, and a recorded decision that supersedes R-19 (and updates R-13).
- A scheduled purge of 90-day records. Purging currently happens when anyone loads suggestions.
- "Ask for changes" (PE-9).
- Suggesting members to Founders (PE-2).
