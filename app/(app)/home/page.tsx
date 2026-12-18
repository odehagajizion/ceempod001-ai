import type { Metadata } from 'next';
import { DashboardScreen } from '@/features/dashboard/Dashboard';
import { loadDashboard } from '@/lib/dashboard-data';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.appHome.title };

/**
 * Personal dashboard (UI-1A; connected to the member's data). Reads only the viewer's own records through the
 * readers My Pods, Pod workspaces, Inbox and Learn already use; each section has its own empty and error state.
 */
export default async function Page() {
  const viewer = await getViewer();
  return <DashboardScreen result={await loadDashboard(viewer)} />;
}
