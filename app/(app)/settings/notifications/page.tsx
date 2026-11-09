import type { Metadata } from 'next';
import { NotificationSettings } from '@/features/account/SettingsForms';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.notificationSettings.title };

/** UI-1E. Works in this browser tab; nothing is sent until accounts open. */
export default function Page() {
  return <NotificationSettings />;
}
