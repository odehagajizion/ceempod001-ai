// C4 access-log model (lib/access-log.ts): plain words per action, the unknown-action fallback, who is named,
// defensive parsing, filters and the keyset cursor. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FILTERS,
  decodeCursor,
  describe,
  encodeCursor,
  parseEntry,
  parseFilter,
  type LogEntry,
} from '../../lib/access-log.ts';

const MIGRATION = readFileSync(
  join(
    import.meta.dirname,
    '..',
    '..',
    'supabase',
    'migrations',
    '20261124120000_c4_access_log.sql',
  ),
  'utf8',
);
const entry = (over: Partial<LogEntry>): LogEntry => ({
  id: '11111111-1111-4111-8111-111111111111',
  at: '2026-11-19T09:50:01.906559+00:00',
  action: 'profile.updated',
  actor: 'you',
  reason: '',
  correctsId: '',
  details: {},
  ...over,
});

test('every action the page describes has an allowlist entry in the view', () => {
  for (const a of [
    'role.granted',
    'role.revoked',
    'role.bootstrapped',
    'profile.updated',
    'profile.visibility_changed',
    'profile.viewed',
    'conduct.accepted',
  ])
    assert.match(MIGRATION, new RegExp(`when '${a.replace('.', '\\.')}' then`), a);
});

test('L-2: who is "You", the system, or a role; never a person or an id', () => {
  assert.equal(describe(entry({ actor: 'you' })).who, 'You');
  assert.equal(describe(entry({ actor: 'system' })).who, 'Ceempod (system)');
  assert.equal(describe(entry({ actor: 'guild_reviewer' })).who, 'A Guild reviewer');
  assert.equal(describe(entry({ actor: 'b1000000-0000-4000-8000-000000000003' })).who, 'Someone');
});

test('L-3: the detail of each action, in plain words', () => {
  assert.equal(
    describe(entry({ action: 'role.granted', details: { role: 'guild_reviewer' } })).detail,
    'Role: Guild reviewer',
  );
  assert.equal(
    describe(
      entry({
        action: 'profile.visibility_changed',
        details: { field: 'location', from: 'only_me', to: 'all_members' },
      }),
    ).detail,
    'City and country: Only me to All members',
  );
  assert.equal(
    describe(
      entry({
        action: 'profile.viewed',
        actor: 'guild_reviewer',
        details: { fields: ['name', 'skills', 'bogus'] },
      }),
    ).detail,
    'Could see: Name, Skills, learning and interests',
  );
  assert.equal(
    describe(entry({ action: 'profile.updated', details: { fields: ['summary', 'links'] } }))
      .detail,
    'Changed: about, links',
  );
  assert.equal(
    describe(entry({ action: 'conduct.accepted', details: { version: 'draft-1' } })).detail,
    'Version: draft-1',
  );
  assert.equal(describe(entry({ action: 'onboarding.completed' })).detail, '');
});

test('L-7: an unknown action is "Other activity" with no details, even if details were present', () => {
  const d = describe(entry({ action: 'future.thing', details: { secret: 'x' } }));
  assert.equal(d.what, 'Other activity');
  assert.equal(d.detail, '');
  assert.equal(d.known, false);
});

test('malformed details never produce text', () => {
  assert.equal(
    describe(
      entry({
        action: 'profile.visibility_changed',
        details: { field: 'salary', from: 'x', to: 'y' },
      }),
    ).detail,
    '',
  );
  assert.equal(
    describe(entry({ action: 'role.revoked', details: { role: 'admin' } })).detail,
    'Role: a role',
  );
});

test('rows are parsed defensively', () => {
  assert.equal(parseEntry(null), null);
  assert.equal(parseEntry({ id: 'not-a-uuid', occurred_at: '2026-11-19T09:00:00Z' }), null);
  assert.equal(
    parseEntry({ id: '11111111-1111-4111-8111-111111111111', occurred_at: 'yesterday' }),
    null,
  );
  const e = parseEntry({
    id: '11111111-1111-4111-8111-111111111111',
    occurred_at: '2026-11-19T09:00:00Z',
    action: 'profile.updated',
    actor: 'you',
    details: ['not', 'an', 'object'],
    corrects_event_id: 'nope',
  });
  assert.ok(e);
  assert.deepEqual(e.details, {});
  assert.equal(e.correctsId, '');
});

test('L-4: four filters; unknown filter values mean All', () => {
  assert.deepEqual(
    FILTERS.map((f) => f.id),
    ['all', 'mine', 'guild', 'roles'],
  );
  assert.equal(parseFilter('guild'), 'guild');
  assert.equal(parseFilter('everything'), 'all');
  assert.equal(parseFilter(undefined), 'all');
});

test('L-5: the cursor keeps the exact database time (microseconds) and refuses anything else', () => {
  const e = entry({});
  assert.deepEqual(decodeCursor(encodeCursor(e)), { at: e.at, id: e.id });
  assert.equal(decodeCursor('2026-11-19T09:50:01Z_not-a-uuid'), null);
  assert.equal(decodeCursor("2026-11-19'; drop_11111111-1111-4111-8111-111111111111"), null);
  assert.equal(decodeCursor(undefined), null);
});
