// Unit tests for the profile, privacy and communication models (UI-1E). Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_PROFILE,
  PRIVATE_VISIBILITY,
  parseProfile,
  setVisibility,
  validLink,
  validateProfile,
  visibleTo,
  type Profile,
} from '../../lib/profile.ts';
import {
  DEFAULT_PREFERENCES,
  getAccessLog,
  getConversations,
  getNotices,
  getNotifications,
  parsePreferences,
  setPreference,
  unreadCount,
} from '../../lib/communication.ts';

const filled: Profile = {
  displayName: 'Ada',
  headline: 'Learning product design by building',
  bio: 'I build accessible tools.',
  areas: ['design', 'software'],
  participation: 'both',
  links: ['https://example.com/ada', ''],
  visibility: PRIVATE_VISIBILITY,
};

test('a new profile is private: every field defaults to "only me"', () => {
  assert.ok(Object.values(EMPTY_PROFILE.visibility).every((a) => a === 'private'));
  assert.deepEqual(visibleTo(filled, 'pods'), []);
  assert.deepEqual(visibleTo(filled, 'members'), []);
});

test('sharing a field shows it to exactly the chosen audience', () => {
  let p = setVisibility(filled, 'headline', 'pods');
  p = setVisibility(p, 'displayName', 'members');
  assert.deepEqual(visibleTo(p, 'pods'), ['displayName', 'headline']);
  assert.deepEqual(visibleTo(p, 'members'), ['displayName']);
  assert.deepEqual(
    setVisibility(p, 'bio', 'everyone' as never).visibility.bio,
    'private',
    'unknown audiences are ignored',
  );
});

test('empty fields are never shown, whatever their visibility', () => {
  const p = setVisibility({ ...filled, headline: '  ' }, 'headline', 'members');
  assert.deepEqual(visibleTo(p, 'members'), []);
});

test('profile validation', () => {
  assert.deepEqual(validateProfile(filled), {});
  assert.ok(validateProfile({ ...filled, displayName: ' ' }).displayName);
  assert.ok(validateProfile({ ...filled, bio: 'x'.repeat(601) }).bio);
  assert.ok(validateProfile({ ...filled, areas: ['design', 'evil'] }).areas);
  assert.ok(validateProfile({ ...filled, links: ['http://example.com'] }).links);
  for (const bad of ['javascript:alert(1)', 'https://localhost', 'https://a:b@example.com'])
    assert.equal(validLink(bad), false, bad);
});

test('stored profiles are untrusted: unknown audiences become private', () => {
  assert.deepEqual(parseProfile(JSON.stringify(filled)), filled);
  assert.equal(parseProfile('{'), null);
  const p = parseProfile({
    displayName: 'x'.repeat(80),
    visibility: { bio: 'public', headline: 'members' },
    areas: ['design', 'design', 'nope'],
    participation: 'staff',
  });
  assert.ok(p);
  assert.equal(p.displayName.length, 50);
  assert.equal(p.visibility.bio, 'private');
  assert.equal(p.visibility.headline, 'members');
  assert.deepEqual(p.areas, ['design']);
  assert.equal(p.participation, '');
});

test('notification preferences: notices about you can never be turned off', () => {
  assert.equal(setPreference(DEFAULT_PREFERENCES, 'pod', false).pod, false);
  assert.equal(setPreference(DEFAULT_PREFERENCES, 'notices', false).notices, true);
  assert.equal(parsePreferences({ notices: false, reviews: false })?.notices, true);
  assert.equal(parsePreferences({ notices: false, reviews: false })?.reviews, false);
  assert.equal(parsePreferences('[]'), null);
});

test('loaders return only the viewer’s own records, and none without a data source', async () => {
  for (const load of [getNotifications, getConversations, getAccessLog, getNotices]) {
    assert.deepEqual(await load({ signedIn: false, roles: [] }), { kind: 'signed-out' });
    assert.deepEqual(await load({ signedIn: true, roles: [] }), { kind: 'not-connected' });
  }
  assert.equal(unreadCount([{ read: false }, { read: true }, { read: false }]), 2);
});
