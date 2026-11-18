import type { Metadata } from 'next';
import { SettingsHub } from '@/features/account/AccountScreens';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.settings.title };

/** Settings hub (UI-1E). */
export default function Page() {
  return <SettingsHub />;
}
