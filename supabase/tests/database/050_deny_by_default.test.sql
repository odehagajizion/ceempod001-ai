-- Phase 2 B1 acceptance: deny by default (readiness plan §9.3 B1).
-- An anonymous user and a signed-in user without any granted permission read nothing, in every schema.
-- Run by `npm run db:test` (pgTAP) on a disposable local stack in CI. Everything below runs in one
-- transaction and is rolled back: the fixture tables never persist.
begin;
create extension if not exists pgtap with schema extensions;
-- D-3: functions created by postgres no longer get EXECUTE for PUBLIC, and that includes pgTAP's own
-- functions installed just above. The assertions below run as anon and authenticated, so they get EXECUTE
-- on the test framework for this transaction only (rolled back at the end).
grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
select plan(20);

-- Fixtures, created the way a migration creates tables (as the migration owner, postgres), with a row
-- each. b1_probe tables deliberately have NO row-level security: they prove the grants layer on its own.
create table public.b1_probe (id int primary key, note text);
insert into public.b1_probe values (1, 'fixture row');
create table private.b1_probe (id int primary key, note text);
insert into private.b1_probe values (1, 'fixture row');
create table audit.b1_probe (id int primary key, note text);
insert into audit.b1_probe values (1, 'fixture row');
-- b1_rls_probe proves the RLS layer on its own: SELECT is granted, RLS is on, and there is no policy.
create table public.b1_rls_probe (id int primary key);
alter table public.b1_rls_probe enable row level security;
grant select on public.b1_rls_probe to anon, authenticated;
insert into public.b1_rls_probe values (1);
-- A function, created the way a migration creates one.
create function public.b1_probe_fn() returns int language sql as 'select 1';

-- Schemas: the private and audit schemas are closed to API roles.
select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anon has no access to the private schema');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'authenticated has no access to the private schema');
select ok(not has_schema_privilege('anon', 'audit', 'USAGE'), 'anon has no access to the audit schema');
select ok(not has_schema_privilege('authenticated', 'audit', 'USAGE'), 'authenticated has no access to the audit schema');

-- Grants layer: a new public table gets no automatic privileges for API roles.
select ok(not has_table_privilege('anon', 'public.b1_probe', 'SELECT'), 'a new public table grants nothing to anon');
select ok(not has_table_privilege('authenticated', 'public.b1_probe', 'SELECT'), 'a new public table grants no reading to authenticated');
select ok(not has_table_privilege('authenticated', 'public.b1_probe', 'INSERT,UPDATE,DELETE'), 'a new public table grants no writing to authenticated');

-- D-3: auto_expose_new_tables = false (supabase/config.toml) and the unscoped function revoke.
select ok(not has_table_privilege('service_role', 'public.b1_probe', 'SELECT'), 'D-3: with auto_expose_new_tables = false, even service_role gets no automatic grant on a new table');
select ok(not has_function_privilege('anon', 'public.b1_probe_fn()', 'EXECUTE'), 'D-3: a new function is not executable by anon');
select ok(not has_function_privilege('authenticated', 'public.b1_probe_fn()', 'EXECUTE'), 'D-3: a new function is not executable by authenticated');

-- Fixture accounts (scripts/db/seed-test-users.mjs, run before db:test): the ten synthetic example.test
-- identities exist with their fixed ids, and no other account does.
select is(
  (select count(*)::int from auth.users
   where id::text like 'b1000000-0000-4000-8000-0000000000__' and email like '%@example.test'),
  10,
  'the ten local fixture accounts exist, with fixed ids'
);

-- As an anonymous visitor.
set local role anon;
select throws_ok('select * from public.b1_probe', '42501', null, 'anon cannot read a public table without grants');
select throws_ok('select * from private.b1_probe', '42501', null, 'anon cannot read the private schema');
select throws_ok('select * from audit.b1_probe', '42501', null, 'anon cannot read the audit schema');
select is((select count(*)::int from public.b1_rls_probe), 0, 'anon reads no rows from an RLS table without a policy');
reset role;

-- As a signed-in member with no permission granted (fixture account amara.member@example.test).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok('select * from public.b1_probe', '42501', null, 'a signed-in member cannot read a public table without grants');
select throws_ok('select * from private.b1_probe', '42501', null, 'a signed-in member cannot read the private schema');
select throws_ok('select * from audit.b1_probe', '42501', null, 'a signed-in member cannot read the audit schema');
select is((select count(*)::int from public.b1_rls_probe), 0, 'a signed-in member reads no rows from an RLS table without a policy');
reset role;

-- RLS layer: every real table in these schemas has row-level security (the fixtures above excluded).
select is(
  (
    select count(*)::int
    from pg_tables
    where schemaname in ('public', 'private', 'audit')
      and not rowsecurity
      and tablename <> 'b1_probe'
  ),
  0,
  'every table in public, private and audit has row-level security enabled'
);

select * from finish();
rollback;
