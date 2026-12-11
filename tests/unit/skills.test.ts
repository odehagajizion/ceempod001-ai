// C2.1 per-skill self-assessment (lib/skills.ts): the same rules as save_my_skills, untrusted input, form reading,
// wording that always says "self-assessed", and the change history. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL_OPTIONS } from '../../lib/onboarding.ts';
import { parseProfileView, rowValue, optionLabel } from '../../lib/profile.ts';
import {
  MAX_SKILL_LINKS,
  SELF_LEVELS,
  SKILL_CATALOGUE,
  describeChange,
  describeSkills,
  parseMemberSkills,
  parseSkillHistory,
  skillField,
  skillsFromForm,
  skillsPayload,
  validateMemberSkills,
  type MemberSkill,
} from '../../lib/skills.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261207120000_c2_1_member_skills.sql'),
  'utf8',
);
const C22 = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261208120000_c2_2_unified_skills.sql'),
  'utf8',
);
const skill = (patch: Partial<MemberSkill> & { skill: string }): MemberSkill => ({
  learn: false,
  contribute: true,
  level: null,
  links: [],
  ...patch,
});

test('catalogue (C2.2): one list of 10 for self-assessment and everything else; the 8 earlier keys unchanged', () => {
  const eight = ['writing', 'design', 'front_end', 'back_end', 'data', 'research', 'marketing', 'project_help'];
  assert.deepEqual(SKILL_CATALOGUE.map((o) => o.value), [...eight, 'product', 'business']);
  assert.equal(SKILL_CATALOGUE, SKILL_OPTIONS, 'the same list, not a copy that could drift');
  assert.match(C22, /create or replace function private\.skill_catalogue\(\)[\s\S]*?select private\.onboarding_list\('skills'\)\s*\$\$/,
    'the database catalogue is an alias of the shared list');
});

test('levels: Exploring, Practising (British spelling), Demonstrated, matching the database', () => {
  assert.deepEqual(SELF_LEVELS.map((l) => l.label), ['Exploring', 'Practising', 'Demonstrated']);
  assert.match(MIGRATION, /self_level in \('exploring', 'practising', 'demonstrated'\)/);
  assert.equal(MAX_SKILL_LINKS, 3);
  assert.match(MIGRATION, /cardinality\(links\) <= 3/);
});

test('validation matches save_my_skills', () => {
  assert.deepEqual(validateMemberSkills([]), {}, 'an empty list is fine: the step is optional');
  assert.deepEqual(
    validateMemberSkills([skill({ skill: 'design', level: 'demonstrated' })]),
    {},
    'Demonstrated without links is fine: evidence is never required',
  );
  assert.deepEqual(
    validateMemberSkills([skill({ skill: 'design', level: 'demonstrated', links: ['https://example.com/a'] })]),
    {},
  );
  assert.ok(validateMemberSkills([skill({ skill: 'hacking' })]).hacking, 'unknown skill');
  assert.ok(validateMemberSkills([skill({ skill: 'data' }), skill({ skill: 'data' })]).data, 'repeated skill');
  assert.ok(validateMemberSkills([skill({ skill: 'data', contribute: false })]).data, 'neither box ticked');
  assert.ok(
    validateMemberSkills([skill({ skill: 'data', level: 'practising', links: ['https://example.com/a'] })]).data,
    'links only with Demonstrated',
  );
  assert.ok(
    validateMemberSkills([
      skill({ skill: 'data', level: 'demonstrated', links: ['https://a.example/1', 'https://a.example/2', 'https://a.example/3', 'https://a.example/4'] }),
    ]).data,
    'at most three links',
  );
  assert.ok(validateMemberSkills([skill({ skill: 'data', level: 'demonstrated', links: ['http://a.example'] })]).data, 'https only');
  assert.ok(
    validateMemberSkills([skill({ skill: 'data', level: 'demonstrated', links: ['https://a.example', 'https://a.example'] })]).data,
    'each link once',
  );
  assert.ok(validateMemberSkills([skill({ skill: 'data', level: 'expert' as never })]).data, 'unknown level');
});

test('learn and contribute are independent', () => {
  for (const [learn, contribute] of [[true, false], [false, true], [true, true]] as const)
    assert.deepEqual(validateMemberSkills([skill({ skill: 'research', learn, contribute })]), {});
});

test('payload: catalogue order, links only with Demonstrated', () => {
  assert.deepEqual(
    skillsPayload([
      skill({ skill: 'business', learn: true, contribute: false }),
      skill({ skill: 'design', level: 'demonstrated', links: [' https://example.com/p '] }),
    ]),
    [
      { skill: 'design', learn: false, contribute: true, level: 'demonstrated', links: ['https://example.com/p'] },
      { skill: 'business', learn: true, contribute: false, level: null, links: [] },
    ],
  );
});

test('untrusted JSON: unknown skills, levels and bad links are dropped, never guessed', () => {
  assert.deepEqual(parseMemberSkills(null), []);
  assert.deepEqual(
    parseMemberSkills([
      { skill: 'product', wants_to_learn: true, can_contribute: false, self_level: 'practising', links: [] },
      { skill: 'design', learn: false, contribute: true, level: 'demonstrated', links: ['https://ok.example', 'javascript:alert(1)'] },
      { skill: 'hacking', learn: true },
      { skill: 'data', learn: false, contribute: false },
      { skill: 'research', learn: true, level: 'guru', links: ['https://x.example'] },
      'nonsense',
    ]),
    [
      { skill: 'design', learn: false, contribute: true, level: 'demonstrated', links: ['https://ok.example'] },
      { skill: 'research', learn: true, contribute: false, level: null, links: [] },
      { skill: 'product', learn: true, contribute: false, level: 'practising', links: [] },
    ],
  );
});

test('form reading: unticked skills are not listed; links only kept with Demonstrated', () => {
  const f = new FormData();
  f.set(skillField('design', 'contribute'), 'yes');
  f.set(skillField('design', 'level'), 'demonstrated');
  f.set(skillField('design', 'link0'), ' https://example.com/a ');
  f.set(skillField('design', 'link1'), '');
  f.set(skillField('data', 'learn'), 'yes');
  f.set(skillField('data', 'level'), 'practising');
  f.set(skillField('data', 'link0'), 'https://ignored.example');
  f.set(skillField('writing', 'level'), 'exploring'); // neither box ticked
  f.set(skillField('marketing', 'learn'), 'yes');
  f.set(skillField('marketing', 'level'), 'wizard');
  assert.deepEqual(skillsFromForm(f), [
    { skill: 'design', learn: false, contribute: true, level: 'demonstrated', links: ['https://example.com/a'] },
    { skill: 'data', learn: true, contribute: false, level: 'practising', links: [] },
    { skill: 'marketing', learn: true, contribute: false, level: null, links: [] },
  ]);
});

test('wording: a self-assessed level always says so, and never claims a review', () => {
  const text = describeSkills([
    skill({ skill: 'design', level: 'demonstrated' }),
    skill({ skill: 'product', learn: true, contribute: false }),
  ]);
  assert.equal(text, 'Can contribute: Design (self-assessed: Demonstrated). Wants to learn: Product management');
  assert.doesNotMatch(text, /verified|reviewed|certified/i);
});

test('profile: the Skills row shows the self-assessed list; reviewed levels stay a separate row', () => {
  const v = parseProfileView({
    visible: ['skills', 'levels'],
    skills: {
      skills: ['design'],
      interests: ['health'],
      self_assessed: [{ skill: 'design', learn: false, contribute: true, level: 'demonstrated', links: [] }],
    },
    levels: [{ skill: 'design', level: 'practising' }],
  });
  assert.equal(rowValue('skills', v, optionLabel), 'Can contribute: Design (self-assessed: Demonstrated). Interests: Health');
  assert.equal(rowValue('levels', v, optionLabel), 'Design: Practising', 'D3 unchanged');
  assert.deepEqual(parseProfileView({ visible: [] }).selfAssessed, [], 'not shared: nothing');
});

test('history: readable changes, unreadable ones dropped', () => {
  const h = parseSkillHistory([
    { skill: 'design', before: null, after: { skill: 'design', learn: false, contribute: true, level: 'practising', links: [] }, source: 'onboarding', at: '2026-11-25T10:00:00Z' },
    { skill: 'data', before: { skill: 'data', learn: true, contribute: false, level: null, links: [] }, after: null, source: 'profile', at: '2026-11-25T11:00:00Z' },
    {
      skill: 'design',
      before: { skill: 'design', learn: false, contribute: true, level: 'practising', links: [] },
      after: { skill: 'design', learn: true, contribute: true, level: 'demonstrated', links: ['https://a.example'] },
      source: 'profile',
      at: '2026-11-25T12:00:00Z',
    },
    { skill: 'design', before: null, after: null, source: 'profile', at: '2026-11-25T12:00:00Z' },
    { skill: 'design', after: { skill: 'design', learn: true }, source: 'elsewhere', at: '2026-11-25T12:00:00Z' },
    { skill: 'design', after: { skill: 'design', learn: true }, source: 'profile', at: 'not a date' },
  ]);
  assert.equal(h.length, 3);
  assert.deepEqual(h.map(describeChange), [
    'Design added: can contribute, self-assessed Practising',
    'Data removed',
    'Design changed: can contribute, self-assessed Practising → can contribute and wants to learn, self-assessed Demonstrated, 1 link',
  ]);
});

test('C2.2 reviewer guidance: only for catalogue skills, no scoring, and the four criteria are unchanged', async () => {
  const { CRITERIA, SKILL_GUIDANCE, DECISIONS } = await import('../../lib/review.ts');
  const keys = Object.keys(SKILL_GUIDANCE);
  assert.deepEqual(keys, ['product', 'business']);
  for (const k of keys) {
    assert.ok(SKILL_CATALOGUE.some((s) => s.value === k), `${k} is a catalogue skill`);
    assert.doesNotMatch(SKILL_GUIDANCE[k]!, /score|points|grade|automatic/i);
  }
  assert.equal(CRITERIA.length, 4);
  assert.deepEqual(DECISIONS.map((d) => d.value), ['meets', 'not_yet']);
});
