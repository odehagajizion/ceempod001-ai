/**
 * The text of each policy version, keyed by `contentKey` (lib/legal/policies.ts).
 *
 * Each entry is the founder-approved wording, unchanged, in the plain format of lib/legal/markdown.ts (headings,
 * paragraphs, lists, tables, bold). One file per version (for example `terms-1.0.ts`), registered here; never edit a
 * version's text in place: a change is a new version.
 *
 * Having text here does NOT publish anything. A version is shown only when policies.ts marks it published (with its
 * dates and change summary) AND its text is here. On 24 November 2026 all five policies are here as founder drafts and
 * registered as drafts, so none of them is shown anywhere (see docs/phase2/L1_POLICY_PUBLISHING.md).
 */
// Explicit .ts extensions: the unit tests run these modules directly with Node's type stripping.
import { AGE_ELIGIBILITY_1_0 } from './age_eligibility-1.0.ts';
import { COMMUNITY_SAFETY_0_1 } from './community_safety-0.1.ts';
import { DATA_RETENTION_1_0 } from './data_retention-1.0.ts';
import { PRIVACY_1_0 } from './privacy-1.0.ts';
import { TERMS_1_0 } from './terms-1.0.ts';
import {
  FIXTURE_POLICY_IDS,
  FIXTURE_TEXT,
  fixtureContentKey,
  testFixtureEnabled,
} from '../test-fixture.ts';

export const POLICY_CONTENT: Readonly<Record<string, string>> = {
  'terms-1.0': TERMS_1_0,
  'privacy-1.0': PRIVACY_1_0,
  'age_eligibility-1.0': AGE_ELIGIBILITY_1_0,
  'data_retention-1.0': DATA_RETENTION_1_0,
  'community_safety-0.1': COMMUNITY_SAFETY_0_1,
  // TEST-ONLY texts, present only when the local test fixture is switched on (see ../test-fixture.ts).
  ...(testFixtureEnabled()
    ? Object.fromEntries(FIXTURE_POLICY_IDS.map((id) => [fixtureContentKey(id), FIXTURE_TEXT[id]]))
    : {}),
};

export const hasPolicyContent = (key: string) =>
  Object.prototype.hasOwnProperty.call(POLICY_CONTENT, key) &&
  POLICY_CONTENT[key]!.trim().length > 0;
