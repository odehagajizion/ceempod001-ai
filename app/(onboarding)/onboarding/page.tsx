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
import { signUpDeclarations } from '@/lib/legal/sign-up';
import { readMyPolicyStatus } from '@/lib/legal/declarations-data';
import { joiningFeeDue } from '@/lib/payments/data';
import { parseMemberSkills } from '@/lib/skills';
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
  if (viewer.registered === false && signUpDeclarations()) redirect('/register/complete');
  // P1: member access needs the joining fee, whichever way someone joined. The database refuses to finish without it.
  if (await joiningFeeDue(viewer)) redirect('/register/payment');
  const supabase = await createAuthClient();
  const [answers, profile, skills] = supabase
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
        // C2.1: the member's own skills (RLS: own rows only).
        supabase.from('member_skills').select('*').eq('member_id', viewer.userId ?? ''),
      ])
    : [null, null, null];
  if (
    !answers ||
    answers.error ||
    !profile ||
    profile.error ||
    !skills ||
    skills.error ||
    viewer.onboardingComplete === undefined
  ) {
    return <OnboardingUnavailable />;
  }
  // R1: declarations made at registration are not asked for twice. If the status cannot be read, they are shown.
  const declared = (await readMyPolicyStatus())?.pending.length === 0;
  return (
    <OnboardingFlow
      initialAnswers={answersFromRows(answers.data, profile.data?.display_name, viewer.timeZone)}
      initialStep={resumeStep(answers.data?.last_saved_step)}
      initialSkills={parseMemberSkills(skills.data)}
      countries={countryOptions()}
      zones={knownTimeZones().map((z) => ({ value: z, label: timeZoneLabel(z) }))}
      declarations={declared ? null : signUpDeclarations()}
    />
  );
}
