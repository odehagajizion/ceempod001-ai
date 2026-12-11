import 'server-only';
import { parseOwnProfile, parseProfileView, type OwnProfile, type ProfileView } from './profile';
import { parseSkillHistory, type SkillChange } from './skills';
import { createAuthClient } from './supabase/server';
import type { Viewer } from './viewer';

/**
 * The member's own profile for /profile and /settings/privacy (C3). Every read goes through the database rule
 * get_member_profile(), the same one other viewers get (P-8, P-10): the owner view, and the two previews.
 * Fails closed: any error is "unavailable", never an empty profile that could be saved over the real one.
 */
export type OwnProfileResult =
  | { kind: 'not-onboarded' }
  | { kind: 'unavailable' }
  | {
      kind: 'ready';
      own: OwnProfile;
      previews: { all_members: ProfileView; my_pods: ProfileView };
      conduct: { version: string; acceptedAt: string } | null;
      /** C2.1: the member's own skill changes, newest first. */
      skillHistory: SkillChange[];
    };

export async function loadOwnProfile(viewer: Viewer): Promise<OwnProfileResult> {
  if (viewer.onboardingComplete === false) return { kind: 'not-onboarded' };
  if (viewer.onboardingComplete !== true || !viewer.userId) return { kind: 'unavailable' };
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const me = viewer.userId;
  const [own, asMembers, asPods, conduct, history] = await Promise.all([
    supabase.rpc('get_member_profile', { p_member: me }),
    supabase.rpc('get_member_profile', { p_member: me, p_preview_as: 'all_members' }),
    supabase.rpc('get_member_profile', { p_member: me, p_preview_as: 'my_pods' }),
    supabase
      .from('conduct_acceptances')
      .select('version, accepted_at')
      .order('accepted_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc('get_my_skill_history'),
  ]);
  if (own.error || asMembers.error || asPods.error || conduct.error || history.error) return { kind: 'unavailable' };
  return {
    kind: 'ready',
    own: parseOwnProfile(own.data),
    previews: { all_members: parseProfileView(asMembers.data), my_pods: parseProfileView(asPods.data) },
    conduct: conduct.data ? { version: conduct.data.version, acceptedAt: conduct.data.accepted_at } : null,
    skillHistory: parseSkillHistory(history.data),
  };
}
