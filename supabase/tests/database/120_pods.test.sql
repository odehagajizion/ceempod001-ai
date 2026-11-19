-- E2a: Pods and membership (20261129120000; E2a spec v1 §3, §4). One transaction, rolled back.
-- A (…0001) Founder; B (…0002) and C (…0003) join; D (…0004) has not finished onboarding; F (…0007) and G (…0008)
-- start their own Pods.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(50);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

-- ------------------------------------------------------------------------------------------- set-up (owner)
update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000007', 'b1000000-0000-4000-8000-000000000008');
insert into public.profiles (member_id, display_name) values
  ('b1000000-0000-4000-8000-000000000001', 'Ada'), ('b1000000-0000-4000-8000-000000000002', 'Bea')
on conflict (member_id) do update set display_name = excluded.display_name;

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.has_card(cards jsonb, pod uuid) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(cards) c where (c ->> 'pod_id')::uuid = pod)
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------------------------- shape
select ok(not has_table_privilege('authenticated', 'private.pods', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.pod_members', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.join_requests', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'private.pods', 'SELECT'),
  'shape: no direct reads or writes on Pods, memberships or requests for any API role');
select ok(not exists (select 1 from unnest(array['create_pod(text, text, text[], int, text, text, text)', 'list_open_pods(text, text, boolean)',
            'get_pod(uuid)', 'get_my_pods()', 'request_to_join(uuid, text, text)', 'withdraw_request(uuid)',
            'decide_request(uuid, boolean, text)', 'leave_pod(uuid)', 'close_pod(uuid)']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE')),
  'shape: the nine Pod functions are for signed-in members only');
select ok(not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '(remove|kick|expel)'),
  'R-23: there is no function to remove a member');

-- --------------------------------------------------------------------------------------------- create
set local role authenticated;
select pg_temp.as_member('4');
select throws_ok($$select public.create_pod('Maps', 'Build a city map app for screen readers.', array['design'], 4, '3-6', 'weekly')$$,
  '55000', null, 'E-2: a member who has not finished onboarding cannot start a Pod');
select pg_temp.as_member('1');
select throws_ok($$select public.create_pod('Maps', 'Build a city map app for screen readers.', array['design'], 7, '3-6', 'weekly')$$,
  '23514', null, 'E-2: seats are 3 to 6');
select throws_ok($$select public.create_pod('Maps', 'Build a city map app for screen readers.', array['design','data','writing','research'], 4, '3-6', 'weekly')$$,
  '23514', null, 'E-2: at most 3 focus skills');
insert into ids select 'p1', public.create_pod('Maps', 'Build a city map app for screen readers.', array['design', 'research'], 3, '3-6', 'weekly', 'builder');
select ok(pg_temp.id('p1') is not null, 'E-2: an onboarded member starts a Pod');
select is((select c ->> 'open_seats' || '|' || (c ->> 'founder') from jsonb_array_elements(public.list_open_pods()) c where (c ->> 'pod_id')::uuid = pg_temp.id('p1')),
  '2|A Ceempod member', 'E-3: the card shows open seats and the Founder by their profile rule (name not shared)');
select ok(not (public.list_open_pods()::text ~* 'members|b1000000|note|learner'),
  'E-3, R-20: cards carry no member list, ids, notes or per-member details');

-- ------------------------------------------------------------------------------------------ joining
select pg_temp.as_member('2');
select throws_ok(format($$select public.get_pod('%s')$$, pg_temp.id('p1')), 'P0002', null, 'E-3: a non-member gets "not found" for a real Pod');
select throws_ok($$select public.get_pod('00000000-0000-4000-8000-0000000000ff')$$, 'P0002', null, 'E-3: ... the same answer as for no Pod at all');
insert into ids select 'r1', public.request_to_join(pg_temp.id('p1'), 'zebra note', 'learner');
select ok(pg_temp.id('r1') is not null, 'E-4: B asks to join with a note and a label');
select throws_ok(format($$select public.request_to_join('%s', null, 'builder')$$, pg_temp.id('p1')), '23505', null, 'E-4: one pending request per Pod');
select is((public.get_my_pods() -> 'requests' -> 0 ->> 'pod_id')::uuid, pg_temp.id('p1'), 'E-6: B''s My Pods lists the pending request');
select throws_ok(format($$select public.decide_request('%s', true)$$, pg_temp.id('r1')), '42501', null, 'E-4: only the Founder decides');
select pg_temp.as_member('3');
insert into ids select 'r2', public.request_to_join(pg_temp.id('p1'), null, 'builder');

select pg_temp.as_member('1');
select is(jsonb_array_length(public.get_pod(pg_temp.id('p1')) -> 'requests'), 2, 'E-4: the Founder sees both pending requests');
select lives_ok(format($$select public.decide_request('%s', true)$$, pg_temp.id('r1')), 'E-4: the Founder accepts B (the confirmation is recorded)');
select throws_ok(format($$select public.decide_request('%s', false)$$, pg_temp.id('r1')), '55000', null, 'E2 acceptance: a decision is final');
select lives_ok(format($$select public.decide_request('%s', true)$$, pg_temp.id('r2')), 'E-4: the Founder accepts C; the Pod is now full');

select pg_temp.as_member('7');
select ok(not pg_temp.has_card(public.list_open_pods(), pg_temp.id('p1')), 'E-7: by default Discover lists only Pods with open seats');
select is((select c ->> 'open_seats' from jsonb_array_elements(public.list_open_pods(null, null, false)) c where (c ->> 'pod_id')::uuid = pg_temp.id('p1')),
  '0', 'E-7: "include full Pods" shows it with no open seats');
select throws_ok(format($$select public.request_to_join('%s', null, 'builder')$$, pg_temp.id('p1')), '55000', null, 'E-4: a full Pod takes no requests');

select pg_temp.as_member('2');
select is(jsonb_array_length(public.get_pod(pg_temp.id('p1')) -> 'members'), 3, 'E-3: a member sees the Pod and its three members');
select is(public.get_pod(pg_temp.id('p1')) -> 'requests', '[]'::jsonb, 'E-4: only the Founder sees requests');

-- ------------------------------------------------------------------------------------ My Pods visibility (E-8)
select public.set_profile_visibility('name', 'my_pods');
select pg_temp.as_member('3');
select is(public.get_member_profile('b1000000-0000-4000-8000-000000000002') ->> 'display_label', 'Bea', 'E-8: a fellow Pod member sees a name shared with My Pods');
select is((select m ->> 'name' from jsonb_array_elements(public.get_pod(pg_temp.id('p1')) -> 'members') m where m ->> 'label' = 'learner'), 'Bea',
  'E-8: ... and in the Pod''s member list');
select pg_temp.as_member('7');
select is(public.get_member_profile('b1000000-0000-4000-8000-000000000002') ->> 'display_label', 'A Ceempod member', 'E-8: anyone outside the Pod does not');

-- ------------------------------------------------------------------------------------- leaving, removal
select pg_temp.as_member('1');
select throws_ok(format($$select public.leave_pod('%s')$$, pg_temp.id('p1')), '55000', null, 'E-5: the Founder cannot leave while others are members');
select throws_ok(format($$select public.close_pod('%s')$$, pg_temp.id('p1')), '55000', null, 'E-5, R-23: a Pod with members cannot be closed (no removal)');

reset role;
select is(private.review_conflict('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002'), 'same_pod',
  'E-8: sharing a Pod is a review and appeal conflict (D2, D4)');
select throws_ok(format($$update private.pod_members set role = 'founder' where pod_id = '%s' and role = 'member'$$, pg_temp.id('p1')), '42501', null,
  'a membership never changes role');
select throws_ok(format($$delete from private.pod_members where pod_id = '%s' and role = 'member'$$, pg_temp.id('p1')), '42501', null,
  'R-23: a membership is never deleted');
select throws_ok(format($$update private.join_requests set status = 'declined' where id = '%s'$$, pg_temp.id('r1')), '42501', null,
  'E2 acceptance: a decided request never changes, even for the owner');
select ok((select decided_by = 'b1000000-0000-4000-8000-000000000001' and decided_at is not null from private.join_requests where id = pg_temp.id('r1')),
  'E2 acceptance: the Founder''s confirmation is recorded on the request');

set local role authenticated;
select pg_temp.as_member('2');
select lives_ok(format($$select public.leave_pod('%s')$$, pg_temp.id('p1')), 'E-5: a member leaves at any time');
select throws_ok(format($$select public.get_pod('%s')$$, pg_temp.id('p1')), 'P0002', null, 'E-3: after leaving, the Pod is "not found"');
reset role;
select is(private.review_conflict('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002'), null,
  'E-8: the conflict ends when the shared membership ends');

-- --------------------------------------------------------------------------------------------- limits
set local role authenticated;
select pg_temp.as_member('3');
insert into ids select 'p2', public.create_pod('Data club', 'Learn data analysis together each week.', array['data'], 4, 'lt3', 'async');
select throws_ok($$select public.create_pod('Third', 'A third Pod for the same member, refused.', array['data'], 4, 'lt3', 'async')$$,
  '54000', null, 'E-4: at most 2 Pods per member in the pilot');
select pg_temp.as_member('7');
insert into ids select 'p3', public.create_pod('Writers', 'Write and edit short articles together.', array['writing'], 3, 'lt3', 'async');
select pg_temp.as_member('8');
insert into ids select 'p4', public.create_pod('Research', 'Run small user research studies together.', array['research'], 3, 'lt3', 'live');
select pg_temp.as_member('2');
insert into ids select 'rb2', public.request_to_join(pg_temp.id('p2'), null, 'builder');
insert into ids select 'rb3', public.request_to_join(pg_temp.id('p3'), null, 'builder');
insert into ids select 'rb4', public.request_to_join(pg_temp.id('p4'), null, 'builder');
select throws_ok(format($$select public.request_to_join('%s', null, 'builder')$$, pg_temp.id('p1')), '54000', null,
  'E-4: at most 3 pending requests per member in the pilot');

select pg_temp.as_member('3');
select throws_ok(format($$select public.withdraw_request('%s')$$, pg_temp.id('rb2')), '42501', null, 'E-4: only the requester withdraws a request');
select pg_temp.as_member('2');
select lives_ok(format($$select public.withdraw_request('%s')$$, pg_temp.id('rb2')), 'E-4: B withdraws a pending request');
select throws_ok(format($$select public.withdraw_request('%s')$$, pg_temp.id('rb2')), '42501', null, 'E-4: ... once');

-- ---------------------------------------------------------------------------------------------- close
select pg_temp.as_member('7');
select lives_ok(format($$select public.close_pod('%s')$$, pg_temp.id('p3')), 'E-5: a Founder alone in the Pod closes it');
select pg_temp.as_member('2');
select ok(not pg_temp.has_card(public.list_open_pods(null, null, false), pg_temp.id('p3')), 'E-5: a closed Pod leaves Discover');
select is(jsonb_array_length(public.get_my_pods() -> 'requests'), 1, 'E-5: requests to a closed Pod are no longer pending');
reset role;
select is((select status from private.join_requests where id = pg_temp.id('rb3')), 'declined', 'E-5: ... they are declined');

-- ---------------------------------------------------------------------------------------------- audit
select is((select string_agg(distinct action, ',' order by action) from audit.events where action like 'pod.%'),
  'pod.closed,pod.created,pod.join_decided,pod.join_requested,pod.join_withdrawn,pod.left', 'E-9: every Pod step is audited');
select ok(not exists (select 1 from audit.events where action like 'pod.%' and metadata::text ~* 'zebra'),
  'E-9: no note text in any event');
set local role authenticated;
select pg_temp.as_member('2');
select is((select actor || ' ' || details::text from public.access_log_entries where action = 'pod.join_decided'),
  'member {"outcome": "accepted"}', 'E-9: B''s access log shows the Founder''s decision by role, with the outcome only');
select is((select string_agg(distinct actor, ',') from public.access_log_entries where action in ('pod.join_requested', 'pod.left')),
  'you', 'E-9: B''s own steps show as "you"');

select * from finish();
rollback;
