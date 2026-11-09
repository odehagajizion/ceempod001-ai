import type { Metadata } from 'next';
import { MyApplicationsScreen } from '@/features/ventures/MyApplications';
import { ROUTES } from '@/lib/routes';
import { getMyApplications } from '@/lib/ventures';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.ventureApplications.title };

/** My venture applications (UI-1D): status and applicant-visible feedback only. */
export default async function Page() {
  return <MyApplicationsScreen result={await getMyApplications(await getViewer())} />;
}
