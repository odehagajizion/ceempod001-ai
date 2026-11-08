// Unit tests for the consequential-action state machine. Run: npm run test:unit (Node's built-in test runner).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionReducer, initialActionState, type ActionEvent, type ActionState } from '../../components/patterns/consequential-action-state.ts';

const run = (events: ActionEvent[], from: ActionState = initialActionState) => events.reduce(actionReducer, from);

test('happy path: open → confirm → succeed shows the status', () => {
  const s = run([{ type: 'open' }, { type: 'confirm' }, { type: 'succeed', status: 'Notice sent' }]);
  assert.deepEqual(s, { phase: 'done', status: 'Notice sent', error: null });
});

test('confirmation cannot be skipped: confirm or succeed without opening does nothing', () => {
  assert.equal(run([{ type: 'confirm' }]).phase, 'idle');
  assert.equal(run([{ type: 'succeed', status: 'x' }]).phase, 'idle');
  assert.equal(run([{ type: 'fail', error: 'x' }]).phase, 'idle');
});

test('succeed is ignored until the user has confirmed', () => {
  const s = run([{ type: 'open' }, { type: 'succeed', status: 'Notice sent' }]);
  assert.equal(s.phase, 'confirming');
  assert.equal(s.status, null);
});

test('cancel returns to idle and records nothing', () => {
  assert.deepEqual(run([{ type: 'open' }, { type: 'cancel' }]), initialActionState);
});

test('cannot cancel or reset while the action is submitting', () => {
  const submitting = run([{ type: 'open' }, { type: 'confirm' }]);
  assert.equal(actionReducer(submitting, { type: 'cancel' }).phase, 'submitting');
  assert.equal(actionReducer(submitting, { type: 'reset' }).phase, 'submitting');
  assert.equal(actionReducer(submitting, { type: 'open' }).phase, 'submitting');
});

test('failure keeps a plain-language error and allows a retry through a new confirmation', () => {
  const failed = run([{ type: 'open' }, { type: 'confirm' }, { type: 'fail', error: 'Nothing was changed.' }]);
  assert.deepEqual(failed, { phase: 'failed', status: null, error: 'Nothing was changed.' });
  const retry = actionReducer(failed, { type: 'open' });
  assert.deepEqual(retry, { phase: 'confirming', status: null, error: null });
});

test('a second confirm while submitting cannot double-submit', () => {
  const s = run([{ type: 'open' }, { type: 'confirm' }, { type: 'confirm' }]);
  assert.equal(s.phase, 'submitting');
});
