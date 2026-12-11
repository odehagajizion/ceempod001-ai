import type { Metadata } from 'next';
import { FinishSetupFirst, ProfileUnavailable } from '@/features/account/ProfileStates';
import { ProfileScreen } from '@/features/account/ProfileScreen';
import { countryOptions } from '@/lib/onboarding';
import { loadOwnProfile } from '@/lib/profile-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.profile.title };

/** Your profile (C3): read through the same database rule as every viewer, edited and audited there. */
export default async function Page() {
  const viewer = await requireViewer('/profile');
  const result = await loadOwnProfile(viewer);
  if (result.kind === 'not-onboarded') return <FinishSetupFirst title="Your profile" />;
  if (result.kind === 'unavailable') return <ProfileUnavailable title="Your profile" />;
  return (
    <ProfileScreen
      own={result.own}
      previews={result.previews}
      conduct={result.conduct}
      skillHistory={result.skillHistory}
      countries={countryOptions()}
    />
  );
}
