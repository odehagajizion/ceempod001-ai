# L1: policy publishing (24 November 2026)

**Source:** Ceempod Legal, Privacy and Community Compliance, Product Implementation Specification v1.0, as condensed in the Drive document "Ceempod Legal, Privacy and Community Compliance — Internal Reference" (§4 policy pages and member legal settings; §9 batch L1).

**Branch:** `phase-2/l1-policy-publishing`, local only. It is stacked on K (`76fe58c`), which is stacked on E1 (#21) → Guild people (#20) → Fb (#19).

**Not pushed, merged or deployed.** No database change was made.

## What L1 delivers
| Route | What it is |
|---|---|
| `/legal` | The policy centre: the five policies, each with its version and effective date, or "Not yet published". Public. |
| `/legal/terms` | Terms of Service |
| `/legal/privacy` | Privacy Policy |
| `/legal/age-eligibility` | Age and Eligibility Policy |
| `/legal/data-retention` | Data Retention and Erasure Policy |
| `/legal/community-safety` | Community and Safety Policy |
| `/legal/<policy>?version=1.0` | A specific published or superseded version. Drafts are never reachable, and an unknown version is 404. |
| `/settings/legal` | The member screen (sign-in required): each policy's current version, effective date, any upcoming version and whether it asks members to act, previous versions, and the member's acceptance status. Acceptance shows as "not recorded yet" until L2. |

**One source of truth (`lib/legal`):**
- **`policies.ts`:** the registry. Each version records:
  - an identifier and a version label;
  - its status (draft, published or superseded);
  - its publication date and effective date;
  - a summary of material changes;
  - whether members must act;
  - its content key.
- **`content/`:** the approved text, unchanged, one file per version.
- **`markdown.ts`:** a small reader that renders the text as text, so no HTML from the source is ever interpreted.

**Guard:** `tests/unit/legal.test.ts` refuses any published version without its text, label, dates or change summary. It also refuses drafts that would be reachable, and invented versions.

**Discoverability:**
- **Sign-up:** links to the Terms, Privacy and Age policies. This is for reading only; acceptance is L2.
- **The public frame's footer** (sign-in, sign-up, onboarding, password reset, 404 and the policy pages): "Ceempod policies".
- **The account menu** ("Legal", next to Security) and the **settings hub** (a "Legal" card).
- **Not the main navigation.**
- **Not the landing page footer:** the landing page is pinned to the Phase 0 page by a pixel-parity test and visual baselines, and changing it needs your decision (see blockers).

**Also corrected:** the sign-up page said "Age rules have not been decided". It now states the approved rule (18 and over) and says plainly that the age declaration is not built yet (L2). A new placeholder kind, "Not built yet", marks a decision that is approved but not yet built.

## How to publish a policy version
1. Add the approved text, unchanged, as `lib/legal/content/<policy>-<version>.ts`, and register it in `lib/legal/content/index.ts`.
2. Add a version to that policy in `lib/legal/policies.ts`:
   - the version label (for example `1.0`), and `status: 'published'`;
   - `publishedOn` and `effectiveOn` (YYYY-MM-DD);
   - `materialChanges` (for example "First version.");
   - `memberActionRequired`;
   - the `contentKey`.
3. For a later version, keep the earlier one and set its status to `'superseded'`. Never edit published text.
4. Run `npm run test:unit`: it refuses an incomplete version.

## Blockers (founder input needed)
1. **The approved text of the five policies has not been supplied to engineering.**
   - Only the Internal Reference is in Drive; neither the full specification nor the five policy documents was found there or on this machine.
   - So **no policy is published**, and every page says "Not yet published" instead of inventing wording.
   - **Needed:** the five approved texts, exactly as approved.
2. **Version labels, publication dates and effective dates for each policy.** Nothing is invented. Needed with the texts: for example `1.0`, published on …, effective on ….
3. **Material-changes note for the first versions:** propose "First version." unless you want other wording.
4. **The landing page footer link:** it needs your approval to change the landing page and re-baseline its parity test. The spec's L1 scope mentions footer links.
5. **Items the policy text may refer to that cannot be verified from the code.** These come from the spec's §8 pre-launch list:
   - controller contact details, processors, transfer locations;
   - a DPO or privacy contact, NDPC registration and classification.
   They must come from you, or be marked in the text as pending. L1 publishes whatever the approved text says, unchanged. **No NDPC certification or legal approval is claimed anywhere.**

## Not in L1
- Signup declarations, server-side enforcement and acceptance records: L2.
- Privacy requests and account closure: L3.
- Reporting, moderation and appeals: L4.
- Retention jobs: L5.
- Notifying members of policy changes: this needs L2 records and the notices work; `memberActionRequired` is stored now.
