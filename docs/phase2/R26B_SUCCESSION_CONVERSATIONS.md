# R-26b: interim Pod leads and conversations after account deletion (as built)

**Branch:** `phase-2/r26b-succession`, based on E3c (`e7c2a49`).

**Spec:** `CEEMPOD_R26B_SUCCESSION_CONVERSATIONS_SPEC_DRAFT.md`, approved by the founder on 5 December 2026 (IL-1 to IL-9, DC-1 to DC-7). This closes two items R-26 left open (`R26_ACCOUNT_DELETION.md`, "Where shared material cannot be kept"): **Founder succession** and **direct conversations**.

## Part A: interim Pod leads (`20261212120000_r26b_interim_leads.sql`)

- **Who:** a **Guild lead** with MFA (`authz.has_role`) proposes a **current member** of a Pod that has no Founder and no lead. **Nothing changes unless that member accepts** (no silent transfer, R-26). The Pod's `founder_id` stays empty: nobody becomes Founder.
- **What an interim lead can do:** everything the Founder could, because every Founder check now goes through `private.pod_leader(pod)` (the Founder, else the interim lead). That covers deciding requests, suggestion settings, the workspace and closing the Pod when alone. **Nobody can remove anyone (R-23).** Pages say "Interim lead", never "Founder".
- **Stepping down:** the interim lead can step down at any time (they stay a member) or leave the Pod; then the Pod has no lead again. A Founder still can't leave while others are in the Pod.
- **Members:** on a Pod without a lead, members see **"No lead right now"** and can **ask the Guild for an interim lead**. Proposals appear in **My Pods**, with Accept and Decline; they expire after 14 days. Other members get **Pod updates** in My Pods ("[Pod] has an interim lead" or "…no longer has one"), with no names.
- **Guild:** a new page, **/guild/pods "Pods without a Founder"**, in the Guild tools. It shows each Pod's members (names under each member's own rule), how many asked, and any open proposal.
- **Discover and suggestions:** a Pod led by an interim lead is back in Discover ("Interim lead: …") and takes requests. It is suggested only if the interim lead opens it to suggestions.
- **Audit:** each step is recorded and shown in the access log of the member it concerns: `pod.lead_requested`, `pod.lead_proposed`, `pod.lead_accepted`, `pod.lead_declined`, `pod.lead_stepped_down`.
- **Account deletion:** if an interim lead's account is deleted, the Pod is kept without a lead (IL-9). Pending join requests stay pending for the next lead.
- **One data change:** `pod_members.role` gains `'interim_lead'`. The membership trigger allows one new change, member ↔ interim lead, while the person is in the Pod.

## Part B: direct conversations (`20261212130000_r26b_departed_conversations.sql`)

- **What's kept:** when one person's account is deleted, **their messages are erased** (as before), but **the conversation stays** for the other person with **their own messages**.
- **What's shown:** the departed side shows as **"A former member"**: no name, id or date. Nothing can be sent. The remaining member can **delete the conversation**, after confirming, which also erases their own messages; this is audited as `conversation.deleted`.
- **When it ends:** if the remaining member's account is deleted too, the conversation is erased. No time limit is set (L5 retention).
- **Reports** are kept as before; the reported message is no longer available.
- **Security fix found by the tests:** with one side empty, "is this person in the conversation?" evaluated to *unknown* for outsiders. One function treated unknown as allowed, which would have let another member open and delete the conversation. `private.can_read_conversation` now always returns a definite true or false, and the test checks that outsiders get "not found".

## Tests

| Suite | Coverage |
|---|---|
| Database: `240_interim_leads` (37) | Who can propose (Guild lead with MFA only); who can be proposed; nothing changes before acceptance; decline; accept; the leader's powers; others can't decide; Discover; Pod updates; stepping down; leaving; expiry; audit and access log; deletion. |
| Database: `250_departed_conversations` (19) | The other member's messages are erased and the remaining member's are kept; the placeholder exposes no name or id; sending is refused; outsiders can't open or delete; deletion is for the remaining member only and is audited; reports kept; both accounts deleted means the conversation is erased. |
| Unit: `leads.test.ts` | "Interim lead" is never called Founder; defensive parsing; Pod updates have no names; departed conversations. |
| Browser (real local stack): Pods PD-9 | Uses the local TEST fixture `lead-fixture`, in a disposable stack only. **No lead:** a member asks the Guild. **Acceptance:** the proposed member accepts and is shown as interim lead, never Founder, and can step down; the other member sees it and gets a Pod update. **Conversation:** it shows "A former member", is read-only, keeps only the member's own message, and is deleted. Axe finds no serious issues. |

The Guild proposal screen itself isn't driven in the browser: that needs a Guild lead's MFA code in the browser. The database tests cover the proposal rules.
