import type { Metadata } from 'next';
import { SettingsLegal } from '@/features/legal/LegalScreens';
import { readMyPolicyStatus } from '@/lib/legal/declarations-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.settingsLegal.title };

/** Legal (L1, L2): the policies that apply to the member's account, and the member's own declaration records. */
export default async function Page() {
  await requireViewer('/settings/legal');
  const status = await readMyPolicyStatus();
  return <SettingsLegal history={status ? status.history : null} />;
}
