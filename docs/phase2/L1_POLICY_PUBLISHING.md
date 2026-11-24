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
2. Add a version to that policy in `lib/legal/policies.ts`. A draft (`draft(...)`) has no dates and is never shown. To publish, give the version:
   - `status: 'published'`;
   - `publishedOn` and `effectiveOn` (YYYY-MM-DD), both approved;
   - `materialChanges` (for example "First version.");
   - `memberActionRequired`;
   - its `approval` wording and `contentKey`.
3. For a later version, keep the earlier one and set its status to `'superseded'`. Never edit a version's text: the unit tests check each text against the SHA-256 recorded in its file.
4. Run `npm run test:unit`: it refuses an incomplete version, a draft with dates, and changed text.

## Content completion (24 November 2026)

**Source:** `Ceempod_Policy_Pack_Drafts_v1.pdf` ("Ceempod Policy Pack", founder-approved working drafts, last reviewed 24 November 2026, 19 pages). The pack says itself that the Privacy Policy and the Community and Safety Policy are not part of it.

| Policy | Version | Registered as | Approval (the document's own "Status:" line) | Dates | Shown? |
|---|---|---|---|---|---|
| Terms of Service | 1.0 | draft | Founder-approved working draft — legal review and implementation verification pending | none (not approved) | No |
| Age and Eligibility Policy | 1.0 | draft | same | none | No |
| Data Retention and Erasure Policy | 1.0 | draft | Founder-approved working draft — legal and operational verification pending | none | No |
| Privacy Policy | — | no version | not supplied | — | No |
| Community and Safety Policy | — | no version | not supplied | — | No |

**How the text was taken from the PDF, without changing a word:**
- Extracted with `pdftotext` (layout mode for the text; table mode for the retention schedule, because layout mode interleaves its "Technical diagnostics" and "Backups" rows).
- Only the layout was converted: section headings marked `##`; bullets (an image in the PDF, so lost in extraction) marked `- `; numbered lists kept with their own numbers; the retention schedule as a table; page headers, footers and the "POLICY n OF 3" labels left out. The policy title is the page heading, so it is not repeated in the text.
- **Word check:** every word of each policy, in order, matches the PDF text (Terms 1,732 words, Age 828, Retention 1,429; the table's words match the table extraction, row by row). 22, 12 and 17 sections, numbered in order.
- Judgement calls (no wording changed):
  - A line ending in a hyphen joins the next line without a space, keeping the hyphen: "data-protection", "non-excludable", "data-subject". These words appear hyphenated elsewhere in the pack.
  - Where the PDF starts a new sentence on a new line with no gap, the text keeps a line break.
  - The table header is kept in capitals ("INFORMATION CATEGORY", "PROPOSED RETENTION APPROACH"), as extracted. It may be capitalised by styling in the PDF.
  - "18+" is extracted correctly ("Ceempod is an 18+ platform at launch.").
- **The PDF itself was not viewed as an image:** no PDF renderer is installed here. The founder should compare the three texts with the PDF before publication.

**The reader now supports** simple tables (rendered as a table with row and column headers; stacked on narrow screens) and numbered lists that keep their first number.

**Not verified visually:** drafts are never rendered, so the tables and lists have been tested as parsed text only (unit tests), not in a browser.

## Retention schedule vs what the system does today

The Data Retention policy says its targets "must not be treated as proof that the current platform already performs deletion", and that limitations must be documented. The findings, from the migrations on this branch:

| Category | Proposed target | What the system does today |
|---|---|---|
| Account information | delete or anonymise within 30 days of closure | **No closure or deletion flow** (GAP-10, L3). There are no deletion jobs (L5). Deleting the Auth user (an operator action) cascades to the member's rows. **But** some references have no delete rule (`review_assignments.assigned_by`, `join_requests.decided_by`), so deleting an account that assigned reviews or decided join requests **fails**. |
| Profile | same | Cascades with the account; nothing on a timer. |
| Learning records | delete or anonymise within 30 days | The member can delete evidence. Reviews, appeals and skill levels are immutable and cascade with the account. **A reviewer's account deletion also deletes the reviews they wrote for other members** (`reviewer_id` cascades). |
| Project and collaboration | review identifiers within 30 days, mindful of other contributors | **Deleting a Pod founder's account deletes the whole Pod**, including other members' tasks, check-ins and the Pod conversation (`pods.founder_id` cascades). This conflicts with §6 (shared projects). |
| Messages | review within 30 days of closure, considering other participants | Messages are never edited or deleted, so they are kept indefinitely. Account deletion deletes **all** the sender's messages from shared conversations (`sender_id` cascades, M-13 until R-26), with no review or anonymisation. |
| Venture applications | at most 5 years after the final decision | No expiry. Cascades with the applicant's account (until R-26). No attachments are stored (text only). |
| Security and access logs | generally 12 months | `audit.events` is append-only by design (R-02): no update or delete, **even by the owner**. It is kept forever and outlives the account (member ids remain). Meeting 12 months needs a designed retention path (for example a partitioned or exported trail). Supabase Auth logs follow the hosted plan: **not verified** (no hosted access). |
| Support and privacy-request records | 24 months | No support or privacy-request system exists (L3). |
| Technical diagnostics | 90 days | The app has no diagnostics or analytics tool. Vercel and Supabase platform logs follow their plans: **not verified**. |
| Backups | expire within 90 days, deletion reapplied after restore | Supabase backups follow the hosted plan: **not verified**. There is no procedure to reapply deletions after a restore. |
| Legal, financial and regulatory | as the law requires | Nothing is stored. |
| *(not in the schedule)* Safety reports | — | Reports outlive the message and both accounts (ids set to null), and are kept indefinitely. The schedule has no row for them. |

**So the schedule cannot be published as written:** none of its periods is enforced today. Before publication, each row needs either the L3 and L5 work or a corrected target.

## Community and safety: what the Terms promise vs what exists

The Community and Safety Policy was not supplied, so this checks only what the Terms and the Age policy say about safety.

| Promise (where) | Exists today |
|---|---|
| Report a concern (Terms §12; Age §8: "official reporting or contact channel") | Members can report **a message** (Fb): 3 categories, an independent Guild safety reviewer, and outcomes "no action", "guidance" or "referred". There is **no way to report a profile, a Pod, other content or an age concern**, and **no contact channel**. Reports wait until a safety reviewer exists (R-22). |
| Warnings, content removal, feature restrictions, Pod removal, suspension, termination (Terms §12, §15; Age §6, §7) | **None built.** Report outcomes are labels; messages cannot be removed; there is no suspension, restriction or termination mechanism. A Pod founder can close their own Pod; there is no moderator removal. |
| Appeal of significant enforcement decisions (Terms §12) | Only appeals of a "Not yet" learning review (D4). **There is no appeal of a safety outcome.** |
| Block another member | Built (direct messages). |
| Age declaration at sign-up (Age §4) | Not built (L2). Sign-up states the 18+ rule and says the declaration is not built yet. |
| Account closure request (Terms §15) | Not built (L3). |

## For counsel (flags, not advice)
- **Terms §16–18** (disclaimers, limitation of liability, indemnity): their enforceability against consumers in Nigeria (for example under the FCCPA 2018).
- **Terms §20:** it names Nigerian law but no court or forum.
- **Terms §1:** acceptance "by using the platform". Recording acceptance at sign-up is L2.
- **Privacy:** the Terms, Age and Retention policies all rely on a Privacy Policy that has not been supplied. Still unresolved: controller details, the privacy contact, NDPC registration or classification, a DPO, and transfers abroad (Supabase and Vercel host outside Nigeria). They must be checked against the NDPA 2023 and the GAID 2025. **Nothing here claims compliance, registration, a DPO or legal review.**
- **Retention §13:** the 30-day internal target must be checked against the statutory deadlines.
- **Retention periods:** the 5-year venture retention and the 12- and 24-month periods need checking against any statutory record-keeping duties.
- **Placeholders kept as written:** "Contact email: To be established and published", "Registered office: To be inserted", "Effective date: To be confirmed before publication". **These must be resolved before publication.**

## Blockers (founder input needed)
1. **The Privacy Policy (0.1) and the Community and Safety Policy (0.1, through section 20) have not been supplied.** They have no version, and their pages say "Not yet published". Needed: the texts exactly as approved.
2. **Publication and effective dates, and the material-changes note**, for each version. Nothing is invented.
3. **Approval to publish:** all three supplied texts say legal review and implementation verification are pending, so they stay drafts.
4. **The retention schedule and the enforcement promises** need either the L3, L4 and L5 work or corrected text (see above). Separately, the account-deletion gaps found above (failing deletions; cascades that delete other members' Pods, reviews and messages) need an engineering decision (GAP-10, R-26).
5. **The landing page footer link:** it needs your approval to change the landing page and re-baseline its parity test.

## Not in L1
- Signup declarations, server-side enforcement and acceptance records: L2.
- Privacy requests and account closure: L3.
- Reporting, moderation and appeals: L4.
- Retention jobs: L5.
- Notifying members of policy changes: this needs L2 records and the notices work; `memberActionRequired` is stored now.
