-- L3a: closing an account (20261213120000; L3-2 to L3-7). One transaction, rolled back: the Auth users deleted here
-- come back. A (…0001) closes their account; B (…0002) is another member; C (…0003) has a verified authenticator
-- factor; L (…0009) is a Guild lead with a verified, bound TOTP factor (aal2).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(32);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now(), closing_at = null
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003');
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada')
on conflict (member_id) do update set display_name = excluded.display_name;
delete from public.profile_visibility where member_id = 'b1000000-0000-4000-8000-000000000001';
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  ('3a000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'l3a lead', 'totp', 'verified', now(), now()),
  ('3a000000-0000-4000-8000-0000000000f3', 'b1000000-0000-4000-8000-000000000003', 'l3a member', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('3a000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('3a000000-0000-4000-8000-0000000000a9', '3a000000-0000-4000-8000-0000000000f9');

create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
grant execute on all functions in schema pg_temp to authenticated;

select ok(not exists (select 1 from unnest(array['get_my_closure()', 'request_account_closure(text)', 'cancel_account_closure()',
            'get_closure_queue()', 'carry_out_closure(uuid, text)']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE'))
          and not has_table_privilege('authenticated', 'private.closure_requests', 'SELECT, INSERT, UPDATE, DELETE'),
  'shape: the five functions are for signed-in members only; no direct access to requests');

-- --------------------------------------------------------------------------------------------- set-up
set local role authenticated;
select pg_temp.as_member('1');
select public.set_profile_visibility('name', 'all_members');
select public.set_profile_visibility('skills', 'my_pods');
select public.set_matching_consent(true);
select pg_temp.as_member('2');
insert into ids select 'conv', public.start_direct('b1000000-0000-4000-8000-000000000001')
where exists (select 1 from public.get_messageable_members() x where x ->> 'member_id' = 'b1000000-0000-4000-8000-000000000001');

-- -------------------------------------------------------------------------------------------- requesting
select pg_temp.as_member('1');
select is(public.get_my_closure() ->> 'closing', 'false', 'nothing is closing yet');
select ok(public.get_my_closure() ? 'open_items', 'L3-4: the member sees their open items before confirming');
create temp table closes (at timestamptz);
grant select, insert on closes to authenticated;
insert into closes select public.request_account_closure(null);
select ok((select at from closes) between now() + interval '13 days 23 hours' and now() + interval '14 days 1 hour',
  'L3-5: the account will close after 14 days');
select is(public.get_my_closure() ->> 'closing', 'true', 'the account is closing');
select throws_ok($$select public.request_account_closure(null)$$, '55000', null, 'one open closure at a time');
reset role;
select is((select count(*)::int from public.profile_visibility where member_id = 'b1000000-0000-4000-8000-000000000001'), 0,
  'L3-5: everything they shared is private while closing');
select is(private.matching_consent_on('b1000000-0000-4000-8000-000000000001'), false, 'L3-5: Pod suggestions are off');
select ok((select closing_at is not null from public.members where id = 'b1000000-0000-4000-8000-000000000001'), 'the member row is marked closing');

-- ------------------------------------------------------------------------------------------------ frozen
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok($$select public.create_goal('Learn SQL', 'data', null)$$, '55000', null, 'L3-5: a closing account cannot act (goals)');
select throws_ok($$select public.save_my_skills('[]')$$, '55000', null, '... (skills)');
select throws_ok($$select public.set_matching_consent(true)$$, '55000', null, '... (turning suggestions back on)');
select ok(public.get_my_closure() is not null and public.get_my_levels() is not null, 'it can still read its own data');
select pg_temp.as_member('2');
select ok(not (public.get_member_profile('b1000000-0000-4000-8000-000000000001') ? 'name'), 'other members no longer see the name it shared');

-- ------------------------------------------------------------------------------------------------ cancelling
select pg_temp.as_member('1');
select lives_ok($$select public.cancel_account_closure()$$, 'L3-5: the member cancels');
reset role;
select is((select string_agg(field || ':' || audience, ',' order by field) from public.profile_visibility where member_id = 'b1000000-0000-4000-8000-000000000001'),
  'name:all_members,skills:my_pods', 'cancelling restores exactly what they had shared');
select ok((select closing_at is null from public.members where id = 'b1000000-0000-4000-8000-000000000001'), 'the account is no longer closing');
select is(private.matching_consent_on('b1000000-0000-4000-8000-000000000001'), false, 'Pod suggestions stay off until they turn them on again');
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok($$select public.cancel_account_closure()$$, '55000', null, 'nothing left to cancel');
select lives_ok($$select public.create_goal('Learn SQL', 'data', null)$$, 'they can act again');

-- -------------------------------------------------------------------------------------------------- MFA
select pg_temp.as_member('3');
select throws_ok($$select public.request_account_closure(null)$$, '42501', null, 'L3-3: with an authenticator app, an MFA session is needed');
select pg_temp.as_member('3', 'aal2');
select lives_ok($$select public.request_account_closure(null)$$, '... and with it, the request is accepted');

-- --------------------------------------------------------------------------------------------- the Guild lead
select pg_temp.as_member('1');
select public.request_account_closure('My name in the "Bus timetable" task title');
reset role;
insert into ids select 'req', id from private.closure_requests where member_id = 'b1000000-0000-4000-8000-000000000001' and status = 'closing';
set local role authenticated;
select pg_temp.as_member('2');
select throws_ok($$select public.get_closure_queue()$$, '42501', null, 'L3-11: members cannot see the queue');
select pg_temp.as_member('9');
select throws_ok($$select public.get_closure_queue()$$, '42501', null, '... nor a Guild lead without MFA');
select pg_temp.as_member('9', 'aal2');
select is((select x ->> 'ready' || '|' || (x ->> 'removal_note') from jsonb_array_elements(public.get_closure_queue()) x where x ->> 'request_id' = pg_temp.id('req')::text),
  'false|My name in the "Bus timetable" task title', 'L3-6, L3-7: the queue shows the request, not yet ready, with what the member asked to remove');
select throws_ok(format($$select public.carry_out_closure('%s', null)$$, pg_temp.id('req')), '55000', null, 'L3-5: not before the 14 days');
reset role;
update private.closure_requests set close_after = now() - interval '1 minute', requested_at = now() - interval '15 days' where id = pg_temp.id('req');
set local role authenticated;
select pg_temp.as_member('9', 'aal2');
select lives_ok(format($$select public.carry_out_closure('%s', 'Task title renamed by hand.')$$, pg_temp.id('req')), 'L3-5: after the 14 days the Guild lead carries it out');
reset role;
select is((select count(*)::int from auth.users where id = 'b1000000-0000-4000-8000-000000000001'), 0, 'the account is deleted (R-26 path)');
select ok((select member_id is null and status = 'done' and removal_note is null and saved_visibility = '[]' and handled_at is not null
           and handling_note = 'Task title renamed by hand.' from private.closure_requests where id = pg_temp.id('req')),
  'the request keeps dates, counts and the handling note; no member id or their list');
select is((select count(*)::int from audit.events where action = 'account.closed' and actor_id = 'b1000000-0000-4000-8000-000000000009'), 1,
  'carrying it out is audited');
select is((select count(*)::int from audit.events where action in ('account.closure_requested', 'account.closure_cancelled')
           and subject_member_id = 'b1000000-0000-4000-8000-000000000001'), 3, 'requests and the cancellation were audited');
set local role authenticated;
select pg_temp.as_member('9', 'aal2');
select throws_ok(format($$select public.carry_out_closure('%s', null)$$, pg_temp.id('req')), 'P0002', null, 'a request is carried out once');

select * from finish();
rollback;
