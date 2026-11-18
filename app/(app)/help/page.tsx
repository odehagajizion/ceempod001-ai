import type { Metadata } from 'next';
import { HelpScreen } from '@/features/account/AccountScreens';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.help.title };

/** Help and support (UI-1E). */
export default function Page() {
  return <HelpScreen />;
}
