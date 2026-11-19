-- B3: audit trail, access log and audited role grants (readiness plan §9.3 B3; R-02, R-04, R-06).
-- Acceptance: UPDATE / DELETE / TRUNCATE fail for anon, authenticated and service_role (and the owner);
-- a correction is a new event referencing the old; a member sees only events about themselves, with Guild
-- actors shown by role; roles change only through grant_role / revoke_role (Guild lead, MFA session, not
-- for themselves, with a reason; Guild roles only for members with verified MFA), each audited.
-- One transaction, rolled back. Personas are the local fixture accounts (scripts/db/seed-test-users.mjs).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(59);

-- Fixture ids.
create temp table p (name text primary key, id uuid not null);
insert into p values
  ('amara', 'b1000000-0000-4000-8000-000000000001'),
  ('tunde', 'b1000000-0000-4000-8000-000000000002'),
  ('ife', 'b1000000-0000-4000-8000-000000000003'),
  ('halima', 'b1000000-0000-4000-8000-000000000005');
grant select on p to anon, authenticated, service_role;

-- Acting as a persona: token claims for this transaction, then the authenticated role.
create function pg_temp.claims(who text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', (select id from p where name = who), 'role', 'authenticated', 'aal', aal)::text, true);
$$;
create function pg_temp.verified_factor(who text) returns void language sql as $$
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), (select id from p where name = who), 'b3 test ' || who, 'totp', 'verified', now(), now());
$$;

-- ------------------------------------------------------------------------------------------ bootstrap
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', 'first Guild lead for the pilot')$$,
  '42501', null, 'bootstrap: refused for a member without verified MFA');
select lives_ok($$select pg_temp.verified_factor('halima')$$, 'setup: halima has a verified MFA factor');
select lives_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000005', 'first Guild lead for the pilot')$$,
  'bootstrap: the owner makes the first Guild lead');
select is((select count(*)::int from public.role_assignments where role = 'guild_lead' and revoked_at is null), 1,
  'bootstrap: exactly one active Guild lead');
select is((select count(*)::int from audit.events where action = 'role.bootstrapped' and actor_id is null
           and subject_member_id = 'b1000000-0000-4000-8000-000000000005'), 1,
  'bootstrap: audited as a system action about halima');
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000001', 'second bootstrap attempt')$$,
  '42501', null, 'bootstrap: refused once a Guild lead exists');
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok($$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000001', 'via the API somehow')$$,
  '42501', null, 'bootstrap: not callable by any signed-in user (private schema)');
reset role;

-- ---------------------------------------------------------------------------------------- grant_role
select pg_temp.claims('halima', 'aal1');
set local role authenticated;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000002', 'reviewer', 'reviews for the pilot cohort')$$,
  '42501', null, 'grant: a Guild lead without an MFA session is refused');
reset role;

select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000005', 'reviewer', 'granting myself a role')$$,
  '42501', null, 'grant: no self-service, even for a Guild lead');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000002', 'reviewer', 'short')$$,
  '22023', null, 'grant: a reason of at least 10 characters is required');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000002', 'founder', 'founders are a Pod relationship')$$,
  '22023', null, 'grant: only the four assignable roles (Founder is not a role, R-05)');
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000002', 'reviewer', 'reviews for the pilot cohort')$$,
  'grant: a Guild lead with MFA grants reviewer to tunde');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000003', 'guild_reviewer', 'joins the Guild review team')$$,
  '42501', null, 'grant: a Guild role is refused for a member without verified MFA');
reset role;
select pg_temp.verified_factor('ife');
set local role authenticated;
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000003', 'guild_reviewer', 'joins the Guild review team')$$,
  'grant: a Guild role is granted once the member has verified MFA');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000002', 'reviewer', 'reviews for the pilot cohort')$$,
  '23505', null, 'grant: a duplicate active grant is refused');
reset role;

select pg_temp.claims('tunde', 'aal1');
set local role authenticated;
select ok(authz.has_role('reviewer'), 'grant: the new role works immediately');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', 'a reviewer granting roles')$$,
  '42501', null, 'grant: a reviewer cannot grant roles');
reset role;

select pg_temp.claims('amara', 'aal2');
set local role authenticated;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'guild_lead', 'promote myself to lead')$$,
  '42501', null, 'grant: a member with no role cannot grant (even with MFA)');
select throws_ok($$select public.revoke_role((select id from public.role_assignments limit 1), 'remove a role I do not like')$$,
  '42501', null, 'revoke: a member with no role cannot revoke');
reset role;

set local role anon;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', 'anonymous attempt here')$$,
  '42501', null, 'grant: anonymous visitors cannot call grant_role');
reset role;

select is((select count(*)::int from audit.events where action = 'role.granted'
           and actor_id = 'b1000000-0000-4000-8000-000000000005' and 'guild_lead' = any (actor_roles)), 2,
  'grant: each successful grant wrote one event, with the actor''s roles snapshotted');

-- ---------------------------------------------------------------------------------------- revoke_role
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok($$select public.revoke_role((select id from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000005' and revoked_at is null), 'stepping down from the Guild')$$,
  '42501', null, 'revoke: a Guild lead cannot revoke their own role');
select lives_ok($$select public.revoke_role((select id from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000002' and role = 'reviewer'), 'no longer reviewing this cohort')$$,
  'revoke: a Guild lead with MFA revokes tunde''s reviewer role');
reset role;
select pg_temp.claims('tunde', 'aal1');
set local role authenticated;
select ok(not authz.has_role('reviewer'), 'revoke: the revoked role stops working immediately');
reset role;
select is((select count(*)::int from audit.events where action = 'role.revoked'
           and subject_member_id = 'b1000000-0000-4000-8000-000000000002'), 1, 'revoke: audited once');
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok($$select public.revoke_role((select id from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000002' and role = 'reviewer'), 'revoking it a second time')$$,
  '22023', null, 'revoke: an already revoked assignment cannot be revoked again');
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000003', 'guild_lead', 'second Guild lead for cover')$$,
  'grant: a second Guild lead can be granted (MFA verified)');
reset role;

-- ------------------------------------------------------------------------------------------ access log
select pg_temp.claims('tunde', 'aal1');
set local role authenticated;
select is((select count(*)::int from public.access_log_entries), 2, 'access log: tunde sees the two events about him');
select is((select string_agg(distinct actor, ',') from public.access_log_entries), 'guild_lead',
  'access log: the Guild actor is shown by role');
select is((select count(*)::int from public.access_log_entries where reason is null), 0,
  'access log: each entry says why');
select is((select count(*)::int from public.access_log_entries where action in ('role.granted', 'role.revoked')), 2,
  'access log: what happened is shown');
reset role;
select is((select string_agg(column_name::text, ',' order by ordinal_position) from information_schema.columns
           where table_schema = 'public' and table_name = 'access_log_entries'),
  'id,occurred_at,action,actor,reason,target_type,corrects_event_id,details',
  -- C4 adds details: only allowlisted facts per action, never raw metadata (proven in 097_access_log).
  'access log: no actor id, actor roles or raw metadata are exposed (details are allowlisted, C4)');
select pg_temp.claims('amara', 'aal1');
set local role authenticated;
select is((select count(*)::int from public.access_log_entries), 0, 'access log: amara sees nothing about others');
reset role;
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select is((select actor from public.access_log_entries where action = 'role.bootstrapped'), 'system',
  'access log: the bootstrap is shown as a system action');
select is((select count(*)::int from public.access_log_entries where action = 'role.granted'), 0,
  'access log: grants halima made about others are not in her log');
reset role;
set local role anon;
select throws_ok('select * from public.access_log_entries', '42501', null, 'access log: anonymous visitors cannot read it');
reset role;

-- ------------------------------------------------------------------------------------------ immutability
select throws_ok('update audit.events set reason = ''changed''', '42501', null, 'immutable: the owner cannot update events');
select throws_ok('delete from audit.events', '42501', null, 'immutable: the owner cannot delete events');
select throws_ok('truncate audit.events', '42501', null, 'immutable: the owner cannot truncate events');
set local role service_role;
select throws_ok('select 1 from audit.events', '42501', null, 'service_role: cannot read audit events');
select throws_ok('update audit.events set reason = ''changed''', '42501', null, 'service_role: cannot update audit events');
select throws_ok('delete from audit.events', '42501', null, 'service_role: cannot delete audit events');
select throws_ok('truncate audit.events', '42501', null, 'service_role: cannot truncate audit events');
reset role;
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok('select 1 from audit.events', '42501', null, 'authenticated: no direct access to audit events, even a Guild lead');
select throws_ok($$insert into audit.events (action) values ('role.granted')$$, '42501', null, 'authenticated: cannot insert events directly');
reset role;

-- ------------------------------------------------------------------------------ input validation, forgery
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok($$select public.grant_role(gen_random_uuid(), 'reviewer', 'a member who does not exist')$$,
  '22023', null, 'grant: an invalid target (no such member) is refused');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', null)$$,
  '22023', null, 'grant: a missing reason is refused');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', repeat('x', 501))$$,
  '22023', null, 'grant: a reason over 500 characters is refused');
select throws_ok($$select private.record_event('b1000000-0000-4000-8000-000000000001', 'role.granted', null, null, null, 'forged', '{}')$$,
  '42501', null, 'forgery: a signed-in user cannot write audit events (or name another actor)');
reset role;

-- ------------------------------------------------------------------------------------ history intact
select is((select count(*)::int from public.role_assignments
           where member_id = 'b1000000-0000-4000-8000-000000000002' and role = 'reviewer'
             and granted_by = 'b1000000-0000-4000-8000-000000000005'
             and revoked_by = 'b1000000-0000-4000-8000-000000000005' and revoked_at is not null), 1,
  'history: the revoked assignment is kept, with who granted it, who revoked it and when');

-- ------------------------------------------------------------------------------------------ atomicity
-- Make the audit write fail (test-only constraint, rolled back with the file): the grant must leave nothing.
alter table audit.events add constraint b3_test_block_grants check (action <> 'role.granted') not valid;
select pg_temp.claims('halima', 'aal2');
set local role authenticated;
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', 'grant whose audit write fails')$$,
  '23514', null, 'atomicity: when the audit event cannot be written, the grant fails');
reset role;
select is((select count(*)::int from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000001'), 0,
  'atomicity: no role assignment is left behind without its audit event');
alter table audit.events drop constraint b3_test_block_grants;

-- ------------------------------------------------------------------------------------ last Guild lead
-- Two active leads (halima, ife). Revoking one is allowed; the last one cannot be revoked by any writer.
select lives_ok($$update public.role_assignments set revoked_at = now()
                  where member_id = 'b1000000-0000-4000-8000-000000000003' and role = 'guild_lead' and revoked_at is null$$,
  'last lead: with two leads, one can be revoked');
select throws_ok($$update public.role_assignments set revoked_at = now()
                   where member_id = 'b1000000-0000-4000-8000-000000000005' and role = 'guild_lead' and revoked_at is null$$,
  '42501', null, 'last lead: the last active Guild lead cannot be revoked, even by the database owner');

-- ------------------------------------------------------------------------------------------ corrections
create temp table orig as select id, reason from audit.events where action = 'role.revoked' limit 1;
select lives_ok($$select private.record_event(null, 'role.corrected', 'b1000000-0000-4000-8000-000000000002', 'role_assignment', null,
  'the earlier revocation reason was incomplete', '{}', (select id from orig))$$,
  'correction: recorded as a new event');
select is((select count(*)::int from audit.events where corrects_event_id = (select id from orig)), 1,
  'correction: it references the original event');
select is((select e.reason from audit.events e join orig o on o.id = e.id), (select reason from orig),
  'correction: the original event is unchanged');
select throws_ok($$select private.record_event(null, 'role.corrected', null, null, null, 'points nowhere', '{}', gen_random_uuid())$$,
  '23503', null, 'correction: must reference an existing event');
select throws_ok($$select private.record_event(null, 'note.added', null, null, null, null, jsonb_build_object('body', repeat('x', 3000)))$$,
  '23514', null, 'metadata: large free text is refused (no bodies in the trail)');

select * from finish();
rollback;
