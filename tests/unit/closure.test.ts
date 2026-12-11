// L3a closing an account (lib/closure.ts): defensive reading, the fixed wording (no legal claims), open items.
// Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLOSURE_SUMMARY, COOLING_OFF_DAYS, daysUntil, openItemLines, parseMyClosure, parseQueue } from '../../lib/closure.ts';

const MIGRATION = readFileSync(join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261213120000_l3a_account_closure.sql'), 'utf8');
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';

test('L3-5: 14 days, the same in the database and the wording', () => {
  assert.equal(COOLING_OFF_DAYS, 14);
  assert.match(MIGRATION, /close_after timestamptz not null default now\(\) \+ interval '14 days'/);
  assert.match(CLOSURE_SUMMARY.timing, /14 days/);
  assert.match(MIGRATION, /due_by', r\.requested_at \+ interval '30 days'/);
});

test('L3-4, L3-12: the summary says what is erased and kept, and makes no legal claim', () => {
  const all = [...CLOSURE_SUMMARY.erased, ...CLOSURE_SUMMARY.kept, CLOSURE_SUMMARY.notAutomatic, CLOSURE_SUMMARY.timing].join(' ');
  assert.match(all, /A former member/);
  assert.match(all, /not searched or removed automatically/);
  assert.doesNotMatch(all, /NDPA|NDPC|GDPR|compliant|certified|guarantee|legally/i);
});

test('get_my_closure is read defensively; unreadable means not closing', () => {
  assert.deepEqual(parseMyClosure(null), {
    closing: false, requestedAt: '', closeAfter: '', openItems: { podsLedWithMembers: 0, reviewsAssigned: 0, appealsAssigned: 0 }, mfaRequired: false,
  });
  const c = parseMyClosure({ closing: true, close_after: '2026-12-21T10:00:00Z', open_items: { pods_led_with_members: 2, reviews_assigned: -1 }, mfa_required: 'yes' });
  assert.deepEqual([c.closing, c.closeAfter, c.openItems.podsLedWithMembers, c.openItems.reviewsAssigned, c.mfaRequired], [true, '2026-12-21T10:00:00Z', 2, 0, false]);
});

test('open items in words; none gives no lines', () => {
  assert.deepEqual(openItemLines({ podsLedWithMembers: 0, reviewsAssigned: 0, appealsAssigned: 0 }), []);
  const lines = openItemLines({ podsLedWithMembers: 2, reviewsAssigned: 1, appealsAssigned: 0 });
  assert.equal(lines.length, 2);
  assert.match(lines[0]!, /You lead 2 Pods/);
  assert.match(lines[1]!, /a review to write/);
});

test('the Guild queue is read defensively', () => {
  const q = parseQueue([{ request_id: ID, name: '', ready: true, due_by: '2027-01-01T00:00:00Z', removal_note: 'x'.repeat(2000) }, { request_id: 'bad' }]);
  assert.equal(q.length, 1);
  assert.deepEqual([q[0]!.name, q[0]!.ready, q[0]!.removalNote.length], ['A Ceempod member', true, 1000]);
  assert.equal(daysUntil('2026-12-11T00:00:00Z', Date.parse('2026-12-01T00:00:00Z')), 10);
});
