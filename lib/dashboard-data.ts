import 'server-only';
import { getDashboard, type DashboardResult, type DashboardSources } from './dashboard';
import { loadMyLeadUpdates } from './lead-data';
import { loadLearn } from './learn-data';
import { loadMyPods } from './pod-data';
import { loadNotices } from './reports-data';
import { loadWorkspace } from './workspace-data';
import type { Viewer } from './viewer';

/**
 * The real readers behind /home: the same ones My Pods, a Pod's workspace, Inbox and Learn use, so the dashboard
 * shows nothing those pages would not already show the same member. Each acts as the signed-in member (database
 * functions read auth.uid(); table reads are limited by Row Level Security).
 */
const SOURCES: DashboardSources = {
  myPods: loadMyPods,
  workspace: (podId) => loadWorkspace(podId),
  reportNotices: loadNotices,
  leadUpdates: loadMyLeadUpdates,
  learn: loadLearn,
};

export const loadDashboard = (viewer: Viewer): Promise<DashboardResult> => getDashboard(viewer, SOURCES);
