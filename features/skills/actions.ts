'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { skillsFromForm, skillsPayload, validateMemberSkills, type SkillErrors } from '@/lib/skills';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * C2.1: saves the member's own skill list from the profile. The database (save_my_skills) takes the member from
 * auth.uid(), checks everything again, keeps the history and audits the change (skill names only). Messages are fixed.
 */
export type SkillsState =
  | { status: 'idle' }
  | { status: 'saved'; changed: number; at: number }
  | { status: 'error'; message: string; errors?: SkillErrors; at: number };

const MESSAGES = {
  invalid: 'Some skills could not be saved. Check them and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'Your skills could not be saved. Nothing was lost; try again shortly.',
} as const;
const fail = (message: string, errors?: SkillErrors): SkillsState => ({ status: 'error', message, errors, at: Date.now() });
const key = (userId: string | undefined) => `profile:${userId ?? ''}`;

export async function saveSkillsAction(_: SkillsState, form: FormData): Promise<SkillsState> {
  const viewer = await requireViewer('/profile');
  const skills = skillsFromForm(form);
  const errors = validateMemberSkills(skills);
  if (Object.keys(errors).length) return fail(MESSAGES.invalid, errors);
  if (authThrottle.blocked('profilePerAccount', key(viewer.userId))) return fail(MESSAGES.limited);
  authThrottle.record('profilePerAccount', key(viewer.userId));
  const supabase = await createAuthClient();
  if (!supabase) return fail(MESSAGES.unavailable);
  const { data, error } = await supabase.rpc('save_my_skills', { p_skills: skillsPayload(skills) });
  if (error?.code === '42501') redirect('/sign-in?next=%2Fprofile');
  // Not onboarded, or a policy declaration is due: the profile page and the app gate show the way on.
  if (error?.code === '55000') redirect('/profile');
  if (error?.code === '22023' || error?.code === '23514') return fail(MESSAGES.invalid);
  if (error || typeof data !== 'number') return fail(MESSAGES.unavailable);
  revalidatePath('/profile');
  return { status: 'saved', changed: data, at: Date.now() };
}
