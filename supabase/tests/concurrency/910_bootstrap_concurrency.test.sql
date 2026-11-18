-- B3 hardening: two simultaneous bootstrap attempts cannot both succeed (20261120120000).
--
-- A real race needs two database sessions and committed state, so this file opens two extra sessions with
-- dblink to the SAME disposable local database (CI only: `npm run db:test:concurrency`, the last database
-- step of the CI job, on a stack thrown away with the runner). The connection uses the local stack's
-- built-in default credentials; it is never pointed at a hosted project.
--
--   session c1: begin; bootstrap(amara)         -> succeeds, holds the Guild-lead lock, not yet committed
--   session c2: bootstrap(tunde), sent async    -> must WAIT on the lock (still busy after 1 s)
--   session c1: commit
--   session c2: completes                       -> must be REFUSED ("a Guild lead already exists")
--   then: exactly one active Guild lead (amara) and one bootstrap audit event.
--
-- What it leaves behind (committed, by design): two test MFA factors, one Guild lead and its audit event, in
-- the disposable stack only. Nothing here runs against a real database.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(10);

select extensions.dblink_connect('c0', 'host=127.0.0.1 port=5432 dbname=postgres user=postgres password=postgres');
select extensions.dblink_connect('c1', 'host=127.0.0.1 port=5432 dbname=postgres user=postgres password=postgres');
select extensions.dblink_connect('c2', 'host=127.0.0.1 port=5432 dbname=postgres user=postgres password=postgres');

-- Committed setup: no Guild lead yet; both candidates have a verified MFA factor.
select is((select count(*)::int from public.role_assignments where role = 'guild_lead' and revoked_at is null), 0,
  'race: no Guild lead exists before the test');
select extensions.dblink_exec('c0', $$insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), 'b1000000-0000-4000-8000-000000000001', 'race test a', 'totp', 'verified', now(), now()),
         (gen_random_uuid(), 'b1000000-0000-4000-8000-000000000002', 'race test b', 'totp', 'verified', now(), now())$$);

-- Session 1 bootstraps amara inside an open transaction and keeps the lock.
select extensions.dblink_exec('c1', 'begin');
select is(
  (select count(*)::int from extensions.dblink('c1',
     $$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000001', 'concurrency test: first attempt')::text$$) as t(id text)),
  1, 'race: the first attempt succeeds and holds the lock (uncommitted)');

-- Session 2 tries at the same time, asynchronously.
select is(extensions.dblink_send_query('c2',
  $$select private.bootstrap_guild_lead('b1000000-0000-4000-8000-000000000002', 'concurrency test: second attempt')::text$$),
  1, 'race: the second attempt is sent while the first is open');
select pg_sleep(1);
select is(extensions.dblink_is_busy('c2'), 1, 'race: the second attempt waits on the lock instead of passing the check');

-- Session 1 commits; session 2 then completes.
select is(extensions.dblink_exec('c1', 'commit'), 'COMMIT', 'race: the first attempt commits');
select is((select count(*)::int from extensions.dblink_get_result('c2', false) as t(id text)), 0,
  'race: the second attempt returns no Guild lead');
select ok(extensions.dblink_error_message('c2') like '%a Guild lead already exists%',
  'race: the second attempt is refused because a Guild lead now exists');
select count(*) from extensions.dblink_get_result('c2', false) as t(id text);  -- drain the connection

-- Outcome, seen from this session (read committed: each statement sees committed work).
select is((select count(*)::int from public.role_assignments where role = 'guild_lead' and revoked_at is null), 1,
  'race: exactly one active Guild lead');
select is((select member_id::text from public.role_assignments where role = 'guild_lead' and revoked_at is null),
  'b1000000-0000-4000-8000-000000000001', 'race: the Guild lead is the first attempt''s member');
select is((select count(*)::int from audit.events where action = 'role.bootstrapped'), 1,
  'race: exactly one bootstrap audit event');

select extensions.dblink_disconnect('c0');
select extensions.dblink_disconnect('c1');
select extensions.dblink_disconnect('c2');
select * from finish();
rollback;
