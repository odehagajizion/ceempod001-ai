-- Phase 2: Guild people (Guild people spec v1, approved 20 Nov 2026: P-1 to P-5; R-22 G-7; R-04).
--
-- A Guild lead at aal2 finds a person by their EXACT email address (no partial search, no member list) and sees only
-- what granting needs: name, whether onboarding is finished, whether an authenticator is verified, current roles
-- (P-2). Every lookup is audited in the looked-up member's access log, without the email; at most 20 lookups an hour
-- per lead (P-3). The lead also lists who holds roles now. Granting and revoking stay with the existing audited
-- grant_role and revoke_role, unchanged (reason required, no self-grant, Guild roles only with a verified
-- authenticator, the last lead protected).

create function public.find_member_for_grant(p_email text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_guild_lead();
  found_id uuid;
begin
  if (select count(*) from audit.events e
      where e.actor_id = me and e.action = 'member.looked_up' and e.occurred_at > now() - interval '1 hour') >= 20 then
    raise exception 'at most 20 lookups an hour' using errcode = '54000';
  end if;
  if p_email is null or btrim(p_email) !~ '^[^@\s]+@[^@\s]+$' then
    raise exception 'give a full email address' using errcode = '22023';
  end if;
  select u.id into found_id from auth.users u
  join public.members m on m.id = u.id
  where lower(u.email) = lower(btrim(p_email));
  if found_id is null then
    raise exception 'no such member' using errcode = 'P0002';
  end if;
  perform private.record_event(me, 'member.looked_up', found_id, 'member', found_id, null, '{}');
  return jsonb_build_object(
    'member_id', found_id,
    'name', coalesce((select p.display_name from public.profiles p where p.member_id = found_id), 'A Ceempod member'),
    'onboarded', (select m.onboarding_completed_at is not null from public.members m where m.id = found_id),
    'mfa_verified', private.has_verified_mfa(found_id),
    'roles', coalesce((select jsonb_agg(r.role order by r.role) from public.role_assignments r
                       where r.member_id = found_id and r.revoked_at is null), '[]'::jsonb),
    'is_me', found_id = me);
end $$;

-- Who holds roles now (P-1): name, role, since when, and whether a Guild role is bound to an authenticator.
create function public.get_role_holders() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_guild_lead();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'assignment_id', r.id, 'member_id', r.member_id,
             'name', coalesce(p.display_name, 'A Ceempod member'), 'role', r.role, 'granted_at', r.granted_at,
             'factor_bound', exists (select 1 from private.role_assignment_factors b where b.assignment_id = r.id),
             'is_me', r.member_id = me)
           order by r.role, p.display_name)
    from public.role_assignments r left join public.profiles p on p.member_id = r.member_id
    where r.revoked_at is null), '[]'::jsonb);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.find_member_for_grant(text)', 'public.get_role_holders()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------- access log (C4 view)
create or replace view public.access_log_entries with (security_barrier = true) as
  select
    e.id,
    e.occurred_at,
    e.action,
    case
      when e.actor_id is null then 'system'
      when e.actor_id = e.subject_member_id then 'you'
      when 'guild_lead' = any (e.actor_roles) then 'guild_lead'
      when 'guild_safety_reviewer' = any (e.actor_roles) then 'guild_safety_reviewer'
      when 'guild_reviewer' = any (e.actor_roles) then 'guild_reviewer'
      when 'reviewer' = any (e.actor_roles) then 'reviewer'
      else 'member'
    end as actor,
    e.reason,
    e.target_type,
    e.corrects_event_id,
    jsonb_strip_nulls(case e.action
      when 'role.granted' then jsonb_build_object('role', e.metadata -> 'role')
      when 'role.revoked' then jsonb_build_object('role', e.metadata -> 'role')
      when 'role.bootstrapped' then jsonb_build_object('role', e.metadata -> 'role')
      when 'profile.updated' then jsonb_build_object('fields', e.metadata -> 'fields')
      when 'profile.visibility_changed' then
        jsonb_build_object('field', e.metadata -> 'field', 'from', e.metadata -> 'from', 'to', e.metadata -> 'to')
      when 'profile.viewed' then jsonb_build_object('fields', e.metadata -> 'fields')
      when 'conduct.accepted' then jsonb_build_object('version', e.metadata -> 'version')
      when 'goal.created' then jsonb_build_object('focus_skill', e.metadata -> 'focus_skill')
      when 'goal.closed' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'evidence.submitted' then jsonb_build_object('skill', e.metadata -> 'skill')
      when 'evidence.withdrawn' then jsonb_build_object('skill', e.metadata -> 'skill')
      when 'evidence.deleted' then jsonb_build_object('skill', e.metadata -> 'skill')
      when 'evidence.edited' then jsonb_build_object('fields', e.metadata -> 'fields', 'skill', e.metadata -> 'skill')
      when 'review.assigned' then jsonb_build_object('repeat_warning', e.metadata -> 'repeat_warning')
      when 'review.sent' then jsonb_build_object('decision', e.metadata -> 'decision')
      when 'review.declined' then '{}'::jsonb
      when 'review.conflict_declared' then '{}'::jsonb
      when 'review.opened' then '{}'::jsonb
      when 'review.question_asked' then '{}'::jsonb
      when 'review.reply' then '{}'::jsonb
      when 'review.correction_added' then '{}'::jsonb
      when 'pod.created' then '{}'::jsonb
      when 'pod.join_requested' then '{}'::jsonb
      when 'pod.join_withdrawn' then '{}'::jsonb
      when 'pod.join_decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'pod.left' then '{}'::jsonb
      when 'pod.closed' then '{}'::jsonb
      when 'pod.task_deleted' then '{}'::jsonb
      when 'member.blocked' then '{}'::jsonb
      when 'member.unblocked' then '{}'::jsonb
      when 'report.filed' then jsonb_build_object('category', e.metadata -> 'category')
      when 'report.assigned' then '{}'::jsonb
      when 'report.message_viewed' then '{}'::jsonb
      when 'member.looked_up' then '{}'::jsonb
      when 'report.closed' then jsonb_build_object('category', e.metadata -> 'category', 'outcome', e.metadata -> 'outcome')
      when 'appeal.filed' then '{}'::jsonb
      when 'appeal.assigned' then '{}'::jsonb
      when 'appeal.decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'skill_level.raised' then
        jsonb_build_object('skill', e.metadata -> 'skill', 'from', e.metadata -> 'from', 'to', e.metadata -> 'to')
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
