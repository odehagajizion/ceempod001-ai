// C2 onboarding model (lib/onboarding.ts): the lists match the migration exactly, validation, payloads,
// untrusted input, resume and times in the member's zone. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  COUNTRY_CODES,
  CONDUCT_VERSION,
  EMPTY_ANSWERS,
  EXPERIENCE_OPTIONS,
  FREE_TIME_OPTIONS,
  HOURS_OPTIONS,
  INTENT_OPTIONS,
  INTEREST_OPTIONS,
  LEARNING_OPTIONS,
  SKILL_OPTIONS,
  STEPS,
  answersFromForm,
  answersFromRows,
  formatInZone,
  isTimeZone,
  preferredTimeZone,
  resumeStep,
  stepPayload,
  validateStep,
  type Answers,
} from '../../lib/onboarding.ts';

const MIGRATION = readFileSync(
  join(
    import.meta.dirname,
    '..',
    '..',
    'supabase',
    'migrations',
    '20261122120000_c2_onboarding.sql',
  ),
  'utf8',
);

/** Every migration in the order they run: later ones may redefine onboarding_list (C2.2 adds two skills). */
const MIGRATIONS_DIR = join(import.meta.dirname, '..', '..', 'supabase', 'migrations');
const ALL_MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8'))
  .join('\n');

/** The values of one list in private.onboarding_list(), from its LATEST definition across the migrations. */
function sqlList(name: string): string[] {
  const m = [...ALL_MIGRATIONS.matchAll(new RegExp(`when '${name}' then array\\[([^\\]]*)\\]`, 'g'))].at(-1);
  assert.ok(m, `list ${name} not found in the migrations`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}
const values = (o: readonly { value: string }[]) => o.map((x) => x.value);

test('every option list equals the database list exactly (values and order)', () => {
  assert.deepEqual(values(INTENT_OPTIONS), sqlList('intents'));
  assert.deepEqual(values(EXPERIENCE_OPTIONS), sqlList('experience'));
  assert.deepEqual(values(SKILL_OPTIONS), sqlList('skills'));
  assert.deepEqual(values(LEARNING_OPTIONS), sqlList('learning'));
  assert.deepEqual(values(INTEREST_OPTIONS), sqlList('interests'));
  assert.deepEqual(values(HOURS_OPTIONS), sqlList('hours'));
  assert.deepEqual(values(FREE_TIME_OPTIONS), sqlList('free_times'));
  assert.deepEqual(COUNTRY_CODES, sqlList('countries'));
});

test('the conduct-code version equals private.current_conduct_version()', () => {
  assert.match(MIGRATION, new RegExp(`select '${CONDUCT_VERSION}'::text`));
});

test('C-2: no "Mentor others" intent; C-8: four hour ranges; 249 countries', () => {
  assert.ok(!INTENT_OPTIONS.some((o) => /mentor/i.test(o.label + o.value)));
  assert.equal(HOURS_OPTIONS.length, 4);
  assert.equal(COUNTRY_CODES.length, 249);
  assert.equal(new Set(COUNTRY_CODES).size, 249);
});

test('five steps, conduct last', () => {
  assert.deepEqual(
    STEPS.map((s) => s.n),
    [1, 2, 3, 4, 5],
  );
  assert.equal(STEPS[4].id, 'conduct');
});

const base: Answers = { ...EMPTY_ANSWERS, displayName: 'Ada', timeZone: 'Africa/Lagos' };

test('step 1: a display name is required, trimmed, limited, without control characters', () => {
  assert.ok(validateStep(1, { ...base, displayName: '  ' }).displayName);
  assert.ok(validateStep(1, { ...base, displayName: 'x'.repeat(51) }).displayName);
  assert.ok(validateStep(1, { ...base, displayName: 'Ada\u0007' }).displayName);
  assert.deepEqual(validateStep(1, base), {});
});

test('C-3: everything but the name and time zone is optional', () => {
  assert.deepEqual(validateStep(2, base), {});
  assert.deepEqual(validateStep(3, base), {});
  assert.deepEqual(validateStep(4, base), {});
});

test('unknown values, duplicates and bad countries are refused', () => {
  assert.ok(validateStep(1, { ...base, country: 'ZZ' }).country);
  assert.ok(validateStep(1, { ...base, intents: ['mentor_others'] }).intents);
  assert.ok(validateStep(3, { ...base, skills: ['design', 'design'] }).skills);
  assert.ok(validateStep(2, { ...base, experience: 'expert' }).experience);
  assert.ok(validateStep(4, { ...base, hours: '1_3' }).hours);
});

test('C-5: any IANA zone is accepted; nonsense is refused; WAT is the default', () => {
  for (const z of ['Africa/Lagos', 'America/Sao_Paulo', 'Pacific/Auckland', 'Asia/Kolkata', 'UTC'])
    assert.ok(isTimeZone(z), z);
  for (const z of ['Etc/Nowhere', 'WAT', '', '../etc', 'Africa/Lagos; drop'])
    assert.ok(!isTimeZone(z), z);
  assert.equal(preferredTimeZone('Europe/Berlin'), 'Europe/Berlin');
  assert.equal(preferredTimeZone('Not/AZone'), 'Africa/Lagos');
  assert.equal(preferredTimeZone(undefined), 'Africa/Lagos');
  assert.ok(validateStep(4, { ...base, timeZone: 'Mars/Olympus' }).timeZone);
});

test('each payload holds only that step’s keys, with empty text as null', () => {
  const a: Answers = { ...base, city: ' ', intro: ' Hi ', hours: '' };
  assert.deepEqual(Object.keys(stepPayload(1, a)).sort(), [
    'city',
    'country',
    'display_name',
    'intents',
    'intro',
  ]);
  assert.equal(stepPayload(1, a).city, null);
  assert.equal(stepPayload(1, a).intro, 'Hi');
  assert.deepEqual(Object.keys(stepPayload(2, a)), ['experience']);
  assert.deepEqual(Object.keys(stepPayload(3, a)).sort(), ['interests', 'learning', 'skills']);
  assert.deepEqual(Object.keys(stepPayload(4, a)).sort(), ['free_times', 'hours', 'time_zone']);
  assert.equal(stepPayload(4, a).hours, null);
});

test('form input is untrusted: unknown values dropped, duplicates removed, strings limited', () => {
  const f = new FormData();
  f.set('displayName', 'x'.repeat(500));
  f.append('skills', 'design');
  f.append('skills', 'design');
  f.append('skills', 'hacking');
  f.append('intents', 'mentor_others');
  const a = answersFromForm(f);
  assert.equal(a.displayName.length, 200);
  assert.deepEqual(a.skills, ['design']);
  assert.deepEqual(a.intents, []);
});

test('database rows are read defensively', () => {
  const a = answersFromRows(
    { country: 'NG', skills: ['data', 7, 'nope'], hours: 'x' },
    'Ada',
    'Bad/Zone',
  );
  assert.equal(a.country, 'NG');
  assert.deepEqual(a.skills, ['data']);
  assert.equal(a.hours, '');
  assert.equal(a.timeZone, '');
  assert.equal(answersFromRows(null, null, null).displayName, '');
});

test('C-10: resume at the step after the last one saved', () => {
  assert.equal(resumeStep(undefined), 1);
  assert.equal(resumeStep(0), 1);
  assert.equal(resumeStep(2), 3);
  assert.equal(resumeStep(4), 5);
  assert.equal(resumeStep(9), 5);
  assert.equal(resumeStep('3'), 1);
});

test('C-14: times are shown in the member’s zone, UTC when unknown', () => {
  const at = '2026-11-19T23:30:00Z';
  assert.match(formatInZone(at, 'Pacific/Auckland', 'date'), /20 November 2026/);
  assert.match(formatInZone(at, 'Africa/Lagos', 'date'), /20 November 2026/);
  assert.match(formatInZone(at, 'America/Sao_Paulo', 'date'), /19 November 2026/);
  assert.match(formatInZone(at, undefined, 'date'), /19 November 2026/);
  assert.equal(formatInZone('not a date', 'UTC'), '');
});
