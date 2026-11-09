import type { Metadata } from 'next';
import { InboxScreen } from '@/features/account/AccountScreens';
import { getConversations, getNotifications } from '@/lib/communication';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.inbox.title };

/** Inbox (UI-1E): conversations and notifications. No messaging until it is defined and connected. */
export default async function Page() {
  const viewer = await getViewer();
  const [conversations, notifications] = await Promise.all([
    getConversations(viewer),
    getNotifications(viewer),
  ]);
  return <InboxScreen conversations={conversations} notifications={notifications} />;
}
