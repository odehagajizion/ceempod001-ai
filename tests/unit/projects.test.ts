// Unit tests for the projects model (UI-1C). Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_PLAN,
  addEvidence,
  addMilestone,
  addTask,
  boardColumns,
  getProject,
  isValidDate,
  milestoneProgress,
  moveTask,
  nextId,
  parsePlan,
  removeEvidence,
  removeMilestone,
  setBasics,
  validEvidenceUrl,
  type ProjectPlan,
  type Result,
} from '../../lib/projects.ts';

const unwrap = (r: Result): ProjectPlan => {
  if (!r.ok) throw new Error(r.error);
  return r.plan;
};
const base = () => {
  let p = unwrap(
    setBasics(EMPTY_PLAN, 'Accessible maps', ['Ship a screen-reader friendly prototype']),
  );
  p = unwrap(addMilestone(p, 'Research', '2026-12-01'));
  p = unwrap(addMilestone(p, 'Prototype'));
  p = unwrap(addTask(p, 'Interview three users', 'm1'));
  p = unwrap(addTask(p, 'Sketch the main screen', 'm2'));
  return p;
};

test('getProject never returns invented data', async () => {
  assert.deepEqual(await getProject({ signedIn: false, roles: [] }, 'pod-1'), {
    kind: 'signed-out',
  });
  assert.deepEqual(await getProject({ signedIn: true, roles: [] }, 'pod-1'), {
    kind: 'not-connected',
  });
  assert.deepEqual(await getProject({ signedIn: true, roles: [] }, '../x'), { kind: 'not-found' });
});

test('basics need a name and 1 to 5 objectives', () => {
  assert.equal(setBasics(EMPTY_PLAN, 'ab', ['A real objective']).ok, false);
  assert.equal(setBasics(EMPTY_PLAN, 'Maps', ['   ', '']).ok, false);
  assert.equal(setBasics(EMPTY_PLAN, 'Maps', ['abc']).ok, false);
  assert.equal(setBasics(EMPTY_PLAN, 'Maps', Array(6).fill('An objective here')).ok, false);
  assert.deepEqual(unwrap(setBasics(EMPTY_PLAN, '  Maps  ', [' One objective ', ''])).objectives, [
    'One objective',
  ]);
});

test('milestones: unique names, real dates, limits', () => {
  const p = base();
  assert.deepEqual(
    p.milestones.map((m) => m.id),
    ['m1', 'm2'],
  );
  assert.equal(addMilestone(p, 'research').ok, false, 'duplicate name, any case');
  assert.equal(addMilestone(p, 'Launch', '2026-02-30').ok, false, 'impossible date');
  assert.equal(addMilestone(p, 'Launch', '30/12/2026').ok, false);
  assert.equal(isValidDate('2028-02-29'), true);
  let q = p;
  for (let i = 0; i < 6; i++) q = unwrap(addMilestone(q, `Stage ${i + 1}`));
  assert.equal(addMilestone(q, 'One too many').ok, false);
  assert.equal(removeMilestone(p, 'm1').ok, false, 'cannot remove a milestone with tasks');
});

test('tasks start in To do and belong to an existing milestone', () => {
  const p = base();
  assert.deepEqual(
    p.tasks.map((t) => [t.id, t.status, t.milestoneId]),
    [
      ['t1', 'todo', 'm1'],
      ['t2', 'todo', 'm2'],
    ],
  );
  assert.equal(addTask(p, 'Orphan task', 'm9').ok, false);
  assert.equal(addTask(p, 'ab', 'm1').ok, false);
  assert.equal(nextId(p, 't'), 't3');
});

test('Done needs evidence; evidence must be an https link', () => {
  let p = base();
  p = unwrap(moveTask(p, 't1', 'doing'));
  p = unwrap(moveTask(p, 't1', 'review'));
  const blocked = moveTask(p, 't1', 'done');
  assert.equal(blocked.ok, false);
  assert.match((blocked as { error: string }).error, /evidence/);
  for (const bad of [
    'http://example.com',
    'javascript:alert(1)',
    'file:///c:/x',
    'https://localhost',
    'https://u:p@example.com',
    'https://exa mple.com',
    '',
  ])
    assert.equal(validEvidenceUrl(bad), false, bad);
  assert.equal(addEvidence(p, 't1', 'Interview notes', 'http://notes.example.com').ok, false);
  p = unwrap(addEvidence(p, 't1', 'Interview notes', 'https://docs.example.com/notes'));
  p = unwrap(moveTask(p, 't1', 'done'));
  assert.equal(p.tasks[0]?.status, 'done');
  const id = p.tasks[0]?.evidence[0]?.id ?? '';
  p = unwrap(removeEvidence(p, 't1', id));
  assert.equal(
    p.tasks[0]?.status,
    'review',
    'removing the last evidence moves a done task back to review',
  );
});

test('board columns and milestone progress come from real tasks', () => {
  let p = base();
  p = unwrap(addEvidence(p, 't1', 'Notes', 'https://docs.example.com/n'));
  p = unwrap(moveTask(p, 't1', 'done'));
  assert.deepEqual(
    boardColumns(p).map((c) => [c.status, c.tasks.length]),
    [
      ['todo', 1],
      ['doing', 0],
      ['review', 0],
      ['done', 1],
    ],
  );
  assert.deepEqual(
    boardColumns(p, 'm2').map((c) => c.tasks.length),
    [1, 0, 0, 0],
  );
  assert.deepEqual(
    milestoneProgress(p).map((m) => [m.title, m.done, m.total, m.percent]),
    [
      ['Research', 1, 1, 100],
      ['Prototype', 0, 1, 0],
    ],
  );
  assert.deepEqual(milestoneProgress(unwrap(addMilestone(p, 'Empty'))).at(-1)?.percent, 0);
});

test('parsePlan treats stored plans as untrusted', () => {
  const p = base();
  assert.deepEqual(parsePlan(JSON.stringify(p)), p);
  assert.equal(parsePlan('nope'), null);
  assert.equal(parsePlan('[]'), null);
  const hostile = parsePlan({
    name: 'X'.repeat(500),
    objectives: ['ok objective', 42],
    milestones: [
      { id: 'm1', title: 'Real', due: 'not-a-date' },
      { id: '__proto__', title: 'Bad id' },
    ],
    tasks: [
      {
        id: 't1',
        title: 'Fine',
        milestoneId: 'm1',
        status: 'done',
        evidence: [{ id: 'e1', title: 'Bad link', url: 'javascript:alert(1)' }],
      },
      { id: 't2', title: 'Orphan', milestoneId: 'm7', status: 'todo', evidence: [] },
      { id: 't1', title: 'Odd status', milestoneId: 'm1', status: 'shipped', evidence: [] },
    ],
  });
  assert.ok(hostile);
  assert.equal(hostile.name.length, 80);
  assert.deepEqual(hostile.objectives, ['ok objective']);
  assert.deepEqual(hostile.milestones, [{ id: 'm1', title: 'Real' }]);
  assert.deepEqual(
    hostile.tasks.map((t) => [t.id, t.status, t.evidence.length]),
    [
      ['t1', 'review', 0],
      ['t1', 'todo', 0],
    ],
  );
});
