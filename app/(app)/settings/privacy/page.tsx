import type { Metadata } from 'next';
import { PrivacyPanel } from '@/features/account/PrivacyPanel';
import { MatchingConsentPanel } from '@/features/account/MatchingConsentPanel';
import { FinishSetupFirst, ProfileUnavailable } from '@/features/account/ProfileStates';
import { knownTimeZones, timeZoneLabel } from '@/lib/onboarding';
import { loadMatchingConsent } from '@/lib/matching-data';
import { loadOwnProfile } from '@/lib/profile-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.privacy.title };

/**
 * Privacy settings (C3): who can see each part of the profile, saved to the account and audited. Also the member's
 * consent for Pod suggestions (E3a), off by default.
 */
export default async function Page() {
  const viewer = await requireViewer('/settings/privacy');
  const [result, consent] = await Promise.all([loadOwnProfile(viewer), loadMatchingConsent()]);
  if (result.kind === 'not-onboarded') return <FinishSetupFirst title="Privacy settings" />;
  if (result.kind === 'unavailable') return <ProfileUnavailable title="Privacy settings" />;
  return (
    <PrivacyPanel
      own={result.own}
      zones={knownTimeZones().map((z) => ({ value: z, label: timeZoneLabel(z) }))}
      suggestions={
        <MatchingConsentPanel
          consent={consent.kind === 'ready' ? consent.data : null}
          timeZone={result.own.timeZone}
        />
      }
    />
  );
}
