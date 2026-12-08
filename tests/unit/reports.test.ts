// Fb report model (lib/reports.ts): categories and outcomes match the database; the notice wording never names the
// reporter; the functions' JSON is read defensively. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CATEGORIES,
  NOTE_MAX,
  OUTCOMES,
  noticeText,
  parseAssigned,
  parseMyReports,
  parseNotices,
  parseQueue,
  parseReviewers,
  statusName,
  validateNote,
} from '../../lib/reports.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261202120000_fb_reports.sql'),
  'utf8',
);
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';

test('M-9, M-11: categories, outcomes and the note limit match the database', () => {
  assert.ok(MIGRATION.includes(`category in (${CATEGORIES.map((c) => `'${c.value}'`).join(', ')})`));
  assert.ok(MIGRATION.includes(`outcome in (${OUTCOMES.map((o) => `'${o.value}'`).join(', ')})`));
  assert.ok(MIGRATION.includes(`private.text_ok(note, ${NOTE_MAX})`));
  assert.deepEqual(CATEGORIES.map((c) => c.label), ['Threat or fear for my safety', 'Harassment or bullying', 'Something else that breaks the conduct code']);
});

test('notes', () => {
  assert.equal(validateNote(''), undefined);
  assert.ok(validateNote('', true));
  assert.ok(validateNote('x'.repeat(NOTE_MAX + 1)));
  assert.ok(validateNote('bell\u0007'));
});

test('M-11: notice wording; the reported member is never told who reported', () => {
  const [mine, theirs] = parseNotices([
    { kind: 'report_closed_reporter', ref: 1001, category: 'harassment', outcome: 'guidance', created_at: 't' },
    { kind: 'report_closed_reported', ref: 1001, category: 'harassment', outcome: 'guidance', created_at: 't', reporter: 'Ada' },
    { kind: 'something_else', ref: 1, category: 'harassment', outcome: 'guidance' },
  ]);
  assert.equal(noticeText(mine!), 'Your report R-1001 is closed. Outcome: Guidance given to the member.');
  assert.ok(noticeText(theirs!).includes('Harassment or bullying') && !noticeText(theirs!).includes('Ada'));
  assert.equal(parseNotices([{ kind: 'report_closed_reporter', category: 'x', outcome: 'guidance' }]).length, 0);
});

test('M-10: the queue and reviewer options carry no message or names beyond the reviewer list', () => {
  assert.deepEqual(parseQueue([{ report_id: ID, ref: 1002, category: 'safety', status: 'received', created_at: 't', body: 'x' }]), [
    { reportId: ID, ref: 'R-1002', category: 'safety', status: 'received', createdAt: 't' },
  ]);
  assert.deepEqual(parseReviewers([{ reviewer_id: ID, name: '', conflict: 'in_conversation' }, { reviewer_id: 'x' }]), [
    { reviewerId: ID, name: 'A safety reviewer', conflict: 'in_conversation' },
  ]);
  assert.equal(statusName('received'), 'Waiting for a reviewer');
});

test('F4: the assigned report holds one message or none; reports are read row by row', () => {
  const a = parseAssigned({ report_id: ID, ref: 1003, category: 'conduct', status: 'assigned', message: { body: 'Hi', sender: '', sent_at: 't' }, notes: [{ author: 'x', note: 'n' }] });
  assert.ok(a);
  assert.deepEqual(a.message, { body: 'Hi', sender: 'A Ceempod member', sentAt: 't' });
  assert.deepEqual(a.notes.map((n) => n.author), ['reporter']);
  assert.equal(parseAssigned({ report_id: ID, category: 'conduct', message: null })?.message, null);
  assert.equal(parseAssigned({ report_id: ID, category: 'nope' }), null);
  assert.deepEqual(parseMyReports([{ report_id: ID, ref: 1004, category: 'safety', status: 'closed', outcome: 'no_action', message_id: 'bad' }]).map((r) => [r.ref, r.outcome, r.messageId]), [['R-1004', 'no_action', '']]);
});
