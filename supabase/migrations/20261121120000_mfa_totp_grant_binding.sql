-- MFA batch (spec v3): TOTP-only, and Guild authorization bound to the factors verified at grant time.
-- Replaces private.has_verified_mfa, authz.has_role, public.grant_role and private.bootstrap_guild_lead
-- (same signatures); adds private.role_assignment_factors. No B1-B4 file is edited.

-- 1. A qualifying factor is a VERIFIED TOTP factor (M-1). auth.mfa_factors: user_id uuid, factor_type
--    auth.factor_type (totp|webauthn|phone|recovery_code), status auth.factor_status (unverified|verified).
create or replace function private.has_verified_mfa(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (
    select 1 from auth.mfa_factors f
    where f.user_id = p_member
      and f.factor_type::text = 'totp'
      and f.status::text = 'verified'
  )
$$;
revoke all on function private.has_verified_mfa(uuid) from public, anon, authenticated, service_role;

-- 2. Grant-time binding: the target's verified TOTP factors at the moment a Guild role is granted.
--    factor_id is not a foreign key (auth is Supabase-managed); a removed factor simply stops matching.
create table private.role_assignment_factors (
  assignment_id uuid not null references public.role_assignments (id) on delete cascade,
  factor_id uuid not null,
  bound_at timestamptz not null default now(),
  primary key (assignment_id, factor_id)
);
alter table private.role_assignment_factors enable row level security;
revoke all on private.role_assignment_factors from public, anon, authenticated, service_role;

create function private.role_assignment_factors_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- cascade from the member's deletion
  raise exception 'grant-time factor bindings are never changed or deleted' using errcode = '42501';
end $$;
revoke all on function private.role_assignment_factors_immutable() from public, anon, authenticated, service_role;
create trigger role_assignment_factors_immutable before update or delete on private.role_assignment_factors
  for each row execute function private.role_assignment_factors_immutable();

create function private.bind_grant_factors(p_assignment uuid, p_member uuid) returns integer
  language plpgsql set search_path = '' as $$
declare
  n integer;
begin
  insert into private.role_assignment_factors (assignment_id, factor_id)
  select p_assignment, f.id
  from auth.mfa_factors f
  where f.user_id = p_member and f.factor_type::text = 'totp' and f.status::text = 'verified';
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'a Guild role needs the member to have a verified authenticator app' using errcode = '42501';
  end if;
  return n;
end $$;
revoke all on function private.bind_grant_factors(uuid, uuid) from public, anon, authenticated, service_role;

-- 3. has_role: a Guild role counts only at aal2 with a factor bound to THAT assignment that is still a
--    verified TOTP factor of the member. Reviewer and every non-Guild check are unchanged.
create or replace function authz.has_role(wanted text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.role_assignments r
    where r.member_id = (select auth.uid())
      and r.role = wanted
      and r.revoked_at is null
      and (
        wanted not in ('guild_reviewer', 'guild_safety_reviewer', 'guild_lead')
        or (
          coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
          and exists (
            select 1
            from private.role_assignment_factors b
            join auth.mfa_factors f on f.id = b.factor_id
            where b.assignment_id = r.id
              and f.user_id = r.member_id
              and f.factor_type::text = 'totp'
              and f.status::text = 'verified'
          )
        )
      )
  )
$$;
revoke all on function authz.has_role(text) from public, anon, service_role;
grant execute on function authz.has_role(text) to authenticated;

-- 4. grant_role: unchanged checks; for a Guild role, the binding is written in the same transaction.
create or replace function public.grant_role(p_member uuid, p_role text, p_reason text) returns uuid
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
  if p_role <> 'reviewer' then
    perform private.bind_grant_factors(new_id, p_member);
  end if;
  perform private.record_event(me, 'role.granted', p_member, 'role_assignment', new_id, btrim(p_reason),
                               jsonb_build_object('role', p_role));
  return new_id;
end $$;
revoke all on function public.grant_role(uuid, text, text) from public, anon, service_role;
grant execute on function public.grant_role(uuid, text, text) to authenticated;

-- 5. bootstrap_guild_lead: unchanged checks and lock; binding written in the same transaction.
create or replace function private.bootstrap_guild_lead(p_member uuid, p_reason text) returns uuid
  language plpgsql set search_path = '' as $$
declare
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('ceempod.role_assignments.guild_lead'));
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
  perform private.bind_grant_factors(new_id, p_member);
  perform private.record_event(null, 'role.bootstrapped', p_member, 'role_assignment', new_id, btrim(p_reason),
                               jsonb_build_object('role', 'guild_lead'));
  return new_id;
end $$;
revoke all on function private.bootstrap_guild_lead(uuid, text) from public, anon, authenticated, service_role;
