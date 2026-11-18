-- Phase 2 B3: audit trail, access log, and audited role grants (readiness plan §5.3, §6.2, §9.3 B3;
-- build control decisions R-02, R-04, R-06; B2-B4 plan approved 18 November 2026).
--
--   audit.events            append-only. INSERT only through private.record_event (called by SECURITY
--                           DEFINER functions); no API role, including service_role, has any privilege on it;
--                           UPDATE, DELETE and TRUNCATE raise an error even for the owner.
--                           Limit (R-02, acknowledged): the database owner or a superuser can still disable
--                           the triggers. Tamper evidence beyond that needs a hash chain or write-once export
--                           (retention, undecided).
--   access_log_entries      a view of the events ABOUT the signed-in member (R-06: members read their own
--                           entries; no role reads the full trail). Guild actors are shown by role, never by
--                           name or id.
--   grant_role/revoke_role  the only way roles change (R-04): a Guild lead on an MFA (aal2) session, never
--                           for themselves, with a reason; a Guild role only for someone with a verified MFA
--                           factor; each change and its audit event in one transaction.
--   keep_one_guild_lead     the last active Guild lead can never be revoked, by any writer (trigger).
--   bootstrap_guild_lead    the first Guild lead, granted by the database owner only (not callable through
--                           the API), once, audited as a system action. Needs product-owner approval to run.

-- ------------------------------------------------------------------------------------------------ events
create table audit.events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  -- Null means a system action (for example the bootstrap). Not a foreign key: the trail outlives accounts.
  actor_id uuid,
  -- The actor's active roles at the time, so later role changes do not rewrite history.
  actor_roles text[] not null default '{}',
  action text not null check (action ~ '^[a-z][a-z_]*\.[a-z][a-z_]*$' and char_length(action) <= 60),
  subject_member_id uuid,
  target_type text check (target_type is null or target_type ~ '^[a-z][a-z_]{0,39}$'),
  target_id uuid,
  reason text check (reason is null or char_length(reason) between 1 and 500),
  -- Small structured facts only; never message bodies or free text from members.
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 2048),
  corrects_event_id uuid references audit.events (id),
  check (corrects_event_id is null or corrects_event_id <> id)
);
alter table audit.events enable row level security;
create index events_subject on audit.events (subject_member_id, occurred_at desc);
create index events_target on audit.events (target_type, target_id);
create index events_action on audit.events (action, occurred_at desc);

revoke all on audit.events from public, anon, authenticated, service_role;

create function private.audit_events_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'audit events are append-only: record a correction instead' using errcode = '42501';
end $$;
create trigger audit_events_no_update_delete before update or delete on audit.events
  for each row execute function private.audit_events_immutable();
create trigger audit_events_no_truncate before truncate on audit.events
  for each statement execute function private.audit_events_immutable();

-- The one insert path. Not callable through the API (no grant); SECURITY DEFINER functions owned by the
-- migration owner call it. The actor's roles are snapshotted here, from the database, never from input.
create function private.record_event(
  p_actor uuid,
  p_action text,
  p_subject uuid,
  p_target_type text,
  p_target_id uuid,
  p_reason text,
  p_metadata jsonb default '{}',
  p_corrects uuid default null
) returns uuid
  language plpgsql set search_path = '' as $$
declare
  new_id uuid;
begin
  insert into audit.events (actor_id, actor_roles, action, subject_member_id, target_type, target_id, reason,
                            metadata, corrects_event_id)
  values (
    p_actor,
    coalesce((select array_agg(r.role order by r.role) from public.role_assignments r
              where r.member_id = p_actor and r.revoked_at is null), '{}'),
    p_action, p_subject, p_target_type, p_target_id, p_reason, coalesce(p_metadata, '{}'), p_corrects)
  returning id into new_id;
  return new_id;
end $$;
revoke all on function private.record_event(uuid, text, uuid, text, uuid, text, jsonb, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------------------------------- access log
-- Events about the signed-in member only. The view runs with its owner's rights (audit.events is closed to
-- API roles) and filters on auth.uid() itself; security_barrier stops a caller's own predicates from being
-- evaluated before that filter. Actor shown as: you, system, or a role label (Guild: the role, never the
-- person, R-06); never an id.
create view public.access_log_entries with (security_barrier = true) as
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
    e.corrects_event_id
  from audit.events e
  where e.subject_member_id = (select auth.uid());
revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;

-- ----------------------------------------------------------------------------------------- role changes
create function private.has_verified_mfa(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from auth.mfa_factors f
                 where f.user_id = p_member and f.status::text = 'verified')
$$;
revoke all on function private.has_verified_mfa(uuid) from public, anon, authenticated;

create function public.grant_role(p_member uuid, p_role text, p_reason text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  new_id uuid;
begin
  if me is null or not authz.has_role('guild_lead') then
    raise exception 'only a Guild lead, signed in with MFA, can grant roles' using errcode = '42501';
  end if;
  if p_member is null or p_member = me then
    raise exception 'a Guild lead cannot grant a role to themselves' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('reviewer', 'guild_reviewer', 'guild_safety_reviewer', 'guild_lead') then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'a reason of 10 to 500 characters is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.members m where m.id = p_member) then
    raise exception 'no such member' using errcode = '22023';
  end if;
  if p_role <> 'reviewer' and not private.has_verified_mfa(p_member) then
    raise exception 'a Guild role needs the member to have verified MFA first' using errcode = '42501';
  end if;
  if exists (select 1 from public.role_assignments r
             where r.member_id = p_member and r.role = p_role and r.revoked_at is null) then
    raise exception 'the member already holds this role' using errcode = '23505';
  end if;

  insert into public.role_assignments (member_id, role, granted_by)
  values (p_member, p_role, me) returning id into new_id;
  perform private.record_event(me, 'role.granted', p_member, 'role_assignment', new_id, btrim(p_reason),
                               jsonb_build_object('role', p_role));
  return new_id;
end $$;
revoke all on function public.grant_role(uuid, text, text) from public, anon;
grant execute on function public.grant_role(uuid, text, text) to authenticated;

create function public.revoke_role(p_assignment uuid, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  a public.role_assignments;
begin
  if me is null or not authz.has_role('guild_lead') then
    raise exception 'only a Guild lead, signed in with MFA, can revoke roles' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'a reason of 10 to 500 characters is required' using errcode = '22023';
  end if;
  select * into a from public.role_assignments where id = p_assignment for update;
  if not found or a.revoked_at is not null then
    raise exception 'no such active role assignment' using errcode = '22023';
  end if;
  -- No self-revocation. Together with "only a Guild lead revokes", this also means the last Guild lead can
  -- never be revoked (someone else must still hold the role to do it).
  if a.member_id = me then
    raise exception 'a Guild lead cannot revoke their own role' using errcode = '42501';
  end if;

  update public.role_assignments set revoked_at = now(), revoked_by = me where id = p_assignment;
  perform private.record_event(me, 'role.revoked', a.member_id, 'role_assignment', p_assignment, btrim(p_reason),
                               jsonb_build_object('role', a.role));
end $$;
revoke all on function public.revoke_role(uuid, text) from public, anon;
grant execute on function public.revoke_role(uuid, text) to authenticated;

-- Defence in depth: whatever the path (revoke_role, or a direct change by the database owner), the last
-- active Guild lead cannot be revoked. revoke_role cannot reach this case on its own (a lead cannot revoke
-- themselves), so this guard is what makes the rule hold for every writer.
create function private.keep_one_guild_lead() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if old.role = 'guild_lead' and old.revoked_at is null and new.revoked_at is not null then
    -- Serialise lead revocations: two leads revoking each other at the same moment must not both pass the
    -- check below. The second waits here, then (read committed: a fresh snapshot per statement) sees the
    -- first revocation and is refused.
    perform pg_advisory_xact_lock(hashtext('ceempod.role_assignments.guild_lead'));
    if not exists (select 1 from public.role_assignments r
                   where r.role = 'guild_lead' and r.revoked_at is null and r.id <> old.id) then
      raise exception 'the last active Guild lead cannot be revoked' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.keep_one_guild_lead() from public, anon, authenticated;
create trigger role_assignments_keep_one_guild_lead before update on public.role_assignments
  for each row execute function private.keep_one_guild_lead();

-- The first Guild lead. Owner only (no grant to any API role), only while no Guild lead exists, only for a
-- member with verified MFA; audited as a system action. Run by the product owner once per project, with
-- approval; documented in the B3 report.
create function private.bootstrap_guild_lead(p_member uuid, p_reason text) returns uuid
  language plpgsql set search_path = '' as $$
declare
  new_id uuid;
begin
  if exists (select 1 from public.role_assignments r where r.role = 'guild_lead' and r.revoked_at is null) then
    raise exception 'a Guild lead already exists: use grant_role' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'a reason of 10 to 500 characters is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.members m where m.id = p_member) then
    raise exception 'no such member' using errcode = '22023';
  end if;
  if not private.has_verified_mfa(p_member) then
    raise exception 'the first Guild lead needs verified MFA first' using errcode = '42501';
  end if;
  insert into public.role_assignments (member_id, role) values (p_member, 'guild_lead') returning id into new_id;
  perform private.record_event(null, 'role.bootstrapped', p_member, 'role_assignment', new_id, btrim(p_reason),
                               jsonb_build_object('role', 'guild_lead'));
  return new_id;
end $$;
revoke all on function private.bootstrap_guild_lead(uuid, text) from public, anon, authenticated;
