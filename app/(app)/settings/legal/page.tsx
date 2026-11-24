import type { Metadata } from 'next';
import { SettingsLegal } from '@/features/legal/LegalScreens';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.settingsLegal.title };

/** Legal (L1): the policies that apply to the member's account. Acceptance records arrive with L2. */
export default async function Page() {
  await requireViewer('/settings/legal');
  return <SettingsLegal />;
}
