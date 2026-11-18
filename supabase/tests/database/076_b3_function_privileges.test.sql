-- B3 hardening (20261120120000): the actual EXECUTE matrix of the four governance functions, service_role
-- restrictions, and the bootstrap serialisation lock. The two-session bootstrap race is proven separately in
-- supabase/tests/concurrency (it needs committed state). One transaction, rolled back.
--
-- Intended matrix (owner postgres keeps EXECUTE):
--   public.grant_role, public.revoke_role         authenticated
--   private.bootstrap_guild_lead, record_event    nobody
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to service_role;
grant execute on all functions in schema extensions to service_role;
select plan(23);

create temp table fn (sig regprocedure primary key, label text not null, expect_exec text not null, expect_definer boolean not null);
insert into fn values
  ('public.grant_role(uuid, text, text)', 'grant_role', 'authenticated', true),
  ('public.revoke_role(uuid, text)', 'revoke_role', 'authenticated', true),
  ('private.bootstrap_guild_lead(uuid, text)', 'bootstrap_guild_lead', '', false),
  ('private.record_event(uuid, text, uuid, text, uuid, text, jsonb, uuid)', 'record_event', '', false);
grant select on fn to service_role;

select diag(format('privileges: %s ACL=%s', f.label, coalesce(array_to_string(p.proacl, ' '), '(default)')))
from fn f join pg_proc p on p.oid = f.sig order by 1;

-- ACL read, per function: who holds EXECUTE besides the owner (PUBLIC shown as PUBLIC).
select is(
  (select coalesce(string_agg(case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, ',' order by 1), '')
   from pg_proc p cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where p.oid = f.sig and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner),
  f.expect_exec, format('ACL: %s is executable by [%s] besides its owner', f.label, f.expect_exec))
from fn f order by f.label;

-- Effective privileges for the three API roles (role membership resolved).
select is(
  (select coalesce(string_agg(r.role, ',' order by r.role), '')
   from (values ('anon'), ('authenticated'), ('service_role')) r(role)
   where has_function_privilege(r.role, f.sig, 'EXECUTE')),
  f.expect_exec, format('effective: %s is executable by [%s] among anon, authenticated, service_role', f.label, f.expect_exec))
from fn f order by f.label;

select is((select count(*)::int from fn f join pg_proc p on p.oid = f.sig
           cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
           where a.grantee = 0 and a.privilege_type = 'EXECUTE'), 0, 'PUBLIC can execute none of the four');
select is((select string_agg(distinct pg_get_userbyid(p.proowner), ',') from fn f join pg_proc p on p.oid = f.sig),
  'postgres', 'all four are owned by postgres (the migration owner)');
select is((select count(*)::int from fn f join pg_proc p on p.oid = f.sig
           where not ('search_path=""' = any (coalesce(p.proconfig, '{}')))), 0, 'all four have a fixed, empty search_path');
select is((select count(*)::int from fn f join pg_proc p on p.oid = f.sig where p.prosecdef <> f.expect_definer), 0,
  'SECURITY DEFINER only where intended (grant_role, revoke_role); bootstrap and record_event run as their caller');

-- service_role cannot call any of them.
set local role service_role;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', 'service role attempting a grant')$$,
  '42501', null, 'service_role: cannot execute grant_role');
select throws_ok($$select public.revoke_role(gen_random_uuid(), 'service role attempting a revoke')$$,
  '42501', null, 'service_role: cannot execute revoke_role');
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000001', 'service role bootstrap attempt')$$,
  '42501', null, 'service_role: cannot execute bootstrap_guild_lead');
select throws_ok($$select private.record_event(null, 'role.granted', null, null, null, 'forged by service role', '{}')$$,
  '42501', null, 'service_role: cannot execute record_event');
reset role;

-- Bootstrap: validation and audit unchanged; it takes the serialisation lock.
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', null)$$,
  '22023', null, 'bootstrap: a missing reason is still refused');
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', 'first lead without MFA')$$,
  '42501', null, 'bootstrap: a member without verified MFA is still refused');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), 'b1000000-0000-4000-8000-000000000005', 'b3 hardening test', 'totp', 'verified', now(), now());
select lives_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', 'first Guild lead for the test')$$,
  'bootstrap: succeeds for a member with verified MFA');
select ok(exists (
    select 1 from pg_locks l, (select hashtext('ceempod.role_assignments.guild_lead')::bigint as k) h
    where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.objsubid = 1
      and l.classid::text::bigint = ((h.k >> 32) & 4294967295) and l.objid::text::bigint = (h.k & 4294967295)),
  'bootstrap: holds the transaction-scoped Guild-lead lock until commit');
select is((select count(*)::int from public.role_assignments where role = 'guild_lead' and revoked_at is null), 1,
  'bootstrap: exactly one active Guild lead');
select is((select count(*)::int from audit.events where action = 'role.bootstrapped' and actor_id is null), 1,
  'bootstrap: audited once, as a system action');
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000001', 'second bootstrap attempt')$$,
  '42501', null, 'bootstrap: refused once a Guild lead exists');

select * from finish();
rollback;
