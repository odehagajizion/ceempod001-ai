import type { Viewer } from './viewer';

/**
 * Personal dashboard data contract (UI-1A).
 *
 * The dashboard shows only real data about the signed-in member. There is no data source yet: accounts are
 * batch C1 and the database (B1) is blocked until Docker is available. getDashboard therefore never returns
 * data today, and it must never invent statistics, activity or sample records to fill the page.
 * When the data layer exists, it replaces the body of getDashboard; the screens already handle every state.
 */

export interface PodSummary {
  id: string;
  name: string;
  role: string;
  memberCount: number;
}
export interface ProjectSummary {
  id: string;
  name: string;
  podName: string;
  stage: string;
}
export interface TaskSummary {
  id: string;
  title: string;
  projectName: string;
  /** ISO date, if the task has a due date. */
  due?: string;
}
export interface ActivityItem {
  id: string;
  /** ISO timestamp. */
  at: string;
  summary: string;
}
export interface UpcomingItem {
  id: string;
  /** ISO timestamp. */
  at: string;
  title: string;
}
export interface ProgressRecord {
  id: string;
  label: string;
  /** Completed and total items, both whole numbers. */
  done: number;
  total: number;
}

export interface DashboardData {
  displayName: string;
  profileComplete: boolean;
  pods: PodSummary[];
  projects: ProjectSummary[];
  tasks: TaskSummary[];
  activity: ActivityItem[];
  upcoming: UpcomingItem[];
  progress: ProgressRecord[];
}

export type DashboardResult =
  | { kind: 'signed-out' }
  | { kind: 'not-connected' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; data: DashboardData };

/**
 * Loads the dashboard for the viewer. Today: signed-out, or not-connected (signed in, but Pods and projects
 * have no data source yet). `unavailable` is kept for a data source that fails. Never sample data.
 */
export async function getDashboard(viewer: Viewer): Promise<DashboardResult> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  return { kind: 'not-connected' };
}

export interface NextStep {
  id: 'profile' | 'pod' | 'project' | 'task';
  title: string;
  body: string;
  href: string;
  action: string;
}

/**
 * Guidance for a member, derived only from their own data: the first thing still missing comes first.
 * An empty list means the member is set up and has work in progress.
 */
export function nextSteps(d: DashboardData): NextStep[] {
  const steps: NextStep[] = [];
  if (!d.profileComplete)
    steps.push({
      id: 'profile',
      title: 'Finish setting up your profile',
      body: 'Tell us what you want to work on so Pod suggestions fit you.',
      href: '/onboarding',
      action: 'Continue setup',
    });
  if (d.pods.length === 0)
    steps.push({
      id: 'pod',
      title: 'Find a Pod',
      body: 'A Pod is the small team you learn and build with.',
      href: '/discover',
      action: 'Explore Pods and projects',
    });
  else if (d.projects.length === 0)
    steps.push({
      id: 'project',
      title: 'Pick a project with your Pod',
      body: 'Your Pod works on one shared project at a time.',
      href: '/pods',
      action: 'Open My Pods',
    });
  else if (d.tasks.length === 0)
    steps.push({
      id: 'task',
      title: 'Take on your first task',
      body: 'Choose a task on your project board to get started.',
      href: '/pods',
      action: 'Open My Pods',
    });
  return steps;
}

/** Whole-number percentage for a progress record; 0 when there is nothing to measure. Never above 100. */
export function percent(p: Pick<ProgressRecord, 'done' | 'total'>): number {
  if (!Number.isFinite(p.done) || !Number.isFinite(p.total) || p.total <= 0 || p.done <= 0)
    return 0;
  return Math.min(100, Math.round((p.done / p.total) * 100));
}

/** A new member with nothing yet: the state the dashboard shows before any real activity exists. */
export function emptyDashboard(displayName: string): DashboardData {
  return {
    displayName,
    profileComplete: false,
    pods: [],
    projects: [],
    tasks: [],
    activity: [],
    upcoming: [],
    progress: [],
  };
}
