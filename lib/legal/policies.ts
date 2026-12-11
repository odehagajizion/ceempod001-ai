/**
 * Ceempod's public policies (L1, policy publishing). The single, version-controlled source of truth for the website
 * and the app. Pure: no network, no database.
 *
 * Source of authority: the five founder-approved policies named in the Legal, Privacy and Community Compliance
 * Product Implementation Specification v1.0. Their full approved text is published here unchanged: never shortened,
 * summarised or reworded in code. Each version records its identifier, status, publication date, effective date,
 * a summary of material changes and whether members must act.
 *
 * STATUS (24 November 2026): NOTHING IS PUBLISHED. All five policies are registered as founder drafts (Terms of
 * Service 1.0, Privacy Policy 1.0, Age and Eligibility Policy 1.0, Data Retention and Erasure Policy 1.0, Community
 * and Safety Policy 0.1), with no publication or effective date: legal review and implementation verification are
 * pending. Drafts are never shown, linked, indexed or reachable by ?version=. Pages say "Not yet published" and describe nothing as live.
 *
 * Publishing a version is a reviewed change: set its status to 'published' and give it both dates and a change
 * summary, all approved. tests/unit/legal.test.ts refuses a published version that lacks its text, version label,
 * either date or change summary. Older versions are kept (status 'superseded'), never edited.
 *
 * This registry publishes documents. It does not record anyone's acceptance (that is L2), and it does not make
 * Ceempod compliant with any law: no certification or legal approval is claimed anywhere.
 */

// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import { hasPolicyContent } from './content/index.ts';
import {
  FIXTURE_DATE,
  FIXTURE_POLICY_IDS,
  FIXTURE_VERSION,
  fixtureContentKey,
  testFixtureEnabled,
} from './test-fixture.ts';

export const POLICY_IDS = [
  'terms',
  'privacy',
  'age_eligibility',
  'data_retention',
  'community_safety',
] as const;
export type PolicyId = (typeof POLICY_IDS)[number];

export type VersionStatus = 'draft' | 'published' | 'superseded';

export interface PolicyVersion {
  /** The version label shown to people, for example "1.0". */
  version: string;
  status: VersionStatus;
  /** ISO date (YYYY-MM-DD) the version was published on Ceempod. Null until approved; required to publish. */
  publishedOn: string | null;
  /** ISO date (YYYY-MM-DD) the version takes effect. Null until approved; required to publish. */
  effectiveOn: string | null;
  /** The founder's approval status, word for word as the document states it ("Status: …"). */
  approval: string;
  /**
   * Independent Nigerian legal counsel's review, kept apart from founder approval. The founder requires it to be
   * 'completed' before any version is published (24 November 2026); the registry refuses publication otherwise.
   */
  legalReview: 'pending' | 'completed';
  /** ISO date the draft was prepared ("Draft prepared"). The other dates follow the policy date rules (below). */
  draftPrepared: string | null;
  /** Plain-language summary of what changed from the previous version ("First version." for the first). */
  materialChanges: string;
  /** Whether members must act (for example accept again) when this version takes effect. Recording that is L2. */
  memberActionRequired: boolean;
  /** Key of the approved text in lib/legal/content (the text itself is never stored in this file). */
  contentKey: string;
}

/** A founder-approved working draft: registered, never shown. No dates are set until they are approved. */
const draft = (
  version: string,
  contentKey: string,
  approval: string,
  draftPrepared: string | null,
): PolicyVersion => ({
  version,
  status: 'draft',
  publishedOn: null,
  effectiveOn: null,
  materialChanges: '',
  memberActionRequired: false,
  approval,
  legalReview: 'pending',
  draftPrepared,
  contentKey,
});

export interface PolicyDefinition {
  id: PolicyId;
  /** The public route under /legal. */
  slug: string;
  /** The approved title. */
  title: string;
  /** Newest first. */
  versions: readonly PolicyVersion[];
}

const REGISTRY: Readonly<Record<PolicyId, PolicyDefinition>> = {
  terms: {
    id: 'terms',
    slug: 'terms',
    title: 'Terms of Service',
    versions: [
      draft(
        '1.0',
        'terms-1.0',
        'Founder-approved working draft — legal review and implementation verification pending',
        '2026-11-24',
      ),
    ],
  },
  privacy: {
    id: 'privacy',
    slug: 'privacy',
    title: 'Privacy Policy',
    versions: [
      // The document states "Version: 1.0" (the L1 handoff had said 0.1).
      draft(
        '1.0',
        'privacy-1.0',
        'Founder review — pending legal review and implementation verification',
        '2026-11-24',
      ),
    ],
  },
  age_eligibility: {
    id: 'age_eligibility',
    slug: 'age-eligibility',
    title: 'Age and Eligibility Policy',
    versions: [
      draft(
        '1.0',
        'age_eligibility-1.0',
        'Founder-approved working draft — legal review and implementation verification pending',
        '2026-11-24',
      ),
    ],
  },
  data_retention: {
    id: 'data_retention',
    slug: 'data-retention',
    title: 'Data Retention and Erasure Policy',
    versions: [
      draft(
        '1.0',
        'data_retention-1.0',
        'Founder-approved working draft — legal and operational verification pending',
        '2026-11-24',
      ),
    ],
  },
  community_safety: {
    id: 'community_safety',
    slug: 'community-safety',
    title: 'Community and Safety Policy',
    versions: [
      draft(
        '0.1',
        'community_safety-0.1',
        'Founder-review draft — pending legal review and implementation verification',
        '2026-11-24',
      ),
    ],
  },
};

/**
 * TEST-ONLY: with the local test fixture switched on (CEEMPOD_TEST_POLICY_FIXTURE=on and a loopback SUPABASE_URL,
 * see test-fixture.ts), the Terms, Privacy and Age policies gain a published test version 0.1, so automated tests can
 * exercise the open sign-up. Never on a deployment; without the switch, this is exactly the registry above.
 */
function withTestFixture(
  registry: Readonly<Record<PolicyId, PolicyDefinition>>,
): Readonly<Record<PolicyId, PolicyDefinition>> {
  if (!testFixtureEnabled()) return registry;
  const out = { ...registry };
  for (const id of FIXTURE_POLICY_IDS) {
    const fixture: PolicyVersion = {
      version: FIXTURE_VERSION,
      status: 'published',
      publishedOn: FIXTURE_DATE,
      effectiveOn: FIXTURE_DATE,
      materialChanges: 'Test fixture: not a Ceempod policy.',
      memberActionRequired: false,
      approval: 'TEST FIXTURE: not a Ceempod policy',
      legalReview: 'completed',
      draftPrepared: null,
      contentKey: fixtureContentKey(id),
    };
    out[id] = { ...registry[id], versions: [...registry[id].versions, fixture] };
  }
  return out;
}

export const POLICIES: Readonly<Record<PolicyId, PolicyDefinition>> = withTestFixture(REGISTRY);

export const POLICY_LIST: readonly PolicyDefinition[] = POLICY_IDS.map((id) => POLICIES[id]);

export function policyBySlug(slug: unknown): PolicyDefinition | null {
  return typeof slug === 'string' ? (POLICY_LIST.find((p) => p.slug === slug) ?? null) : null;
}

export const policyHref = (p: Pick<PolicyDefinition, 'slug'>, version?: string) =>
  `/legal/${p.slug}${version ? `?version=${encodeURIComponent(version)}` : ''}`;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The policy date rules (founder decision, 24 November 2026):
 * - Draft prepared: the date the draft was written (`draftPrepared`).
 * - Last updated: the actual date of final approved publication (`publishedOn`).
 * - Effective date: the actual public launch or effective date (`effectiveOn`).
 * - Next review: within 12 months of publication, or earlier after a material legal or product change.
 * Nothing here invents a date: a draft has none of the last three.
 */
export function nextReviewDue(v: Pick<PolicyVersion, 'publishedOn'>): string | null {
  if (!v.publishedOn || !ISO_DATE.test(v.publishedOn)) return null;
  const d = new Date(`${v.publishedOn}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}
const todayIso = (now: Date) => now.toISOString().slice(0, 10);

/**
 * The version in force on `now`: the newest published version whose effective date has arrived. A version
 * published but not yet effective is "upcoming". Drafts are never shown.
 */
/** Whether a version's approved text exists. Overridable only in tests. */
export type HasText = (contentKey: string) => boolean;

export function currentVersion(
  p: PolicyDefinition,
  now = new Date(),
  hasText: HasText = hasPolicyContent,
): PolicyVersion | null {
  const today = todayIso(now);
  return (
    visibleVersions(p, hasText).find(
      (v) => v.status === 'published' && v.effectiveOn !== null && v.effectiveOn <= today,
    ) ?? null
  );
}

export function upcomingVersion(
  p: PolicyDefinition,
  now = new Date(),
  hasText: HasText = hasPolicyContent,
): PolicyVersion | null {
  const today = todayIso(now);
  return (
    visibleVersions(p, hasText).find(
      (v) => v.status === 'published' && v.effectiveOn !== null && v.effectiveOn > today,
    ) ?? null
  );
}

/**
 * Versions people may open: published and superseded ones that HAVE their approved text, newest first. A version
 * without its text is treated as unpublished everywhere (cards, settings, links, ?version=, search indexing), so a
 * registry entry can never present missing or placeholder text as a policy in effect. Drafts are never visible.
 */
export function visibleVersions(
  p: PolicyDefinition,
  hasText: HasText = hasPolicyContent,
): PolicyVersion[] {
  return p.versions.filter(
    (v) =>
      v.status !== 'draft' &&
      v.publishedOn !== null &&
      v.effectiveOn !== null &&
      hasText(v.contentKey),
  );
}

export function findVersion(
  p: PolicyDefinition,
  version: unknown,
  hasText: HasText = hasPolicyContent,
): PolicyVersion | null {
  if (typeof version !== 'string') return null;
  return visibleVersions(p, hasText).find((v) => v.version === version) ?? null;
}

/** Problems with the registry, given which content keys have text. Used by the unit tests; empty means valid. */
export function registryProblems(hasContent: (key: string) => boolean): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  for (const id of POLICY_IDS) {
    const p = POLICIES[id];
    if (p.id !== id) problems.push(`${id}: id mismatch`);
    if (slugs.has(p.slug)) problems.push(`${id}: duplicate slug`);
    slugs.add(p.slug);
    const labels = new Set<string>();
    let published = 0;
    for (const v of p.versions) {
      const where = `${id} ${v.version}`;
      if (!/^\d+\.\d+$/.test(v.version))
        problems.push(`${where}: version label must look like 1.0`);
      if (labels.has(v.version)) problems.push(`${where}: duplicate version`);
      labels.add(v.version);
      const dates = [v.publishedOn, v.effectiveOn, v.draftPrepared];
      if (dates.some((d) => d !== null && !ISO_DATE.test(d)))
        problems.push(`${where}: dates must be YYYY-MM-DD`);
      if (v.status !== 'draft' && (v.publishedOn === null || v.effectiveOn === null))
        problems.push(`${where}: a published version needs its publication and effective dates`);
      if (v.status === 'draft' && (v.publishedOn !== null || v.effectiveOn !== null))
        problems.push(
          `${where}: a draft has no publication or effective date until they are approved`,
        );
      if (v.publishedOn && v.effectiveOn && v.effectiveOn < v.publishedOn)
        problems.push(`${where}: effective before published`);
      if (!v.approval.trim()) problems.push(`${where}: no approval status`);
      if (v.status === 'published' && v.legalReview !== 'completed')
        problems.push(`${where}: legal review must be completed before publication`);
      if (v.status !== 'draft' && !v.materialChanges.trim())
        problems.push(`${where}: no summary of changes`);
      if (v.status !== 'draft' && !hasContent(v.contentKey))
        problems.push(`${where}: no approved text`);
      if (v.status === 'published') published++;
    }
    if (published > 2)
      problems.push(`${id}: at most one current and one upcoming version may be published`);
  }
  return problems;
}
