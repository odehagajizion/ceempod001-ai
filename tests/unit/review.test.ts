// D2 review model (lib/review.ts): the send rule, the member's tags, and defensive reading of the functions'
// JSON (the reviewer is never named to the member). Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CRITERIA,
  DECISIONS,
  RATINGS,
  memberTag,
  parseCase,
  parseOptions,
  parseThreads,
  validateReview,
  canAppeal,
  appealOutcomeLabel,
} from '../../lib/review.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261126120000_d2_review.sql'),
  'utf8',
);

test('V-4, V-5: four criteria; ratings and decisions match the database', () => {
  assert.equal(CRITERIA.length, 4);
  assert.match(
    MIGRATION,
    new RegExp(`rating_1 in \\(${RATINGS.map((r) => `'${r.value}'`).join(', ')}\\)`),
  );
  assert.match(
    MIGRATION,
    new RegExp(`decision in \\(${DECISIONS.map((d) => `'${d.value}'`).join(', ')}\\)`),
  );
});

test('V-6: send needs all four ratings, a decision and feedback', () => {
  const ok = {
    ratings: ['meets', 'strong', 'meets', 'not_yet'],
    decision: 'not_yet',
    feedback: 'Add consent.',
  };
  assert.deepEqual(validateReview(ok), {});
  assert.ok(validateReview({ ...ok, ratings: ['meets', 'meets', 'meets'] }).ratings);
  assert.ok(validateReview({ ...ok, ratings: ['meets', 'meets', 'meets', 'great'] }).ratings);
  assert.ok(validateReview({ ...ok, decision: 'more_information' }).decision);
  assert.ok(validateReview({ ...ok, feedback: '  ' }).feedback);
  assert.ok(validateReview({ ...ok, feedback: 'x'.repeat(2001) }).feedback);
});

test('V-9: the member’s tag', () => {
  const base = {
    assignmentId: 'a',
    status: 'open' as const,
    assignedAt: '',
    question: null,
    review: null,
    corrections: [],
  };
  assert.equal(memberTag(undefined), '');
  assert.equal(memberTag(base), 'Awaiting review');
  assert.equal(
    memberTag({ ...base, question: { question: 'Who?', askedAt: '', reply: '', repliedAt: '' } }),
    'Question from your reviewer',
  );
  assert.equal(
    memberTag({
      ...base,
      status: 'sent',
      review: { ratings: [], decision: 'not_yet', feedback: '', sentAt: '' },
    }),
    'Reviewed: Not yet',
  );
});

test('V-10: member threads never carry a reviewer, even if one were sent', () => {
  const t = parseThreads([
    {
      assignment_id: 'a1',
      status: 'sent',
      reviewer_id: 'b1000000-0000-4000-8000-000000000005',
      review: {
        rating_1: 'meets',
        rating_2: 'meets',
        rating_3: 'meets',
        rating_4: 'bogus',
        decision: 'meets',
        feedback: 'Good',
      },
      corrections: [{ body: 'Fix', added_at: 'x' }, { body: '' }],
    },
    { assignment_id: 'a2', status: 'declined' },
  ]);
  assert.equal(t.length, 1);
  assert.ok(!JSON.stringify(t).includes('b1000000'));
  assert.deepEqual(t[0]?.review?.ratings, ['meets', 'meets', 'meets', '']);
  assert.equal(t[0]?.corrections.length, 1);
});

test('the case record and reviewer options are read defensively', () => {
  assert.equal(parseCase(null), null);
  const c = parseCase({
    assignment_id: 'a',
    status: 'open',
    links: ['https://ok.com', 'javascript:alert(1)'],
  });
  assert.ok(c);
  assert.equal(c.memberName, 'A Ceempod member');
  assert.deepEqual(c.links, ['https://ok.com']);
  const o = parseOptions([
    { reviewer_id: 'r', name: 'Halima', conflict: 'declared_link', repeat: false },
    { conflict: 'self' },
  ]);
  assert.deepEqual(o, [
    { reviewerId: 'r', name: 'Halima', conflict: 'declared_link', repeat: false },
  ]);
});

test('D4 A-1, A-2: an appeal is offered for "Not yet", once, until the window closes', () => {
  const base = {
    review: { ratings: [], decision: 'not_yet' as const, feedback: '', sentAt: '' },
    appeal: null,
    appealUntil: new Date(Date.now() + 86400000).toISOString(),
  };
  assert.equal(canAppeal(base), true);
  assert.equal(
    canAppeal({ ...base, review: { ...base.review, decision: 'meets' as const } }),
    false,
  );
  assert.equal(
    canAppeal({ ...base, appealUntil: new Date(Date.now() - 1000).toISOString() }),
    false,
  );
  assert.equal(
    canAppeal({
      ...base,
      appeal: {
        status: 'filed',
        reason: 'x',
        filedAt: '',
        outcome: '',
        reasoning: '',
        decidedAt: '',
      },
    }),
    false,
  );
  assert.equal(canAppeal({ ...base, appealUntil: '' }), false);
});

test('D4: the member tag follows the appeal; the decider is never parsed into the thread', () => {
  const t = parseThreads([
    {
      assignment_id: 'a1',
      status: 'sent',
      review: {
        rating_1: 'meets',
        rating_2: 'meets',
        rating_3: 'meets',
        rating_4: 'meets',
        decision: 'not_yet',
        feedback: 'x',
      },
      appeal: {
        status: 'decided',
        outcome: 'upheld',
        reasoning: 'Fine',
        decider_id: 'b1000000-0000-4000-8000-000000000006',
      },
      corrections: [],
    },
  ]);
  assert.equal(memberTag(t[0]), 'Appeal upheld');
  assert.ok(!JSON.stringify(t).includes('b1000000'));
  assert.match(appealOutcomeLabel('not_upheld'), /review stands/);
});
