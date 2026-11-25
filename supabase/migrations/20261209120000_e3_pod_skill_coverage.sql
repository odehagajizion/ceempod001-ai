-- Phase 2 E3 (approved scope: "Pod skill coverage and integrity", 25 November 2026; docs/phase2/E3_POD_SKILL_COVERAGE.md).
-- Not the Pod Engine: no suggestions, matching, ranking or scores (R-19).
--
--   A. Integrity  The "My Pods" audience has been live since E2a: a profile row shared with My Pods is visible to
--                 current members of a Pod the member shares (private.shares_pod). The app's wording said otherwise and
--                 is corrected in this batch; the database rule is unchanged and is recorded here on the function.
--   B. Coverage   public.get_pod_skill_coverage(p_pod): for a Pod's members only, per focus skill, how many current
--                 members can contribute it and how many are learning it (C2.1 self-assessment). Counted only for
--                 members who share their Skills row with My Pods or All members, i.e. data every Pod member may already
--                 read; a member who keeps Skills private is never counted. Counts only: no names, levels or links.

comment on function public.get_member_profile(uuid, text) is
  'A member''s profile as the caller may see it. Rows shared with all_members are visible to every signed-in member; '
  'rows shared with my_pods are visible to current members of a Pod both belong to (private.shares_pod; live since E2a). '
  'Only-me rows are visible to the member alone.';

create function public.get_pod_skill_coverage(p_pod uuid) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod;
  -- Exactly the same rule as get_pod: anyone who is not a current member gets "no such Pod".
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  return (
    with current_members as (
      select m.member_id from private.pod_members m where m.pod_id = p.id and m.left_at is null
    ), sharing as (
      -- Members whose Skills row a Pod member may see: shared with My Pods or All members.
      select c.member_id from current_members c
      where exists (select 1 from public.profile_visibility v
                    where v.member_id = c.member_id and v.field = 'skills' and v.audience in ('my_pods', 'all_members'))
    )
    select jsonb_build_object(
      'members', (select count(*) from current_members),
      'sharing', (select count(*) from sharing),
      'skills', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'skill', f.skill,
                 'contribute', (select count(*) from public.member_skills s join sharing sh on sh.member_id = s.member_id
                                where s.skill = f.skill and s.can_contribute),
                 'learn', (select count(*) from public.member_skills s join sharing sh on sh.member_id = s.member_id
                           where s.skill = f.skill and s.wants_to_learn))
               order by f.ord)
        from unnest(p.focus_skills) with ordinality as f(skill, ord)), '[]'::jsonb))
  );
end $$;
revoke all on function public.get_pod_skill_coverage(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_pod_skill_coverage(uuid) to authenticated;
