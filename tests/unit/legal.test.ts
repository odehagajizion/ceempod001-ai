// L1 policy publishing: the policy registry and the policy text reader. Pure; no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLICY_CONTENT, hasPolicyContent } from '../../lib/legal/content/index.ts';
import { inline, parsePolicy } from '../../lib/legal/markdown.ts';
import {
  POLICIES,
  POLICY_IDS,
  POLICY_LIST,
  currentVersion,
  findVersion,
  policyBySlug,
  policyHref,
  registryProblems,
  upcomingVersion,
  visibleVersions,
  type PolicyDefinition,
} from '../../lib/legal/policies.ts';

test('the five approved policies, with the specification’s identifiers, titles and routes', () => {
  assert.deepEqual(
    [...POLICY_IDS],
    ['terms', 'privacy', 'age_eligibility', 'data_retention', 'community_safety'],
  );
  assert.deepEqual(
    POLICY_LIST.map((p) => [p.title, policyHref(p)]),
    [
      ['Terms of Service', '/legal/terms'],
      ['Privacy Policy', '/legal/privacy'],
      ['Age and Eligibility Policy', '/legal/age-eligibility'],
      ['Data Retention and Erasure Policy', '/legal/data-retention'],
      ['Community and Safety Policy', '/legal/community-safety'],
    ],
  );
});

test('the registry is valid: every published version has its approved text, label, dates and change summary', () => {
  assert.deepEqual(registryProblems(hasPolicyContent), []);
});

test('nothing is published without approved text (today: no text supplied, so nothing is published)', () => {
  for (const p of POLICY_LIST)
    for (const v of visibleVersions(p))
      assert.ok(hasPolicyContent(v.contentKey), `${p.id} ${v.version} has no text`);
  if (Object.keys(POLICY_CONTENT).length === 0)
    for (const p of POLICY_LIST)
      assert.equal(currentVersion(p), null, `${p.id} must not show a current version`);
});

test('slugs resolve only to the five policies', () => {
  assert.equal(policyBySlug('terms')?.id, 'terms');
  assert.equal(policyBySlug('age-eligibility')?.id, 'age_eligibility');
  assert.equal(policyBySlug('age_eligibility'), null);
  assert.equal(policyBySlug('../terms'), null);
  assert.equal(policyBySlug(undefined), null);
});

// Versioning behaviour, on a fixture (the real registry has no versions yet).
const fixture: PolicyDefinition = {
  ...POLICIES.terms,
  versions: [
    {
      version: '1.2',
      status: 'draft',
      publishedOn: '2027-03-01',
      effectiveOn: '2027-03-01',
      materialChanges: '',
      memberActionRequired: false,
      contentKey: 't12',
    },
    {
      version: '1.1',
      status: 'published',
      publishedOn: '2027-01-01',
      effectiveOn: '2027-02-01',
      materialChanges: 'Clearer wording.',
      memberActionRequired: true,
      contentKey: 't11',
    },
    {
      version: '1.0',
      status: 'published',
      publishedOn: '2026-12-01',
      effectiveOn: '2026-12-01',
      materialChanges: 'First version.',
      memberActionRequired: false,
      contentKey: 't10',
    },
  ],
};

// The fixture's text "exists" through this stub; the real content map is empty.
const withText = () => true;

test('fail closed: a version registered as published but without approved text is shown nowhere', () => {
  const none = () => false;
  assert.equal(currentVersion(fixture, new Date('2027-03-01T00:00:00Z'), none), null);
  assert.equal(upcomingVersion(fixture, new Date('2026-11-24T00:00:00Z'), none), null);
  assert.deepEqual(visibleVersions(fixture, none), []);
  assert.equal(findVersion(fixture, '1.0', none), null);
  // The real registry with the real (empty) content map: nothing is current, upcoming or openable, at any date.
  for (const p of POLICY_LIST) {
    assert.equal(currentVersion(p, new Date('2030-01-01T00:00:00Z')), null, p.id);
    assert.equal(upcomingVersion(p, new Date('2000-01-01T00:00:00Z')), null, p.id);
    assert.deepEqual(visibleVersions(p), [], p.id);
  }
});

test('current and upcoming versions follow the effective date; drafts are never visible', () => {
  assert.equal(currentVersion(fixture, new Date('2027-01-15T12:00:00Z'), withText)?.version, '1.0');
  assert.equal(
    upcomingVersion(fixture, new Date('2027-01-15T12:00:00Z'), withText)?.version,
    '1.1',
  );
  assert.equal(currentVersion(fixture, new Date('2027-02-01T00:00:00Z'), withText)?.version, '1.1');
  assert.equal(currentVersion(fixture, new Date('2026-11-24T00:00:00Z'), withText), null);
  assert.deepEqual(
    visibleVersions(fixture, withText).map((v) => v.version),
    ['1.1', '1.0'],
  );
  assert.equal(
    findVersion(fixture, '1.2', withText),
    null,
    'a draft cannot be opened by ?version=',
  );
  assert.equal(findVersion(fixture, '1.0', withText)?.version, '1.0');
  assert.equal(findVersion(fixture, 'x', withText), null);
  assert.equal(policyHref(fixture, '1.0'), '/legal/terms?version=1.0');
});

test('the policy reader keeps text as text: headings, paragraphs, lists and bold only', () => {
  const blocks = parsePolicy(
    '# Terms\n\nIntro line one\nline two\n\n## Use\n- a **b** c\n- d\n\n1. first\n2. second\n\n## Use\n<script>alert(1)</script>',
  );
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ['heading', 'paragraph', 'heading', 'list', 'list', 'heading', 'paragraph'],
  );
  assert.deepEqual(
    blocks.filter((b) => b.kind === 'heading').map((b) => (b as { id: string }).id),
    ['terms', 'use', 'use-2'],
  );
  const html = blocks.at(-1) as { lines: { text: string }[][] };
  assert.equal(
    html.lines[0]?.[0]?.text,
    '<script>alert(1)</script>',
    'markup is plain text, never interpreted',
  );
  assert.deepEqual(inline('a **b** c'), [
    { text: 'a ', bold: false },
    { text: 'b', bold: true },
    { text: ' c', bold: false },
  ]);
  assert.deepEqual(inline('unmatched ** star'), [{ text: 'unmatched ** star', bold: false }]);
});
