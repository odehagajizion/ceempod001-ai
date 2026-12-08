// Unit tests for the ventures and Guild model (UI-1D). Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_APPLICATION,
  applicationComplete,
  guildCan,
  latestFeedback,
  statusCounts,
  toApplicantView,
  validLink,
  validateApplication,
  validateDecision,
  validateNote,
  SUPPORT_OPTIONS,
  draftFromDb,
  outcomeToDb,
  parseGuildApplication,
  parseMyVentures,
  parseQueue,
  proposalPayload,
  statusFromDb,
  type ApplicationDraft,
  type GuildApplication,
} from '../../lib/ventures.ts';

const draft: ApplicationDraft = {
  name: 'Map for all',
  summary: 'Accessible city maps that work well with screen readers.',
  areas: ['software', 'design'],
  problem: 'Blind and low-vision people struggle with map apps that assume sight at every step.',
  approach: 'Start with audio-first routes for one neighbourhood, tested weekly with real users.',
  stage: 'prototype',
  team: 'pod',
  support: ['teammates', 'feedback'],
  links: ['https://github.com/example/map-for-all', ''],
  accurate: true,
  understandsReview: true,
};

test('each step validates its own fields; a complete draft passes', () => {
  assert.deepEqual(Object.keys(validateApplication('venture', EMPTY_APPLICATION)).sort(), [
    'areas',
    'name',
    'summary',
  ]);
  assert.deepEqual(Object.keys(validateApplication('problem', EMPTY_APPLICATION)).sort(), [
    'approach',
    'problem',
  ]);
  assert.deepEqual(Object.keys(validateApplication('stage', EMPTY_APPLICATION)).sort(), [
    'stage',
    'team',
  ]);
  assert.deepEqual(Object.keys(validateApplication('support', EMPTY_APPLICATION)), ['support']);
  assert.deepEqual(Object.keys(validateApplication('review', EMPTY_APPLICATION)).sort(), [
    'accurate',
    'understandsReview',
  ]);
  assert.equal(applicationComplete(draft), true);
  assert.equal(applicationComplete(EMPTY_APPLICATION), false);
});

test('limits and unknown values are rejected', () => {
  assert.ok(
    validateApplication('venture', {
      ...draft,
      areas: ['software', 'design', 'product', 'content'],
    }).areas,
  );
  assert.ok(validateApplication('venture', { ...draft, areas: ['made-up'] }).areas);
  assert.ok(validateApplication('stage', { ...draft, stage: 'unicorn' }).stage);
  assert.ok(validateApplication('support', { ...draft, support: ['cash'] }).support);
  assert.ok(
    validateApplication('support', {
      ...draft,
      links: [
        'https://a.example.com',
        'https://b.example.com',
        'https://c.example.com',
        'https://d.example.com',
      ],
    }).links,
  );
});

test('links must be https and openable; empty link rows are ignored', () => {
  for (const bad of [
    'http://example.com',
    'javascript:alert(1)',
    'https://localhost',
    'https://u:p@example.com',
    'example.com',
  ])
    assert.equal(validLink(bad), false, bad);
  assert.equal(validLink('https://example.com/pitch'), true);
  assert.ok(validateApplication('support', { ...draft, links: ['http://example.com'] }).links);
  assert.deepEqual(validateApplication('support', { ...draft, links: ['', '  '] }), {});
});

test('R-05: no mentoring support option', () => {
  assert.ok(!SUPPORT_OPTIONS.some((o) => /mentor/i.test(o.value + o.label)));
});

const ID = '11111111-2222-4333-8444-555555555555';
const ID2 = '66666666-7777-4888-9999-000000000000';

test('database statuses and outcomes map both ways; unknown values are refused', () => {
  assert.equal(statusFromDb('in_review'), 'in-review');
  assert.equal(statusFromDb('changes_requested'), 'changes-requested');
  assert.equal(statusFromDb('approved'), null);
  assert.equal(statusFromDb(7), null);
  assert.equal(outcomeToDb('changes-requested'), 'changes_requested');
  assert.equal(outcomeToDb('accepted'), 'accepted');
});

test('the proposal payload holds only the database keys, trimmed, without empty links or confirmations', () => {
  const p = proposalPayload({
    ...draft,
    name: '  Map for all  ',
    links: [' https://x.example/a ', ''],
  });
  assert.deepEqual(Object.keys(p).sort(), [
    'approach',
    'areas',
    'links',
    'name',
    'problem',
    'stage',
    'summary',
    'support',
    'team',
  ]);
  assert.equal(p.name, 'Map for all');
  assert.deepEqual(p.links, ['https://x.example/a']);
});

test('database answers are read defensively', () => {
  const d = draftFromDb({
    name: 'X'.repeat(500),
    areas: ['software', 'hacking', 3],
    stage: 'nope',
    support: ['mentoring', 'feedback'],
  });
  assert.equal(d.name.length, 60);
  assert.deepEqual(d.areas, ['software']);
  assert.equal(d.stage, '');
  assert.deepEqual(d.support, ['feedback']);
  assert.deepEqual(d.links, ['']);
  assert.deepEqual(parseMyVentures('nope'), []);
  assert.deepEqual(parseMyVentures([{ application_id: 'x', status: 'submitted' }]), []);
  assert.equal(parseGuildApplication({ application_id: ID, status: 'weird' }), null);
});

test('my applications carry history and feedback, and no notes', () => {
  const [a] = parseMyVentures([
    {
      application_id: ID,
      ref: 2001,
      status: 'changes_requested',
      created_at: '2026-11-20T10:00:00Z',
      proposal: { ...draft, notes: 'CONFIDENTIAL_MARKER' },
      history: [
        {
          id: ID2,
          status: 'changes_requested',
          feedback: 'Tell us who tested the prototype.',
          at: '2026-11-21T10:00:00Z',
        },
      ],
      notes: [{ text: 'CONFIDENTIAL_MARKER' }],
    },
  ]);
  assert.equal(a?.status, 'changes-requested');
  assert.equal(a?.ref, 2001);
  assert.equal(a?.history[0]?.feedback, 'Tell us who tested the prototype.');
  assert.equal(JSON.stringify(a).includes('CONFIDENTIAL_MARKER'), false);
});

test('V-5: a queue row with a conflict carries no name, summary or applicant', () => {
  const rows = parseQueue([
    {
      application_id: ID,
      ref: 2001,
      status: 'submitted',
      created_at: 'x',
      conflict: 'same_pod',
      name: 'LEAK',
      summary: 'LEAK',
      applicant: 'LEAK',
    },
    {
      application_id: ID2,
      ref: 2002,
      status: 'in_review',
      created_at: 'x',
      name: 'Map for all',
      summary: 'S',
      applicant: 'Ada',
    },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.conflict, 'same_pod');
  assert.equal(JSON.stringify(rows[0]).includes('LEAK'), false);
  assert.equal(rows[1]?.name, 'Map for all');
  assert.equal(
    JSON.stringify(rows[1]).includes('Ada'),
    false,
    'no applicant name in the queue (R-09)',
  );
});

test('Guild record: notes are labelled by role, never by name; canDecide comes from the database', () => {
  const g = parseGuildApplication({
    application_id: ID,
    status: 'in_review',
    proposal: draft,
    notes: [
      { id: ID2, author: 'guild_lead', text: 'Strong team', at: 'x' },
      { id: ID, author: 'you', text: 'Mine', at: 'x' },
    ],
    can_decide: true,
  });
  assert.deepEqual(
    g?.confidentialNotes.map((n) => n.author),
    ['A Guild lead', 'You'],
  );
  assert.equal(g?.canDecide, true);
  assert.equal(
    parseGuildApplication({ application_id: ID, status: 'submitted' })?.canDecide,
    false,
  );
});

test('provisional permissions: only Guild leads decide; safety reviewers do not see applications', () => {
  assert.equal(guildCan([], 'view-applications'), false);
  assert.equal(guildCan(['reviewer'], 'view-applications'), false);
  assert.equal(guildCan(['guild_reviewer'], 'write-note'), true);
  assert.equal(guildCan(['guild_reviewer'], 'decide'), false);
  assert.equal(guildCan(['guild_lead'], 'decide'), true);
  assert.equal(guildCan(['guild_safety_reviewer'], 'view-applications'), false);
});

test('decisions need an outcome and real feedback; notes have limits', () => {
  assert.match(validateDecision('', 'x'.repeat(50)), /Choose a decision/);
  assert.match(validateDecision('approved', 'x'.repeat(50)), /Choose a decision/);
  assert.match(validateDecision('declined', 'Not now.'), /feedback/);
  assert.equal(
    validateDecision(
      'changes-requested',
      'Please describe who you tested with and what they said.',
    ),
    '',
  );
  assert.notEqual(validateNote('ok'), '');
  assert.equal(validateNote('Checked the prototype link.'), '');
});

test('the applicant view never contains confidential notes or Guild-only fields', () => {
  const record: GuildApplication = {
    id: 'app-1',
    name: 'Map for all',
    summary: draft.summary,
    status: 'changes-requested',
    submittedAt: '2026-11-01T10:00:00Z',
    applicantName: 'Ada',
    draft,
    confidentialNotes: [
      { id: 'n1', at: '2026-11-02T10:00:00Z', author: 'Guild lead', text: 'CONFIDENTIAL_MARKER' },
    ],
    history: [
      { id: 'h1', at: '2026-11-01T10:00:00Z', status: 'submitted' },
      {
        id: 'h2',
        at: '2026-11-03T10:00:00Z',
        status: 'changes-requested',
        feedback: 'Tell us who tested the prototype.',
      },
    ],
  };
  const view = toApplicantView(record);
  const json = JSON.stringify(view);
  assert.equal(json.includes('CONFIDENTIAL_MARKER'), false);
  assert.equal('confidentialNotes' in view, false);
  assert.equal('applicantName' in view, false);
  assert.equal('draft' in view, false);
  assert.equal(latestFeedback(view)?.feedback, 'Tell us who tested the prototype.');
  assert.deepEqual(statusCounts([view, { status: 'accepted' }, { status: 'accepted' }]), {
    submitted: 0,
    'in-review': 0,
    'changes-requested': 1,
    accepted: 2,
    declined: 0,
  });
});
