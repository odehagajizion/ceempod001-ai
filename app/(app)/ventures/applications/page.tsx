import type { Metadata } from 'next';
import { MyApplicationsScreen } from '@/features/ventures/MyApplications';
import { ROUTES } from '@/lib/routes';
import { getMyApplications } from '@/lib/ventures-data';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.ventureApplications.title };

/** My venture applications (E1): status, history and the feedback written for the applicant; never Guild notes. */
export default async function Page({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const sent = (await searchParams).sent === '1';
  return <MyApplicationsScreen result={await getMyApplications(await getViewer())} sent={sent} />;
}
