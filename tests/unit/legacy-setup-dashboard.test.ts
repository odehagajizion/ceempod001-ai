// Unit tests for the onboarding model (UI-1A). Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_ANSWERS,
  MAX_INTERESTS,
  ONBOARDING_STEPS,
  firstIncompleteStep,
  isComplete,
  parseDraft,
  summarise,
  validateStep,
  type OnboardingAnswers,
} from '../../lib/legacy-setup.ts';

const complete: OnboardingAnswers = {
  displayName: 'Ada',
  stage: 'working',
  participation: 'both',
  interests: ['software', 'design'],
  goal: 'project',
  time: '3-6',
};

test('onboarding has five steps, welcome first and review last', () => {
  assert.equal(ONBOARDING_STEPS.length, 5);
  assert.equal(ONBOARDING_STEPS[0].id, 'welcome');
  assert.equal(ONBOARDING_STEPS[4].id, 'review');
});

test('each step validates its own answers', () => {
  assert.deepEqual(Object.keys(validateStep('about', EMPTY_ANSWERS)).sort(), [
    'displayName',
    'participation',
    'stage',
  ]);
  assert.deepEqual(Object.keys(validateStep('interests', EMPTY_ANSWERS)), ['interests']);
  assert.deepEqual(Object.keys(validateStep('goals', EMPTY_ANSWERS)).sort(), ['goal', 'time']);
  assert.deepEqual(validateStep('welcome', EMPTY_ANSWERS), {});
  for (const s of ONBOARDING_STEPS) assert.deepEqual(validateStep(s.id, complete), {});
});

test('names are trimmed and length-limited; unknown option values are rejected', () => {
  assert.ok(validateStep('about', { ...complete, displayName: '   ' }).displayName);
  assert.ok(validateStep('about', { ...complete, displayName: 'x'.repeat(51) }).displayName);
  assert.ok(validateStep('about', { ...complete, stage: 'university-only' }).stage);
  assert.ok(validateStep('about', { ...complete, participation: 'staff' }).participation);
});

test(`interests: at least one, at most ${MAX_INTERESTS}`, () => {
  assert.ok(
    validateStep('interests', { ...complete, interests: ['a', 'b', 'c', 'd', 'e', 'f'] }).interests,
  );
  assert.deepEqual(validateStep('interests', { ...complete, interests: ['software'] }), {});
});

test('firstIncompleteStep returns the first unfinished step, or review when complete', () => {
  assert.equal(firstIncompleteStep(EMPTY_ANSWERS), 1);
  assert.equal(firstIncompleteStep({ ...complete, interests: [] }), 2);
  assert.equal(firstIncompleteStep({ ...complete, time: '' }), 3);
  assert.equal(firstIncompleteStep(complete), 4);
  assert.equal(isComplete(complete), true);
  assert.equal(isComplete(EMPTY_ANSWERS), false);
});

test('summary uses plain labels and links each answer to its step', () => {
  const s = summarise(complete);
  assert.deepEqual(
    s.find((r) => r.label === 'How you take part'),
    { label: 'How you take part', value: 'Both', step: 'about' },
  );
  assert.equal(
    s.find((r) => r.label === 'Areas')?.value,
    'Software development, Design and user experience',
  );
  assert.equal(
    summarise(EMPTY_ANSWERS).find((r) => r.label === 'Main goal')?.value,
    'Not answered',
  );
});

test('parseDraft treats stored drafts as untrusted', () => {
  assert.deepEqual(parseDraft(JSON.stringify(complete)), complete);
  assert.equal(parseDraft('{not json'), null);
  assert.equal(parseDraft('[]'), null);
  assert.equal(parseDraft(null), null);
  assert.equal(parseDraft('x'.repeat(10_001)), null);
  const hostile = parseDraft({
    displayName: 42,
    stage: 'admin',
    participation: 'builder',
    interests: [
      'software',
      'software',
      'evil',
      7,
      'design',
      'data-ai',
      'product',
      'marketing',
      'business',
    ],
    goal: '<script>',
    time: '6-10',
    role: 'guild_lead',
  });
  assert.deepEqual(hostile, {
    displayName: '',
    stage: '',
    participation: 'builder',
    interests: ['software', 'design', 'data-ai', 'product', 'marketing'],
    goal: '',
    time: '6-10',
  });
  assert.equal('role' in (hostile as object), false);
});

// The dashboard model has its own tests: tests/unit/dashboard.test.ts.
