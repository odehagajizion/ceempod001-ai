import type { Metadata } from 'next';
import { DashboardScreen } from '@/features/dashboard/Dashboard';
import { getDashboard } from '@/lib/dashboard';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.appHome.title };

/** Personal dashboard (UI-1A). Shows only the viewer's real data; signed-out and unavailable states otherwise. */
export default async function Page() {
  const result = await getDashboard(await getViewer());
  return <DashboardScreen result={result} />;
}
