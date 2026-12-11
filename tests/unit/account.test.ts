// Unit tests for the profile and privacy model (C3; lib/profile.ts) and the communication model (UI-1E).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AUDIENCES,
  PROFILE_ROWS,
  isAudience,
  optionLabel,
  parseOwnProfile,
  parseProfileView,
  profilePayload,
  rowValue,
  savedMessage,
  validLink,
  validateProfile,
  widenQuestion,
  widens,
  type ProfileForm,
} from '../../lib/profile.ts';
import {
  DEFAULT_PREFERENCES,
  getConversations,
  getNotices,
  getNotifications,
  parsePreferences,
  setPreference,
  unreadCount,
} from '../../lib/communication.ts';

const MIGRATION = readFileSync(
  join(
    import.meta.dirname,
    '..',
    '..',
    'supabase',
    'migrations',
    '20261123120000_c3_profile_privacy.sql',
  ),
  'utf8',
);

const filled: ProfileForm = {
  displayName: 'Ada',
  headline: 'Learning product design by building',
  about: 'I build accessible tools.\nOne line more.',
  links: ['https://example.com/ada'],
  country: 'NG',
  city: 'Lagos',
  experience: 'some_basics',
  intents: ['join_pod'],
  skills: ['design'],
  learning: ['product_design'],
  interests: ['education'],
  hours: '5_8',
  freeTimes: ['weekends'],
};

test('P-1 and D3 S-7: the rows equal the latest private.profile_fields() exactly, in order', () => {
  const latest = readFileSync(
    join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261127120000_d3_skill_levels.sql'),
    'utf8',
  );
  const m = /array\[('name'[^\]]*)\]/.exec(latest);
  assert.ok(m);
  const sql = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(
    PROFILE_ROWS.map((r) => r.id),
    sql,
  );
});

test('R-08: three audiences, Only me first; unknown audiences are refused', () => {
  assert.deepEqual(
    AUDIENCES.map((a) => a.label),
    ['Only me', 'My Pods', 'All members'],
  );
  assert.ok(isAudience('all_members') && !isAudience('everyone') && !isAudience('private'));
});

test('R-10: only widening asks first', () => {
  assert.ok(widens('only_me', 'my_pods'));
  assert.ok(widens('only_me', 'all_members'));
  assert.ok(widens('my_pods', 'all_members'));
  assert.ok(!widens('all_members', 'my_pods'));
  assert.ok(!widens('my_pods', 'only_me'));
  assert.ok(!widens('only_me', 'only_me'));
  assert.match(widenQuestion('name', 'all_members').body, /Anyone with a Ceempod account/);
  // E3: Pods are live; the question says who can see the row now, and never that nobody can.
  assert.match(widenQuestion('name', 'my_pods').body, /Current members of Pods you belong to will be able to see your name/);
  assert.doesNotMatch(widenQuestion('name', 'my_pods').body, /not live|nobody else/);
  assert.doesNotMatch(AUDIENCES.find((a) => a.value === 'my_pods')!.hint, /not live|only you/);
});

test('SC-09: the saved message says the row and who can now see it', () => {
  assert.equal(
    savedMessage('location', 'all_members'),
    'Saved. City and country is now visible to: All members. This change is in your history. You can change it back any time.',
  );
});

test('P-15: links are full https addresses only', () => {
  assert.ok(validLink('https://example.com/ada?x=1'));
  for (const bad of [
    'javascript:alert(1)',
    'http://example.com',
    'https://localhost',
    'https://a:b@example.com',
    'https://ex ample.com',
    'https://example.com/',
  ])
    assert.equal(validLink(bad), false, bad);
});

test('profile validation: name required, limits, lists, links', () => {
  assert.deepEqual(validateProfile(filled), {});
  assert.ok(validateProfile({ ...filled, displayName: ' ' }).displayName);
  assert.ok(validateProfile({ ...filled, about: 'x'.repeat(601) }).about);
  assert.ok(validateProfile({ ...filled, headline: 'bell' }).headline);
  assert.ok(validateProfile({ ...filled, skills: ['hacking'] }).skills);
  assert.ok(validateProfile({ ...filled, country: 'ZZ' }).country);
  assert.ok(validateProfile({ ...filled, links: ['https://a.com', 'https://a.com'] }).links);
  assert.ok(
    validateProfile({
      ...filled,
      links: ['https://a.com', 'https://b.com', 'https://c.com', 'https://d.com'],
    }).links,
  );
});

test('the payload holds every editable key, empty text as null, links deduplicated', () => {
  const p = profilePayload({
    ...filled,
    headline: ' ',
    links: ['https://a.com', ' ', 'https://a.com'],
  });
  assert.equal(p.headline, null);
  assert.deepEqual(p.links, ['https://a.com']);
  assert.deepEqual(Object.keys(p).sort(), [
    'city',
    'country',
    'display_name',
    'experience',
    'free_times',
    'headline',
    'hours',
    'intents',
    'interests',
    'learning',
    'links',
    'skills',
    'summary',
  ]);
});

test('P-8: a viewer sees only the rows the database returned; a private name is "A Ceempod member"', () => {
  const v = parseProfileView({
    visible: ['location', 'secret'],
    display_label: 'A Ceempod member',
    location: { country: 'GH', city: 'Accra' },
  });
  assert.deepEqual(v.visible, ['location']);
  assert.equal(v.displayLabel, 'A Ceempod member');
  assert.equal(rowValue('location', v, optionLabel), 'Accra, Ghana');
  assert.equal(parseProfileView(null).displayLabel, 'A Ceempod member');
});

test('D3: levels and reviewed evidence are read defensively and shown in plain words', () => {
  const v = parseProfileView({
    visible: ['levels', 'reviewed_evidence'],
    levels: [
      { skill: 'research', level: 'practising' },
      { skill: 'design', level: 'exploring' },
      { skill: 'cooking', level: 'demonstrated' },
      { skill: 'data', level: 'expert' },
    ],
    reviewed_evidence: [
      { title: 'Interview notes', skill: 'research', links: ['https://ok.com', 'javascript:x'] },
      { title: '' },
    ],
  });
  assert.equal(rowValue('levels', v, optionLabel), 'Research: Practising');
  assert.equal(rowValue('reviewed_evidence', v, optionLabel), 'Interview notes');
  assert.deepEqual(v.reviewedEvidence[0]?.links, ['https://ok.com']);
});

test('the owner view is read defensively: unknown audiences fall back to Only me', () => {
  const o = parseOwnProfile({
    visible: ['name'],
    name: 'Ada',
    visibility: { name: 'all_members', about: 'everyone' },
    time_zone: 'Bad/Zone',
    recent_changes: [
      { at: '2026-11-19T10:00:00Z', field: 'name', from: 'only_me', to: 'all_members' },
      { field: 'x' },
    ],
  });
  assert.equal(o.visibility.name, 'all_members');
  assert.equal(o.visibility.about, 'only_me');
  assert.equal(o.timeZone, '');
  assert.equal(o.recentChanges.length, 1);
});

test('notification preferences: notices about you can never be turned off', () => {
  assert.equal(setPreference(DEFAULT_PREFERENCES, 'pod', false).pod, false);
  assert.equal(setPreference(DEFAULT_PREFERENCES, 'notices', false).notices, true);
  assert.equal(parsePreferences({ notices: false, reviews: false })?.notices, true);
  assert.equal(parsePreferences({ notices: false, reviews: false })?.reviews, false);
  assert.equal(parsePreferences('[]'), null);
});

test('loaders return only the viewer’s own records, and none without a data source', async () => {
  for (const load of [getNotifications, getConversations, getNotices]) {
    assert.deepEqual(await load({ signedIn: false, roles: [] }), { kind: 'signed-out' });
    assert.deepEqual(await load({ signedIn: true, roles: [] }), { kind: 'not-connected' });
  }
  assert.equal(unreadCount([{ read: false }, { read: true }, { read: false }]), 2);
});
