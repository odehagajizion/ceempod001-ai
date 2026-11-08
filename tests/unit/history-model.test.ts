// Unit tests for the append-only history model. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendEntry, deriveTimeline, HistoryError, type HistoryEntry } from '../../components/patterns/history-model.ts';

const decision: HistoryEntry = { id: 'e1', at: '2026-11-01T09:00:00Z', actor: 'Sample Guild reviewer', title: 'Decision recorded' };
const request: HistoryEntry = { id: 'e2', at: '2026-11-02T09:00:00Z', actor: 'Sample Guild reviewer', title: 'Reversal requested' };
const reversal: HistoryEntry = { id: 'e3', at: '2026-11-05T09:00:00Z', actor: 'Sample Guild lead', title: 'Reversal approved', supersedes: 'e1' };

test('timeline is newest first', () => {
  assert.deepEqual(deriveTimeline([decision, request]).map((e) => e.id), ['e2', 'e1']);
});

test('a superseding entry marks the old one Superseded without changing its content', () => {
  const t = deriveTimeline([decision, request, reversal]);
  const old = t.find((e) => e.id === 'e1');
  assert.equal(old?.supersededBy, 'e3');
  assert.equal(old?.title, decision.title);
  assert.equal(old?.at, decision.at);
  assert.equal(t.find((e) => e.id === 'e3')?.supersededBy, null);
});

test('appendEntry never mutates the existing log', () => {
  const log = [decision];
  const next = appendEntry(log, request);
  assert.equal(log.length, 1);
  assert.equal(next.length, 2);
});

test('rejects duplicate ids, unknown targets, self-supersession, double supersession and time travel', () => {
  assert.throws(() => deriveTimeline([decision, { ...request, id: 'e1' }]), HistoryError);
  assert.throws(() => deriveTimeline([{ ...reversal, supersedes: 'nope' }]), HistoryError);
  assert.throws(() => deriveTimeline([{ ...decision, supersedes: 'e1' }]), HistoryError);
  assert.throws(() => deriveTimeline([decision, reversal, { ...reversal, id: 'e4', at: '2026-11-06T09:00:00Z' }]), HistoryError);
  assert.throws(() => deriveTimeline([decision, { ...reversal, at: '2026-10-01T00:00:00Z' }]), HistoryError);
  assert.throws(() => deriveTimeline([{ ...decision, at: 'yesterday' }]), HistoryError);
});

test('appendEntry rejects an entry that would make the log invalid, leaving the log unchanged', () => {
  const log = [decision, reversal];
  assert.throws(() => appendEntry(log, { ...reversal, id: 'e9', at: '2026-11-09T00:00:00Z' }), HistoryError);
  assert.equal(log.length, 2);
});
