# E3c: fairness and beginner review of Pod suggestions, rules v1

**Status: PREPARED FOR FOUNDER REVIEW, 5 December 2026. Founder decisions on F-1, F-2 and F-8 recorded on 5 December 2026 (§8). Not yet signed. Nothing has been switched on.** Decision R-19 (the pilot runs without the Pod Engine) stays in force. The master switch `pod_suggestions` is OFF.

- **Branch:** `phase-2/e3c-fairness-review`, based on E3b (`d619d80`).
- **Spec:** E3 Pod Engine spec v1 §6 (approved 25 November 2026).
- **Risk register:** R-13, "Pod Engine bias or opaque suggestions".

**How to read this:**
- **[Fact]** is what the test run showed.
- **[View]** is my interpretation or recommendation.
- Decisions are yours.

---

## 1. Method

- **The review is a test:** `supabase/tests/database/230_e3c_fairness_review.test.sql`.
  - It's a fixed scenario of **12 synthetic members** (R01 to R12) and **8 Pods** (PA to PH). The spec asks for at least 12 members and 6 Pods.
  - Everything is created inside one transaction and **rolled back**. The master switch is turned on inside that transaction only.
  - Each §6 criterion is a test (20 in all), so the review runs with every database test run. **Any rules v2 must pass it again.**
- **Pods** (all open to suggested members; 4 seats):

| Pod | Focus skills | Weekly time | Interests |
|---|---|---|---|
| PA | Design, Product management | 3–6 h | Local markets |
| PB | Data, Back-end | 6–10 h | Health |
| PC | Writing, Marketing | under 3 h | Education |
| PD | Business and entrepreneurship | over 10 h | Farming |
| PE | Front-end, Design | 3–6 h | none |
| PF | Research, Data | 6–10 h | Climate |
| PG, PH | Writing | under 3 h | Education (identical, to test ties) |

- **Members:**

| Member | Choices | What it tests |
|---|---|---|
| R01–R04 | Contribute Design, learn Product; Local markets; 3–5 h. Levels: Exploring, Practising, Demonstrated, none shared | Beginners (criterion 1) |
| R05 | Learn and contribute Data | Same-skill collaboration |
| R06 / R07 | Learn Writing and Marketing (Exploring) / contribute them (Demonstrated) | A pure learner against a pure contributor |
| R08 | Contribute Research, learn Data | Cross-skill collaboration |
| R09 | Skills kept **private** | Private input is never read |
| R10 | Skills shared; Availability shared with **My Pods only** | Private input is never read |
| R11 | Learn Business (Exploring); over 12 h | A beginner in a new skill |
| R12 | Contribute Front-end, learn Design; no interests | Cross-skill collaboration; unknown interests |

## 2. Results [Fact]

| Member | Suggested, in order | Collaboration modes named (codes; on screen "supported learning" now reads "learning with others in this Pod", F-2) |
|---|---|---|
| R01–R04 | PA, PE | cross-skill, supported learning |
| R05 | PB, PF | same-skill, supported learning |
| R06 | PC, PG, PH | supported learning |
| R07 | PC, PG, PH | *(none)* |
| R08 | PF, PB | cross-skill, supported learning |
| R09 | *nothing* | – |
| R10 | PA, PE | supported learning |
| R11 | PD | supported learning |
| R12 | PE, PA | cross-skill, supported learning |

## 3. The §6 criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Members who differ only in level get the same Pods in the same order | **Pass** | R01–R04 (Exploring, Practising, Demonstrated, none) got identical Pods, order and factor results; only the explanation differs. A pure learner (R06, Exploring) and a pure contributor (R07, Demonstrated) got the same Pods in the same order. Every member who shares Skills got suggestions (11 of 12). |
| 2 | All three collaboration modes appear | **Pass** | Same-skill (R05), supported learning (R06 and others), cross-skill (R08, R12). |
| 3 | Changing a private row changes nothing | **Pass** | R09: changing everything in private rows still gives nothing. R10: changing hours in an Availability row shared with My Pods only changes nothing, and commitment shows "we do not know". Skills shared with My Pods only is still not read. |
| 4 | Same inputs, same output | **Pass** | Repeated for all 12 members. Every stored suggestion records rules v1. |
| 5 | Requests, activity and earlier acceptances never change the output (amended: except through open seats) | **Pass as amended (F-1)** | Other members' requests to a Pod change nothing. But **an acceptance changes the order** when Pods tie (F-1). |
| 6 | The founder signs the review | **Open** | §7 below. |

## 4. Findings and recommendations

| # | Finding [Fact] | Options [View] | Recommended |
|---|---|---|---|
| **F-1** | When Pods fit equally well, PE-8 breaks ties by **open seats**. After someone was accepted into PC, PC moved from first to last in R07's list. The same three Pods were still suggested. Criterion 5 as written says earlier acceptances never change the output. | (a) Keep it: open seats measure room in the Pod, not popularity. Reword criterion 5 to "…except the number of open seats". (b) Remove the open-seats tie-break, so ties go by the Pod's age only. That needs rules v2 and this review re-run. | **(a)**: a fuller Pod has less room. It's a capacity signal, visible on every Discover card. Your call. |
| **F-2** | The explanation text "learning alongside **more experienced** members" says more than the engine knows: it never reads other members' levels. | Reword to "learning with others in this Pod". | **Reword** before switch-on (wording only; rules unchanged). |
| **F-3** | A pure contributor (R07) sees no collaboration mode: none describes helping others learn. | Add a mode such as "sharing a skill with members who are learning it", shown when the member contributes a focus skill. | Optional, rules v2. **Not needed for switch-on.** |
| **F-4** | Pods that tie on everything, including creation time, are ordered by their random id. In the review, all Pods were created in one transaction until each was given its own time. | No action: in real use creation times differ, and the order is still deterministic. | None. |
| **F-5** | Members who keep Skills private get no suggestions (R09). | Intended (privacy first, PE-5). The screen already says what to share. | None. |
| **F-6** | Pods without interests (PE) have one less factor that can fit, so they are listed lower. This affects Pods, not members. | Tell Founders that interests help, or stop counting interests in the order. | Add a hint on the Founder's setting. Optional. |
| **F-7** | The scenario doesn't raise a reviewed (D3) level, because that needs the full review chain. Reviewed levels are only explanation by design (the order counts five factors, not development), which the E3b tests and a unit test check. | Add a reviewed-level member to a later scenario. | Optional. |
| **F-8** | 90-day records are purged only when someone loads suggestions (no scheduled job). | Add a scheduled purge before records could pile up. | **Before switch-on**, or accept for a small pilot. |

## 5. Remaining E3c conditions (not engineering)

| Condition | Owner | Status |
|---|---|---|
| The fairness review signed (§7) | Founder | Open |
| Decision on F-1 (and F-2 wording) | Founder | **Decided 5 December 2026** (§8) |
| Privacy Policy covers this use (profiling for optional suggestions, consent, 90-day records) | Founder and counsel | Open. **No claim is made here.** |
| Landing-page "Intelligent Pod Engine" wording made truthful (draft below) | Founder | Open. The landing page has not been changed. |
| A recorded decision that supersedes R-19 and turns the switch on | Founder | Open (draft below) |
| R-13 updated in the readiness register with this evidence | Engineering, after the decision | Open |

### Draft landing-page wording (for approval; not applied)

> **Pods built around people.** Browse Pods by focus skill and time, and ask to join with a short note. If you choose, Ceempod can also suggest Pods that may suit you, using only what you share with all members, with the reasons shown. You can turn suggestions off at any time. A Pod's Founder always decides who joins.

### Draft decision record (for you to record, if and when you approve)

> **R-19 superseded, [date].** Pod suggestions (E3, rules v1) may be switched on for the pilot. The fairness review (E3C_FAIRNESS_REVIEW.md) is signed, with F-1 decided as [option]. The Privacy Policy position was confirmed by [founder/counsel] on [date]. The landing-page wording was approved on [date]. Suggestions stay opt-in for members and Pods; the master switch can be turned off at any time.

When you record that decision, engineering adds a reviewed migration that sets `pod_suggestions` on. No such migration exists today.

## 6. Reproducing the review

```
npm run db:test
```

The review is `230_e3c_fairness_review.test.sql`. It needs the local Docker stack (`CEEMPOD_LOCAL_ENGINE=docker-desktop`). The results table above is printed as test diagnostics.

## 7. Sign-off

| | |
|---|---|
| Reviewed by (founder) | |
| Date | |
| Criteria 1–4 accepted | ☐ |
| F-1 decision | ☒ (a) keep open-seats tie-break, reword criterion 5 (5 December 2026) ☐ (b) rules v2 without it |
| F-2 wording change approved | ☒ (5 December 2026; applied) |
| F-8 | ☒ accepted for a small pilot; a scheduled purge before suggestions reach many members (5 December 2026) |
| Other findings: accepted as listed | ☐ |

## 8. Founder decisions, 5 December 2026

The founder accepted the recommendations on these three findings (in the build conversation, 5 December 2026). The criteria 1–4 acceptance, the other findings and the signature in §7 are still for the founder to complete.

- **F-1: option (a).** The open-seats tie-break stays. Criterion 5 is amended to "…never change the output, except through the number of open seats", in the spec (§6) and in the review test, which now checks the amended criterion.
- **F-2: approved and applied.** "Learning alongside more experienced members" now reads "learning with others in this Pod" (`lib/suggestions.ts`). A unit test makes sure the text never claims anything about other members' experience.
- **F-8: accepted for a small pilot.** Records are purged when suggestions are loaded. A scheduled purge is needed before suggestions reach many members.
