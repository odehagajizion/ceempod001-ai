// L1 policy publishing: the policy registry and the policy text reader. Pure; no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { POLICY_CONTENT, hasPolicyContent } from '../../lib/legal/content/index.ts';
import { inline, parsePolicy } from '../../lib/legal/markdown.ts';
import {
  POLICIES,
  POLICY_IDS,
  POLICY_LIST,
  currentVersion,
  findVersion,
  nextReviewDue,
  policyBySlug,
  policyHref,
  registryProblems,
  upcomingVersion,
  visibleVersions,
  type PolicyDefinition,
  type PolicyVersion,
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

test('nothing is published without approved text', () => {
  for (const p of POLICY_LIST)
    for (const v of visibleVersions(p))
      assert.ok(hasPolicyContent(v.contentKey), `${p.id} ${v.version} has no text`);
});

// 24 November 2026: all five policies are registered as founder drafts; nothing is published. Changing any of this (publishing,
// dates, a new version) must be a deliberate, reviewed change that updates these expectations.
// [policy, content key, version, number of sections, last reviewed]
const DRAFTS = [
  ['terms', 'terms-1.0', '1.0', 22, '2026-11-24'],
  ['privacy', 'privacy-1.0', '1.0', 27, null],
  ['age_eligibility', 'age_eligibility-1.0', '1.0', 12, '2026-11-24'],
  ['data_retention', 'data_retention-1.0', '1.0', 17, '2026-11-24'],
  ['community_safety', 'community_safety-0.1', '0.1', 20, null],
] as const;

test('the five supplied drafts are registered as drafts: no dates, no publication, never visible', () => {
  for (const [id, key, version, , reviewed] of DRAFTS) {
    const p = POLICIES[id];
    assert.equal(p.versions.length, 1, id);
    const v = p.versions[0]!;
    assert.equal(v.version, version, id);
    assert.equal(v.status, 'draft', `${id} must stay a draft until publication is approved`);
    assert.equal(v.publishedOn, null, `${id}: no publication date has been approved`);
    assert.equal(v.effectiveOn, null, `${id}: no effective date has been approved`);
    assert.equal(v.contentKey, key);
    assert.equal(v.draftPrepared, '2026-11-24', id);
    assert.equal(v.legalReview, 'pending', `${id}: legal review by independent counsel is pending`);
    assert.ok(hasPolicyContent(key), `${id}: its text is present`);
    // The approval status is the document's own "Status:" line, word for word.
    const text = POLICY_CONTENT[key]!;
    assert.ok(text.includes(`\nStatus: ${v.approval}\n`), `${id}: approval matches the text`);
    // The policy date rules and the legal-review status, kept apart from founder approval (24 November 2026).
    for (const line of [
      'Legal review: Pending — independent Nigerian legal counsel',
      'Draft prepared: 24 November 2026',
      'Last updated: To be set to the date of final approved publication',
      'Next review: Within 12 months of publication, or earlier after a material legal or product change',
    ])
      assert.ok(text.includes(`\n${line}\n`), `${id}: ${line}`);
    assert.doesNotMatch(text, /Last reviewed:/, `${id}: replaced by the date rules`);
    // Contacts: only the approved aliases, each marked pending until created, monitored and tested.
    const emails = text.match(/[a-z]+@ceempod\.com[^\n]*/g) ?? [];
    assert.ok(emails.length > 0, `${id}: has a contact`);
    for (const e of emails) {
      assert.match(e, /^(privacy|safety|legal)@ceempod\.com/, `${id}: ${e}`);
      assert.match(e, /\(pending verification\)/, `${id}: ${e} is marked pending`);
    }
    assert.doesNotMatch(
      text,
      /(Contact email|Privacy contact|Privacy email|Community and safety contact|Email): To be/,
      `${id}: no email placeholder left`,
    );
    void reviewed;
    assert.match(
      text,
      /Effective date: To be (confirmed before publication|determined upon approval and publication)/,
      id,
    );
    // The internal publication checklists supplied with Privacy and Community and Safety are never public text.
    assert.doesNotMatch(
      text,
      /implementation and publication checklist/i,
      `${id}: no internal checklist`,
    );
  }
  assert.deepEqual(
    DRAFTS.map(([id]) => id).sort(),
    [...POLICY_IDS].sort(),
    'every policy has its supplied draft',
  );
  // R-26 (founder decision): shared work after account deletion, in the Privacy, Retention and Terms texts.
  for (const key of ['privacy-1.0', 'data_retention-1.0'])
    for (const line of [
      'Ceempod will not automatically delete an entire shared Pod, project or collaborative record solely because one member deletes their account.',
      'Account deletion does not transfer intellectual property ownership to Ceempod or to the remaining collaborators.',
    ])
      assert.ok(POLICY_CONTENT[key]!.includes(line), `${key}: R-26`);
  assert.ok(
    POLICY_CONTENT['terms-1.0']!.includes(
      'If you delete your account, Ceempod will not automatically delete an entire shared Pod',
    ),
    'terms: R-26',
  );
  assert.ok(
    POLICY_CONTENT['privacy-1.0']!.includes(
      '\nThe data controller is:\n\nCeempod Technologies Limited\n',
    ),
  );
  for (const p of POLICY_LIST) {
    for (const when of ['2000-01-01', '2026-11-24', '2099-01-01']) {
      assert.equal(currentVersion(p, new Date(`${when}T00:00:00Z`)), null, `${p.id} ${when}`);
      assert.equal(upcomingVersion(p, new Date(`${when}T00:00:00Z`)), null, `${p.id} ${when}`);
    }
    assert.deepEqual(visibleVersions(p), [], p.id);
    for (const label of ['0.1', '1.0'])
      assert.equal(
        findVersion(p, label),
        null,
        `${p.id}: a draft cannot be opened by ?version=${label}`,
      );
  }
});

test('the draft texts are intact: unchanged since checked against the PDF, complete and well formed', () => {
  for (const [id, key, , sections] of DRAFTS) {
    const file = readFileSync(
      new URL(`../../lib/legal/content/${key}.ts`, import.meta.url),
      'utf8',
    );
    const recorded = /SHA-256 of the text: ([0-9a-f]{64})/.exec(file)?.[1];
    const actual = createHash('sha256').update(POLICY_CONTENT[key]!).digest('hex');
    assert.equal(
      actual,
      recorded,
      `${id}: the text changed after it was checked; a change must be a new version`,
    );
    const blocks = parsePolicy(POLICY_CONTENT[key]!);
    const numbers = blocks.flatMap((b) =>
      b.kind === 'heading' && b.level === 3 ? [Number(/^(\d+)\. /.exec(b.text)?.[1])] : [],
    );
    assert.deepEqual(
      numbers,
      Array.from({ length: sections }, (_, i) => i + 1),
      `${id}: sections 1 to ${sections}, in order`,
    );
    const stray = blocks.some(
      (b) =>
        b.kind === 'paragraph' && b.lines.some((l) => /^\d+\. [A-Z][^.]*$/.test(l[0]?.text ?? '')),
    );
    assert.equal(stray, false, `${id}: no section heading was left as a paragraph`);
  }
  assert.ok(
    POLICY_CONTENT['age_eligibility-1.0']!.includes('\nCeempod is an 18+ platform at launch.\n'),
  );
  assert.ok(
    POLICY_CONTENT['terms-1.0']!.includes(
      '\nCeempod is restricted to individuals aged 18 or older at launch.\n',
    ),
  );
  const retention = parsePolicy(POLICY_CONTENT['data_retention-1.0']!);
  const table = retention.find((b) => b.kind === 'table');
  assert.ok(table && table.kind === 'table');
  assert.equal(table.rows.length, 11, 'the retention schedule has its 11 rows');
  assert.deepEqual(
    table.rows.map((r) => r[0]![0]!.text),
    [
      'Account information',
      'Profile and professional information',
      'Learning and participation records',
      'Project and collaboration records',
      'Messages',
      'Venture applications and review records',
      'Security and access logs',
      'Support and privacy-request records',
      'Technical diagnostics',
      'Backups',
      'Legal, financial and regulatory records',
    ],
  );
  // Numbered lists keep their own numbering, including across the PDF's page breaks.
  assert.deepEqual(
    retention.flatMap((b) => (b.kind === 'list' && b.ordered ? [[b.start, b.items.length]] : [])),
    [
      [1, 7],
      [1, 10],
    ],
  );
});

test('the registry refuses a draft with dates, and a published version without them', () => {
  const base = POLICIES.terms.versions[0]!;
  const target = POLICIES.terms as { versions: readonly PolicyVersion[] };
  const problemsWith = (v: PolicyVersion) => {
    const saved = target.versions;
    target.versions = [v];
    try {
      return registryProblems(() => true).join(' | ');
    } finally {
      target.versions = saved;
    }
  };
  assert.match(
    problemsWith({ ...base, publishedOn: '2027-01-01', effectiveOn: '2027-01-01' }),
    /a draft has no publication/,
  );
  assert.match(
    problemsWith({ ...base, status: 'published', materialChanges: 'First version.' }),
    /needs its publication and effective dates/,
  );
  assert.match(problemsWith({ ...base, approval: ' ' }), /no approval status/);
  // Founder decision: nothing is published before independent legal review is completed.
  const dated = {
    ...base,
    status: 'published' as const,
    materialChanges: 'First version.',
    publishedOn: '2027-01-01',
    effectiveOn: '2027-01-01',
  };
  assert.match(problemsWith(dated), /legal review must be completed before publication/);
  assert.doesNotMatch(problemsWith({ ...dated, legalReview: 'completed' }), /legal review/);
  assert.deepEqual(registryProblems(hasPolicyContent), [], 'and the real registry is valid again');
});

test('policy date rules: next review is due within 12 months of publication; drafts have none', () => {
  assert.equal(nextReviewDue({ publishedOn: '2027-01-15' }), '2028-01-15');
  assert.equal(nextReviewDue({ publishedOn: '2028-02-29' }), '2029-03-01');
  assert.equal(nextReviewDue({ publishedOn: null }), null);
  for (const p of POLICY_LIST)
    for (const v of p.versions) assert.equal(nextReviewDue(v), null, p.id);
});

test('slugs resolve only to the five policies', () => {
  assert.equal(policyBySlug('terms')?.id, 'terms');
  assert.equal(policyBySlug('age-eligibility')?.id, 'age_eligibility');
  assert.equal(policyBySlug('age_eligibility'), null);
  assert.equal(policyBySlug('../terms'), null);
  assert.equal(policyBySlug(undefined), null);
});

// Versioning behaviour, on a fixture (the real registry has drafts only).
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
      approval: 'Fixture',
      legalReview: 'completed',
      draftPrepared: null,
      contentKey: 't12',
    },
    {
      version: '1.1',
      status: 'published',
      publishedOn: '2027-01-01',
      effectiveOn: '2027-02-01',
      materialChanges: 'Clearer wording.',
      memberActionRequired: true,
      approval: 'Fixture',
      legalReview: 'completed',
      draftPrepared: null,
      contentKey: 't11',
    },
    {
      version: '1.0',
      status: 'published',
      publishedOn: '2026-12-01',
      effectiveOn: '2026-12-01',
      materialChanges: 'First version.',
      memberActionRequired: false,
      approval: 'Fixture',
      legalReview: 'completed',
      draftPrepared: null,
      contentKey: 't10',
    },
  ],
};

// The fixture's text "exists" through this stub.
const withText = () => true;

test('fail closed: a version registered as published but without approved text is shown nowhere', () => {
  const none = () => false;
  assert.equal(currentVersion(fixture, new Date('2027-03-01T00:00:00Z'), none), null);
  assert.equal(upcomingVersion(fixture, new Date('2026-11-24T00:00:00Z'), none), null);
  assert.deepEqual(visibleVersions(fixture, none), []);
  assert.equal(findVersion(fixture, '1.0', none), null);
  // The real registry with the real content map (drafts only): nothing is current, upcoming or openable.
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

test('the policy reader: numbered lists keep their first number; simple tables become rows of text', () => {
  const [list] = parsePolicy('5. five\n6. six');
  assert.ok(list && list.kind === 'list');
  assert.deepEqual([list.ordered, list.start, list.items.length], [true, 5, 2]);
  const blocks = parsePolicy('Intro\n| A | B |\n| --- | --- |\n| x | <b>y</b> |\n| z |\nAfter');
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ['paragraph', 'table', 'paragraph'],
  );
  const t = blocks[1]!;
  assert.ok(t.kind === 'table');
  assert.deepEqual(
    t.header.map((c) => c[0]?.text),
    ['A', 'B'],
  );
  assert.deepEqual(
    t.rows.map((r) => r.map((c) => c[0]?.text ?? '')),
    [
      ['x', '<b>y</b>'],
      ['z', ''],
    ],
    'cells are text (never markup), and short rows are padded',
  );
});
