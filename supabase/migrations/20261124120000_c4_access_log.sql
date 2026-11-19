-- Phase 2 C4: the member's access log (C4 spec v1, approved 19 Nov 2026: L-1 to L-10; R-06, R-11).
--
-- The view public.access_log_entries (B3) is recreated with ONE new column, `details`: the facts a member may
-- see about each event, taken from audit.events.metadata through a fixed allowlist per action (L-3). No other
-- metadata key can ever reach a member, and an action without an entry here gets {} (L-7). Everything else is
-- unchanged: events about the signed-in member only (filtered on auth.uid() inside the view), the actor as
-- "you", "system" or a role (never a person or an id, R-06/L-2), security_barrier, SELECT for authenticated
-- only, no write path, no copy or export (R-11).
--
-- Allowed details per action:
--   role.granted, role.revoked, role.bootstrapped   role
--   profile.updated                                 fields   (names only; values are never stored)
--   profile.visibility_changed                      field, from, to
--   profile.viewed                                  fields   (the rows that were visible to the viewer)
--   conduct.accepted                                version
--   onboarding.completed, anything else             {}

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
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
