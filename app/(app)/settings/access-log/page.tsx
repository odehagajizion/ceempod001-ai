import type { Metadata } from 'next';
import { AccessLogScreen } from '@/features/account/AccountScreens';
import { getAccessLog } from '@/lib/communication';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.accessLog.title };

/** Access log (UI-1E): the viewer's own log only. */
export default async function Page() {
  return <AccessLogScreen result={await getAccessLog(await getViewer())} />;
}
