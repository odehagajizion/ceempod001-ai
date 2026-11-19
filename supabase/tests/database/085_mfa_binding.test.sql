-- MFA batch (spec v3 §8.1; migration 20261121120000): TOTP-only, grant-time factor binding, and the
-- multiple-factor cases. One transaction, rolled back. Factors are inserted and deleted as the owner, the way
-- the Auth service writes auth.mfa_factors (enrol, verify, unenrol); claims are set per persona.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(44);

create temp table p (name text primary key, id uuid not null);
insert into p values
  ('amara', 'b1000000-0000-4000-8000-000000000001'), ('tunde', 'b1000000-0000-4000-8000-000000000002'),
  ('ife', 'b1000000-0000-4000-8000-000000000003'), ('kojo', 'b1000000-0000-4000-8000-000000000004'),
  ('halima', 'b1000000-0000-4000-8000-000000000005'), ('nwosu', 'b1000000-0000-4000-8000-000000000006');
create temp table fx (label text primary key, id uuid not null);
grant select on p, fx to anon, authenticated, service_role;

create function pg_temp.claims(who text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', (select id from p where name = who), 'role', 'authenticated', 'aal', aal)::text, true);
$$;
-- A factor as the Auth service stores it; the label names it in this test.
create function pg_temp.factor(label text, who text, ftype text, fstatus text) returns uuid language plpgsql as $$
declare fid uuid := gen_random_uuid();
begin
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, phone)
  values (fid, (select id from p where name = who), 'mfa test ' || label, ftype::auth.factor_type,
          fstatus::auth.factor_status, now(), now(), case when ftype = 'phone' then '+15555550100' end);
  insert into fx values (label, fid);
  return fid;
end $$;
create function pg_temp.lead_of(who text) returns uuid language sql as $$
  select id from public.role_assignments
  where member_id = (select id from p where name = who) and role = 'guild_lead' and revoked_at is null;
$$;
-- has_role as that persona at that assurance level (returns to the owner role afterwards).
create function pg_temp.has_as(who text, aal text, wanted text) returns boolean language plpgsql as $$
declare r boolean;
begin
  perform pg_temp.claims(who, aal);
  set local role authenticated;
  r := authz.has_role(wanted);
  reset role;
  return r;
end $$;

-- T-M1: other factor types never qualify (bootstrap).
select pg_temp.factor('W-amara', 'amara', 'webauthn', 'verified');
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000001', 'first lead with only webauthn')$$,
  '42501', null, 'T-M1: bootstrap refuses a member whose only verified factor is WebAuthn');
select is((select count(*)::int from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000001'), 0,
  'T-M1: no assignment was created');

-- T-M2: two TOTP factors before the grant.
select pg_temp.factor('F1', 'halima', 'totp', 'verified');
select pg_temp.factor('F2', 'halima', 'totp', 'verified');
select lives_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', 'first Guild lead for this test')$$,
  'T-M2: bootstrap succeeds for a member with verified TOTP factors');
select is((select string_agg(fx.label, ',' order by fx.label) from private.role_assignment_factors b join fx on fx.id = b.factor_id
           where b.assignment_id = pg_temp.lead_of('halima')), 'F1,F2', 'T-M2: the binding holds exactly F1 and F2');
select ok(pg_temp.has_as('halima', 'aal2', 'guild_lead'), 'T-M2: Guild lead at aal2 with bound factors is authorized');

-- T-M3: aal1.
select ok(not pg_temp.has_as('halima', 'aal1', 'guild_lead'), 'T-M3: the same lead at aal1 is not authorized');

-- Setup for T-M7: a second lead (ife, TOTP F4), granted while halima is still authorized.
select pg_temp.factor('F4', 'ife', 'totp', 'verified');
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000003', 'guild_lead', 'second lead for continuity')$$,
  'setup: halima grants ife the Guild lead role');
reset role;
select is((select string_agg(fx.label, ',') from private.role_assignment_factors b join fx on fx.id = b.factor_id
           where b.assignment_id = pg_temp.lead_of('ife')), 'F4', 'setup: grant_role bound ife''s verified TOTP factor F4');

-- T-M4 and T-M5: remove one, then the last (stale aal2 claims throughout).
delete from auth.mfa_factors where id = (select id from fx where label = 'F1');
select ok(pg_temp.has_as('halima', 'aal2', 'guild_lead'), 'T-M4: with F1 removed, F2 still authorizes');
delete from auth.mfa_factors where id = (select id from fx where label = 'F2');
select ok(not pg_temp.has_as('halima', 'aal2', 'guild_lead'),
  'T-M5: with the last bound factor removed, a still-aal2 token is denied immediately');

-- T-M13: the RLS policy follows has_role.
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select is((select count(*)::int from public.role_assignments where member_id <> 'b1000000-0000-4000-8000-000000000005'), 0,
  'T-M13: without a bound factor, halima reads no one else''s role assignments');
reset role;

-- T-M6: a replacement enrolled after the grant does not restore the existing assignment.
select pg_temp.factor('F3', 'halima', 'totp', 'verified');
select ok(not pg_temp.has_as('halima', 'aal2', 'guild_lead'), 'T-M6: replacement factor F3 (not bound) does not restore Guild access');

-- T-M7: audited revoke and re-grant by another lead; the new assignment binds F3.
create temp table old_lead as select pg_temp.lead_of('halima') as id;
grant select on old_lead to authenticated;  -- read by ife's revoke_role call below
select pg_temp.claims('ife', 'aal2');
set local role authenticated;
select lives_ok($$select public.revoke_role((select id from old_lead), 'device lost; role to be granted again')$$,
  'T-M7: another Guild lead revokes the old assignment');
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000005', 'guild_lead', 'granted again after re-enrolment')$$,
  'T-M7: and grants the role again');
reset role;
select ok(pg_temp.lead_of('halima') is not null and pg_temp.lead_of('halima') <> (select id from old_lead),
  'T-M7: the re-grant is a new assignment (the old one stays, revoked)');
select is((select string_agg(fx.label, ',') from private.role_assignment_factors b join fx on fx.id = b.factor_id
           where b.assignment_id = pg_temp.lead_of('halima')), 'F3', 'T-M7: the new assignment is bound to F3');
select ok(pg_temp.has_as('halima', 'aal2', 'guild_lead'), 'T-M7: after the audited re-grant, halima is authorized again');
select is((select count(*)::int from audit.events where subject_member_id = 'b1000000-0000-4000-8000-000000000005'
           and action in ('role.revoked', 'role.granted')), 2, 'T-M7: the revoke and the re-grant are both audited');

-- T-M8: a factor enrolled unverified before the grant and verified after it never counts.
select pg_temp.factor('U', 'tunde', 'totp', 'unverified');
select pg_temp.factor('V', 'tunde', 'totp', 'verified');
select pg_temp.claims('ife', 'aal2');
set local role authenticated;
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000002', 'guild_reviewer', 'joins the Guild review team')$$,
  'T-M8: ife grants tunde guild_reviewer');
reset role;
select is((select string_agg(fx.label, ',') from private.role_assignment_factors b join fx on fx.id = b.factor_id
           join public.role_assignments ra on ra.id = b.assignment_id
           where ra.member_id = 'b1000000-0000-4000-8000-000000000002'), 'V', 'T-M8: only the verified factor V is bound, not U');
update auth.mfa_factors set status = 'verified' where id = (select id from fx where label = 'U');
delete from auth.mfa_factors where id = (select id from fx where label = 'V');
select ok(not pg_temp.has_as('tunde', 'aal2', 'guild_reviewer'),
  'T-M8: U, verified after the grant, does not authorize once V is gone');

-- T-M9: phone and WebAuthn factors never qualify (grant).
select pg_temp.factor('P-kojo', 'kojo', 'phone', 'verified');
select pg_temp.factor('W-kojo', 'kojo', 'webauthn', 'verified');
select pg_temp.claims('ife', 'aal2');
set local role authenticated;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000004', 'guild_reviewer', 'only phone and webauthn factors')$$,
  '42501', null, 'T-M9: a member with only phone and WebAuthn factors cannot be granted a Guild role');
reset role;

-- T-M10: an assignment created outside grant_role and bootstrap never authorizes.
select pg_temp.factor('T-amara', 'amara', 'totp', 'verified');
insert into public.role_assignments (member_id, role, granted_at)
  values ('b1000000-0000-4000-8000-000000000001', 'guild_lead', '2100-01-01T00:00:00Z');
select ok(not pg_temp.has_as('amara', 'aal2', 'guild_lead'),
  'T-M10: a directly inserted assignment (even future-dated, with a verified TOTP factor) has no binding and no authority');

-- T-M11: the binding table is closed and immutable.
select pg_temp.claims('amara', 'aal2');
set local role authenticated;
select throws_ok('select 1 from private.role_assignment_factors', '42501', null, 'T-M11: authenticated cannot read bindings');
select throws_ok($$insert into private.role_assignment_factors (assignment_id, factor_id)
                   select id, (select id from fx where label = 'T-amara') from public.role_assignments limit 1$$,
  '42501', null, 'T-M11: authenticated cannot write bindings');
reset role;
set local role anon;
select throws_ok('select 1 from private.role_assignment_factors', '42501', null, 'T-M11: anon cannot read bindings');
reset role;
set local role service_role;
select throws_ok('select 1 from private.role_assignment_factors', '42501', null, 'T-M11: service_role cannot read bindings');
select throws_ok($$insert into private.role_assignment_factors (assignment_id, factor_id) values (gen_random_uuid(), gen_random_uuid())$$,
  '42501', null, 'T-M11: service_role cannot forge a binding');
reset role;
select throws_ok('update private.role_assignment_factors set bound_at = now()', '42501', null, 'T-M11: bindings cannot be changed, even by the owner');
select throws_ok('delete from private.role_assignment_factors', '42501', null, 'T-M11: bindings cannot be deleted, even by the owner');

-- T-M12: ordinary access unchanged.
insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000006', 'reviewer');
select ok(pg_temp.has_as('nwosu', 'aal1', 'reviewer'), 'T-M12: reviewer still counts at aal1 with no factor');
select pg_temp.claims('nwosu', 'aal1');
set local role authenticated;
select is((select count(*)::int from public.members), 1, 'T-M12: a member still reads exactly their own member row');
reset role;

-- T-M14: atomicity (a failing audit write leaves no assignment and no binding).
select pg_temp.factor('N', 'nwosu', 'totp', 'verified');
alter table audit.events add constraint mfa_test_block_grants check (action <> 'role.granted') not valid;
select pg_temp.claims('ife', 'aal2');
set local role authenticated;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000006', 'guild_reviewer', 'grant whose audit fails')$$,
  '23514', null, 'T-M14: the grant fails when its audit event cannot be written');
reset role;
alter table audit.events drop constraint mfa_test_block_grants;
select is((select count(*)::int from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000006' and role = 'guild_reviewer'), 0,
  'T-M14: no assignment is left');
select is((select count(*)::int from private.role_assignment_factors where factor_id = (select id from fx where label = 'N')), 0,
  'T-M14: no binding is left');

-- T-M16: binding needs at least one verified TOTP factor.
select throws_ok($$select private.bind_grant_factors((select id from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000006' limit 1),
                                                    'b1000000-0000-4000-8000-000000000004')$$,
  '42501', null, 'T-M16: binding refuses a member with no verified TOTP factor');

-- T-M15: privilege matrix.
create temp table fn (sig regprocedure primary key, label text, expect_exec text);
insert into fn values
  ('authz.has_role(text)', 'has_role', 'authenticated'),
  ('public.grant_role(uuid, text, text)', 'grant_role', 'authenticated'),
  ('public.revoke_role(uuid, text)', 'revoke_role', 'authenticated'),
  ('private.bind_grant_factors(uuid, uuid)', 'bind_grant_factors', ''),
  ('private.has_verified_mfa(uuid)', 'has_verified_mfa', ''),
  ('private.bootstrap_guild_lead(uuid, text)', 'bootstrap_guild_lead', ''),
  ('private.role_assignment_factors_immutable()', 'role_assignment_factors_immutable', '');
select is(
  (select coalesce(string_agg(r.role, ',' order by r.role), '') from (values ('anon'), ('authenticated'), ('service_role')) r(role)
   where has_function_privilege(r.role, f.sig, 'EXECUTE')),
  f.expect_exec, format('T-M15: %s is executable by [%s]', f.label, f.expect_exec))
from fn f order by f.label;
select is((select count(*)::int from fn f join pg_proc pr on pr.oid = f.sig
           cross join lateral aclexplode(coalesce(pr.proacl, acldefault('f', pr.proowner))) a
           where a.grantee = 0 and a.privilege_type = 'EXECUTE'), 0, 'T-M15: PUBLIC can execute none of them');

select * from finish();
rollback;
