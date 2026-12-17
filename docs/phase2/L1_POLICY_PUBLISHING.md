# L1: policy publishing (24 November 2026)

**Source:** Ceempod Legal, Privacy and Community Compliance, Product Implementation Specification v1.0, as condensed in the Drive document "Ceempod Legal, Privacy and Community Compliance — Internal Reference" (§4 policy pages and member legal settings; §9 batch L1).

**Branch:** `phase-2/l1-policy-publishing`, local only. It is stacked on K (`76fe58c`), which is stacked on E1 (#21) → Guild people (#20) → Fb (#19).

**Not pushed, merged or deployed.** No database change was made.

## Founder approval, 16 December 2026
The founder approved the Terms of Service 1.0, the Privacy Policy 1.0 and the Age and Eligibility Policy 1.0 in chat. **They are not published.** Founder approval is one of the conditions; these are still open:
- independent Nigerian legal counsel's review (required before publication by the founder's decision of 24 November 2026, and enforced by the registry);
- the registered office ("To be inserted" in the Terms, "To be confirmed" in the Privacy Policy) and the Data Protection Officer position;
- the contact addresses legal@, privacy@ and safety@ceempod.com ("pending verification");
- the cookie inventory, which the Privacy Policy says must be verified before publication;
- the publication and effective dates, and the draft wording inside each text;
- terms for payments: the Terms have none yet, and payments are planned before sign-up opens.

Sign-up also waits for the payment gateway, separately from the policies (`lib/legal/sign-up.ts`).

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

**Sources:**
- `Ceempod_Policy_Pack_Drafts_v1.pdf` ("Ceempod Policy Pack", founder-approved working drafts, last reviewed 24 November 2026, 19 pages): Terms, Age and Retention. The pack says itself that the Privacy Policy and the Community and Safety Policy are not part of it.
- The Community and Safety Policy 0.1 (sections 1 to 20 in one document, prepared 24 November 2026), pasted by the founder in chat on 24 November 2026.
- The Privacy Policy (sections 1 to 27, prepared 24 November 2026), pasted by the founder in chat on 24 November 2026. **The document states "Version: 1.0"**, although the L1 handoff called it "Draft 0.1". It is registered as 1.0, the document's own label; the founder should confirm.

| Policy | Version | Registered as | Approval (the document's own "Status:" line) | Dates | Shown? |
|---|---|---|---|---|---|
| Terms of Service | 1.0 | draft | Founder-approved working draft — legal review and implementation verification pending | none (not approved) | No |
| Age and Eligibility Policy | 1.0 | draft | same | none | No |
| Data Retention and Erasure Policy | 1.0 | draft | Founder-approved working draft — legal and operational verification pending | none | No |
| Community and Safety Policy | 0.1 | draft | Founder-review draft — pending legal review and implementation verification | none ("Effective date: To be determined upon approval and publication") | No |
| Privacy Policy | 1.0 | draft | Founder review — pending legal review and implementation verification | none ("Intended Effective Date: Upon approval and publication") | No |

**Privacy 1.0, how it was added:**
- The text was taken directly from the founder's chat message as stored, not retyped.
- Only the layout was converted: the 27 sections marked `##`; the 56 numbered subsections (4.1 to 21.3) and the "Contact Information" sub-heading marked `###`; the 345 bullets marked `- `; and each other line kept as its own paragraph. The title line ("CEEMPOD PRIVACY POLICY") is the page heading.
- **Word check:** all 3,730 words of the policy, in order, match the pasted text. Together with the title and the internal checklist, they account for every word of the message.
- **Left out of the policy text:** the closing "INTERNAL IMPLEMENTATION AND PUBLICATION CHECKLIST", which says it "must not appear on the public Privacy Policy page". It is recorded below as engineering's pre-publication checklist.
- `lastReviewed` is empty: the document states "Prepared" and "Draft date", not a review date.

**Community and Safety 0.1, how it was added:**
- The text was taken directly from the founder's chat message as stored, not retyped.
- Only the layout was converted: the 20 sections marked `##`; the 33 numbered subsections (3.1 to 12.8) and the "Contact" and "Effective Date" sub-headings marked `###`; the 153 bullets marked `- `; and each other line kept as its own paragraph. The title line ("CEEMPOD COMMUNITY AND SAFETY POLICY") is the page heading.
- **Word check:** all 2,569 words of the policy, in order, match the pasted text. Together with the title and the checklist below, they account for every word of the message.
- **Left out of the policy text:** the closing "Internal Implementation and Publication Checklist (Not Part of Public Policy)". It is kept below, word for word, as engineering's pre-publication checklist.
- `lastReviewed` is empty: the document states "Prepared" and "Draft date", not a review date.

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

## Founder decisions applied to the drafts (24 November 2026)

The founder directed these changes to the five draft texts. Each was applied by exact replacement, matched once, with the as-supplied SHA-256 kept in each file. Nothing else in the wording changed. The texts stay drafts: nothing is published, and no version label changed, because none was published.

| Policy | Section | Change |
|---|---|---|
| All five | metadata | Added "Legal review: Pending — independent Nigerian legal counsel", "Draft prepared: 24 November 2026", "Last updated: To be set to the date of final approved publication" and "Next review: Within 12 months of publication, or earlier after a material legal or product change". "Last reviewed: 24 November 2026" (Terms, Age, Retention) and "Prepared: 24 November 2026" (Privacy, Community and Safety) became "Draft prepared". The effective-date lines are unchanged ("To be confirmed …" / "To be determined …"). |
| Terms | metadata | "Contact: To be confirmed before publication" became "Contact: legal@ceempod.com (legal notices) (pending verification)". |
| Terms | §15 Suspension and Account Closure | **R-26** added: if you delete your account, Ceempod will not automatically delete an entire shared Pod, project or collaborative record; shared material may be preserved where lawful, with your personal information and attribution removed or anonymised where appropriate; no transfer of intellectual property. |
| Terms | §22 Contact | "Contact email: To be established and published" became legal@, privacy@ and safety@ceempod.com, each "(pending verification)". "Registered office: To be inserted" is unchanged. |
| Age and Eligibility | §12 Contact | Became privacy@ (data rights) and safety@ (reports, including age-eligibility concerns), each "(pending verification)". |
| Data Retention | §6 Shared Projects and Collaborative Work | **R-26** added: the founder's four statements (no automatic deletion of shared work; preservation with the departing member's personal information and attribution removed or anonymised where lawful; erasure of personal data no longer necessary; no transfer of intellectual property). |
| Data Retention | §17 Contact | "Privacy contact: privacy@ceempod.com (pending verification)". |
| Privacy | §3 Data Controller | "The intended data controller is:" became "The data controller is:" (Ceempod Technologies Limited). The privacy contact and email became privacy@ceempod.com "(pending verification)". The registered address and the DPO lines are unchanged. |
| Privacy | §16.1 Shared Projects | **R-26** added: the same four statements as Retention §6. |
| Privacy | §26 Contact | The privacy contact and email became privacy@ceempod.com "(pending verification)". The registered address and the DPO contact are unchanged. |
| Community and Safety | §20 Contact | The safety contact and email became safety@ceempod.com "(pending verification)". "Reporting channel: To be verified and published" is unchanged, since no channel is verified. |

**Terms §6** already requires Pod members to agree on objectives and responsibilities, roles and deliverables, ownership and attribution, licensing, commercialisation and revenue sharing, and confidentiality. It is unchanged, as the decision asks.

**Not put in the app yet:** the addresses are not shown on the Help page or anywhere else in the product until each one is created, monitored and tested. Until then, members would be pointed at a mailbox that may not exist.

**Policy date rules in the registry (`lib/legal/policies.ts`):**
- Draft prepared: `draftPrepared`.
- Last updated: `publishedOn`, shown as "Last updated".
- Effective: `effectiveOn`.
- Next review: `nextReviewDue()`, 12 months after publication.
- A draft has none of the last three.
- `legalReview` ('pending' or 'completed') is kept apart from the founder's `approval`, and the registry refuses to publish any version until legal review is 'completed'.

**Legal review scope (the founder's requirement, before publication), by independent Nigerian counsel:**
- The NDPA 2023 and applicable NDPC guidance.
- Privacy notices, lawful bases and data-subject rights.
- The 18+ restriction.
- Retention, erasure and shared project ownership (R-26).
- Moderation, complaints and appeals.
- The Terms, intellectual property and promotional permissions.
- International transfers and processors.
- DPO, DPIA and NDPC registration or compliance obligations.

**Outstanding corporate and compliance details (none invented):**
- Creating, monitoring and testing privacy@, safety@ and legal@ceempod.com.
- The registered office or address.
- A telephone number, if any.
- Whether a DPO is required, and who.
- NDPC registration and classification.
- Whether a DPIA is required.
- Processor list, hosting regions and transfer safeguards.
- The in-app or published reporting channel.
- The cookie inventory.
- The breach procedure.
- Counsel's review, then the publication and effective dates.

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

## Community and safety: what the policies describe vs what exists

Checked against the Community and Safety Policy 0.1 (CS), the Terms and the Age policy.

| What the policy describes (where) | Exists today |
|---|---|
| Report conduct of many kinds: harassment, threats, discrimination, exploitation, fraud, privacy, intellectual property, Pod conflicts, security, harmful content (CS §9; Terms §12; Age §8) | Members can report **one message** (Fb), in 3 categories ("safety", "harassment", "conduct"), with an optional note of up to 500 characters. There is **no way to report a profile, a Pod, a project, other content or an age concern**, and no way to attach evidence. **No reporting contact or channel exists** (CS §9 and §20 say it must be verified before launch). Reports wait until a safety reviewer exists (R-22). |
| Handling: record, assess urgency, interim protective measures, a chance for the people involved to respond, a decision, outcomes communicated (CS §10, §11) | A report is recorded and assigned by a Guild lead to an independent safety reviewer, who reads exactly the reported message and closes it with an outcome; the reporter, then the reported member, are told. There are **no urgency levels, no interim measures, and no way for the reported member to respond.** |
| Guidance, warning, content removal or restriction, feature restrictions, Pod removal, suspension, termination (CS §12.1–12.7; Terms §12, §15; Age §6, §7) | Only "guidance", as a report outcome label. **Nothing else is built:** messages can never be removed; there is no warning record, restriction, suspension or termination mechanism; a Pod founder can close their own Pod, but there is no moderator removal. |
| Appeal of significant enforcement decisions, reviewed by someone else (CS §13; Terms §12) | Only appeals of a "Not yet" learning review (D4). **There is no appeal of a safety outcome.** CS §13 itself says appeals must not be presented as guaranteed until built and verified. |
| Guild conflicts of interest; no unnecessary access to personal data (CS §16) | Partly built. A safety reviewer cannot be in the conversation or have a declared link with either person (M-10), and reads only the reported message. Every step is audited by role. |
| Retaliation and malicious reports (CS §14, §15) | No product support (for example, linking a later report to an earlier one). This is procedural for now. |
| Report records kept per the retention policy (CS §18) | Reports are kept indefinitely. **The retention schedule has no row for report and enforcement records**, which the policy's own checklist requires. |
| Block another member | Built (direct messages). |
| Age declaration at sign-up (Age §4) | Not built (L2). Sign-up states the 18+ rule and says the declaration is not built yet. |
| Account closure request (Terms §15) | Not built (L3). |

### Community and Safety pre-publication checklist (supplied with the policy, not part of it)
Kept here word for word, as supplied:

> Before publishing this policy, verify:
> - Reporting mechanism exists and is functional.
> - Reports can be received and recorded securely.
> - Responsible Guild personnel are designated.
> - Investigation process is documented.
> - Enforcement actions supported by existing product functionality.
> - Account restriction and suspension mechanisms work.
> - Pod removal functionality works where applicable.
> - Content removal or restriction mechanisms work.
> - Appeals process exists or public wording accurately reflects limitations.
> - Conflict-of-interest handling is defined.
> - Retaliation protections are included in moderation procedures.
> - Guild access controls are verified.
> - Report confidentiality and access controls are verified.
> - Safety escalation procedures are documented.
> - Legal and privacy review completed.
> - Terms of Service are consistent.
> - Privacy Policy is consistent.
> - Data Retention and Erasure Policy covers report and enforcement records.
> - Policy routes, version metadata, and publication status are correct.
> - Community reporting contacts are tested.
>
> Do not publish this draft as a final policy until operational and legal verification is completed.

**Status today:**
- **Verified:** "Policy routes, version metadata, and publication status are correct", in local tests only.
- **Partly met:**
  - "Reports can be received and recorded securely": for messages only.
  - "Conflict-of-interest handling is defined".
  - "Guild access controls are verified": in code; the database tests have not run.
- **Not met:** every other item, including the reporting contacts, the enforcement mechanisms, appeals, the retention row, consistency with the Privacy Policy (not yet reviewed against it), and legal review.

## Privacy Policy: what it describes vs what exists

The Privacy Policy's own internal checklist (sections A to I, supplied with it) is the pre-publication list. It stays in the founder's source document and is not copied here, because it says it is internal. Its items are tracked as L3, L5 and the founder's verification. What the code shows today, against the policy's statements:

| What the policy describes (where) | What exists today |
|---|---|
| Age eligibility declaration at registration (§4.1, §20.1) | Not built (L2). |
| Account closure and deletion "through available account functionality or Ceempod's designated privacy contact" (§16) | Neither exists (L3; GAP-10). The deletion cascades found above conflict with §16.1 (shared projects). |
| Privacy requests: access, rectification, erasure, restriction, objection, portability, consent withdrawal (§17, §18) | No request intake or tracking (L3). Members can edit their profile and its visibility; there is no export. |
| Retention per the Retention policy; avoid indefinite retention (§15) | See the retention table above: nothing is time-limited today; the audit trail and messages are kept indefinitely. |
| Breach procedure with 72-hour NDPC escalation (§14) | No documented procedure in the repository. |
| Cookies: necessary only; analytics only after assessment and consent (§21) | The app sets only Supabase Auth session cookies. There is no analytics, tracking or advertising code; this was checked by search, and the CSP blocks third-party scripts. A formal cookie inventory has not been written. |
| Authorised-personnel access limited and logged (§11.3, §22) | Guild roles need MFA (aal2); a safety reviewer sees only the reported message; venture reviewers' openings are logged (`venture.opened`); members can see their own access log. The database tests for #20 and #21 have not run. |
| Profile visibility follows settings and defaults (§10.1) | Built (C3: per-field visibility). |
| Discovery, matching, recommendations (§19) | Discovery lists exist; there is no automated decision-making with significant effects. |
| International transfers (§12) | Supabase and Vercel host outside Nigeria. The regions and transfer safeguards must be verified (no hosted access here). |

## For counsel (flags, not advice)
- **Terms §16–18** (disclaimers, limitation of liability, indemnity): their enforceability against consumers in Nigeria (for example under the FCCPA 2018).
- **Terms §20:** it names Nigerian law but no court or forum.
- **Terms §1:** acceptance "by using the platform". Recording acceptance at sign-up is L2.
- **Privacy:**
  - **§14** states that NDPC notification "is required within 72 hours" of a qualifying breach. This is a statement of law in a public policy, so counsel should confirm it.
  - **§3** says "intended data controller" and leaves the DPO "to be confirmed".
  - **§7** sets out lawful bases, which must be documented per activity.
  - **§12** covers international transfers.
  - **§24** gives the regulator's web address (https://ndpc.gov.ng/), which the policy itself says should be verified.
  - Still unresolved: controller details, the privacy contact, NDPC registration or classification, a DPO, and transfer safeguards. All of these must be checked against the NDPA 2023 and the GAID 2025.
  - **Nothing here claims compliance, registration, a DPO or legal review.**
- **Retention §13:** the 30-day internal target must be checked against the statutory deadlines.
- **Retention periods:** the 5-year venture retention and the 12- and 24-month periods need checking against any statutory record-keeping duties.
- **Community and Safety:**
  - **§2:** it reaches off-platform conduct "directly connected to Ceempod".
  - **§17:** it allows disclosure to authorities "where legally permitted".
  - **§11:** interim measures are taken before a finding.
  - **§18:** report records hold personal data.

  Each needs checking for fairness and against the NDPA 2023.
- **Placeholders kept as written:**
  - "Contact email: To be established and published"
  - "Registered office: To be inserted"
  - "Effective date: To be confirmed before publication"
  - Community and Safety's "Community and safety contact: To be confirmed", "Reporting channel: To be verified and published" and "Email: To be published and verified"
  - Privacy's "Privacy contact: To be confirmed", "Email: To be published and verified", "Registered address: To be confirmed" and "Data Protection Officer contact: To be confirmed where applicable"

  **These must be resolved before publication.**

## Blockers (founder input needed)
1. **Confirm the Privacy Policy's version label:** the document says 1.0; the handoff said 0.1. It is registered as 1.0.
2. **Independent Nigerian legal counsel's review** (scope above), then the actual publication and effective dates and the material-changes note. The registry refuses publication until legal review is recorded as completed. Nothing is invented.
3. **Approval to publish:** all five texts say legal review and implementation verification are pending, so they stay drafts. Privacy and Community and Safety also carry their own internal checklists, and most items are not met yet.
4. **The retention schedule and the enforcement promises** need either the L3, L4 and L5 work or corrected text (see above). The account-deletion data model is addressed by the R-26 migration on the branch `phase-2/r26-account-deletion` (see `docs/phase2/R26_ACCOUNT_DELETION.md`). Its database tests have not run (no Docker here).
6. **The outstanding corporate and compliance details** listed above.
5. **The landing page footer link:** it needs your approval to change the landing page and re-baseline its parity test.

## Not in L1
- Signup declarations, server-side enforcement and acceptance records: L2.
- Privacy requests and account closure: L3.
- Reporting, moderation and appeals: L4.
- Retention jobs: L5.
- Notifying members of policy changes: this needs L2 records and the notices work; `memberActionRequired` is stored now.
