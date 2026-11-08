# Ceempod Phase 2B: Engineering Readiness Assessment

**Date:** 7 November 2026
**Input:** *Ceempod application: Phase 2A design handoff, revision 3* (`CEEMPOD_APP_DESIGN_HANDOFF_REV3.md`, 252 lines)
**Repository assessed:** `odehagajizion/ceempod001-ai` (private), local clone `ceempod-landing-phase0/ceempod-landing`
**Nature of this document:** assessment and plan only. **No repository file was changed, no package installed, no database or Supabase project touched, nothing deployed** while it was written. It was first saved outside the repository, next to the design handoff; after approval, this copy was added to the repository (`docs/phase2/`) with Phase 2 batch A, unchanged apart from this sentence.

Labels:
- **[APPROVED]** decided in the handoff or an earlier phase.
- **[REC]** my engineering recommendation, awaiting your approval.
- **[UNRESOLVED]** a product or policy decision that is not made; nothing here invents an answer.
- **[LEGAL]** needs legal and safety review.
- **[OPS]** depends on operating decisions or external services.
- **[GAP]** something the handoff does not specify that engineering needs, found during this assessment.

---

## 0. Summary

**Verdict:** the repository is a clean, verified foundation, and the handoff is detailed enough to begin. **But only the first batches can start now.**
- **Can start after you approve this plan:** Batches A1–A3 (design-system primitives, the five-destination app shell, shared interaction patterns). They need no backend, no new dependency, and no unresolved policy.
- **Needs your approval before it can start:**
  - creating the **new** Supabase project, or a local-only database stack (G-1);
  - the backend dependencies (G-2).
- **Must stay blocked until decisions are made:**
  - exceptional context access ([LEGAL]);
  - age handling ([UNRESOLVED], a launch blocker);
  - retention jobs ([UNRESOLVED]);
  - protective-action duration ([UNRESOLVED]);
  - the 26 gaps listed in §3.

The most important ones are:
- **GAP-01 matching consent:** what the Pod Engine may read from a private profile.
- **GAP-03 protective-action effect:** what a protective action actually restricts.
- **GAP-05 skill-level rules:** how levels other than Demonstrated change.
- **GAP-12 applications:** what an "application" is.
- **GAP-23 notice vs appeal timing:** how the 7-day notice and the 14-day appeal interact.

**Build order:** the proposed order is broadly right, with five changes (§9.1):
1. Move the audit and access-log foundation into the first backend batch.
2. Ship report and block together with any messaging.
3. Build Guild **work queues** alongside each feature that needs them, and the Command Centre **analytics** later.
4. Treat Home as an aggregator built last, with first-use states built inside each area.
5. Do not let Founders manage members until the governance flow exists.

---

## 1. Repository inspection (verified on 7 November 2026)

Everything below was checked with commands in this session, not taken from earlier reports.

| Item | Verified state |
|---|---|
| Current branch / commit | `main` at `cf22d0330e52` ("Merge phase-1/nextjs: Phase 1 …") |
| Working tree | Clean. Untracked items are gitignored build output only: `.next/`, `node_modules/`, `next-env.d.ts`, `tsconfig.tsbuildinfo`. Running all checks left it unchanged. |
| Remote | `origin` = `https://github.com/odehagajizion/ceempod001-ai.git` (private: unauthenticated API returns 404) |
| Branch tracking | `main` → `origin/main`; `phase-1/nextjs` → `origin/phase-1/nextjs` |
| GitHub vs local | `main` cf22d03 = cf22d03; `phase-1/nextjs` 6b32004 = 6b32004; tag `baseline-original` → 0bd402b on both |
| Phase 0 preserved | Yes. Commits 0bd402b…2bd62f7 are ancestors of `main`; tag `baseline-original` present; Phase 0 static page kept unchanged in `legacy/static-landing/` |
| Phase 1 preserved | Yes. 73d92ee + 6b32004 merged into `main` at cf22d03 |
| Original GitHub history | Preserved as ancestors (ec8b463, 466820b, eb0209f via merge 3057215) |
| Old local folder | `Approved/ceempod-landing`: 11 commits behind `origin/main`, holds unpushed `fix/button-colours` (superseded). Not part of the platform. |
| **Pull-request status** | **Could not verify.** The repository is private, `gh` is not installed, the browser pane is not signed in to GitHub, and unauthenticated API calls return 404. GitHub normally marks a PR "merged" once its head commit is in the base branch, so a Phase 1 PR, if one was opened, should show as merged. Please confirm on GitHub. |
| GitHub settings (branch protection, Actions, secrets) | **Could not verify** (requires authenticated access) |

**Application structure (App Router):**

| Route group | Routes | State |
|---|---|---|
| `app/(marketing)` | `/` | Live landing page, pixel-identical to Phase 0 |
| `app/(auth)` | `/sign-up`, `/sign-in` | Placeholders, noindex |
| `app/(app)` | `/onboarding`, `/dashboard`, `/profile`, `/discover`, `/capability`, `/ventures`, `/community`, `/inbox`, `/guild` | Placeholders in `AppShell`, noindex, **unprotected** (no auth exists) |
| root | `app/layout.tsx`, `app/not-found.tsx` | Fonts (Google), metadata, tokens |

- **Route definitions:** a single registry in `lib/routes.ts` (`ROUTES`, `APP_NAV`), used by the shell, the placeholders and the route test.
- **CSS and tokens:**
  - `styles/landing.css` holds the Phase 0 CSS, scoped under `.lp`, plus the approved heading fix.
  - `styles/tokens.css` holds the `:root` `--cp-*` tokens, which duplicate the `.lp` values.
  - CSS Modules: `AppShell`, `PlaceholderPage`, `(auth)/auth.module.css` (also borrowed by `not-found.tsx`).
- **Reusable components:** `Logo`, `Icon`/`UserGlyph`, `IconSprite`, `AppShell`, `PlaceholderPage`. **There is no design-system layer yet:** no Button, Field, Dialog, Sheet, Tabs, etc. The landing sections are marketing-only.
- **Dependencies (exact):**
  - Runtime: next 16.4.5, react 19.3.1, react-dom 19.3.1.
  - Dev: typescript 5.9.3, eslint 9.39.5 (end-of-life), eslint-config-next 16.4.5, playwright 1.63.0, @axe-core/playwright 4.14.0, pixelmatch 7.0.0, pngjs 7.0.0, @types/node 22.20.5, @types/react 19.3.0, @types/react-dom 19.3.0.
  - **No** Supabase client, validation library, unit-test runner, Prettier, CI workflow, `proxy.ts`, or `.env` files. No code reads environment variables except the test harness (`TARGET`).
- **Tooling:** `tsconfig` is strict with `noUncheckedIndexedAccess`; ESLint core-web-vitals + TypeScript; `next.config.ts` sets 3 security headers and no CSP.

**Checks run now, on `main`:**

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `eslint .` | 0 problems |
| `next build` | 14/14 static pages (12 routes + `_not-found`, `_global-error`) |
| `tests/checks.mjs` | 47 passed, 0 failed, 0 warnings |
| `tests/visual.mjs` | 5/5 screenshots match |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit` (all) | 8 moderate entries, one advisory: GHSA-g3hv-75wg-m249 in `minimatch` 10.2.6, which only reaches the lint tooling |

**Not inspected / not available to me:**
- **The visual prototype canvas** (the "boards"). I only had the handoff markdown, so field lists, copy, visibility audience options and exact layouts are inferred from the text and must be confirmed against the boards.
- Real devices.
- GitHub settings.
- Any Supabase account. None was opened, by instruction.

---

## 2. What the handoff fixes, and what must change in the current code

| Current (Phase 1) | Handoff rev 3 [APPROVED] | Required change [REC] |
|---|---|---|
| App nav lists Dashboard, Discover, Capability, Ventures & Pods, Community, Inbox, Profile, Guild | Five destinations: **Home, Learn, Discover, My Pods, Inbox**; Community deferred | Rewrite `APP_NAV`; rename routes (`/dashboard`→`/home`, `/capability`→`/learn`, `/ventures`→`/pods`); keep `/community` as a deferred placeholder, not in the nav; permanent redirects from the old paths |
| `AppShell` placeholder: top bar and sidebar | Desktop, tablet **icon rail**, mobile **tab bar** and sheets, from one component set | New shell in batch A2 |
| `(app)` routes reachable by anyone | One account; role-dependent capabilities | Authentication in batch C1; until then the routes stay empty placeholders |
| Two token sources | Preserve existing CSS and tokens; CSS Modules for app | Merge into `tokens.css` with the byte-identical landing test as a guard (A1) |
| Google Fonts, no CSP | (not addressed in the handoff) | Self-host fonts and add a CSP before real users (R-17, R-18) |

---

## 3. Gaps found in the handoff [GAP]

None of these are answered here. Each one blocks the batch named in its last column.

| # | Gap | Why engineering needs it | Blocks |
|---|---|---|---|
| GAP-01 | **Matching consent.** Profiles are private by default, but the Pod Engine uses skills, goals and availability. May the engine read private fields? Is there an explicit matching opt-in? | Defines the engine's legal inputs and the RLS on profile fields | E3 |
| GAP-02 | What a Founder (or anyone) sees about a *suggested* member whose profile is private | Defines the data in the recommendation and confirmation screens | E3 |
| GAP-03 | **Effect of a temporary protective action.** What exactly is restricted: Pod access, messaging, new applications, visibility? | Cannot enforce a restriction that is not defined | G3 |
| GAP-04 | **Block** behaviour: direct messages only, or Pod threads too? What if both members share a Pod? Is the blocked member told? | Messaging RLS and UI | F3 |
| GAP-05 | How a level moves **Exploring → Practising**, and whether a level can ever go **down** (for example, when a "meets" review is reversed) | Skill-level event rules | D3 |
| GAP-06 | Definition of an **"actual conflict"** for reviewer assignment, and how a "declared link" is declared (no entity exists for it) | Server and database independence checks | D2, I |
| GAP-07 | What the **"scoped"** analytics access of Guild reviewer and Guild lead is scoped by (region? cohort? assignment?) | Analytics authorization | H2 |
| GAP-08 | Guild lead "remove a Pod member: yes": under what process (notice? appeal? second approver?) | Must not create a removal path without notice | G1 |
| GAP-09 | Entry points for Profile, Privacy, Review queue, Governance notices and Guild in a **five-destination** nav (avatar menu? role-gated item?) | Shell design | A2 |
| GAP-10 | **Account deletion / erasure** versus append-only audit and history | Data model and deletion flow | C (release) [LEGAL] |
| GAP-11 | Pod Engine **rule set**: the inputs, their weights, and the "unknowns" shown. The handoff requires explained suggestions but not the method. | The engine cannot be built without an approved rule set | E3 |
| GAP-12 | What an **"application"** is: a member applying to a venture, a venture proposal reviewed by the Guild, or both. Journey 6 reverses "applications". | Entity, states, permissions | E1, H3 |
| GAP-13 | How someone **becomes a Reviewer** or Guild role holder, and who grants or revokes roles | Role assignment | B2 ([OPS]) |
| GAP-14 | Anchor for the exceptional-access window: assumed to be the reported message (10 before and 10 after it). Please confirm. | Grant scope | I |
| GAP-15 | **Support threads:** who answers them (Guild operations unresolved) | Inbox support | F (support) |
| GAP-16 | Evidence **attachments**: files, links, text only? Size and type limits? | Storage, scanning, retention | D1 |
| GAP-17 | Who may read the **full audit trail** (beyond a member's own access log) | Audit read permissions | B3 |
| GAP-18 | **Region** for analytics filters: where it comes from (time zone? self-declared?) | Data collected at onboarding | C2, H2 |
| GAP-19 | Whether the **"No recent activity" list** (named individuals) is subject to filters or the cohort minimum | Avoid re-identifying small groups through the list | H2 |
| GAP-20 | **Message edit and delete** semantics, and their interaction with reports and grants | Message model | F1 |
| GAP-21 | Profile **visibility audiences** (for example private / Pod members / signed-in members): the exact options are on the boards, not in the text | Visibility enum | C3 |
| GAP-22 | Who creates **Ventures**: any member, who then becomes a Founder? Is approval required? | Founder role model | E1 |
| GAP-23 | **Removal timing:** the notice is 7 days but the appeal window is 14. Does an appeal filed before day 7 suspend the removal? What happens to an appeal filed on day 10, after the removal took effect (reinstatement)? | Removal state machine | G1 |
| GAP-24 | **"Workspace visit"** tracking for the activity measure: granularity, and the privacy-notice wording | Activity signals | B4, H2 |
| GAP-25 | Rate-limit **thresholds** for messages, reports and sign-in | Abuse controls ([OPS]) | C1, F |
| GAP-26 | Email **sender, provider and domain** for notifications | Notifications ([OPS]) | J |

---

## 4. Design-to-engineering mapping

Conventions:
- A **page** is a Server Component under `app/`. Feature UI lives in `features/<area>/components`, and server code in `features/<area>/server` (marked `server-only`).
- **Actions** are Server Actions, each performing authentication, authorization, validation, a database call and a structured result.
- **Entities** refer to §6.
- **States:** **L** loading (skeleton), **E** empty / first use, **X** error (retry plus support), **S** success (visible status plus a history entry).

**Accessibility requirements for every area** [APPROVED §8.9]:
- keyboard operable, with visible focus;
- `aria-live` status for changes;
- 4.5:1 text contrast;
- 44 px touch targets;
- never colour alone;
- one primary action per card on mobile;
- sheets and dialogs trap focus and return it when closed.

Area-specific additions are listed per row.

| Area | Proposed routes | Pages / layouts | Shared components | Server actions / APIs | Entities | Permissions | States | Area-specific a11y |
|---|---|---|---|---|---|---|---|---|
| **Sign up / in / reset** | `/sign-up`, `/sign-in`, `/reset-password`, `/reset-password/update`, `/auth/callback` (route handler) | `(auth)` layout | Field, PasswordField, FormError, Button, StatusMessage | `signUp`, `signIn`, `requestReset`, `updatePassword`, `signOut`; callback exchanges the code for a session | members (auth.users) | Public; rate-limited | L, X (generic credential errors), S ("check your email") | Errors linked with `aria-describedby`; no CAPTCHA unless approved |
| **Onboarding (5 steps)** | `/onboarding/[step]` (outside the shell) | Onboarding layout with Stepper | Stepper, Field, ChipSelect, TimeZoneSelect, PrivacyNote | `saveOnboardingStep`, `completeOnboarding` | members, profiles, profile_field_visibility, (matching_consent: GAP-01) | Own account only | L, X, S; resume at the last step | Step progress announced; Back keeps entries |
| **Shell** | wraps `(app)` | `(app)/layout.tsx`: verifies the session (DAL), loads roles | AppShell (Sidebar / IconRail / TabBar), AccountMenu, SkipLink | `getViewer()` (DAL) | members, role_assignments | Signed in | L | Landmarks; current page via `aria-current` |
| **Home** | `/home` | Home page | Card, PodUpdateList, NextStepCard, EmptyState | queries only: `getHomeSummary()` | aggregates over pods, evidence, notifications | Own data | L, E (no Pod / no goal: next step), X | Headings per card |
| **Learn** | `/learn`, `/learn/goals/[goalId]`, `/learn/evidence/new`, `/learn/evidence/[id]` | Learn layout (tabs on mobile) | GoalCard, ActivityList, EvidenceForm, StatusChip (Completed / Reviewed distinct), HistoryTimeline | `createGoal` (one active goal), `submitEvidence`, `editEvidence` (until reviewed) | learning_goals, pathways, activities, evidence, skill_level_events | Own evidence; reviewer sees assigned evidence only | L, E (no goal), X, S (Completed, review pending) | Status uses text plus icon |
| **Evidence review** (Reviewer) | `/review`, `/review/[assignmentId]` | Review layout | RubricForm (4 criteria), DecisionPicker, FeedbackField, ConfirmDialog, ReviewerOpsPlaceholder | `sendReview` (blocked until 4 ratings and a decision), `addReviewCorrection` (append-only) | review_assignments, reviews, review_corrections, rubrics | Assigned reviewer only; conflict check on the server | L, E (no assignments), X, S (sent; member sees it immediately) | Rubric is a radio group per criterion |
| **Appeal** (member) and appeal decision | `/learn/evidence/[id]/appeal`; Guild: `/guild/reviews/appeals/[appealId]` | — | AppealForm, ConfirmDialog, HistoryTimeline | `fileAppeal`, `decideAppeal` | appeals, skill_level_events | Member: own; decider: independent appeal reviewer (≠ original reviewer; conflict check) | S ("under appeal"; level never reduced while pending) | — |
| **Discover** | `/discover`, `/discover/tasks/[id]`, `/discover/ventures/[id]` | Discover layout (filters in a sheet on mobile) | FilterSheet, TaskCard, VentureCard | `applyToVenture` (GAP-12), `startBeginnerTask` | ventures, tasks, applications (GAP-12) | Signed in; venture data public within the app | L, E, X | Filter results count announced |
| **My Pods** (first use + list) | `/pods` | Pods page | SuggestionCard (reasons, unknowns), EmptyState | `respondToSuggestion` (accept / ask for changes / decline) | recommendations, recommendation_responses | Own suggestions | E = Pod Engine suggestions [APPROVED] | Reasons as a list, not tooltip-only |
| **Pod workspace** | `/pods/[podId]`, `/pods/[podId]/tasks`, `/pods/[podId]/members` | Pod layout (tabs) | TaskBoard (accessible list fallback), CheckInForm, MemberList, ConsequentialAction | `createTask`, `updateTask`, `submitCheckIn`, `confirmMember` (Founder), `referConductConcern`, `sendRemovalNotice` / `withdrawRemovalNotice` (Founder; only after G1) | pods, pod_memberships, tasks, check_ins | Pod members only; Founder actions only for the Pod's Founder | L, E, X, S | Drag-and-drop must have a keyboard alternative |
| **Pod Engine** (Founder view) | `/pods/[podId]/suggestions` | — | SuggestionCard, ExplanationPanel | `confirmSuggestedMember` | recommendations | Founder of that Pod; content limited by GAP-01/02 | L, E, X | — |
| **Inbox** | `/inbox`, `/inbox/[conversationId]` | Inbox layout (list/detail; stacked on mobile) | ThreadList, MessageList, Composer, ReportSheet, BlockDialog | `sendMessage` (rate-limited), `startDirectConversation`, `blockMember`, `reportMessage` | conversations, conversation_participants, messages, blocks, reports | Participants only (RLS) | E = Inbox welcome [APPROVED]; L, X; S | New messages announced politely; composer label |
| **Report handling** (safety reviewer) | `/guild/reports`, `/guild/reports/[id]` | Guild layout | ReportedMessageView (single message), OutcomeForm | `assignReport` ([OPS]), `recordReportOutcome` | reports, report_events | Assigned Guild safety reviewer; **that message only** | L, E, X, S (reporter and reported member told) | — |
| **Exceptional access** (6 stages) | `/guild/access/requests/new`, `/guild/access/requests/[id]`, `/guild/access/[grantId]`, member notice in Inbox / notifications | Guild layout | AccessRequestForm, ApprovalPanel, WindowedMessageView (no copy/export), CountdownBanner, CloseNowButton | `requestAccess`, `decideAccess`, `openGrant`, `closeGrant` | access_grants, audit_events, notifications | Safety reviewer A requests; independent safety reviewer B approves | **Not built until [LEGAL]** (§10) | Countdown announced; read-only view |
| **Privacy settings + access log** | `/settings/privacy`, `/settings/access-log` | Settings layout | VisibilityControl ("who can see this"), ConfirmDialog, AccessLogList | `setFieldVisibility` (confirm, record) | profile_field_visibility, audit_events → access_log_entries view | Own only | L, E (no access yet), X, S ("Saved", who can now see it) | Table with caption; dates in the member's time zone |
| **Profile** | `/profile` (own), `/members/[memberId]` (others) | Profile layout (tabs) | ProfileHeader, SkillLevelBadge, PortfolioList, PrivacyBadge | `updateProfile` | profiles, profile_field_visibility, skill_level_events, evidence | Field-level visibility enforced in RLS; private by default | L, E, X, S | — |
| **Governance (member side)** | `/notices`, `/notices/[caseId]` | Settings or notices layout | NoticeCard, AppealForm, HistoryTimeline (Superseded marker) | `acceptRemoval`, `appealRemoval`, `appealProtectiveAction` | removal_notices, removal_appeals, protective_actions, supersessions | Subject member only | S (effective date, appeal deadline) | Deadlines in text, not colour |
| **Governance (Guild side)** | `/guild/cases`, `/guild/cases/[id]`, `/guild/reversals/[id]` | Guild layout | CaseHeader, DecisionForm, SecondApproverPanel | `decideRemovalAppeal`, `recordProtectiveAction` (GAP-03), `requestReversal`, `approveReversal` | conduct_referrals, protective_actions, reversals, supersessions | Guild reviewer (outside the Pod) decides appeals; lead approves reversals; requester ≠ approver | L, E, X, S | — |
| **Guild Command Centre** | `/guild`, `/guild/people`, `/guild/reviews`, `/guild/applications` | Guild layout (role-gated) | CohortSafeFilters, SuppressedValue ("hidden: fewer than 10"), MeasureCard, DirectoryTable | analytics SQL functions (suppressed), `assignReviewer` | analytics functions, activity_signals, role_assignments | Guild roles, "scoped" (GAP-07) | L, E, X; suppression state | Charts have table equivalents |
| **Community** | `/community` | Placeholder | PlaceholderPage | none | none (kept in the architecture) | — | Deferred | — |

---

## 5. Architecture assessment

### 5.1 Layers and where each rule is enforced [REC]

1. **Database (Postgres, new Supabase project):** the **source of truth for authorization.**
   - Row Level Security on every table in the exposed schema.
   - CHECK and UNIQUE constraints.
   - Triggers for state transitions, immutability and independence checks.
   - `SECURITY DEFINER` functions for multi-step privileged operations. Each function performs its own checks against `auth.uid()` and has a fixed `search_path`.
2. **Server data-access layer (DAL):** `server-only` modules.
   - Read the session and call the database **as the user**.
   - Map the permission matrix to typed checks so the UI fails early.
   - This layer is **defence in depth, never the only check.**
3. **Server Actions:** every action authenticates, authorizes via the DAL, validates input and returns minimal data.
   - Next.js 16 docs (`data-security.md`): server actions are reachable by direct POST.
4. **Proxy (`proxy.ts`):** session refresh and optimistic redirects only. The Next.js docs say not to rely on it for security.
5. **UI:** hides what the viewer cannot do. It never decides anything.

### 5.2 Preventing privileged code from bypassing privacy [REC]
This is the central risk: Supabase's `service_role` key **bypasses RLS**.
- **No service-role client in any request path.**
  - Pages, layouts and actions use a per-request client carrying the user's session, so RLS always applies.
  - The service-role key exists only in background jobs: the email outbox sender, and later retention jobs.
  - Those jobs run as separate code with a lint rule that forbids importing the admin client under `app/` or `features/*/components`.
- **Privileged operations are database functions, not elevated clients.**
  - Example: "approve exceptional access" is a `SECURITY DEFINER` function. It checks the caller's role, independence, state and audit write inside one transaction.
  - The application can call it but cannot skip its checks.
- **Message bodies:**
  - Guild roles get **no** table privilege that reaches `messages` except through RLS predicates (participant / single reported message / open grant window).
  - There is no "admin view" of messages, and no search function for Guild [APPROVED §8.13].
- **Separate schemas:**
  - `public` (exposed, all RLS);
  - `private` (helper tables and functions, not exposed by the API);
  - `audit` (append-only, insert via functions only).
- **No raw member rows to analytics:** analytics are returned only by functions that apply suppression before returning.
- **Logs:**
  - The structured logger drops `body`, `justification` and free-text fields by default.
  - Message bodies are never logged [APPROVED §8.6].
  - Error tracking (when added) must scrub request bodies.
- **Next.js-specific:**
  - App routes render dynamically with no shared caching of personalized data.
  - Responses send `Cache-Control: private, no-store`.
  - Consider `experimental.taint` for message and grant objects so they cannot be passed to client components by mistake.
- **Realtime (if used later):**
  - Database change subscriptions must be verified to respect RLS for every role, including Guild.
  - Recommend **no realtime for messages at MVP** (poll or refresh on action) until tested.

### 5.3 Specific capabilities

| Capability | Approach [REC] | Must be enforced in |
|---|---|---|
| **One account, one shell** | `members.id = auth.users.id`; roles in `role_assignments` (many per member, time-bounded) [APPROVED: roles separate from account]; Founder is a **relationship** (Pod membership role), not a global role | DB (RLS reads role_assignments via a `private.has_role()` helper), DAL |
| **Member / Founder / Reviewer / Guild** | Matrix in §7; `has_role(role)` and `is_pod_founder(pod)` SQL helpers used by policies | DB + server |
| **Profile privacy** | `profile_field_visibility` rows per field, default **private** (no row = private) [APPROVED]; reads of other members' profiles go through a view or function that returns only fields visible to the viewer | DB (RLS + view), not the UI |
| **Matching consent** | **Blocked by GAP-01.** Design so the Pod Engine reads only through a `matching_inputs` view that applies the consent rule, whatever it turns out to be | DB |
| **Learning goals and evidence** | One active goal: partial unique index; evidence state machine trigger; edit allowed only while `completed` and unassigned / unreviewed | DB |
| **Review rubrics** | Rubric versions immutable once used; review row immutable; corrections are new rows [APPROVED]; send blocked until 4 ratings + decision (CHECK + server) | DB + server |
| **Independent appeals** | `appeals.decider_id <> reviews.reviewer_id` plus no declared link (GAP-06) — trigger; original review kept | DB |
| **Skill levels** | Append-only `skill_level_events`; each event must reference a "meets" review or an upheld appeal [APPROVED]; trigger rejects any decrease while an appeal is open [APPROVED]; Exploring/Practising rules: GAP-05 | DB |
| **Ventures and Pods** | Venture → Pods → memberships; Founder actions limited to their Pods; **no pause/remove-now path exists for Founders** [APPROVED] (no function, no policy) | DB + server |
| **Pod Engine** | Deterministic, explainable rules over the consent-filtered view; store inputs (as references), reasons, unknowns and engine version per recommendation; no AI model at MVP | Server (computation), DB (inputs view) |
| **Messaging** | Participants-only RLS; `seq` per conversation for windowing; rate limits | DB |
| **Reporting** | Report references exactly one message; assigned safety reviewer reads that message via a policy that matches `reports.message_id` | DB |
| **Blocking** | `blocks` table; effect per GAP-04 | DB |
| **Audit events** | `audit.events` append-only: INSERT only through functions; UPDATE / DELETE / TRUNCATE revoked from every API role **including `service_role`**; plus a trigger that raises an error on update or delete; corrections are new events referencing the earlier one [APPROVED] | DB |
| **Access log** | `access_log_entries` view over audit events where `subject_member_id = auth.uid()`, exposing who, what, why and when [APPROVED] | DB |
| **Guild analytics and suppression** | SQL functions compute every cell; any cell, total or chart series under 10 → null, plus **complementary suppression** so no hidden cell can be derived from totals [APPROVED]; the threshold applies to every filter combination; tests include adversarial differencing | DB |
| **Governance and protective actions** | State machines as triggers; second-approver CHECK (`requested_by <> approved_by`); "Superseded" recorded as a new `supersessions` row, never an update; protective-action effect blocked by GAP-03; duration blocked [UNRESOLVED] | DB + server |
| **Exceptional access** | §6.4; **not built until [LEGAL]** | DB |

**Honest limit on immutability:** revoking privileges and adding triggers stops every application role, including `service_role`. It does **not** stop the database owner or superuser, who can disable triggers. Full tamper evidence needs either a hash chain on events or export to write-once storage. That export depends on **retention** [UNRESOLVED] and is [OPS]. The handoff's "no update or delete for any role, including administrators" can therefore be met for every application and admin role, but not against the database owner. **This needs your acknowledgement.**

---

## 6. Data model proposal (indicative; not created)

### 6.1 Entity relationship overview

```
auth.users 1─1 members 1─1 profiles 1─* profile_field_visibility
members 1─* role_assignments           members *─* members via declared_links (conflicts)
members 1─* learning_goals *─1 skills;  skills 1─* pathways 1─* activities *─1 rubrics
members 1─* evidence *─1 learning_goals, *─0..1 activities, *─0..1 tasks
evidence 1─* review_assignments 1─0..1 reviews 1─* review_corrections
reviews 1─* appeals;  skill_level_events *─1 members, *─1 skills, *─1 (reviews | appeals)
members 1─* ventures (founder) 1─* pods 1─* pod_memberships *─1 members
pods 1─* tasks, 1─* check_ins;  members 1─* recommendations *─1 pods/ventures; recommendations 1─* recommendation_responses
ventures 1─* applications (GAP-12)
conversations 1─* conversation_participants *─1 members;  conversations 1─* messages (seq)
messages 1─* reports;  members *─* members via blocks
reports 1─* access_grants (LEGAL) ─1 conversations, anchor message
pod_memberships 1─* removal_notices 1─* removal_appeals
conduct_referrals 1─* protective_actions 1─* protective_action_appeals
reversals ─ target (polymorphic: application, review, decision);  supersessions (old_entry → new_entry)
audit.events (append-only) ← every consequential action;  access_log_entries = view(audit.events)
notifications, email_outbox;  activity_signals (daily, minimal)
```

### 6.2 Tables

Columns are indicative. Every table has `id uuid` and `created_at timestamptz default now()`.

| Table | Key columns | Owner | Access boundary | Immutable? | Indexes |
|---|---|---|---|---|---|
| members | id (= auth uid), time_zone, locale, onboarding_completed_at, status | member | self; others via profile view | no | pk |
| profiles | member_id, display_name, headline, bio, interests, availability | member | field-level via visibility | no | pk |
| profile_field_visibility | member_id, field, audience (GAP-21) | member | self write; read by the policy engine | history in audit | (member_id, field) unique |
| matching_consent | member_id, state, changed_at | member | self; engine via view | changes audited | pk — **GAP-01** |
| role_assignments | member_id, role (reviewer, guild_reviewer, guild_safety_reviewer, guild_lead), granted_by, granted_at, revoked_at, revoked_by | Guild lead ([OPS] GAP-13) | members read own; Guild leads read all | revoke = set revoked_at once; audited | (member_id, role) where revoked_at is null |
| declared_links | member_id, other_member_id, kind, declared_at, ended_at | member / Guild | used by independence checks | ended, not deleted | (member_id), (other_member_id) — **GAP-06** |
| skills, pathways, activities, rubrics | catalog; rubrics(version, criteria[4]) | Guild / content | read: signed in | rubric immutable once used | — |
| learning_goals | member_id, skill_id, status | member | self; assigned reviewer (goal context) | no | unique (member_id) where status = 'active' |
| evidence | member_id, goal_id, activity_id?, task_id?, state, content, submitted_at | member | self; assigned reviewer; appeal decider | content locked after review starts | (member_id, state), (goal_id) |
| review_assignments | evidence_id, reviewer_id, assigned_by, conflict_result, repeated_warning, state | Guild | reviewer: own; Guild | append + state | (reviewer_id, state), unique open per evidence |
| reviews | assignment_id, evidence_id, reviewer_id, ratings[4], decision (meets, not_yet, more_info), feedback, sent_at | reviewer | member (own evidence), reviewer, appeal decider | **yes** | (evidence_id) |
| review_corrections | review_id, author_id, text | reviewer | as reviews | **yes** | (review_id) |
| appeals | evidence_id, review_id, member_id, reason, decider_id, decision, decided_at, state | member / decider | member, decider, Guild | decision fields set once | (state), (decider_id) |
| skill_level_events | member_id, skill_id, from_level, to_level, review_id or appeal_id (one required) | system via function | member; profile view per visibility | **yes** | (member_id, skill_id, created_at desc) |
| ventures | founder_id, title, status | Founder | signed in (public within app) | no | (status) — **GAP-22** |
| applications | venture_id, applicant_id, state … | — | — | — | **GAP-12** |
| pods | venture_id, name, status | Founder | members of the Pod | no | (venture_id) |
| pod_memberships | pod_id, member_id, role (founder, member), state, joined_at, ended_at | system | Pod members | state machine | unique (pod_id, member_id) where active |
| tasks, check_ins | pod_id, … | Pod members | Pod members | no | (pod_id, state) |
| recommendations | for_member_id, pod_id / venture_id, inputs (refs), reasons, unknowns, engine_version, state | system | that member; that Pod's Founder (fields per GAP-02) | inputs, reasons and version immutable | (for_member_id, state) |
| recommendation_responses | recommendation_id, responder_id, response, note | member / Founder | as above | **yes** | (recommendation_id) |
| conversations | kind (pod, direct, support), pod_id? | system | participants | no | (pod_id) |
| conversation_participants | conversation_id, member_id, joined_at, left_at | system | participants | no | (member_id), (conversation_id) |
| messages | conversation_id, seq, sender_id, body, created_at | sender | participants; reported-message rule; grant window rule | edit/delete per GAP-20 | **unique (conversation_id, seq)**, (sender_id) |
| blocks | blocker_id, blocked_id, ended_at | member | blocker | ended, not deleted | unique active pair |
| reports | message_id, reporter_id, reported_member_id, concern, state, assigned_reviewer_id, outcome | reporter / Guild | reporter (own), assigned safety reviewer | outcome set once; events appended | (state), (assigned_reviewer_id) |
| access_grants | report_id, conversation_id, anchor_message_id, reason_category, justification, requested_by, approved_by, decision, decided_at, opened_at, expires_at (= opened_at + 24 h, generated), closed_at, closed_by, open_audit_event_id (NOT NULL once open) | Guild safety | requester, approver; conversation members get a notice | no update after close or expiry | (conversation_id, opened_at), (requested_by), (approved_by) — **[LEGAL]** |
| removal_notices | membership_id, founder_id, reason_category, reason_text, sent_at, effective_at (sent_at + 7 days), withdrawn_at, state | Founder | Founder, subject member, deciding Guild reviewer | state machine | (state, effective_at) — **GAP-23** |
| removal_appeals | notice_id, member_id, reason, decider_id, decision | member / Guild | as above | decision once | (state) |
| conduct_referrals | pod_id, referred_by, subject_member_id, description, state | referrer | referrer (status), Guild | events appended | (state) |
| protective_actions | referral_id, subject_member_id, recorded_by, reason, review_due_at (required input; **no default or maximum**, [UNRESOLVED]), effect (GAP-03), state | Guild | subject member (with reason and appeal route), Founder (told), Guild | state machine | (subject_member_id, state) |
| reversals | target_type, target_id, requested_by, reason, approved_by, decision | Guild reviewer / lead | Guild; affected member sees the outcome | decision once; CHECK requester ≠ approver | (state) |
| supersessions | old_entry_type, old_entry_id, new_entry_id, reversal_id | system | as target | **yes** | (old_entry_type, old_entry_id) |
| audit.events | occurred_at, actor_id, actor_roles (snapshot), action, subject_member_id, target_type, target_id, reason, metadata (no bodies), corrects_event_id, request_id | system | INSERT via functions; read: own via view; full trail GAP-17 | **yes** (§5.3 limit) | (subject_member_id, occurred_at), (target_type, target_id), (action, occurred_at) |
| notifications | member_id, kind, refs, read_at | system | self | no | (member_id, read_at) |
| email_outbox | notification_id, to, template, state, attempts | system (job) | service job only | no | (state) — **GAP-26** |
| activity_signals | member_id, kind (sign_in, workspace_visit, contribution, learning_step), day | system | analytics functions only | yes (daily) | (day, kind), (member_id, day) — **GAP-24** |

### 6.3 State transitions (from handoff §8.4, enforced by trigger with an allowed-transition table)
- **Evidence:**
  - draft → completed → in_review → reviewed (meets, not_yet, more_info) → appealed → appeal_decided.
  - "more_info" → completed (resubmission): **to confirm**.
- **Removal:**
  - drafted → notice_sent → (member_accepted | member_appealed → appeal_decided) → effective;
  - notice_sent → withdrawn (before effective_at).
  - Ordering relative to the 14-day appeal: **GAP-23**.
- **Conduct referral:** referred → protective_action_recorded → under_review → closed.
- **Reversal:** requested → approved | rejected. On approval, a supersession row is created.
- **Exceptional access:**
  - requested → approved | refused; approved → open (audit first) → closed_early | expired.
  - No extension. Expiry is **computed** (`now() >= expires_at`), so it needs no job [APPROVED: stops with no manual step].
- **Report:** received → reviewed → closed (reporter and reported member notified).
- **Recommendation:** suggested → accepted | changes_requested | declined → confirmed by Founder | expired (expiry rule: **to confirm**).

### 6.4 Exceptional access design (for later, [LEGAL])
- **Message visibility rule** for a Guild safety reviewer: rows where an `access_grants` row exists with
  - `grantee` = requester (or approver: **to confirm** who reads);
  - the same `conversation_id`;
  - state open;
  - `now() < expires_at`;
  - `closed_at is null`;
  - `messages.seq between anchor.seq − 10 and anchor.seq + 10`.
- **Opening the grant:** one `SECURITY DEFINER` function inserts the audit event, then sets `open_audit_event_id` and `opened_at` in the same transaction. A constraint makes state `open` impossible without `open_audit_event_id` [APPROVED: audit before access].
- **Approval checks:** CHECK `approved_by <> requested_by`. A trigger rejects approval if either person is a conversation participant or has a declared link with any participant [APPROVED].
- **The windowed view** has no export or copy tools [APPROVED]. That is UI only; it cannot prevent screenshots, which needs acknowledging.

### 6.5 Retention dependencies [UNRESOLVED / LEGAL]
**No deletion or retention job is built.** Every one of these depends on retention periods:
- messages
- reports
- access grants
- audit events
- evidence and attachments
- notifications and the email outbox
- activity signals
- ended memberships
- deleted accounts (GAP-10)

Schema rule [REC]: every table has `created_at`, so retention can be added later without migrating data.

---

## 7. Permission matrix (proposed enforcement)

Roles follow handoff §8.2 [APPROVED]. **R** = RLS, **C** = DB constraint or trigger, **F** = DB function, **S** = server DAL / action check, **U** = UI only (never sufficient alone).

| Capability | Member | Reviewer | Founder (own Pods) | Guild reviewer | Guild safety reviewer | Guild lead | Enforced by |
|---|---|---|---|---|---|---|---|
| Own profile, settings, privacy | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | R, S |
| View another member's field | per that field's visibility | per visibility | per visibility (+ GAP-02) | per visibility | per visibility | per visibility | R (view), S |
| See Pod workspace | own Pods | ✖ | own Pods | ✖ | ✖ | ✖ | R |
| Submit / edit evidence | own (until reviewed) | — | — | — | — | — | R, C |
| Review assigned evidence | ✖ | assigned only | ✖ | ✖ | ✖ | ✖ | R, C (assignment), S |
| Set skill level | ✖ | via review only | ✖ | ✖ | ✖ | ✖ | F, C |
| File appeal | own | — | — | — | — | — | R, C |
| Decide evidence appeal | ✖ | independent, if designated ([OPS]) | ✖ | ✔ (independent) | ✖ | ✔ | C (independence), S |
| Assign reviewers | ✖ | ✖ | ✖ | ? | ✖ | ? | [OPS] GAP-13 |
| Remove Pod member (ordinary, with notice) | ✖ | ✖ | ✔ | decides appeals | ✖ | ✔ (process GAP-08) | F, C |
| Pause / remove immediately | ✖ | ✖ | **never** | ✖ | ✖ | ✖ | no function exists |
| Refer conduct concern | ✔ | ✔ | ✔ | n/a | n/a | n/a | R, S |
| Record protective action | ✖ | ✖ | **never** | ✔ | ✔ | ✔ | F, C |
| See reported message | reporter (own) | ✖ | ✖ | ✖ | assigned report, that message only | ✖ | R |
| Request exceptional access | ✖ | ✖ | ✖ | ✖ | ✔ (requester) | ✖ | F — [LEGAL] |
| Approve exceptional access | ✖ | ✖ | ✖ | ✖ | ✔ (different, independent) | ✖ | F, C — [LEGAL] |
| Request reversal | ✖ | ✖ | ✖ | ✔ | ✖ | — | F |
| Approve reversal | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ (≠ requester) | F, C |
| Aggregate analytics | ✖ | ✖ | ✖ | scoped (GAP-07) | ✖ | scoped (GAP-07) | F (suppression), S |
| "No recent activity" list | ✖ | ✖ | ✖ | scoped? | ✖ | scoped? | GAP-07/19 |
| Browse private conversations | own only | ✖ | own only | **never** | **never** | **never** | R |
| Read own access log | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | R (view) |
| Read full audit trail | ✖ | ✖ | ✖ | ? | ? | ? | GAP-17 |
| Grant or revoke roles | ✖ | ✖ | ✖ | ✖ | ✖ | ? | GAP-13 |

Testing [REC]: generate one database test per matrix cell (allowed **and** denied), run against a seeded local database in CI. A denied cell without a passing test is a release blocker.

---

## 8. Security risk register

| ID | Risk | L / I | Mitigation [REC] | Batch |
|---|---|---|---|---|
| R-01 | Service-role client used in a request path bypasses RLS and privacy | M / **Critical** | §5.2: no admin client under `app/`; lint rule; code review checklist; DB functions for privileged work | B1 onward |
| R-02 | RLS policy error exposes messages or private fields | M / Critical | Policy tests per matrix cell; deny-by-default; peer review of every policy; no `USING (true)` | B1 onward |
| R-03 | Server Action invoked directly without authorization | M / High | Every action uses DAL `requireViewer()` + capability check; tests that call actions as the wrong role | C onward |
| R-04 | IDOR via route params (`/pods/[id]`) | M / High | Queries as the user (RLS); 404 rather than 403 to avoid revealing existence | all |
| R-05 | Personalized data cached and served to another user | L / High | Dynamic rendering for `(app)`; `private, no-store`; no shared cache of user data | A2, C |
| R-06 | Message bodies in logs, errors or email | M / High | Scrubbing logger; email templates with no bodies; error tracking scrubbing | F, J |
| R-07 | Analytics re-identification (small cells, differencing, repeated queries) | M / High | Suppression in SQL with complementary suppression; adversarial tests; no exports until reviewed | H |
| R-08 | Exceptional access misuse or collusion | L / Critical | Two independent reviewers, audit first, member notice, 24 h hard expiry, window ±10; legal review; periodic audit of grants [OPS] | I |
| R-09 | Audit tampering by the database owner | L / High | Revoke + trigger; hash chain or write-once export ([OPS], retention) | B3 |
| R-10 | Account takeover (Guild roles especially) | M / High | Rate-limited sign-in (GAP-25), email verification, strong password policy; **MFA for all Guild roles [REC, needs approval]**; session timeout for Guild | C1 |
| R-11 | Under-18 users without an age policy | M / High | **Launch blocker** [UNRESOLVED]; no age logic invented; no public launch before a decision | release |
| R-12 | Protective actions without a duration limit | M / Medium | Required review-due field, no default or maximum, review reminder [UNRESOLVED duration] | G3 |
| R-13 | Pod Engine bias or opaque suggestions | M / Medium | Deterministic, versioned rules; reasons and unknowns stored; human accept/confirm; fairness review of the rule set (GAP-11) | E3 |
| R-14 | Spam and harassment via messages or reports | M / Medium | Rate limits, block, report; report-abuse throttles | F |
| R-15 | Evidence attachments carrying malware or personal data | M / Medium | Decide GAP-16; storage RLS; type and size limits; scanning [OPS] | D1 |
| R-16 | Dependency supply chain (new packages) | M / Medium | Minimal dependencies, pinned versions, lockfile, `npm audit` in CI, review before adding | G-2 |
| R-17 | No CSP | M / Medium | CSP per Phase 1 B2 (static policy for marketing, nonce for `(app)`) | C |
| R-18 | Google Fonts leaking visitor IPs | H / Medium (legal) | Self-host fonts with `next/font` (no new dependency) | A1 |
| R-19 | Clock and time-zone errors in deadlines (7 / 14 days, 24 h) | M / Medium | All deadlines computed in the DB in UTC; display in the member's time zone; tests around DST and day boundaries | G, I |
| R-20 | Realtime channels bypassing intended access | L / High | No realtime for messages at MVP; verify before enabling | F |
| R-21 | Email spoofing or deliverability | M / Medium | SPF / DKIM / DMARC on the sending domain [OPS] | J |
| R-22 | Scope growth toward social features | M / Medium | §11 list; Community stays deferred | all |

---

## 9. Build sequence

### 9.1 Assessment of the proposed order
Your proposed order (1 foundation … 10 release) is **sound in direction.** I recommend five changes:
1. **Audit, access log, roles and declared links move into the foundation** (handoff §8.11 step 1 agrees). Every later feature writes audit events and runs independence checks, so building them later would mean retrofitting.
2. **Report and block ship in the same batch as messaging, never after it.** Pod workspaces contain Pod threads, so the messaging core must come **before or with** Pods, not after Home.
3. **Guild work queues are built with the feature that needs them:** review assignment with Learn, report triage with Inbox, removal appeals with governance. The **Command Centre analytics** stay late. Otherwise evidence and reports would pile up with no one able to act.
4. **Governance removal comes immediately after Pods, before any pilot.** Until then Founders get **no** removal action at all. That is consistent with "a Founder has no action that removes without notice".
5. **Home is an aggregator, built after its sources.** First-use states (My Pods suggestions, Inbox welcome) are built inside their own batches. A minimal Home ("your next step") ships with the shell.

Two cross-cutting tracks run from the start: **activity signals** (needed later for analytics) and **accessibility and responsive testing** in every batch, with a final pass at release.

### 9.2 Gates
| Gate | What | Needed before |
|---|---|---|
| G-0 | Approve this plan; answer or defer each GAP | any batch |
| G-1 | Approve **creation of a brand-new Supabase project** (owner, region, plan), or start with a **local-only** database (Supabase CLI + Docker, no cloud project) [REC: local-first] | B1 |
| G-2 | Approve dependencies: `@supabase/supabase-js`, `@supabase/ssr`, a validation library (e.g. `zod`), Supabase CLI (dev), a unit/integration test runner (e.g. `vitest`), Prettier; later an email provider SDK [OPS] | B1 |
| G-3 | Legal pages (privacy notice, terms), age policy, data-processing decisions | any real (non-test) user |
| G-4 | [LEGAL] review of exceptional access | batch I |
| G-5 | Retention periods decided | retention jobs |
| G-6 | Reviewer and Guild operations defined ([OPS]) | D2 at scale, F support, H |
| G-7 | Deployment approval (and Vercel decision) | any hosted environment |

### 9.3 Batches and acceptance criteria
Each batch is a separate PR, independently testable, with typecheck, lint, build, existing checks and visual tests green, plus its own tests.

**A. Foundation, no backend** (can start after G-0)

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **A1 Design system primitives** | Merge tokens into `tokens.css` (landing references it); self-host fonts via `next/font` (one approved re-baseline); Button, Field, Textarea, Select, Checkbox, RadioGroup, Dialog / ConfirmDialog, Sheet, Tabs, Badge / StatusChip, Card, Skeleton, EmptyState, ErrorState, LiveRegion, Avatar | Landing screenshots unchanged except the approved font re-baseline; each component has an a11y test (axe 0 serious, keyboard path, focus return) and is shown on a noindex `/design` route; 44 px targets; no Google Fonts requests |
| **A2 App shell and routes** | Five-destination shell (sidebar / icon rail / tab bar); route renames with redirects; account menu (GAP-09); role-gated Guild entry (hidden; no roles yet); placeholders | Nav shows exactly Home, Learn, Discover, My Pods, Inbox; Community not in nav; old paths redirect (308); shell passes axe at 1440 / 768 / 390; `aria-current` correct; no horizontal overflow at 12 widths |
| **A3 Interaction patterns** | ConsequentialAction (explain → confirm → status → history), HistoryTimeline with a Superseded marker, StatePanel (L / E / X / S), ReviewerOpsPlaceholder and UnresolvedPolicyPlaceholder | Storybook-like demos on `/design`; confirmation cannot be skipped by keyboard; status announced via live region; unit tests for the state logic |

**B. Data and security foundation** (after G-1, G-2)

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **B1 Database tooling** | Local database, migrations folder, schema conventions (`public` / `private` / `audit`), seeded test data, database test harness, CI workflow (Phase 1 B4 + DB tests), env handling (`.env.example`, no secrets committed) | `npm run db:test` runs in CI; a deny-by-default test proves an anonymous and a signed-in user read nothing from a new table; no service-role key in any `app/` import (lint rule passes and fails correctly) |
| **B2 Identity and roles** | members, profiles skeleton, role_assignments, declared_links, `has_role()` helpers, DAL `getViewer()` | A member holds several roles; revoked roles stop working immediately; DAL and RLS agree for every role in a matrix test |
| **B3 Audit and access log** | `audit.events` + insert function, immutability, `access_log_entries` view | UPDATE / DELETE / TRUNCATE fail for anon, authenticated and service_role; a correction is a new event referencing the old; a member sees only events about themselves |
| **B4 Activity signals** | Daily minimal signals (sign-in, workspace visit) per GAP-24 | One row per member, kind and day; not readable by any member or Guild role directly |

**C. Authentication, onboarding, profile, privacy**

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **C1 Auth** | Sign up, sign in, reset, sign out, callback; `proxy.ts` session refresh; rate limits (GAP-25); age-gate **placeholder** only | `(app)` routes redirect when signed out **and** the DAL rejects data access without a session; generic error messages; rate limit triggers; no age rule implemented |
| **C2 Onboarding** | 5 steps, time zone (any country allowed), resume | Any time zone accepted; times shown in the member's zone; completing onboarding is audited |
| **C3 Profile and privacy** | Profile edit, field visibility (GAP-21), "who can see this" | **A new profile is private** (test as another member: no fields); each visibility change requires confirmation, shows "Saved", and writes an audit event |
| **C4 Access log** | `/settings/access-log` | A member sees who viewed or changed what and why, in their time zone; cannot see others' entries (RLS test) |

**D. Learning goals, evidence and review**

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **D1 Goals and evidence** | One active goal, activities, evidence submit and edit (GAP-16) | Second active goal rejected by the database; evidence shows "Completed, review pending"; editable only until review starts |
| **D2 Review** | Assignment by Guild lead (placeholder ops), conflict check (GAP-06), repeated-assignment warning, rubric, send, corrections | Send impossible until 4 ratings + decision (server and DB); conflicting reviewer rejected; repeat gives a warning, not a block; review rows immutable; corrections appended |
| **D3 Skill levels** | skill_level_events via function (GAP-05) | Demonstrated only from a "meets" review or upheld appeal; every change references its review or appeal |
| **D4 Appeals** | File, independent decision, history | Decider ≠ reviewer and not linked; **level never decreases while an appeal is open** (DB test); original review still visible |

**E. Ventures, Pods, Pod Engine** (E3 after GAP-01, 02, 11)

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **E1 Ventures and Discover** | Ventures (GAP-22), beginner tasks, Discover filters, applications (GAP-12) | Discover lists only signed-in-visible data; filters keyboard-operable in a sheet on mobile |
| **E2 Pods and workspace** | Pods, memberships, tasks, check-ins; **no removal action** | Non-members get 404; drag-free task updates; Founder confirmation recorded |
| **E3 Pod Engine** | Rule-based suggestions with reasons and unknowns; accept / ask for changes / decline; Founder confirms | Engine reads only the consent view; each suggestion stores its inputs, reasons, unknowns and version; **a member with no Pod sees suggestions in My Pods** |

**F. Inbox, reporting, blocking** (must be complete before Pod threads are enabled)

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **F1 Messaging core** | Pod and direct conversations, `seq`, send with rate limits, GAP-20 | Non-participants (including every Guild role) read 0 messages (DB test); no message body appears in application logs (log test) |
| **F2 First use** | Inbox welcome | **A member with no messages sees the Inbox welcome** |
| **F3 Block** | Per GAP-04 | Behaviour matches the decided rule; audited |
| **F4 Report + safety queue** | Report a message; assignment ([OPS]); safety reviewer sees that message only; outcome notices | Assigned safety reviewer reads exactly the reported message and nothing else in the conversation (DB test); reporter and reported member are told |

**G. Governance and appeals**

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **G1 Ordinary removal** | Notice (7 days), withdraw, accept, appeal (14 days; GAP-23), Guild decision outside the Pod | Founder has no immediate pause or removal path (no function, policy or UI); effective date shown; completed work stays credited; appeal decided by a Guild reviewer not in the Pod |
| **G2 Conduct referral** | Founder "Refer to the Guild" | Confirmation text states the Founder is not removing or pausing anyone; referral status visible to the referrer |
| **G3 Protective action** | Record with reason and required review-due (no default, GAP-03 effect) | Member told with reason and appeal route; Founder told; completed work preserved; appeal possible |
| **G4 Reversal** | Request + second approver; supersession | Requester cannot approve (DB constraint); old entry shows Superseded and is unchanged |

**H. Guild Command Centre** (after G-6 where operations are needed)

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **H1 Directory and reviews** | People directory, review oversight | Shows only what Guild roles may see; no rankings or productivity scores |
| **H2 Analytics** | Four measures [APPROVED §8.7]; cohort-safe filters (GAP-07, 18, 19) | **Any filter combination under 10 returns no figures** (totals, charts, tables); complementary suppression passes adversarial differencing tests; supportive wording |
| **H3 Applications review** | Per GAP-12 | Decisions audited; reversals via G4 |

**I. Exceptional context access** (only after G-4 [LEGAL])

| Batch | Scope | Acceptance criteria |
|---|---|---|
| **I1–I3** | Request, approval or refusal, open window, close now, expiry, member notices | Handoff §8.10: requester or participant cannot approve; audit event exists before the grant is usable; **access stops at expiry with no manual step**; window limited to ±10 messages; no copy or export controls; refusal recorded |

**J. Notifications (email)** (after GAP-26 [OPS])
- **Scope:** outbox and templates for the events in handoff §8.8.
- **Acceptance:** no message bodies in emails; sends are retried and idempotent; unsubscribe policy per legal.

**K. Release readiness**
- **Scope:** full a11y audit (WCAG 2.2 AA), cross-browser (Chromium, WebKit, Firefox) and real devices, CSP, performance, security review, legal pages, age policy implemented, retention (G-5).
- **Acceptance:** every matrix cell tested; every risk mitigated or explicitly accepted; G-3, G-5 and G-7 approved.

---

## 10. Decisions by category

**Already approved** (handoff and earlier phases):
- Navigation: Home / Learn / Discover / My Pods / Inbox, one account and one shell; Community deferred.
- First-use states for My Pods and Inbox.
- Guild cannot browse private conversations; a report shows the reported message only.
- Exceptional-access limits: ±10 messages, 24 h, two independent reviewers, audit first.
- Evidence and skills: Completed ≠ Reviewed; levels Exploring, Practising, Demonstrated; only a review can raise to Demonstrated.
- Reviewer assignment: repeated assignment is a warning, not a limit.
- Governance:
  - 7-day notice and 14-day appeal;
  - no Founder pause;
  - urgent conduct cases go to the Guild;
  - a second approver is required for reversals;
  - Superseded is recorded as a new entry.
- Analytics:
  - minimum cohort of 10 across all filter combinations;
  - supportive wording;
  - no rankings, streaks or leaderboards.
- Profiles private by default; any country or time zone may sign up.
- Platform: Next.js App Router with TypeScript; a **new** Supabase project; CSS Modules; no deployment without approval.

**Engineering recommendations (need your approval):**
- RLS as the source of truth;
- no service-role client in request paths;
- privileged operations as database functions;
- three schemas;
- computed expiry;
- the audit immutability approach and its acknowledged limit;
- deterministic Pod Engine;
- no realtime for messages at MVP;
- MFA for Guild roles;
- local-first database;
- self-hosted fonts and CSP;
- the dependency list (G-2);
- the revised order and batches.

**Unresolved product decisions:** GAP-01 to GAP-24 (except the operational ones listed below), plus Community's return threshold.

**Legal and safety dependencies:**
- final reasons for exceptional access;
- whether notice can be delayed;
- reports involving minors;
- country rules and lawful basis for message access;
- retention of reports, access records and audit logs;
- erasure versus immutable audit (GAP-10);
- privacy notice and terms;
- the wording of any activity tracking (GAP-24).

**Operational dependencies:**
- Guild staffing, hours, service targets and escalation;
- reviewer recruitment and qualification (GAP-13);
- safety reviewer vetting;
- support-thread staffing (GAP-15);
- email provider and domain (GAP-26);
- rate-limit thresholds (GAP-25);
- audit export storage;
- Supabase project ownership, region and plan;
- hosting.

**Unresolved policy (must not be guessed in code):**
- minimum age and under-18 handling;
- retention periods;
- protective-action duration;
- copies of the access log.

---

## 11. Must not be implemented yet
- Anything in Phase 2 implementation until this plan is approved (G-0).
- Any Supabase connection, project creation, migration or database (G-1).
- Any new package (G-2).
- Exceptional context access: no request or approval screens backed by real data, no grant function, no message-window policy (G-4). Design the message policy so it can be added later without weakening.
- Age gate logic, under-18 handling (only a clearly marked placeholder).
- Retention or deletion jobs; account erasure flow (GAP-10).
- Protective-action duration limits or defaults; protective-action effects (GAP-03).
- Pod Engine matching on profile data before GAP-01 / 02 / 11 are decided.
- Member access-log export or copy.
- Any Founder removal action before G1 is built; any immediate pause by a Founder (never).
- Blanket Guild message access, message search for Guild, Guild "view as member".
- Rankings, leaderboards, streaks, productivity scores, popularity counts.
- Community feed, mentorship matching, public portfolios, native apps, push notifications, dark theme, extra languages, integrations, reviewer calibration tools.
- AI or model-based features.
- Realtime message subscriptions (until verified against RLS).
- Deployment to Vercel or any host (G-7).
- Changes to the public landing page beyond the approved font self-hosting (A1).

---

## 12. Requested decisions
1. Approve this plan and the revised order (§9.1), or amend it.
2. Approve batches **A1–A3** to start; they need no backend or new dependency.
3. Decide G-1: local-only database first, or create the new Supabase project now (owner, region).
4. Decide G-2: the dependency list.
5. Answer or explicitly defer each GAP, starting with GAP-01, 03, 05, 09, 12 and 23.
6. Acknowledge the audit-immutability limit (§5.3).
7. Confirm on GitHub whether the Phase 1 PR exists and shows as merged (not verifiable here).
