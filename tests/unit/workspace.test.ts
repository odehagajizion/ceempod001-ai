// E2b workspace model (lib/workspace.ts): the forms match the database rules, and the functions' JSON is read
// defensively (no counts; former members stay "A former member"). Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LIMITS,
  TASK_STATUSES,
  parseCheckIns,
  parseTask,
  parseWorkspace,
  tabOf,
  tasksIn,
  validateCheckIn,
  validateOverview,
  validateTask,
  weekLabel,
} from '../../lib/workspace.ts';

const MIGRATION = readFileSync(
  join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261130120000_e2b_workspace.sql'),
  'utf8',
);
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';
const ID2 = '1c7f9d2f-4d2b-4e8f-8a11-234567890abc';

test('W-3: four statuses, in board order, match the database', () => {
  assert.ok(MIGRATION.includes(`status in (${TASK_STATUSES.map((s) => `'${s.value}'`).join(', ')})`));
  assert.deepEqual(TASK_STATUSES.map((s) => s.label), ['To do', 'In progress', 'In review', 'Done']);
  assert.ok(MIGRATION.includes(`private.line_ok(title, ${LIMITS.title})`));
  assert.ok(MIGRATION.includes(`private.text_ok(description, ${LIMITS.description})`));
  assert.ok(MIGRATION.includes(`private.text_ok(moved, ${LIMITS.checkIn})`));
});

test('W-3: task form rules', () => {
  assert.deepEqual(validateTask({ title: 'Map stops', description: '', assignee: '', due: '' }), {});
  assert.deepEqual(validateTask({ title: 'Map stops', description: 'x', assignee: ID, due: '2026-12-01' }), {});
  const e = validateTask({ title: ' ', description: 'x'.repeat(LIMITS.description + 1), assignee: 'someone', due: '2026-13-45' });
  assert.deepEqual(Object.keys(e).sort(), ['assignee', 'description', 'due', 'title']);
  assert.ok(validateTask({ title: 'two\nlines', description: '', assignee: '', due: '' }).title);
  assert.ok(validateTask({ title: 'x'.repeat(LIMITS.title + 1), description: '', assignee: '', due: '' }).title);
});

test('W-2, W-6: overview and check-in rules', () => {
  assert.deepEqual(validateOverview({ problem: '', focus: '', success: '', howWeWork: '' }), {});
  assert.ok(validateOverview({ problem: '', focus: 'x'.repeat(LIMITS.focus + 1), success: '', howWeWork: '' }).focus);
  assert.ok(validateCheckIn({ moved: ' ', blocked: '', next: '' }).form);
  assert.deepEqual(validateCheckIn({ moved: '', blocked: 'Waiting on data', next: '' }), {});
  assert.ok(validateCheckIn({ moved: 'bell\u0007', blocked: '', next: '' }).moved);
});

test('W-7: tasks are read field by field; an unknown status or id is dropped; no counts carried', () => {
  const t = parseTask({
    task_id: ID, title: 'Map stops', status: 'doing', due_on: '2026-12-01', assignee_id: ID2, assignee: '',
    assigned_to_me: 'yes', created_by: '', can_edit: true, archived: false, contributions: 12,
  });
  assert.deepEqual(t, {
    taskId: ID, title: 'Map stops', description: '', status: 'doing', dueOn: '2026-12-01', assigneeId: ID2,
    assignee: 'A Ceempod member', assignedToMe: false, createdBy: 'A former member', canEdit: true, archived: false,
  });
  assert.equal(parseTask({ task_id: ID, status: 'blocked' }), null);
  assert.equal(parseTask({ task_id: 'x', status: 'todo' }), null);
});

test('W-3: columns and the Mine filter; archived tasks are never in a column', () => {
  const ws = parseWorkspace({
    pod_id: ID, founder_is_me: true, this_week: '2026-11-16',
    overview: { problem: 'P', focus: null },
    members: [{ member_id: ID2, name: 'Ada', is_me: true }, { member_id: 'bad' }],
    tasks: [
      { task_id: ID, status: 'todo', assigned_to_me: true },
      { task_id: ID2, status: 'todo', archived: true, assigned_to_me: true },
    ],
    check_ins: [{ check_in_id: ID, week_start: '2026-11-16', is_me: true, moved: 'M' }, { check_in_id: ID2 }],
  });
  assert.ok(ws);
  assert.deepEqual(ws.overview, { problem: 'P', focus: '', success: '', howWeWork: '' });
  assert.equal(ws.members.length, 1);
  assert.deepEqual(tasksIn(ws.tasks, 'todo', false).map((t) => t.taskId), [ID]);
  assert.deepEqual(tasksIn(ws.tasks, 'todo', true).map((t) => t.taskId), [ID]);
  assert.deepEqual(ws.checkIns.map((c) => [c.name, c.moved, c.next]), [['A Ceempod member', 'M', '']]);
  assert.equal(parseWorkspace({ pod_id: 'nope' }), null);
  assert.deepEqual(parseCheckIns('x'), []);
});

test('tabs and UTC week labels', () => {
  assert.equal(tabOf('tasks'), 'tasks');
  assert.equal(tabOf('../admin'), 'overview');
  assert.equal(weekLabel('2026-11-16'), '16 Nov 2026 to 22 Nov 2026');
  assert.equal(weekLabel('bad'), '');
});
