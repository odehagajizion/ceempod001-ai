// Unit tests for the member dashboard at /home (lib/dashboard.ts). Run: npm run test:unit
// The readers are stand-ins with the same shapes the real ones return; the database rules themselves (RLS and the
// get_my_* functions answering only for auth.uid()) are covered by the pgTAP and real-Supabase suites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MAX_NOTICES,
  MAX_POD_WORKSPACES,
  MAX_TASKS,
  getDashboard,
  nextSteps,
  type DashboardData,
  type DashboardSources,
  type LearnLoaded,
} from '../../lib/dashboard.ts';
import type { MyPod, MyRequest } from '../../lib/pod.ts';
import type { Task, Workspace } from '../../lib/workspace.ts';
import type { Notice } from '../../lib/reports.ts';
import type { Goal, Evidence } from '../../lib/learn.ts';
import type { Viewer } from '../../lib/viewer.ts';

const ME: Viewer = { signedIn: true, roles: [], userId: '00000000-0000-4000-8000-0000000000aa', onboardingComplete: true };
const POD_A = '11111111-1111-4111-8111-111111111111';
const POD_B = '22222222-2222-4222-8222-222222222222';
const POD_C = '33333333-3333-4333-8333-333333333333';

const pod = (podId: string, name: string, role: MyPod['role'] = 'member', extra: Partial<MyPod> = {}): MyPod => ({
  podId,
  name,
  purpose: '',
  focusSkills: [],
  seats: 6,
  openSeats: 2,
  weeklyTime: '3-6',
  rhythm: 'async',
  interests: [],
  founder: 'A Ceempod member',
  lead: 'founder' as MyPod['lead'],
  role,
  label: 'builder',
  pendingRequests: 3,
  ...extra,
});
const request = (podId: string, podName: string): MyRequest => ({
  requestId: '44444444-4444-4444-8444-444444444444',
  podId,
  podName,
  label: 'learner',
  requestedAt: '2026-12-10T09:00:00Z',
});
const task = (taskId: string, title: string, extra: Partial<Task> = {}): Task => ({
  taskId,
  title,
  description: '',
  status: 'todo',
  dueOn: '',
  assigneeId: ME.userId!,
  assignee: 'Me',
  assignedToMe: true,
  createdBy: 'Someone',
  canEdit: true,
  archived: false,
  ...extra,
});
const workspace = (podId: string, tasks: Task[]): Workspace => ({
  podId,
  founderIsMe: false,
  thisWeek: '2026-12-14',
  overview: { problem: '', focus: '', success: '', howWeWork: '' },
  members: [],
  tasks,
  checkIns: [],
});
const goal = (id: string, status: Goal['status'], title = 'Learn SQL'): Goal => ({
  id,
  title,
  focusSkill: 'data',
  why: '',
  status,
  createdAt: '2026-12-01T00:00:00Z',
  closedAt: '',
});
const evidence = (id: string, goalId: string, status: Evidence['status']): Evidence => ({
  id,
  goalId,
  skill: 'data',
  title: 'Evidence',
  links: [],
  summary: '',
  status,
  submittedAt: '',
  assigned: false,
  updatedAt: '',
});

/** Readers for a member with nothing yet; each test overrides what it needs. Records every call. */
function sources(over: Partial<DashboardSources> = {}) {
  const calls: string[] = [];
  const base: DashboardSources = {
    myPods: async () => ({ kind: 'ready', data: { pods: [], requests: [] } }),
    workspace: async (podId) => ({ kind: 'ready', data: workspace(podId, []) }),
    reportNotices: async () => ({ kind: 'ready', data: [] }),
    leadUpdates: async () => ({ proposals: [], notices: [] }),
    learn: async (): Promise<LearnLoaded> => ({ kind: 'ready', active: null, evidence: [], past: [] }),
  };
  const merged = { ...base, ...over };
  const tracked: DashboardSources = {
    myPods: () => (calls.push('myPods'), merged.myPods()),
    workspace: (id) => (calls.push(`workspace:${id}`), merged.workspace(id)),
    reportNotices: () => (calls.push('reportNotices'), merged.reportNotices()),
    leadUpdates: () => (calls.push('leadUpdates'), merged.leadUpdates()),
    learn: (v) => (calls.push('learn'), merged.learn(v)),
  };
  return { sources: tracked, calls };
}

async function ready(viewer: Viewer, s: DashboardSources): Promise<DashboardData> {
  const r = await getDashboard(viewer, s);
  assert.equal(r.kind, 'ready');
  return (r as { kind: 'ready'; data: DashboardData }).data;
}

/* ------------------------------------------------------------------ access control and isolation */

test('signed out: no reader is called and nothing is returned', async () => {
  const { sources: s, calls } = sources();
  assert.deepEqual(await getDashboard({ signedIn: false, roles: [] }, s), { kind: 'signed-out' });
  assert.deepEqual(calls, []);
});

test('no reader is given a member id: the database takes the member from the session', async () => {
  const seen: unknown[][] = [];
  const spy = (name: string) => async (...args: unknown[]) => {
    seen.push([name, ...args]);
    return name === 'leadUpdates' ? { proposals: [], notices: [] } : { kind: 'ready', data: name === 'myPods' ? { pods: [pod(POD_A, 'A')], requests: [] } : [] };
  };
  const s = {
    myPods: spy('myPods'),
    reportNotices: spy('reportNotices'),
    leadUpdates: spy('leadUpdates'),
    workspace: async (podId: string) => (seen.push(['workspace', podId]), { kind: 'ready', data: workspace(podId, []) }),
    learn: async (v: Viewer) => (seen.push(['learn', v]), { kind: 'ready', active: null, evidence: [], past: [] }),
  } as unknown as DashboardSources;
  await ready(ME, s);
  const flat = JSON.stringify(seen.filter(([n]) => n !== 'learn'));
  assert.ok(!flat.includes(ME.userId!), 'the member id is never sent to a reader');
  // The only argument any reader gets is a Pod id the member's own My Pods list returned.
  assert.deepEqual(
    seen.filter(([n]) => n === 'workspace'),
    [['workspace', POD_A]],
  );
});

test('workspaces are read only for the member’s own Pods, at most the pilot limit', async () => {
  const { sources: s, calls } = sources({
    myPods: async () => ({
      kind: 'ready',
      data: { pods: [pod(POD_A, 'A'), pod(POD_B, 'B'), pod(POD_C, 'C')], requests: [request(POD_C, 'C')] },
    }),
  });
  await ready(ME, s);
  const read = calls.filter((c) => c.startsWith('workspace:'));
  assert.equal(read.length, MAX_POD_WORKSPACES);
  assert.deepEqual(read, [`workspace:${POD_A}`, `workspace:${POD_B}`]);
});

test('a pending request never opens that Pod’s workspace', async () => {
  const { sources: s, calls } = sources({
    myPods: async () => ({ kind: 'ready', data: { pods: [], requests: [request(POD_B, 'B')] } }),
  });
  await ready(ME, s);
  assert.ok(!calls.some((c) => c.startsWith('workspace:')));
});

test('only open tasks the database marks as this member’s are shown', async () => {
  const { sources: s } = sources({
    myPods: async () => ({ kind: 'ready', data: { pods: [pod(POD_A, 'Alpha')], requests: [] } }),
    workspace: async (podId) => ({
      kind: 'ready',
      data: workspace(podId, [
        task('aaaaaaaa-0000-4000-8000-000000000001', 'Mine, to do', { dueOn: '2026-12-20' }),
        task('aaaaaaaa-0000-4000-8000-000000000002', 'Someone else’s', { assignedToMe: false, assigneeId: 'x', assignee: 'Other' }),
        task('aaaaaaaa-0000-4000-8000-000000000003', 'Mine, done', { status: 'done' }),
        task('aaaaaaaa-0000-4000-8000-000000000004', 'Mine, archived', { archived: true }),
        task('aaaaaaaa-0000-4000-8000-000000000005', 'Mine, in progress, earlier', { status: 'doing', dueOn: '2026-12-19' }),
        task('aaaaaaaa-0000-4000-8000-000000000006', 'Mine, no date'),
      ]),
    }),
  });
  const d = await ready(ME, s);
  assert.equal(d.tasks.kind, 'ready');
  if (d.tasks.kind !== 'ready') return;
  assert.deepEqual(
    d.tasks.data.map((t) => t.title),
    ['Mine, in progress, earlier', 'Mine, to do', 'Mine, no date'],
  );
  assert.deepEqual(d.tasks.data[0], {
    id: 'aaaaaaaa-0000-4000-8000-000000000005',
    title: 'Mine, in progress, earlier',
    status: 'In progress',
    podId: POD_A,
    podName: 'Alpha',
    dueOn: '2026-12-19',
  });
  // Nothing about other members reaches the dashboard.
  assert.ok(!JSON.stringify(d).includes('Other'));
});

test('a workspace answer for a different Pod is refused, not shown', async () => {
  const { sources: s } = sources({
    myPods: async () => ({ kind: 'ready', data: { pods: [pod(POD_A, 'A')], requests: [] } }),
    workspace: async () => ({ kind: 'ready', data: workspace(POD_B, [task('aaaaaaaa-0000-4000-8000-000000000001', 'Not mine')]) }),
  });
  const d = await ready(ME, s);
  assert.deepEqual(d.tasks, { kind: 'unavailable' });
});

test('the dashboard model holds no member names, emails or other people’s records', async () => {
  const { sources: s } = sources({
    myPods: async () => ({ kind: 'ready', data: { pods: [pod(POD_A, 'Alpha', 'member', { founder: 'Founder Name' })], requests: [] } }),
  });
  const d = await ready({ ...ME, email: 'someone@example.com' }, s);
  const text = JSON.stringify(d);
  assert.ok(!text.includes('Founder Name'));
  assert.ok(!text.includes('example.com'));
  assert.ok(!text.includes(ME.userId!));
});

/* ------------------------------------------------------------------ empty member */

test('signed-in member with no Pods: empty sections and the steps to join one', async () => {
  const { sources: s, calls } = sources();
  const d = await ready(ME, s);
  assert.deepEqual(d.pods, { kind: 'ready', data: { pods: [], requests: [] } });
  assert.deepEqual(d.tasks, { kind: 'ready', data: [] });
  assert.deepEqual(d.notices, { kind: 'ready', data: [] });
  assert.deepEqual(d.learning, { kind: 'ready', active: null, finished: 0 });
  assert.ok(!calls.some((c) => c.startsWith('workspace:')), 'no workspace is read without a Pod');
  assert.deepEqual(
    nextSteps(d).map((x) => x.id),
    ['pod', 'goal'],
  );
  assert.equal(nextSteps(d)[0].href, '/discover');
});

test('a member who has not finished setup is sent to setup first, and Learn asks for setup', async () => {
  const { sources: s } = sources({ learn: async () => ({ kind: 'not-onboarded' }) });
  const d = await ready({ ...ME, onboardingComplete: false }, s);
  assert.deepEqual(d.learning, { kind: 'not-onboarded' });
  assert.deepEqual(
    nextSteps(d).map((x) => x.id),
    ['profile', 'pod'],
  );
});

/* ------------------------------------------------------------------ Pods and requests */

test('member with Pods and pending requests', async () => {
  const { sources: s } = sources({
    myPods: async () => ({
      kind: 'ready',
      data: {
        pods: [pod(POD_A, 'Alpha', 'founder', { seats: 5, openSeats: 1, pendingRequests: 2 }), pod(POD_B, 'Beta', 'member', { pendingRequests: 9 })],
        requests: [request(POD_C, 'Gamma')],
      },
    }),
  });
  const d = await ready(ME, s);
  assert.equal(d.pods.kind, 'ready');
  if (d.pods.kind !== 'ready') return;
  assert.deepEqual(d.pods.data.pods, [
    { id: POD_A, name: 'Alpha', role: 'Founder', members: 4, seats: 5, pendingRequests: 2 },
    // Only a Pod's lead sees how many requests wait for an answer.
    { id: POD_B, name: 'Beta', role: 'Builder', members: 4, seats: 6, pendingRequests: 0 },
  ]);
  assert.deepEqual(d.pods.data.requests, [
    { id: '44444444-4444-4444-8444-444444444444', podId: POD_C, podName: 'Gamma', requestedAt: '2026-12-10T09:00:00Z' },
  ]);
  // In a Pod with nothing assigned: take on a task in that Pod.
  const steps = nextSteps(d);
  assert.deepEqual(
    steps.map((x) => x.id),
    ['task', 'goal'],
  );
  assert.equal(steps[0].href, `/pods/${POD_A}?tab=tasks`);
});

test('only a pending request: the member is told it is waiting, not to find a Pod', async () => {
  const { sources: s } = sources({
    myPods: async () => ({ kind: 'ready', data: { pods: [], requests: [request(POD_C, 'Gamma')] } }),
  });
  const d = await ready(ME, s);
  assert.deepEqual(
    nextSteps(d).map((x) => x.id),
    ['waiting', 'goal'],
  );
});

/* ------------------------------------------------------------------ notices and learning */

test('member with notices and learning data', async () => {
  const notices: Notice[] = [
    { kind: 'reporter', ref: 'R-0001', category: 'spam', outcome: 'no_action', createdAt: '2026-12-01T10:00:00Z' },
    { kind: 'reported', ref: 'R-0002', category: 'harassment', outcome: 'warning', createdAt: '2026-12-15T10:00:00Z' },
  ];
  const active = goal('bbbbbbbb-0000-4000-8000-000000000001', 'active', 'Learn SQL');
  const { sources: s } = sources({
    reportNotices: async () => ({ kind: 'ready', data: notices }),
    leadUpdates: async () => ({
      proposals: [{ proposalId: 'cccccccc-0000-4000-8000-000000000001', podId: POD_A, podName: 'Alpha', note: '', expiresAt: '' }],
      notices: [{ kind: 'lead_accepted', podId: POD_B, podName: 'Beta', at: '2026-12-10T10:00:00Z' }],
    }),
    learn: async () => ({
      kind: 'ready',
      active,
      evidence: [
        evidence('dddddddd-0000-4000-8000-000000000001', active.id, 'completed'),
        evidence('dddddddd-0000-4000-8000-000000000002', active.id, 'completed'),
        evidence('dddddddd-0000-4000-8000-000000000003', active.id, 'draft'),
      ],
      past: [
        { goal: goal('bbbbbbbb-0000-4000-8000-000000000002', 'finished'), evidence: [] },
        { goal: goal('bbbbbbbb-0000-4000-8000-000000000003', 'set_aside'), evidence: [] },
      ],
    }),
  });
  const d = await ready(ME, s);
  assert.equal(d.notices.kind, 'ready');
  if (d.notices.kind !== 'ready') return;
  // A proposal needing an answer comes first, then the newest notice.
  assert.deepEqual(
    d.notices.data.map((n) => n.href),
    ['/pods', '/inbox', `/pods/${POD_B}`, '/inbox'],
  );
  assert.ok(d.notices.data[0].text.includes('Alpha'));
  assert.ok(d.notices.data[1].text.includes('A message you sent was reported'));
  assert.deepEqual(d.learning, { kind: 'ready', active: { title: 'Learn SQL', drafts: 1, completed: 2 }, finished: 1 });
  assert.ok(!nextSteps(d).some((x) => x.id === 'goal'), 'no "set a goal" step with an active goal');
});

test('member with no learning data: an empty Learning section and a step to set a goal', async () => {
  const { sources: s } = sources();
  const d = await ready(ME, s);
  assert.deepEqual(d.learning, { kind: 'ready', active: null, finished: 0 });
  assert.ok(nextSteps(d).some((x) => x.id === 'goal' && x.href === '/learn'));
});

test('long lists are capped; the full lists stay on Inbox and in each Pod', async () => {
  const many: Notice[] = Array.from({ length: 12 }, (_, i) => ({
    kind: 'reporter',
    ref: `R-${i}`,
    category: 'spam',
    outcome: 'no_action',
    createdAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
  }));
  const { sources: s } = sources({
    reportNotices: async () => ({ kind: 'ready', data: many }),
    myPods: async () => ({ kind: 'ready', data: { pods: [pod(POD_A, 'A')], requests: [] } }),
    workspace: async (podId) => ({
      kind: 'ready',
      data: workspace(podId, Array.from({ length: 10 }, (_, i) => task(`aaaaaaaa-0000-4000-8000-0000000000${10 + i}`, `T${i}`))),
    }),
  });
  const d = await ready(ME, s);
  assert.equal(d.notices.kind === 'ready' && d.notices.data.length, MAX_NOTICES);
  assert.equal(d.notices.kind === 'ready' && d.notices.data[0].at, '2026-12-12T00:00:00Z', 'newest first');
  assert.equal(d.tasks.kind === 'ready' && d.tasks.data.length, MAX_TASKS);
});

/* ------------------------------------------------------------------ failures */

test('a failed Pods read is "unavailable", never an empty list, and suggests nothing about Pods', async () => {
  const { sources: s, calls } = sources({ myPods: async () => ({ kind: 'unavailable' }) });
  const d = await ready(ME, s);
  assert.deepEqual(d.pods, { kind: 'unavailable' });
  assert.deepEqual(d.tasks, { kind: 'unavailable' }, 'tasks cannot be known without the Pods');
  assert.ok(!calls.some((c) => c.startsWith('workspace:')));
  assert.ok(!nextSteps(d).some((x) => x.id === 'pod' || x.id === 'task' || x.id === 'waiting'));
  // The other sections still load.
  assert.equal(d.notices.kind, 'ready');
  assert.equal(d.learning.kind, 'ready');
});

test('a reader that throws counts as a failed read, and the page still renders', async () => {
  const boom = async () => {
    throw new Error('network');
  };
  const { sources: s } = sources({ myPods: boom, reportNotices: boom, leadUpdates: boom, learn: boom });
  const d = await ready(ME, s);
  assert.deepEqual(d.pods, { kind: 'unavailable' });
  assert.deepEqual(d.tasks, { kind: 'unavailable' });
  assert.deepEqual(d.notices, { kind: 'unavailable' });
  assert.deepEqual(d.learning, { kind: 'unavailable' });
  assert.deepEqual(nextSteps(d), []);
});

test('one failed workspace makes tasks "unavailable" rather than a partial list', async () => {
  const { sources: s } = sources({
    myPods: async () => ({ kind: 'ready', data: { pods: [pod(POD_A, 'A'), pod(POD_B, 'B')], requests: [] } }),
    workspace: async (podId) =>
      podId === POD_B ? { kind: 'not-found' } : { kind: 'ready', data: workspace(podId, [task('aaaaaaaa-0000-4000-8000-000000000001', 'Mine')]) },
  });
  const d = await ready(ME, s);
  assert.deepEqual(d.tasks, { kind: 'unavailable' });
  assert.ok(!nextSteps(d).some((x) => x.id === 'task'));
});

test('failed notices or learning reads are "unavailable"', async () => {
  const { sources: s } = sources({
    reportNotices: async () => ({ kind: 'forbidden' }),
    learn: async () => ({ kind: 'unavailable' }),
  });
  const d = await ready(ME, s);
  assert.deepEqual(d.notices, { kind: 'unavailable' });
  assert.deepEqual(d.learning, { kind: 'unavailable' });
  assert.ok(!nextSteps(d).some((x) => x.id === 'goal'));
});

test('unknown setup state suggests no setup step', async () => {
  const { sources: s } = sources({ learn: async () => ({ kind: 'unavailable' }) });
  const d = await ready({ ...ME, onboardingComplete: undefined }, s);
  assert.ok(!nextSteps(d).some((x) => x.id === 'profile'));
});

/* ------------------------------------------------------------------ the old global banner */

test('the outdated "not connected yet" banner is gone from the app shell and the dashboard', () => {
  const shell = readFileSync(new URL('../../components/app-shell/AppShell.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../components/app-shell/AppShell.module.css', import.meta.url), 'utf8');
  const dash = readFileSync(new URL('../../features/dashboard/Dashboard.tsx', import.meta.url), 'utf8');
  assert.ok(!shell.includes('not connected yet'));
  assert.ok(!/\.notice(Compact)?\b/.test(css), 'its styles are removed too');
  assert.ok(!dash.includes('not connected yet'));
});
