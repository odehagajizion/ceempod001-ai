// Fa messaging model (lib/messaging.ts): the composer rule matches the database, and the functions' JSON is read
// defensively (messages in order, unknown kinds dropped, names never invented). Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MESSAGE_MAX,
  filterOf,
  inFilter,
  parseBlocks,
  parseConversation,
  parseInbox,
  parsePeople,
  validateMessage,
} from '../../lib/messaging.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261201120000_fa_messaging.sql'),
  'utf8',
);
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';
const ID2 = '1c7f9d2f-4d2b-4e8f-8a11-234567890abc';

test('M-3, M-5: the 2,000-character rule and the approved limits match the database', () => {
  assert.ok(MIGRATION.includes(`private.text_ok(body, ${MESSAGE_MAX})`));
  assert.ok(MIGRATION.includes("interval '1 minute') >= 20"));
  assert.ok(MIGRATION.includes("interval '1 day') >= 300"));
  assert.ok(MIGRATION.includes("interval '1 day') >= 10"));
});

test('M-3: the composer rule', () => {
  assert.equal(validateMessage('Hello'), undefined);
  assert.equal(validateMessage('Line one\nLine two\twith a tab'), undefined);
  assert.ok(validateMessage('   '));
  assert.ok(validateMessage('x'.repeat(MESSAGE_MAX + 1)));
  assert.ok(validateMessage('bell\u0007'));
});

test('M-7: the inbox is read row by row; filters', () => {
  const rows = parseInbox([
    { conversation_id: ID, kind: 'pod', title: 'Maps', unread: 2, can_send: true, last_message_at: '2026-11-20T10:00:00Z' },
    { conversation_id: ID2, kind: 'direct', title: '', unread: -3, can_send: 'yes' },
    { conversation_id: ID, kind: 'support' },
    { conversation_id: 'bad', kind: 'pod' },
  ]);
  assert.deepEqual(rows.map((r) => [r.kind, r.title, r.unread, r.canSend]), [['pod', 'Maps', 2, true], ['direct', 'A Ceempod member', 0, false]]);
  assert.deepEqual(inFilter(rows, 'direct').map((r) => r.conversationId), [ID2]);
  assert.equal(filterOf('everything'), 'all');
  assert.deepEqual(parseInbox(null), []);
});

test('M-4: messages come back in order; malformed ones are dropped', () => {
  const c = parseConversation({
    conversation_id: ID, kind: 'direct', title: 'Ada', other_member_id: ID2, i_blocked: false, can_send: true, has_more: true,
    messages: [
      { message_id: ID2, seq: 2, body: 'Second', sent_at: 't2', is_me: true, sender: 'Me' },
      { message_id: ID, seq: 1, body: 'First', sent_at: 't1', sender: '' },
      { message_id: 'bad', seq: 3, body: 'Dropped' },
      { message_id: ID, seq: 0, body: 'Dropped too' },
    ],
  });
  assert.ok(c);
  assert.deepEqual(c.messages.map((m) => [m.seq, m.body, m.sender, m.isMe]), [[1, 'First', 'A Ceempod member', false], [2, 'Second', 'Me', true]]);
  assert.equal(c.hasMore, true);
  assert.equal(c.otherMemberId, ID2);
  assert.equal(parseConversation({ conversation_id: ID, kind: 'group' }), null);
});

test('R-21, M-6: people and blocks', () => {
  assert.deepEqual(parsePeople([{ member_id: ID, name: 'Ada', blocked_by_me: true }, { member_id: 'x' }]), [{ memberId: ID, name: 'Ada', blockedByMe: true }]);
  assert.deepEqual(parseBlocks([{ member_id: ID2, since: 't' }]), [{ memberId: ID2, name: 'A Ceempod member', since: 't' }]);
});
