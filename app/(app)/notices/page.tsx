import type { Metadata } from 'next';
import { NoticesScreen } from '@/features/account/AccountScreens';
import { getNotices } from '@/lib/communication';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.notices.title };

/** Notices about the viewer (UI-1E). */
export default async function Page() {
  return <NoticesScreen result={await getNotices(await getViewer())} />;
}
