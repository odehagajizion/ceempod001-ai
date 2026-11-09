// Unit tests for the ventures and Guild model (UI-1D). Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_APPLICATION,
  applicationComplete,
  getGuildApplication,
  getGuildQueue,
  getMyApplications,
  guildCan,
  latestFeedback,
  statusCounts,
  toApplicantView,
  validLink,
  validateApplication,
  validateDecision,
  validateNote,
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
  support: ['mentoring', 'feedback'],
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

test('loaders: signed in, then permitted, then data source; never data', async () => {
  const out = { signedIn: false, roles: [] as const };
  const member = { signedIn: true, roles: [] as const };
  const reviewer = { signedIn: true, roles: ['guild_reviewer'] as const };
  const safety = { signedIn: true, roles: ['guild_safety_reviewer'] as const };
  assert.deepEqual(await getMyApplications(out), { kind: 'signed-out' });
  assert.deepEqual(await getMyApplications(member), { kind: 'not-connected' });
  assert.deepEqual(await getGuildQueue(out), { kind: 'signed-out' });
  assert.deepEqual(await getGuildQueue(member), { kind: 'forbidden' });
  assert.deepEqual(await getGuildQueue(safety), { kind: 'forbidden' });
  assert.deepEqual(await getGuildQueue(reviewer), { kind: 'not-connected' });
  assert.deepEqual(await getGuildApplication(reviewer, '../x'), { kind: 'not-found' });
  assert.deepEqual(await getGuildApplication(member, 'app-1'), { kind: 'forbidden' });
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
