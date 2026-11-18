-- B2 role matrix (readiness plan §7, §9.3 B2): for every persona and MFA level, the roles the database
-- recognises (authz.has_role) and the rows RLS lets them read, plus the denied writes, the anonymous
-- denials, the append-only rules and "a revoked role stops working immediately".
-- The persona and expectation rows must equal tests/db/fixtures/role-matrix.mjs (checked by
-- tests/db/guards/role-matrix.test.mjs), which also checks the data access layer gives the same roles.
-- One transaction, rolled back: every role assignment and link below is test data only (B2 has no grant
-- path). Personas are the local fixture accounts created by scripts/db/seed-test-users.mjs.
begin;
create extension if not exists pgtap with schema extensions;
-- While impersonating authenticated and anon, pgTAP's functions run as those roles (granted for this
-- transaction only, as in 030).
grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
select plan(104);

create temp table persona (name text primary key, id uuid not null, active text[] not null, revoked text[] not null);
insert into persona values
  ('amara', 'b1000000-0000-4000-8000-000000000001', '{}', '{}'),
  ('tunde', 'b1000000-0000-4000-8000-000000000002', '{reviewer}', '{}'),
  ('ife', 'b1000000-0000-4000-8000-000000000003', '{guild_reviewer}', '{}'),
  ('kojo', 'b1000000-0000-4000-8000-000000000004', '{guild_safety_reviewer}', '{}'),
  ('halima', 'b1000000-0000-4000-8000-000000000005', '{guild_lead}', '{}'),
  ('nwosu', 'b1000000-0000-4000-8000-000000000006', '{reviewer,guild_reviewer}', '{}'),
  ('eze', 'b1000000-0000-4000-8000-000000000007', '{}', '{reviewer}');

create temp table expect (name text, aal text, roles text, reads_all boolean);
insert into expect values
  ('amara', 'aal1', '', false),
  ('amara', 'aal2', '', false),
  ('tunde', 'aal1', 'reviewer', false),
  ('tunde', 'aal2', 'reviewer', false),
  ('ife', 'aal1', '', false),
  ('ife', 'aal2', 'guild_reviewer', false),
  ('kojo', 'aal1', '', false),
  ('kojo', 'aal2', 'guild_safety_reviewer', false),
  ('halima', 'aal1', '', false),
  ('halima', 'aal2', 'guild_lead', true),
  ('nwosu', 'aal1', 'reviewer', false),
  ('nwosu', 'aal2', 'guild_reviewer,reviewer', false),
  ('eze', 'aal1', '', false),
  ('eze', 'aal2', '', false);
grant select on persona, expect to authenticated;

-- Sign-up created a member and a profile for every account (trigger on auth.users, plus the backfill).
select is((select count(*)::int from auth.users u where not exists (select 1 from public.members m where m.id = u.id)), 0,
  'B2: every account has a member row');
select is((select count(*)::int from public.members m where not exists (select 1 from public.profiles p where p.member_id = m.id)), 0,
  'B2: every member has a profile row');
select is((select count(*)::int from public.members where id in (select id from persona)), 7,
  'B2: the seven persona fixture accounts are members');

-- Test data, as the owner (postgres), inside this transaction only.
insert into public.role_assignments (member_id, role)
  select p.id, r from persona p cross join unnest(p.active || p.revoked) r;
update public.role_assignments ra set revoked_at = now()
  from persona p where ra.member_id = p.id and ra.role = any (p.revoked);
-- MFA batch (20261121120000): a Guild role also needs a verified TOTP factor bound to the assignment at
-- grant time. These assignments are inserted directly (test data), so each Guild persona gets a verified TOTP
-- factor and the binding grant_role would have written. The expectations themselves are unchanged.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  select gen_random_uuid(), p.id, 'matrix test ' || p.name, 'totp', 'verified', now(), now()
  from persona p where p.active && array['guild_reviewer', 'guild_safety_reviewer', 'guild_lead'];
insert into private.role_assignment_factors (assignment_id, factor_id)
  select ra.id, f.id from public.role_assignments ra
  join auth.mfa_factors f on f.user_id = ra.member_id and f.friendly_name like 'matrix test %'
  where ra.revoked_at is null and ra.role in ('guild_reviewer', 'guild_safety_reviewer', 'guild_lead');
insert into public.declared_links (member_id, other_member_id, kind) values
  ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'test_link'),
  ('b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001', 'test_link');
create temp table totals as select (select count(*)::int from public.role_assignments) as all_ra;
grant select on totals to authenticated;

-- One persona at one MFA level: five assertions, run as `authenticated` with that persona's token claims.
create function pg_temp.persona_checks(p_name text, p_aal text) returns setof text language plpgsql as $$
declare
  me uuid;
  e record;
  label text := format('%s@%s', p_name, p_aal);
begin
  select id into me from persona where name = p_name;
  select * into e from expect where name = p_name and aal = p_aal;
  perform set_config('request.jwt.claims',
    json_build_object('sub', me, 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
  return next is(
    (select coalesce(string_agg(r, ',' order by r), '')
     from unnest(array['reviewer', 'guild_reviewer', 'guild_safety_reviewer', 'guild_lead']) r
     where authz.has_role(r)),
    e.roles, format('matrix %s: has_role recognises exactly [%s]', label, e.roles));
  return next is((select count(*)::int from public.members where id <> me) + 10 * (select count(*)::int from public.members where id = me),
    10, format('matrix %s: reads only their own member row', label));
  return next is((select count(*)::int from public.profiles where member_id <> me) + 10 * (select count(*)::int from public.profiles where member_id = me),
    10, format('matrix %s: reads only their own profile', label));
  if e.reads_all then
    return next is((select count(*)::int from public.role_assignments), (select all_ra from totals),
      format('matrix %s: reads every role assignment (Guild lead with MFA)', label));
  else
    return next is((select count(*)::int from public.role_assignments where member_id <> me), 0,
      format('matrix %s: reads no one else''s role assignments', label));
  end if;
  return next is((select count(*)::int from public.declared_links where member_id <> me), 0,
    format('matrix %s: reads no one else''s declared links', label));
  reset role;
  return;
end $$;

select pg_temp.persona_checks(name, aal) from expect order by name, aal;  -- 14 x 5 = 70

-- Own rows are visible where they exist (positive control for the counts above).
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000006","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.role_assignments), 2, 'matrix nwosu@aal1: sees their own two assignments');
select is((select count(*)::int from public.declared_links), 0, 'matrix nwosu@aal1: has no declared links');
reset role;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from public.declared_links), 1, 'matrix amara@aal1: sees their own declared link');
select is((select count(*)::int from public.members), 1, 'matrix amara@aal1: sees exactly one member row, their own');
reset role;

-- No write path in B2, even for a Guild lead with MFA (and so for everyone): every write is refused.
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000005', 'reviewer')$$,
  '42501', null, 'no write path: a Guild lead cannot grant a role (not even to themselves)');
select throws_ok($$update public.role_assignments set revoked_at = now()$$, '42501', null,
  'no write path: a Guild lead cannot revoke a role directly');
select throws_ok($$delete from public.role_assignments$$, '42501', null, 'no write path: role assignments cannot be deleted');
select throws_ok($$update public.members set time_zone = 'Africa/Lagos'$$, '42501', null, 'no write path: members cannot be changed yet (C2)');
select throws_ok($$update public.profiles set display_name = 'x'$$, '42501', null, 'no write path: profiles cannot be changed yet (C2, C3)');
select throws_ok($$insert into public.declared_links (member_id, other_member_id, kind) values ('b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000001', 'x')$$,
  '42501', null, 'no write path: declared links cannot be created yet (GAP-06)');
reset role;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000001', 'guild_lead')$$,
  '42501', null, 'no write path: a member cannot grant themselves a role');
select throws_ok($$insert into public.members (id) values (gen_random_uuid())$$, '42501', null, 'no write path: a member row cannot be created through the API');
reset role;

-- Anonymous visitors read nothing and call nothing.
set local role anon;
select throws_ok('select 1 from public.members', '42501', null, 'anon: no access to members');
select throws_ok('select 1 from public.profiles', '42501', null, 'anon: no access to profiles');
select throws_ok('select 1 from public.role_assignments', '42501', null, 'anon: no access to role assignments');
select throws_ok('select 1 from public.declared_links', '42501', null, 'anon: no access to declared links');
select throws_ok($$select authz.has_role('reviewer')$$, '42501', null, 'anon: cannot call has_role');
reset role;

-- A revoked role stops working immediately (same transaction, no cache).
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select ok(authz.has_role('reviewer'), 'revocation: tunde is a reviewer before the revoke');
reset role;
update public.role_assignments set revoked_at = now()
  where member_id = 'b1000000-0000-4000-8000-000000000002' and role = 'reviewer';
set local role authenticated;
select ok(not authz.has_role('reviewer'), 'revocation: tunde is not a reviewer on the very next check');
reset role;

-- Several roles at once, and re-granting after a revoke.
select is((select count(*)::int from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000006' and revoked_at is null), 2,
  'several roles: one member holds two active roles');
select throws_ok($$insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000006', 'reviewer')$$,
  '23505', null, 'one active grant per role: a duplicate active grant is refused');
select lives_ok($$insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000002', 'reviewer')$$,
  'a role can be granted again after it was revoked (a new row)');
select ok(not authz.has_role('not_a_role'), 'has_role: an unknown role is false');
select throws_ok($$insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000001', 'founder')$$,
  '23514', null, 'Founder is not a role (R-05): the check constraint refuses it');

-- Append-only and end-only rules hold even for the owner.
select throws_ok($$update public.role_assignments set revoked_at = now() + interval '1 day' where member_id = 'b1000000-0000-4000-8000-000000000007'$$,
  '42501', null, 'append-only: a revoked assignment cannot change');
select throws_ok($$update public.role_assignments set role = 'guild_lead' where member_id = 'b1000000-0000-4000-8000-000000000003'$$,
  '42501', null, 'append-only: the role of an assignment cannot change');
select throws_ok($$delete from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000003'$$,
  '42501', null, 'append-only: an assignment cannot be deleted');
select lives_ok($$update public.declared_links set ended_at = now() where member_id = 'b1000000-0000-4000-8000-000000000001'$$,
  'end-only: a declared link can be ended once');
select throws_ok($$update public.declared_links set ended_at = now() + interval '1 day' where member_id = 'b1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'end-only: an ended link cannot change');
select throws_ok($$delete from public.declared_links where member_id = 'b1000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'end-only: a declared link cannot be deleted');
select throws_ok($$insert into public.declared_links (member_id, other_member_id, kind) values ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'self')$$,
  '23514', null, 'declared links: a member cannot declare a link with themselves');

select * from finish();
rollback;
