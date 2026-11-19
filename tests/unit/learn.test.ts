// D1 learning goals and evidence model (lib/learn.ts): validation for drafts and submission, payloads, state
// wording, allowed actions and defensive reading. Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LEVELS,
  LIMITS,
  evidenceActions,
  evidencePayload,
  evidenceState,
  parseEvidence,
  parseGoal,
  validateEvidence,
  validateGoal,
} from '../../lib/learn.ts';
import { describe as describeEntry } from '../../lib/access-log.ts';

const MIGRATION = readFileSync(
  join(
    import.meta.dirname,
    '..',
    '..',
    'supabase',
    'migrations',
    '20261125120000_d1_goals_evidence.sql',
  ),
  'utf8',
);

test('R-14: three levels; the limits match the migration', () => {
  assert.deepEqual([...LEVELS], ['Exploring', 'Practising', 'Demonstrated']);
  assert.match(MIGRATION, new RegExp(`line_ok\\(title, ${LIMITS.goalTitle}\\)`));
  assert.match(MIGRATION, new RegExp(`text_ok\\(summary, ${LIMITS.summary}\\)`));
  assert.match(MIGRATION, new RegExp(`>= ${LIMITS.perGoal} then`));
});

test('G-1: a goal needs a title and one of the eight skills', () => {
  assert.deepEqual(validateGoal({ title: 'Run interviews', focusSkill: 'research', why: '' }), {});
  assert.ok(validateGoal({ title: ' ', focusSkill: 'research', why: '' }).title);
  assert.ok(validateGoal({ title: 'x', focusSkill: 'cooking', why: '' }).focusSkill);
  assert.ok(validateGoal({ title: 'x'.repeat(101), focusSkill: 'research', why: '' }).title);
});

test('G-4: a draft needs a title; submitting also needs a link and the write-up', () => {
  const draft = { title: 'Guide', skill: 'research', links: [''], summary: '' };
  assert.deepEqual(validateEvidence(draft, false), {});
  const e = validateEvidence(draft, true);
  assert.ok(e.links && e.summary);
  const full = { ...draft, links: ['https://example.com/g'], summary: 'Did it.\nLearned a lot.' };
  assert.deepEqual(validateEvidence(full, true), {});
  assert.ok(validateEvidence({ ...full, links: ['http://example.com'] }, true).links);
  assert.ok(
    validateEvidence(
      { ...full, links: ['https://a.com', 'https://b.com', 'https://c.com', 'https://d.com'] },
      true,
    ).links,
  );
  assert.ok(validateEvidence({ ...full, summary: 'x'.repeat(2001) }, true).summary);
});

test('the payload holds only the four editable fields; state is never sent', () => {
  const p = evidencePayload({
    title: ' Guide ',
    skill: 'data',
    links: ['https://a.com', '', 'https://a.com'],
    summary: ' ',
  });
  assert.deepEqual(p, { title: 'Guide', skill: 'data', links: ['https://a.com'], summary: null });
});

test('G-5, G-6, G-7: state wording and what may still be done', () => {
  assert.equal(evidenceState({ status: 'draft', assigned: false }), 'Draft, not sent');
  assert.equal(
    evidenceState({ status: 'completed', assigned: false }),
    'Completed, review pending',
  );
  assert.deepEqual(evidenceActions({ status: 'draft', assigned: false }, true), {
    edit: true,
    submit: true,
    withdraw: false,
    delete: true,
  });
  assert.deepEqual(evidenceActions({ status: 'completed', assigned: false }, true), {
    edit: true,
    submit: false,
    withdraw: true,
    delete: false,
  });
  assert.deepEqual(evidenceActions({ status: 'completed', assigned: true }, true), {
    edit: false,
    submit: false,
    withdraw: false,
    delete: false,
  });
  assert.deepEqual(evidenceActions({ status: 'draft', assigned: false }, false), {
    edit: false,
    submit: false,
    withdraw: false,
    delete: false,
  });
});

test('rows are read defensively', () => {
  assert.equal(parseGoal({ id: 'x', status: 'active' }), null);
  assert.equal(parseGoal({ id: '11111111-1111-4111-8111-111111111111', status: 'deleted' }), null);
  const e = parseEvidence({
    id: '11111111-1111-4111-8111-111111111111',
    status: 'completed',
    skill: 'cooking',
    links: ['https://ok.com', 'javascript:alert(1)', 7],
    assigned_at: null,
  });
  assert.ok(e);
  assert.equal(e.skill, '');
  assert.deepEqual(e.links, ['https://ok.com']);
  assert.equal(e.assigned, false);
});

test('the access log describes the D1 events with their allowlisted details', () => {
  const base = {
    id: '11111111-1111-4111-8111-111111111111',
    at: '2026-11-19T10:00:00Z',
    actor: 'you',
    reason: '',
    correctsId: '',
  };
  assert.equal(
    describeEntry({ ...base, action: 'goal.created', details: { focus_skill: 'research' } }).detail,
    'Skill: Research',
  );
  assert.equal(
    describeEntry({ ...base, action: 'goal.closed', details: { outcome: 'set_aside' } }).what,
    'Set a learning goal aside',
  );
  assert.equal(
    describeEntry({
      ...base,
      action: 'evidence.edited',
      details: { fields: ['summary', 'links'], skill: 'data' },
    }).detail,
    'Changed: write-up, links',
  );
  for (const a of [
    'goal.created',
    'goal.closed',
    'evidence.submitted',
    'evidence.edited',
    'evidence.withdrawn',
    'evidence.deleted',
  ])
    assert.match(MIGRATION, new RegExp(`when '${a.replace('.', '\\.')}' then`), a);
});
