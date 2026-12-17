-- P1: two simultaneous payment starts by one person (a double click, two tabs) make one unfinished payment
-- (20261217120000). Same method as 910 and 920: extra sessions to the SAME disposable local database, CI only, on a
-- stack thrown away with the runner. Never pointed at a hosted project.
--
--   Round 1, nothing unfinished yet. Both requests looked, and both saw no unfinished payment.
--     session p1: begin; start_joining_payment('{}')       -> succeeds, not yet committed
--     session p2: start_joining_payment('{}'), async       -> must WAIT (still busy after 1 s)
--     session p1: commit
--     session p2: completes                                -> must be REFUSED (55006)
--   Round 2, the same race while retrying: both checked the first payment with Paystack and found it unpaid.
--     The first replaces it; the second must be refused, not replace the new one.
--
-- What it leaves behind (committed, by design): one test member with two payment records, in the disposable stack.
-- The fee is switched off again at the end.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;
select plan(13);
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
create function pg_temp.start(checked text[]) returns text language sql immutable as $f$
  select format($q$select public.start_joining_payment(%L::text[]) ->> 'reference'$q$, checked)
$f$;
create function pg_temp.statuses() returns text language sql volatile as $f$
  select string_agg(status, ',' order by started_at) from private.joining_payments
  where member_id = 'd2000000-0000-4000-8000-000000000002'
$f$;
create temp table refs (label text primary key, reference text);
select is((select count(*)::int from unnest(array['p0', 'p1', 'p2']) n where pg_temp.open(n) = 'ok'), 3,
  'race: three database sessions are open');

-- Committed setup: the fee on in test mode with a throwaway key, and one registered individual who has not paid.
select extensions.dblink_exec('p0', $$insert into auth.users (id, email, aud, role, email_confirmed_at)
  values ('d2000000-0000-4000-8000-000000000002', 'race.payment@review.test', 'authenticated', 'authenticated', now())$$);
select extensions.dblink_exec('p0', $$update public.members set account_category = 'individual'
  where id = 'd2000000-0000-4000-8000-000000000002'$$);
select extensions.dblink_exec('p0', $$update private.joining_fee_settings
  set enabled = true, signing_key = 'pgtap-only-signing-key-0123456789abcdef'$$);
select extensions.dblink_exec(n, $$set request.jwt.claims =
  '{"sub": "d2000000-0000-4000-8000-000000000002", "role": "authenticated", "aal": "aal1"}'$$) from unnest(array['p1', 'p2']) n;
select extensions.dblink_exec(n, 'set role authenticated') from unnest(array['p1', 'p2']) n;

-- Round 1.
select extensions.dblink_exec('p1', 'begin');
insert into refs select 'first', r from extensions.dblink('p1', pg_temp.start('{}')) as t(r text);
select matches((select reference from refs where label = 'first'), '^ceempod-[0-9a-f]{32}$', 'race: the first start succeeds (uncommitted)');
select is(extensions.dblink_send_query('p2', pg_temp.start('{}')), 1, 'race: the second is sent while the first is open');
select pg_sleep(1);
select is(extensions.dblink_is_busy('p2'), 1, 'race: the second waits');
select extensions.dblink_exec('p1', 'commit');
select is((select count(*)::int from extensions.dblink_get_result('p2', false) as t(r text)), 0, 'race: the second gets no reference');
select ok(extensions.dblink_error_message('p2') like '%another payment has already been started%', 'race: and is told why');
select count(*) from extensions.dblink_get_result('p2', false) as t(r text);  -- drain the connection
select is(pg_temp.statuses(), 'started', 'race: exactly one payment exists');

-- Round 2.
select extensions.dblink_exec('p1', 'begin');
insert into refs select 'retry', r from extensions.dblink('p1',
  pg_temp.start((select array[reference] from refs where label = 'first'))) as t(r text);
select isnt((select reference from refs where label = 'retry'), (select reference from refs where label = 'first'),
  'retry race: the first retry gets a new reference (uncommitted)');
select is(extensions.dblink_send_query('p2', pg_temp.start((select array[reference] from refs where label = 'first'))), 1,
  'retry race: the second retry is sent, having checked the same payment');
select pg_sleep(1);
select is(extensions.dblink_is_busy('p2'), 1, 'retry race: the second waits');
select extensions.dblink_exec('p1', 'commit');
select is((select count(*)::int from extensions.dblink_get_result('p2', false) as t(r text)), 0, 'retry race: the second gets no reference');
select ok(extensions.dblink_error_message('p2') like '%another payment has already been started%', 'retry race: and is told why');
select count(*) from extensions.dblink_get_result('p2', false) as t(r text);  -- drain the connection
select is(pg_temp.statuses(), 'replaced,started', 'retry race: still exactly one unfinished payment');

select extensions.dblink_exec('p0', 'update private.joining_fee_settings set enabled = false, signing_key = null');
select extensions.dblink_disconnect(n) from unnest(array['p0', 'p1', 'p2']) n;
select * from finish();
rollback;
