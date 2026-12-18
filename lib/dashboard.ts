import { noticeText as podNoticeText, roleTitle, type LeadProposal, type PodNotice } from './leads.ts';
import { labelName, type MyPod, type MyRequest } from './pod.ts';
import { noticeText as reportNoticeText, type Notice } from './reports.ts';
import { statusName, type Task, type Workspace } from './workspace.ts';
import type { Evidence, Goal } from './learn.ts';
import type { Viewer } from './viewer.ts';

/**
 * The member's dashboard at /home: a summary of their own records, read through the data access functions the
 * other pages already use (My Pods, a Pod's workspace, Inbox notices, Learn). Nothing is read here that those pages
 * do not already show the same member, and nothing is invented: every section is either the member's real records,
 * an honest empty state, or "could not be loaded".
 *
 * The readers are passed in (DashboardSources) so the rules below run without a database in the unit tests; the
 * server wires the real readers in lib/dashboard-data.ts. Every reader acts as the signed-in member: the database
 * functions take the member from the session (auth.uid()) and Row Level Security limits table reads to their own
 * rows. No member id is ever sent from here.
 */

/** A section of the dashboard: the member's records, or "could not be loaded" (never an empty list on error). */
export type Section<T> = { kind: 'ready'; data: T } | { kind: 'unavailable' };

export interface DashboardPod {
  id: string;
  name: string;
  /** Founder, Interim lead, or the member's label (Learner or Builder). */
  role: string;
  members: number;
  seats: number;
  /** Requests waiting for this member's answer (Founders and interim leads only; 0 otherwise). */
  pendingRequests: number;
}
export interface DashboardRequest {
  id: string;
  podId: string;
  podName: string;
  /** ISO timestamp. */
  requestedAt: string;
}
export interface DashboardTask {
  id: string;
  title: string;
  status: string;
  podId: string;
  podName: string;
  /** ISO date, or '' when the task has no due date. */
  dueOn: string;
}
export interface DashboardNotice {
  id: string;
  text: string;
  href: string;
  /** ISO timestamp, or '' when unknown. */
  at: string;
}
export type LearningSection =
  | { kind: 'not-onboarded' }
  | { kind: 'unavailable' }
  | {
      kind: 'ready';
      /** The active goal, if any, with counts of its own evidence. */
      active: { title: string; drafts: number; completed: number } | null;
      /** Goals the member has finished. */
      finished: number;
    };

export interface DashboardData {
  /** From the member's own record; undefined when it could not be read (the setup step is then not suggested). */
  onboardingComplete?: boolean;
  pods: Section<{ pods: DashboardPod[]; requests: DashboardRequest[] }>;
  /** Open tasks assigned to this member in their current Pods. */
  tasks: Section<DashboardTask[]>;
  notices: Section<DashboardNotice[]>;
  learning: LearningSection;
}

export type DashboardResult = { kind: 'signed-out' } | { kind: 'ready'; data: DashboardData };

/* ------------------------------------------------------------------------------------------ readers */

type Loaded<T> = { kind: 'ready'; data: T } | { kind: string };
export type LearnLoaded =
  | { kind: 'not-onboarded' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; active: Goal | null; evidence: Evidence[]; past: { goal: Goal; evidence: Evidence[] }[] };

/** The readers the dashboard uses. Each one is an existing reader of another page, acting as the signed-in member. */
export interface DashboardSources {
  /** My Pods: get_my_pods(). */
  myPods(): Promise<Loaded<{ pods: MyPod[]; requests: MyRequest[] }>>;
  /** A Pod's workspace: get_workspace(), "not found" for anyone who is not a current member. */
  workspace(podId: string): Promise<Loaded<Workspace>>;
  /** Inbox notices about reports: get_my_notices(). */
  reportNotices(): Promise<Loaded<Notice[]>>;
  /** Pod lead updates: get_my_lead_proposals() and get_my_pod_notices(). */
  leadUpdates(): Promise<{ proposals: LeadProposal[]; notices: PodNotice[] }>;
  /** Learn: the member's own goals and evidence (RLS). */
  learn(viewer: Viewer): Promise<LearnLoaded>;
}

/** Pilot rule: a member is in at most 2 Pods. The dashboard never reads more workspaces than that. */
export const MAX_POD_WORKSPACES = 2;
/** At most this many notices and tasks are listed; the full lists stay on Inbox and in each Pod. */
export const MAX_NOTICES = 5;
export const MAX_TASKS = 6;

const UNAVAILABLE = { kind: 'unavailable' } as const;

/** A reader that throws counts as a failed read, never as an empty one. */
async function settle<T>(read: () => Promise<T>): Promise<T | typeof UNAVAILABLE> {
  try {
    return await read();
  } catch {
    return UNAVAILABLE;
  }
}

/**
 * Loads the dashboard for the viewer. Signed out: no reader is called. Signed in: the readers run in parallel, then
 * the member's own Pod workspaces (at most MAX_POD_WORKSPACES) for their tasks. Each section fails on its own.
 */
export async function getDashboard(viewer: Viewer, sources: DashboardSources): Promise<DashboardResult> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  const [pods, reports, leads, learn] = await Promise.all([
    settle(() => sources.myPods()),
    settle(() => sources.reportNotices()),
    settle(() => sources.leadUpdates()),
    settle(() => sources.learn(viewer)),
  ]);

  const podSection = toPods(pods);
  const tasks = await loadTasks(podSection, sources);
  return {
    kind: 'ready',
    data: {
      onboardingComplete: viewer.onboardingComplete,
      pods: podSection,
      tasks,
      notices: toNotices(reports, leads),
      learning: toLearning(learn),
    },
  };
}

function toPods(r: Loaded<{ pods: MyPod[]; requests: MyRequest[] }> | typeof UNAVAILABLE): DashboardData['pods'] {
  if (r.kind !== 'ready' || !('data' in r)) return UNAVAILABLE;
  return {
    kind: 'ready',
    data: {
      pods: r.data.pods.map((p) => ({
        id: p.podId,
        name: p.name,
        role: roleTitle(p.role, p.label, labelName),
        members: Math.max(0, p.seats - p.openSeats),
        seats: p.seats,
        pendingRequests: p.role === 'founder' || p.role === 'interim_lead' ? p.pendingRequests : 0,
      })),
      requests: r.data.requests.map((q) => ({
        id: q.requestId,
        podId: q.podId,
        podName: q.podName,
        requestedAt: q.requestedAt,
      })),
    },
  };
}

async function loadTasks(pods: DashboardData['pods'], sources: DashboardSources): Promise<Section<DashboardTask[]>> {
  if (pods.kind !== 'ready') return UNAVAILABLE;
  const mine = pods.data.pods.slice(0, MAX_POD_WORKSPACES);
  if (mine.length === 0) return { kind: 'ready', data: [] };
  const spaces = await Promise.all(mine.map((p) => settle(() => sources.workspace(p.id))));
  const tasks: DashboardTask[] = [];
  for (const [i, ws] of spaces.entries()) {
    const pod = mine[i];
    if (!pod || ws.kind !== 'ready' || !('data' in ws)) return UNAVAILABLE;
    // Only the workspace of the Pod asked for, and only tasks the database marks as this member's.
    if (ws.data.podId !== pod.id) return UNAVAILABLE;
    for (const t of ws.data.tasks) if (isOpenAndMine(t)) tasks.push(toTask(t, pod));
  }
  tasks.sort(byDue);
  return { kind: 'ready', data: tasks.slice(0, MAX_TASKS) };
}

const isOpenAndMine = (t: Task) => t.assignedToMe && !t.archived && t.status !== 'done';
const toTask = (t: Task, pod: DashboardPod): DashboardTask => ({
  id: t.taskId,
  title: t.title,
  status: statusName(t.status),
  podId: pod.id,
  podName: pod.name,
  dueOn: t.dueOn,
});
/** Earliest due date first; tasks without a due date last. */
const byDue = (a: DashboardTask, b: DashboardTask) =>
  (a.dueOn || '9999-12-31').localeCompare(b.dueOn || '9999-12-31');

function toNotices(
  reports: Loaded<Notice[]> | typeof UNAVAILABLE,
  leads: { proposals: LeadProposal[]; notices: PodNotice[] } | typeof UNAVAILABLE,
): Section<DashboardNotice[]> {
  if (reports.kind !== 'ready' || !('data' in reports) || !('proposals' in leads)) return UNAVAILABLE;
  const items: DashboardNotice[] = [
    ...leads.proposals.map((p) => ({
      id: `proposal-${p.proposalId}`,
      text: `You have been asked to lead ${p.podName} for now. Answer on My Pods.`,
      href: '/pods',
      at: '',
    })),
    ...leads.notices.map((n, i) => ({
      id: `pod-${n.podId}-${n.kind}-${i}`,
      text: podNoticeText(n),
      href: `/pods/${n.podId}`,
      at: n.at,
    })),
    ...reports.data.map((n) => ({
      id: `report-${n.ref}-${n.kind}`,
      text: reportNoticeText(n),
      href: '/inbox',
      at: n.createdAt,
    })),
  ];
  // Proposals (which need an answer) first, then the newest notices.
  items.sort((a, b) => (a.at === '' ? -1 : b.at === '' ? 1 : b.at.localeCompare(a.at)));
  return { kind: 'ready', data: items.slice(0, MAX_NOTICES) };
}

function toLearning(r: LearnLoaded | typeof UNAVAILABLE): LearningSection {
  if (r.kind === 'not-onboarded') return { kind: 'not-onboarded' };
  if (r.kind !== 'ready' || !('past' in r)) return UNAVAILABLE;
  return {
    kind: 'ready',
    active: r.active
      ? {
          title: r.active.title,
          drafts: r.evidence.filter((e) => e.status === 'draft').length,
          completed: r.evidence.filter((e) => e.status === 'completed').length,
        }
      : null,
    finished: r.past.filter((p) => p.goal.status === 'finished').length,
  };
}

/* ------------------------------------------------------------------------------------------ next steps */

export interface NextStep {
  id: 'profile' | 'pod' | 'waiting' | 'task' | 'goal';
  title: string;
  body: string;
  href: string;
  action: string;
}

/**
 * Guidance derived only from the member's own data: the first thing still missing comes first. A section that
 * could not be loaded suggests nothing (it might not be missing). An empty list means there is nothing to suggest.
 */
export function nextSteps(d: DashboardData): NextStep[] {
  const steps: NextStep[] = [];
  if (d.onboardingComplete === false)
    steps.push({
      id: 'profile',
      title: 'Finish setting up your account',
      body: 'Tell us what you want to work on so you can join a Pod and set a learning goal.',
      href: '/onboarding',
      action: 'Continue setup',
    });
  if (d.pods.kind === 'ready') {
    const { pods, requests } = d.pods.data;
    if (pods.length === 0 && requests.length === 0)
      steps.push({
        id: 'pod',
        title: 'Find a Pod',
        body: 'A Pod is the small team you learn and build with. Browse open Pods, ask to join one, or start your own.',
        href: '/discover',
        action: 'Explore Pods',
      });
    else if (pods.length === 0)
      steps.push({
        id: 'waiting',
        title: 'Your request to join is waiting',
        body: 'The Pod’s Founder will answer. You can see or withdraw your requests on My Pods.',
        href: '/pods',
        action: 'Open My Pods',
      });
    else if (pods[0] && d.tasks.kind === 'ready' && d.tasks.data.length === 0)
      steps.push({
        id: 'task',
        title: 'Take on a task',
        body: 'Open your Pod’s Tasks tab and assign yourself something to work on.',
        href: `/pods/${pods[0].id}?tab=tasks`,
        action: 'Open your Pod',
      });
  }
  if (d.learning.kind === 'ready' && d.learning.active === null)
    steps.push({
      id: 'goal',
      title: 'Set a learning goal',
      body: 'Choose one skill to work on and record what you make along the way.',
      href: '/learn',
      action: 'Open Learn',
    });
  return steps;
}
