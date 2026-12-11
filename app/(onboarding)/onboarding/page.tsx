import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { OnboardingFlow, OnboardingUnavailable } from '@/features/onboarding/OnboardingFlow';
import {
  answersFromRows,
  countryOptions,
  knownTimeZones,
  resumeStep,
  timeZoneLabel,
} from '@/lib/onboarding';
import { openDeclarations } from '@/lib/legal/declarations';
import { ROUTES } from '@/lib/routes';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.onboarding.title };

/**
 * Onboarding (C2): the member's own saved answers, read on the server through RLS, then the flow at the
 * step after the last one saved (C-10). Finished members go to Home (C-12). If the answers cannot be read,
 * an honest error, never an empty form that would overwrite them.
 */
export default async function Page() {
  const viewer = await requireViewer('/onboarding');
  if (viewer.onboardingComplete) redirect('/home');
  const supabase = await createAuthClient();
  const [answers, profile] = supabase
    ? await Promise.all([
        supabase
          .from('onboarding_answers')
          .select('*')
          .eq('member_id', viewer.userId ?? '')
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('display_name')
          .eq('member_id', viewer.userId ?? '')
          .maybeSingle(),
      ])
    : [null, null];
  if (
    !answers ||
    answers.error ||
    !profile ||
    profile.error ||
    viewer.onboardingComplete === undefined
  ) {
    return <OnboardingUnavailable />;
  }
  return (
    <OnboardingFlow
      initialAnswers={answersFromRows(answers.data, profile.data?.display_name, viewer.timeZone)}
      initialStep={resumeStep(answers.data?.last_saved_step)}
      countries={countryOptions()}
      zones={knownTimeZones().map((z) => ({ value: z, label: timeZoneLabel(z) }))}
      declarations={openDeclarations()}
    />
  );
}
