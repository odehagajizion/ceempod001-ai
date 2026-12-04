// E3a consent model (lib/matching.ts) and its access-log entries: the database's JSON is read defensively (anything
// unexpected is off and not live), the copy is the approved spec §5 wording, and each event is described with only
// the new value. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONSENT_COPY, POD_SETTING_COPY, parseConsent, statusLabel } from '../../lib/matching.ts';
import { describe, type LogEntry } from '../../lib/access-log.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261206120000_e3a_matching_consent.sql'),
  'utf8',
);
const ID = '11111111-1111-4111-8111-111111111111';
const entry = (action: string, details: Record<string, unknown> = {}): LogEntry =>
  ({ id: ID, at: 't', action, actor: 'you', reason: '', correctsId: '', details });

test('PE-3: consent reads the database fields; off, never changed and not live by default', () => {
  assert.deepEqual(parseConsent({ on: true, changed_at: '2026-12-04T10:00:00Z', suggestions_live: false }), {
    on: true,
    changedAt: '2026-12-04T10:00:00Z',
    live: false,
  });
  assert.deepEqual(parseConsent({ on: false, changed_at: null, suggestions_live: false }), { on: false, changedAt: '', live: false });
});

test('PE-3, PE-14: anything unexpected reads as off and not live', () => {
  const off = { on: false, changedAt: '', live: false };
  for (const raw of [null, undefined, 'on', 1, [], [{ on: true }]]) assert.deepEqual(parseConsent(raw), off, String(raw));
  assert.deepEqual(parseConsent({ on: 'true', changed_at: 'not a date', suggestions_live: 1 }), off);
  assert.equal(parseConsent({ changed_at: `2026-12-04T10:00:00Z${' '.repeat(100)}` }).changedAt.length <= 64, true);
});

test('PE-16: the setting copy is the approved spec §5 wording', () => {
  assert.equal(CONSENT_COPY.title, 'Pod suggestions');
  assert.ok(CONSENT_COPY.body.startsWith('Let Ceempod suggest Pods that may suit you, using only the parts of your profile'));
  assert.ok(CONSENT_COPY.body.includes('Off unless you turn it on.'));
  assert.equal(POD_SETTING_COPY.label, 'Open to suggested members');
  assert.equal(POD_SETTING_COPY.body, 'Ceempod may suggest this Pod to members who opted in. You still decide every request.');
  assert.match(CONSENT_COPY.notLive, /not suggesting Pods yet/);
  assert.match(POD_SETTING_COPY.notLive, /not suggesting Pods yet/);
  assert.equal(statusLabel(true), 'On');
  assert.equal(statusLabel(false), 'Off');
});

test('access log: each E3a event the page describes has an entry in the view, with only the new value', () => {
  for (const a of ['matching.consent_given', 'matching.consent_withdrawn', 'pod.suggestions_changed', 'pod.interests_changed']) {
    assert.match(MIGRATION, new RegExp(`when '${a.replace('.', '\\.')}' then`), a);
    assert.equal(describe(entry(a)).known, true, a);
  }
  assert.equal(describe(entry('matching.consent_given')).what, 'Turned on Pod suggestions');
  assert.equal(describe(entry('matching.consent_withdrawn')).what, 'Turned off Pod suggestions');
  assert.equal(describe(entry('matching.consent_given', { extra: 'x' })).detail, '');
  assert.equal(describe(entry('pod.suggestions_changed', { open: true })).what, 'Opened a Pod to suggested members');
  assert.equal(describe(entry('pod.suggestions_changed', { open: false })).what, 'Closed a Pod to suggested members');
  assert.equal(describe(entry('pod.interests_changed', { interests: ['health', 'farming'] })).detail, 'Interests: Health, Farming');
  assert.equal(describe(entry('pod.interests_changed', { interests: ['space', 3] })).detail, 'Interests: none');
  assert.equal(describe(entry('pod.interests_changed', { interests: [] })).detail, 'Interests: none');
});

test('PE-14: nothing in the API can turn suggestions on; the switch starts off', () => {
  assert.ok(MIGRATION.includes("insert into private.feature_settings (key, enabled) values ('pod_suggestions', false);"));
  assert.ok(MIGRATION.includes('revoke all on private.feature_settings from public, anon, authenticated, service_role;'));
  const granted = [...MIGRATION.matchAll(/'(public\.[a-z_]+)\(/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(granted)].sort(), [
    'public.get_my_matching_consent',
    'public.set_matching_consent',
    'public.set_pod_interests',
    'public.set_pod_suggestions',
  ]);
});
