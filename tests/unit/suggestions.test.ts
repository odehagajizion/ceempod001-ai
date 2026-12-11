// E3b Pod suggestions, rules v1 (lib/suggestions.ts): defensive reading, the same words for member and Founder, no
// labels that rank, and levels as explanation only. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BLOCKED_TEXT,
  RESULT_LABELS,
  development,
  parseFactors,
  parseSuggestedRequests,
  parseSuggestions,
  reasons,
} from '../../lib/suggestions.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261211120000_e3b_pod_suggestions.sql'),
  'utf8',
);
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';
const FACTORS = {
  learn: { result: 'fits', skills: ['product'] },
  contribute: { result: 'fits', skills: ['design'] },
  complementary: { result: 'fits', pair: { contribute: 'design', learn: 'product' } },
  development: { result: 'explain', modes: ['supported_learning', 'cross_skill'], levels: [{ skill: 'design', self: 'practising', reviewed: null }] },
  interests: { result: 'fits', common: ['local_markets'] },
  commitment: { result: 'none', hours: '3_5', weekly_time: 'gt10' },
};

test('PE-7: three labels only; nothing ranks', () => {
  assert.deepEqual(Object.values(RESULT_LABELS), ['Fits', 'Partly', 'We do not know']);
  const text = JSON.stringify(reasons(parseFactors(FACTORS))) + development(parseFactors(FACTORS));
  assert.doesNotMatch(text, /score|rank|strong|good match|possible|mismatch|best|top/i);
});

test('reasons: fixed order, plain words; a known non-fit is left out (never "Mismatch")', () => {
  assert.deepEqual(reasons(parseFactors(FACTORS)), [
    { factor: 'learn', label: 'Fits', text: 'You want to learn Product management, a focus skill of this Pod.' },
    { factor: 'contribute', label: 'Fits', text: 'You can contribute Design, a focus skill of this Pod.' },
    { factor: 'complementary', label: 'Fits', text: 'You can contribute Design and want to learn Product management: this Pod lists both.' },
    { factor: 'interests', label: 'Fits', text: 'You share an interest: Local markets.' },
  ]);
});

test('"we do not know" says which row to share, never what a private row holds', () => {
  const r = reasons(parseFactors({ learn: { result: 'unknown' }, contribute: { result: 'unknown' }, complementary: { result: 'unknown' },
    development: { result: 'unknown' }, interests: { result: 'unknown' }, commitment: { result: 'unknown' } }));
  assert.deepEqual(r.map((x) => x.label), ['We do not know', 'We do not know', 'We do not know', 'We do not know']);
  assert.match(r[0]!.text, /Share your Skills row with all members/);
  assert.match(r[3]!.text, /Share your Availability row with all members/);
});

test('PE-13: levels are context only, with every level welcome; no levels when nothing is shared', () => {
  assert.equal(development(parseFactors(FACTORS)),
    'A chance for learning with others in this Pod, cross-skill collaboration. Your levels (Design: self-assessed Practising) are shown for context only: every level is welcome.');
  assert.equal(development(parseFactors({ development: { result: 'unknown' } })), '');
  // F-2: never a claim about other members' experience (the engine does not read their levels).
  assert.doesNotMatch(development(parseFactors(FACTORS)), /experienced|expert|senior/i);
  assert.match(MIGRATION, /Levels are\s+-- *explanation only|explanation only/);
  // The order uses the count of fitting factors, and the development factor is not one of them.
  assert.match(MIGRATION, /unnest\(array\[r_learn, r_contribute, r_comp, r_interests, r_commit\]\)/);
});

test('untrusted JSON: unknown skills, interests, modes and results never become a fit', () => {
  const f = parseFactors({ learn: { result: 'great', skills: ['astrology', 'design'] }, interests: { result: 'fits', common: ['crypto'] },
    development: { result: 'explain', modes: ['ranked'], levels: [{ skill: 'design', self: 'expert' }] } });
  assert.equal(f.learn.result, 'unknown');
  assert.deepEqual(f.learn.skills, ['design']);
  assert.deepEqual(f.interests.common, []);
  assert.deepEqual(f.development.modes, []);
  assert.deepEqual(f.development.levels, [{ skill: 'design', self: null, reviewed: null }]);
});

test('suggestions: at most 3, each with a readable Pod card; blocked reasons are known values', () => {
  const card = (n: number) => ({ pod_id: ID.replace(/b$/, String(n)), name: `Pod ${n}`, purpose: 'x', focus_skills: ['design'], seats: 4, open_seats: 2,
    weekly_time: '3-6', rhythm: 'weekly', founder: 'A Ceempod member', interests: ['health', 'astrology'] });
  const s = parseSuggestions({ live: true, blocked: '', suggestions: [1, 2, 3, 4].map((n) => ({ pod: card(n), rules_version: 'v1', factors: FACTORS })) });
  assert.equal(s.suggestions.length, 3);
  assert.deepEqual(s.suggestions[0]!.pod.interests, ['health']);
  assert.equal(parseSuggestions({ blocked: 'banned' }).blocked, '');
  assert.equal(parseSuggestions(null).live, false);
  assert.deepEqual(Object.keys(BLOCKED_TEXT), ['no_consent', 'setup', 'limits']);
});

test('PE-9: the Founder sees the stored factors, keyed by request id only', () => {
  const r = parseSuggestedRequests({ [ID]: { rules_version: 'v1', factors: FACTORS }, 'not-an-id': { factors: FACTORS } });
  assert.deepEqual(Object.keys(r), [ID]);
  assert.deepEqual(reasons(r[ID]!), reasons(parseFactors(FACTORS)), 'the same words as the member saw');
});
