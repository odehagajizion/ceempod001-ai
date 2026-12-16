-- R1: two simultaneous registrations by one person (a reloaded callback, two tabs) make one registration
-- (20261216120000). Same method as 910: two extra sessions to the SAME disposable local database, CI only, on a
-- stack thrown away with the runner. Never pointed at a hosted project.
--
--   session r1: begin; complete_registration('organisation')  -> succeeds, holds the member row, not yet committed
--   session r2: complete_registration('individual'), async    -> must WAIT (still busy after 1 s)
--   session r1: commit
--   session r2: completes                                     -> returns 'organisation': the first one stands
--
-- What it leaves behind (committed, by design): three TEST policy versions, and one test member with one pending
-- registration, in the disposable stack.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(8);
create function pg_temp.open(name text) returns text language plpgsql as $f$
declare host text;
begin
  foreach host in array array[host(inet_server_addr()), '127.0.0.1', 'localhost'] loop
    continue when host is null;
    begin
      perform extensions.dblink_connect(name, format('host=%s port=5432 dbname=postgres user=postgres password=postgres', host));
      return 'ok';
    exception when others then null;
    end;
  end loop;
  return 'failed';
end $f$;
create function pg_temp.register(category text, organisation text) returns text language sql immutable as $f$
  select format($q$select public.complete_registration(%L, 'Race Example', true, true, true, '0.1', '0.1', '0.1', %s)$q$,
                category, organisation)
$f$;
select is((select count(*)::int from unnest(array['r0', 'r1', 'r2']) n where pg_temp.open(n) = 'ok'), 3,
  'race: three database sessions are open');

-- Committed setup: three TEST policy versions (not Ceempod policies), and one confirmed person who has not registered.
select extensions.dblink_exec('r0', $$insert into private.policy_publications
    (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
  select p, '0.1', date '2026-01-01', date '2026-01-01', encode(extensions.digest(p, 'sha256'), 'hex'), false
  from unnest(array['terms', 'privacy', 'age_eligibility']) p on conflict (policy_id, version) do nothing$$);
select extensions.dblink_exec('r0', $$insert into auth.users (id, email, aud, role, email_confirmed_at)
  values ('d2000000-0000-4000-8000-000000000001', 'race.registration@review.test', 'authenticated', 'authenticated', now())$$);
select extensions.dblink_exec(n, $$set request.jwt.claims =
  '{"sub": "d2000000-0000-4000-8000-000000000001", "role": "authenticated", "aal": "aal1"}'$$) from unnest(array['r1', 'r2']) n;
select extensions.dblink_exec(n, 'set role authenticated') from unnest(array['r1', 'r2']) n;

select extensions.dblink_exec('r1', 'begin');
select is((select r from extensions.dblink('r1', pg_temp.register('organisation',
  $$'{"name": "Race Works", "category": "startup", "official_email": "race@example.org", "contact_position": "Lead", "description": "A test."}'::jsonb$$)) as t(r text)),
  'organisation', 'race: the first registration succeeds and holds the row (uncommitted)');
select is(extensions.dblink_send_query('r2', pg_temp.register('individual', 'null')), 1, 'race: the second is sent while the first is open');
select pg_sleep(1);
select is(extensions.dblink_is_busy('r2'), 1, 'race: the second waits');
select extensions.dblink_exec('r1', 'commit');
select is((select r from extensions.dblink_get_result('r2') as t(r text)), 'organisation', 'race: the second gets the first one''s category');
select count(*) from extensions.dblink_get_result('r2') as t(r text);  -- drain the connection

select is((select account_category from public.members where id = 'd2000000-0000-4000-8000-000000000001'), 'organisation',
  'race: the first category stands');
select is((select count(*)::int from public.organisation_registrations where member_id = 'd2000000-0000-4000-8000-000000000001'), 1,
  'race: one organisation registration');
select is((select count(*)::int from audit.events where action = 'registration.completed'
           and subject_member_id = 'd2000000-0000-4000-8000-000000000001'), 1, 'race: one audit event');

select extensions.dblink_disconnect(n) from unnest(array['r0', 'r1', 'r2']) n;
select * from finish();
rollback;
