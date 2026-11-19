import type { Metadata } from 'next';
import { PrivacyPanel } from '@/features/account/PrivacyPanel';
import { FinishSetupFirst, ProfileUnavailable } from '@/features/account/ProfileStates';
import { knownTimeZones, timeZoneLabel } from '@/lib/onboarding';
import { loadOwnProfile } from '@/lib/profile-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.privacy.title };

/** Privacy settings (C3): who can see each part of the profile, saved to the account and audited. */
export default async function Page() {
  const viewer = await requireViewer('/settings/privacy');
  const result = await loadOwnProfile(viewer);
  if (result.kind === 'not-onboarded') return <FinishSetupFirst title="Privacy settings" />;
  if (result.kind === 'unavailable') return <ProfileUnavailable title="Privacy settings" />;
  return (
    <PrivacyPanel
      own={result.own}
      zones={knownTimeZones().map((z) => ({ value: z, label: timeZoneLabel(z) }))}
    />
  );
}
