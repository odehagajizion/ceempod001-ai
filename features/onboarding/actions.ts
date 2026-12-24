'use server';

import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import {
  CONDUCT_VERSION,
  answersFromForm,
  isTimeZone,
  stepPayload,
  validateStep,
  type Answers,
  type SavedStep,
  type StepErrors,
  type StepNumber,
} from '@/lib/onboarding';
import { readDeclarations } from '@/lib/legal/declarations';
import { signUpDeclarations } from '@/lib/legal/sign-up';
import { readMyPolicyStatus } from '@/lib/legal/declarations-data';
import { joiningFeeDue } from '@/lib/payments/data';
import { skillsFromForm, skillsPayload, validateMemberSkills, type SkillErrors } from '@/lib/skills';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Onboarding server actions (C2 spec v1 §4: saveOnboardingStep, completeOnboarding). They run with the
 * member's session; the database functions take the member from auth.uid(), check every value against the
 * fixed lists and are the authority. Nothing about the member, their completion state or the conduct-code
 * version is taken from the client. Messages are fixed; database error text never reaches the page.
 */
export type OnboardingState =
  | { status: 'idle' }
  | { status: 'saved'; next: StepNumber; at: number }
  | { status: 'error'; message: string; errors?: StepErrors; skillErrors?: SkillErrors; at: number }
  | { status: 'done'; completedAt: string; timeZone: string; displayName: string };

const MESSAGES = {
  invalid: 'Some answers could not be saved. Check them and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'Your answers could not be saved. Nothing was lost; try again shortly.',
  conduct: 'Please tick the box to continue.',
  declarations: 'Please tick each declaration to continue.',
  stale: 'A policy changed while this page was open. Reload the page and read the current version.',
  closed:
    'Setup cannot be finished yet, because Ceempod’s policies are not published. Your saved answers are kept.',
  unconfirmed: 'Confirm your email address first, using the link we sent you.',
} as const;
const fail = (message: string, errors?: StepErrors): OnboardingState => ({
  status: 'error',
  message,
  errors,
  at: Date.now(),
});

/** Maps a database error to a result: sign-in and "already complete" leave the page, the rest are messages. */
function databaseFailure(error: { code?: string; message?: string } | null): OnboardingState {
  if (error?.code === '42501') redirect('/sign-in?next=%2Fonboarding');
  if (error?.code === '55000' && error.message?.includes('policies are not published'))
    return fail(MESSAGES.closed);
  if (error?.code === '55000') redirect('/home');
  if (error?.code === '22023' || error?.code === '23514') return fail(MESSAGES.invalid);
  return fail(MESSAGES.unavailable);
}

const key = (userId: string | undefined) => `onboarding:${userId ?? ''}`;

/** Saves one step (1-4) of the member's own answers, then moves on. */
export async function saveStepAction(_: OnboardingState, form: FormData): Promise<OnboardingState> {
  const viewer = await requireViewer('/onboarding');
  const step = Number(form.get('step'));
  if (step !== 1 && step !== 2 && step !== 3 && step !== 4) return fail(MESSAGES.invalid);
  const answers: Answers = answersFromForm(form);
  const errors = validateStep(step, answers);
  // C2.1: step 3 also carries the per-skill list (self-assessed levels, optional links).
  const skills = step === 3 ? skillsFromForm(form) : null;
  const skillErrors = skills ? validateMemberSkills(skills) : {};
  if (Object.keys(skillErrors).length)
    return { ...fail(MESSAGES.invalid, errors), skillErrors } as OnboardingState;
  if (Object.keys(errors).length) return fail(MESSAGES.invalid, errors);
  if (authThrottle.blocked('onboardingPerAccount', key(viewer.userId)))
    return fail(MESSAGES.limited);
  authThrottle.record('onboardingPerAccount', key(viewer.userId));
  const supabase = await createAuthClient();
  if (!supabase) return fail(MESSAGES.unavailable);
  if (skills) {
    const { error: skillsError } = await supabase.rpc('save_my_skills', { p_skills: skillsPayload(skills) });
    if (skillsError) return databaseFailure(skillsError);
  }
  const { error } = await supabase.rpc('save_onboarding_step', {
    p_step: step,
    p_answers: stepPayload(step as SavedStep, answers),
  });
  if (error) return databaseFailure(error);
  return { status: 'saved', next: (step + 1) as StepNumber, at: Date.now() };
}

/** Finishes onboarding once: conduct-code acceptance, completion and their audit events (database, C-13). */
export async function completeAction(_: OnboardingState, form: FormData): Promise<OnboardingState> {
  const viewer = await requireViewer('/onboarding');
  if (await joiningFeeDue(viewer)) redirect('/register/payment'); // P1; the database refuses as well
  if (form.get('conduct') !== 'accepted') return fail(MESSAGES.conduct, {});
  if (authThrottle.blocked('onboardingPerAccount', key(viewer.userId)))
    return fail(MESSAGES.limited);
  authThrottle.record('onboardingPerAccount', key(viewer.userId));
  const supabase = await createAuthClient();
  if (!supabase) return fail(MESSAGES.unavailable);
  // L2: once sign-up is open, the three declarations are recorded first (the database refuses to finish
  // onboarding without them), unless they were already made at registration (R1). Versions are those shown; a policy that changed since must be read again.
  const declarations = signUpDeclarations();
  if (declarations && (await readMyPolicyStatus())?.pending.length !== 0) {
    const declared = readDeclarations(form, declarations);
    if (!declared.ok)
      return fail(declared.errors.versions ? MESSAGES.stale : MESSAGES.declarations);
    const { error: declError } = await supabase.rpc(
      'record_policy_declarations' as never,
      {
        p_age_18_plus: true,
        p_terms_agreed: true,
        p_privacy_acknowledged: true,
        p_terms_version: declared.versions.terms,
        p_privacy_version: declared.versions.privacy,
        p_age_version: declared.versions.age_eligibility,
      } as never,
    );
    if (declError?.code === '22023') return fail(MESSAGES.stale);
    if (declError?.code === '42501') return fail(MESSAGES.unconfirmed);
    if (declError) return fail(MESSAGES.unavailable);
  }
  // Used by the database only when the member has no time zone yet (step 4 skipped, C-3, C-5).
  const fallbackZone = form.get('timeZone');
  const { data, error } = await supabase.rpc('complete_onboarding', {
    p_conduct_version: CONDUCT_VERSION,
    p_time_zone: isTimeZone(fallbackZone) ? fallbackZone : undefined,
  });
  if (error || typeof data !== 'string') return databaseFailure(error);
  // Read back what was stored, so the screen shows the database's values, not the form's.
  const [member, profile] = await Promise.all([
    supabase
      .from('members')
      .select('time_zone')
      .eq('id', viewer.userId ?? '')
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('display_name')
      .eq('member_id', viewer.userId ?? '')
      .maybeSingle(),
  ]);
  return {
    status: 'done',
    completedAt: data,
    timeZone: member.data?.time_zone ?? 'UTC',
    displayName: profile.data?.display_name ?? '',
  };
}
