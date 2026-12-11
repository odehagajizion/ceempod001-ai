// E2a Pods model (lib/pod.ts): the form rules match the database, and the functions' JSON is read defensively
// (no fit labels, names as the database gives them). Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FOCUS_SKILLS,
  LABELS,
  LIMITS,
  POD_INTERESTS,
  RHYTHM,
  WEEKLY_TIME,
  coverageLine,
  parseCard,
  parseCoverage,
  parseCards,
  parseDetail,
  parseMyPods,
  interestName,
  interestsOk,
  validatePod,
  type PodForm,
} from '../../lib/pod.ts';
import { SKILL_OPTIONS } from '../../lib/onboarding.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261129120000_e2a_pods.sql'),
  'utf8',
);
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';
const ID2 = '1c7f9d2f-4d2b-4e8f-8a11-234567890abc';
const good: PodForm = {
  name: 'Accessible maps',
  purpose: 'Build a city map app that works with screen readers.',
  focusSkills: ['design', 'research'],
  seats: 4,
  weeklyTime: '3-6',
  rhythm: 'weekly',
  label: 'builder',
};

test('E-2: weekly time, rhythm and labels match the database lists; focus skills are the one catalogue (C2.2: 10)', () => {
  const list = (o: readonly { value: string }[]) => o.map((x) => `'${x.value}'`).join(', ');
  assert.ok(MIGRATION.includes(`when 'weekly_time' then array[${list(WEEKLY_TIME)}]`));
  assert.ok(MIGRATION.includes(`when 'rhythm' then array[${list(RHYTHM)}]`));
  assert.ok(MIGRATION.includes(`label text not null check (label in (${list(LABELS)}))`));
  assert.equal(FOCUS_SKILLS, SKILL_OPTIONS, 'Pods use the one skill catalogue');
  assert.deepEqual(FOCUS_SKILLS.slice(-2).map((s) => s.value), ['product', 'business']);
  assert.ok(MIGRATION.includes('seats smallint not null check (seats between 3 and 6)'));
  assert.ok(MIGRATION.includes('char_length(purpose) >= 20'));
});

test('E-2: a complete form passes; each rule is named', () => {
  assert.deepEqual(validatePod(good), {});
  const e = validatePod({ name: ' ', purpose: 'short', focusSkills: [], seats: 7, weeklyTime: 'x', rhythm: '', label: 'lead' });
  assert.deepEqual(Object.keys(e).sort(), ['focusSkills', 'label', 'name', 'purpose', 'rhythm', 'seats', 'weeklyTime']);
  assert.ok(validatePod({ ...good, name: 'x'.repeat(LIMITS.name + 1) }).name);
  assert.ok(validatePod({ ...good, name: 'two\nlines' }).name);
  assert.ok(validatePod({ ...good, purpose: 'x'.repeat(LIMITS.purpose + 1) }).purpose);
  assert.ok(validatePod({ ...good, purpose: `Has a control character\u0007 in the middle.` }).purpose);
  assert.ok(validatePod({ ...good, focusSkills: ['design', 'data', 'writing', 'research'] }).focusSkills);
  assert.ok(validatePod({ ...good, focusSkills: ['astrology'] }).focusSkills);
  assert.ok(validatePod({ ...good, seats: 2 }).seats);
  assert.ok(validatePod({ ...good, seats: 3.5 }).seats);
});

test('E-3, E-7: a card is read field by field; anything extra (such as fit labels) is dropped', () => {
  const c = parseCard({
    pod_id: ID, name: 'Maps', purpose: 'Build maps.', focus_skills: ['design', 'astrology', 3], seats: 4, open_seats: -1,
    weekly_time: '3-6', rhythm: 'weekly', founder: '', fit: 'Fits you', members: ['x'],
  });
  assert.deepEqual(c, {
    podId: ID, name: 'Maps', purpose: 'Build maps.', focusSkills: ['design'], seats: 4, openSeats: 0,
    weeklyTime: '3-6', rhythm: 'weekly', interests: [], founder: 'A Ceempod member', lead: 'founder',
  });
  assert.equal(parseCard({ pod_id: 'not-an-id' }), null);
  assert.deepEqual(parseCards([{ pod_id: ID }, null, 'x', { pod_id: 'bad' }]).map((p) => p.podId), [ID]);
  assert.deepEqual(parseCards({ not: 'a list' }), []);
});

test('E-6: My Pods reads the role, pending counts and the member\'s own requests', () => {
  const m = parseMyPods({
    pods: [{ pod_id: ID, name: 'Maps', role: 'founder', label: 'builder', pending_requests: 2 }, { pod_id: ID2, role: 'admin' }],
    requests: [{ request_id: ID2, pod_id: ID, pod_name: 'Maps', label: 'learner', requested_at: '2026-11-19T10:00:00Z' }, { request_id: 'x' }],
  });
  assert.deepEqual(m.pods.map((p) => [p.role, p.pendingRequests]), [['founder', 2], ['member', 0]]);
  assert.deepEqual(m.requests, [{ requestId: ID2, podId: ID, podName: 'Maps', label: 'learner', requestedAt: '2026-11-19T10:00:00Z' }]);
  assert.deepEqual(parseMyPods(null), { pods: [], requests: [] });
});

test('E-3, E-4: a Pod page reads members and (for the Founder) requests; a missing name stays private', () => {
  const d = parseDetail({
    pod_id: ID, name: 'Maps', status: 'open', founder_is_me: true,
    members: [{ name: 'Ada', role: 'founder', label: 'builder', is_me: true }, { role: 'owner', label: 'learner' }],
    requests: [{ request_id: ID2, note: 'Hello', label: 'learner', requested_at: 't' }, { request_id: 'bad' }],
  });
  assert.ok(d);
  assert.equal(d.founderIsMe, true);
  assert.deepEqual(d.members, [
    { name: 'Ada', role: 'founder', label: 'builder', isMe: true },
    { name: 'A Ceempod member', role: 'member', label: 'learner', isMe: false },
  ]);
  assert.deepEqual(d.requests, [{ requestId: ID2, name: 'A Ceempod member', note: 'Hello', label: 'learner', requestedAt: 't' }]);
  assert.equal(parseDetail({ pod_id: ID, founder_is_me: 'true' })?.founderIsMe, false);
  assert.equal(parseDetail({}), null);
});

// E3a (PE-4, PE-6): Pod interests and the Founder's "Open to suggested members" setting.
const E3A = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261206120000_e3a_matching_consent.sql'),
  'utf8',
);
const C2 = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261122120000_c2_onboarding.sql'),
  'utf8',
);

test('PE-6: Pod interests are the onboarding interest list, up to 2, as the database checks', () => {
  const list = POD_INTERESTS.map((x) => `'${x.value}'`).join(', ');
  assert.ok(C2.includes(`when 'interests' then array[${list}]`));
  assert.equal(LIMITS.interests, 2);
  assert.ok(E3A.includes("check (cardinality(interests) <= 2 and private.choices_ok(interests, 'interests'))"));
  assert.equal(interestsOk([]), true);
  assert.equal(interestsOk(['health', 'farming']), true);
  assert.equal(interestsOk(['health', 'farming', 'climate']), false);
  assert.equal(interestsOk(['space']), false);
  assert.equal(interestsOk(['health', 'health']), false);
  assert.equal(interestName('health'), 'Health');
  assert.equal(interestName('space'), '');
});

test('PE-6: a card keeps only listed interests, at most 2; anything else reads as none', () => {
  const card = (interests: unknown) => parseCard({ pod_id: ID, interests })?.interests;
  assert.deepEqual(card(['health', 'space', 3, 'farming', 'climate']), ['health', 'farming']);
  assert.deepEqual(card('health'), []);
  assert.deepEqual(card(undefined), []);
});

test("PE-4: only the Founder's page carries the suggestion setting; anything else is null", () => {
  const d = (o: Record<string, unknown>) => parseDetail({ pod_id: ID, ...o })?.openToSuggestions;
  assert.equal(d({ founder_is_me: true, open_to_suggestions: true }), true);
  assert.equal(d({ founder_is_me: true, open_to_suggestions: false }), false);
  assert.equal(d({ founder_is_me: true, open_to_suggestions: 'true' }), null);
  assert.equal(d({ founder_is_me: true }), null);
  assert.equal(d({ founder_is_me: false, open_to_suggestions: true }), null);
  assert.ok(E3A.includes("'open_to_suggestions', case when p.founder_id = me then p.open_to_suggestions end"));
});

test('E3: skill coverage is read defensively; counts only, never above the members who share', () => {
  assert.equal(parseCoverage(null), null);
  assert.equal(parseCoverage([]), null);
  const c = parseCoverage({
    members: 4,
    sharing: 2,
    skills: [
      { skill: 'design', contribute: 1, learn: 2 },
      { skill: 'business', contribute: 9, learn: -1 },
      { skill: 'astrology', contribute: 1, learn: 1 },
      { skill: 'product', contribute: '1', learn: 1.5, names: ['Ada'] },
    ],
  });
  assert.deepEqual(c, {
    members: 4,
    sharing: 2,
    skills: [
      { skill: 'design', contribute: 1, learn: 2 },
      { skill: 'business', contribute: 2, learn: 0 },
      { skill: 'product', contribute: 0, learn: 0 },
    ],
  });
  assert.equal(parseCoverage({ members: 1, sharing: 5, skills: [] })?.sharing, 1, 'sharing never exceeds members');
  assert.equal(coverageLine({ skill: 'design', contribute: 1, learn: 2 }), '1 can contribute, 2 learning');
  assert.equal(coverageLine({ skill: 'design', contribute: 0, learn: 1 }), 'No one contributes it yet, 1 learning');
  assert.equal(coverageLine({ skill: 'design', contribute: 0, learn: 0 }), 'No one contributes it yet');
  assert.doesNotMatch(JSON.stringify(c), /Ada|score|rank/);
});
