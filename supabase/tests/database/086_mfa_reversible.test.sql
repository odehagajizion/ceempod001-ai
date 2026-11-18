-- MFA batch migration rollback evidence (20261121120000). Migrations are forward-only; withdrawing this one
-- would be a new reviewed migration with these statements: restore the four B3/hardening function bodies,
-- then drop the binding objects. Run inside this transaction and rolled back: each step succeeds, nothing of
-- the MFA migration remains, and the B3 behaviour (bootstrap with any verified factor; Guild role at aal2) is
-- back. Reversing it on a real database would remove the binding rule (an approved security control); this
-- is evidence of reversibility, not a recommendation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select lives_ok($r$create or replace function private.has_verified_mfa(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from auth.mfa_factors f
                 where f.user_id = p_member and f.status::text = 'verified')
$$$r$, 'reverse: has_verified_mfa back to any verified factor (B3)');

select lives_ok($r$create or replace function authz.has_role(wanted text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.role_assignments r
    where r.member_id = (select auth.uid()) and r.role = wanted and r.revoked_at is null
  )
  and (
    wanted not in ('guild_reviewer', 'guild_safety_reviewer', 'guild_lead')
    or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
  )
$$$r$, 'reverse: has_role back to the B2 body');

select lives_ok($r$create or replace function private.bootstrap_guild_lead(p_member uuid, p_reason text) returns uuid
  language plpgsql set search_path = '' as $$
declare new_id uuid;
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
  perform private.record_event(null, 'role.bootstrapped', p_member, 'role_assignment', new_id, btrim(p_reason),
                               jsonb_build_object('role', 'guild_lead'));
  return new_id;
end $$$r$, 'reverse: bootstrap_guild_lead back to the hardening body (no binding)');

select lives_ok($r$create or replace function public.grant_role(p_member uuid, p_role text, p_reason text) returns uuid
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
end $$$r$, 'reverse: grant_role back to the B3 body (no binding)');

select lives_ok('drop function private.bind_grant_factors(uuid, uuid)', 'reverse: drop bind_grant_factors');
select lives_ok('drop table private.role_assignment_factors', 'reverse: drop the binding table (and its trigger)');
select lives_ok('drop function private.role_assignment_factors_immutable()', 'reverse: drop its guard function');

select ok(to_regclass('private.role_assignment_factors') is null
          and to_regprocedure('private.bind_grant_factors(uuid, uuid)') is null
          and to_regprocedure('private.role_assignment_factors_immutable()') is null,
  'reversed: nothing of the MFA migration remains');

-- B3 behaviour is back: bootstrap with a verified factor of any type, and the Guild role counts at aal2.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), 'b1000000-0000-4000-8000-000000000005', 'reversal test', 'totp', 'verified', now(), now());
select lives_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', 'bootstrap after reversal')$$,
  'B3 intact: bootstrap works without the binding table');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select ok(authz.has_role('guild_lead'), 'B3 intact: the Guild lead counts at aal2');
reset role;
select is((select count(*)::int from audit.events where action = 'role.bootstrapped'), 1, 'B3 intact: the bootstrap is audited');

select * from finish();
rollback;
