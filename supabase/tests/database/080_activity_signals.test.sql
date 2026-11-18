-- B4: sign-in activity signals (20261120130000). Sessions are inserted here the way the Auth service inserts
-- them on a successful sign-in; the trigger records the signal. One transaction, rolled back.
-- The end-to-end check through real sign-ins (Auth service and API) is supabase/tests/post-api/950.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(22);

create function pg_temp.sign_in(member text, at timestamptz) returns void language sql as $$
  insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), member::uuid, at, at);
$$;

-- Shape: minimal by design, no personal data.
select is((select string_agg(column_name::text, ',' order by ordinal_position) from information_schema.columns
           where table_schema = 'private' and table_name = 'activity_signals'),
  'member_id,kind,day,first_at', 'shape: only member, kind, day and first time (no IP, user agent, device, location or session)');
select ok((select relrowsecurity from pg_class where oid = 'private.activity_signals'::regclass), 'shape: RLS is on');
select throws_ok($$insert into private.activity_signals (member_id, kind, day, first_at)
                   values ('b1000000-0000-4000-8000-000000000001', 'page_view', current_date, now())$$,
  '23514', null, 'scope: only sign_in signals exist (GAP-24 undecided)');

-- Recording, association, repeats.
select lives_ok($$select pg_temp.sign_in('b1000000-0000-4000-8000-000000000001', '2026-11-20 08:15:00+00')$$,
  'record: a sign-in (new session) succeeds');
select is((select count(*)::int from private.activity_signals
           where member_id = 'b1000000-0000-4000-8000-000000000001' and kind = 'sign_in' and day = '2026-11-20'
             and first_at = '2026-11-20 08:15:00+00'), 1,
  'record: one signal for that member, kind and UTC day, with the sign-in time');
select lives_ok($$select pg_temp.sign_in('b1000000-0000-4000-8000-000000000001', '2026-11-20 17:40:00+00')$$,
  'repeat: a second sign-in the same day succeeds');
select is((select count(*)::int from private.activity_signals where member_id = 'b1000000-0000-4000-8000-000000000001'), 1,
  'repeat: still one row for that day (no count is kept)');
select is((select first_at from private.activity_signals where member_id = 'b1000000-0000-4000-8000-000000000001'),
  '2026-11-20 08:15:00+00'::timestamptz, 'repeat: the first sign-in time is kept unchanged');
select lives_ok($$select pg_temp.sign_in('b1000000-0000-4000-8000-000000000001', '2026-11-21 00:05:00+00')$$,
  'next day: a sign-in after midnight UTC succeeds');
select is((select count(*)::int from private.activity_signals where member_id = 'b1000000-0000-4000-8000-000000000001'), 2,
  'next day: a new UTC day gets its own row');
select lives_ok($$select pg_temp.sign_in('b1000000-0000-4000-8000-000000000002', '2026-11-20 09:00:00+00')$$,
  'association: another member signs in');
select is((select string_agg(member_id::text || '@' || day::text, ',' order by member_id, day) from private.activity_signals),
  'b1000000-0000-4000-8000-000000000001@2026-11-20,b1000000-0000-4000-8000-000000000001@2026-11-21,b1000000-0000-4000-8000-000000000002@2026-11-20',
  'association: each signal belongs to the member who signed in, and only them');

-- Never blocks a sign-in.
alter table private.activity_signals add constraint b4_test_block check (false) not valid;
select lives_ok($$select pg_temp.sign_in('b1000000-0000-4000-8000-000000000003', '2026-11-20 10:00:00+00')$$,
  'resilience: a sign-in still succeeds when the signal cannot be written');
select is((select count(*)::int from private.activity_signals where member_id = 'b1000000-0000-4000-8000-000000000003'), 0,
  'resilience: and no partial signal is left');
alter table private.activity_signals drop constraint b4_test_block;

-- No client can forge, read or change signals.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select throws_ok('select 1 from private.activity_signals', '42501', null, 'forgery: a member cannot read signals, not even their own');
select throws_ok($$insert into private.activity_signals (member_id, kind, day, first_at)
                   values ('b1000000-0000-4000-8000-000000000001', 'sign_in', '2026-11-22', '2026-11-22 08:00:00+00')$$,
  '42501', null, 'forgery: a member cannot write a signal');
select throws_ok($$insert into auth.sessions (id, user_id, created_at, updated_at)
                   values (gen_random_uuid(), 'b1000000-0000-4000-8000-000000000001', now(), now())$$,
  '42501', null, 'forgery: a member cannot fake a sign-in by creating a session');
reset role;
set local role anon;
select throws_ok('select 1 from private.activity_signals', '42501', null, 'anon: no access');
reset role;
set local role service_role;
select throws_ok('select 1 from private.activity_signals', '42501', null, 'service_role: cannot read signals');
reset role;
select is((select coalesce(string_agg(r.role, ','), '') from (values ('anon'), ('authenticated'), ('service_role')) r(role)
           where has_function_privilege(r.role, 'private.record_sign_in_signal()', 'EXECUTE')
              or has_function_privilege(r.role, 'private.activity_signals_immutable()', 'EXECUTE')), '',
  'no API role can execute the signal functions');

-- Rows never change.
select throws_ok($$update private.activity_signals set first_at = first_at - interval '1 hour'$$, '42501', null,
  'immutable: signals cannot be changed, even by the owner');
select throws_ok('delete from private.activity_signals', '42501', null, 'immutable: signals cannot be deleted, even by the owner');

select * from finish();
rollback;
