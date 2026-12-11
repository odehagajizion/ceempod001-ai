-- R-26b Part A: interim Pod leads (20261212120000; IL-1 to IL-9). One transaction, rolled back: the Auth users deleted
-- here come back. A (…0001) founds Pod P with B (…0002) and C (…0003); A's account is then deleted. E (…0007) is not in
-- P. L (…0009) is a Guild lead with a verified, bound TOTP factor (aal2).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(37);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000007');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('26b00000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'r26b test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('26b00000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('26b00000-0000-4000-8000-0000000000a9', '26b00000-0000-4000-8000-0000000000f9');

create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.role_of(n text) returns text language sql security definer as $$
  select role from private.pod_members where pod_id = (select id from ids where label = 'P') and left_at is null
    and member_id = ('b1000000-0000-4000-8000-00000000000' || n)::uuid
$$;
create function pg_temp.in_discover() returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(public.list_open_pods(null, null, false)) c where c ->> 'pod_id' = (select id::text from ids where label = 'P'))
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------------------------- shape
select ok(not exists (select 1 from unnest(array['list_founderless_pods()', 'request_interim_lead(uuid)', 'propose_interim_lead(uuid, uuid, text)',
            'get_my_lead_proposals()', 'respond_to_lead_proposal(uuid, boolean)', 'step_down_as_lead(uuid)', 'get_my_pod_notices()']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE'))
          and not has_table_privilege('authenticated', 'private.pod_lead_proposals', 'SELECT, INSERT, UPDATE, DELETE'),
  'shape: the seven functions are for signed-in members only; no direct access');
select ok(not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '(remove|kick|expel|transfer|make_founder)'),
  'R-23, R-26: there is still no function to remove a member or transfer the Founder role');

-- ---------------------------------------------------------------------------------------------- set-up
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'P', public.create_pod('Garden sensors', 'Build cheap soil sensors with a school garden club.', array['back_end'], 5, '3-6', 'weekly');
select pg_temp.as_member('2');
insert into ids select 'r2', public.request_to_join(pg_temp.id('P'), null, 'learner');
select pg_temp.as_member('3');
insert into ids select 'r3', public.request_to_join(pg_temp.id('P'), null, 'builder');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('r2'), true);
select public.decide_request(pg_temp.id('r3'), true);
reset role;
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000001';  -- the Founder leaves Ceempod (R-26)

-- ---------------------------------------------------------------------------------------- without a lead
select is(private.pod_leader(pg_temp.id('P')), null, 'after the Founder''s deletion the Pod has no leader');
set local role authenticated;
select pg_temp.as_member('7');
select ok(not pg_temp.in_discover(), 'IL-7: a Pod without a lead is not in Discover');
select throws_ok(format($$select public.request_interim_lead('%s')$$, pg_temp.id('P')), 'P0002', null, 'only its members can ask for a lead');
select pg_temp.as_member('2');
select lives_ok(format($$select public.request_interim_lead('%s')$$, pg_temp.id('P')), 'IL-4: a member asks the Guild for an interim lead');
select is(public.get_pod(pg_temp.id('P')) ->> 'lead_requested', 'true', 'the Pod page knows they asked');
select throws_ok($$select public.list_founderless_pods()$$, '42501', null, 'IL-1: members cannot see the Guild list');
select pg_temp.as_member('9');
select throws_ok($$select public.list_founderless_pods()$$, '42501', null, 'IL-1: a Guild lead without MFA (aal1) cannot either');
select pg_temp.as_member('9', 'aal2');
select is((select (x ->> 'requests')::int || '/' || jsonb_array_length(x -> 'members') from jsonb_array_elements(public.list_founderless_pods()) x
           where x ->> 'pod_id' = pg_temp.id('P')::text), '1/2', 'IL-4: the Guild lead sees the Pod, its 2 members and 1 request');

-- ------------------------------------------------------------------------------------------------- proposals
select throws_ok(format($$select public.propose_interim_lead('%s', 'b1000000-0000-4000-8000-000000000007', null)$$, pg_temp.id('P')), '22023', null,
  'IL-2: only a current member can be proposed');
insert into ids select 'x1', public.propose_interim_lead(pg_temp.id('P'), 'b1000000-0000-4000-8000-000000000002', 'Would you look after the Pod for now?');
select throws_ok(format($$select public.propose_interim_lead('%s', 'b1000000-0000-4000-8000-000000000003', null)$$, pg_temp.id('P')), '23505', null,
  'IL-5: one open proposal per Pod');
select is(pg_temp.role_of('2'), 'member', 'IL-2: a proposal changes nothing by itself');
select pg_temp.as_member('3');
select throws_ok(format($$select public.respond_to_lead_proposal('%s', true)$$, pg_temp.id('x1')), 'P0002', null, 'only the proposed member can answer');
select pg_temp.as_member('2');
select is(jsonb_array_length(public.get_my_lead_proposals()), 1, 'the proposed member sees the proposal');
select lives_ok(format($$select public.respond_to_lead_proposal('%s', false)$$, pg_temp.id('x1')), 'IL-2: they can decline');
select is(pg_temp.role_of('2'), 'member', '... and nothing changes');
select pg_temp.as_member('9', 'aal2');
insert into ids select 'x2', public.propose_interim_lead(pg_temp.id('P'), 'b1000000-0000-4000-8000-000000000002', null);
select pg_temp.as_member('2');
select lives_ok(format($$select public.respond_to_lead_proposal('%s', true)$$, pg_temp.id('x2')), 'IL-2: they accept');

-- ---------------------------------------------------------------------------------------------- the interim lead
select is(pg_temp.role_of('2'), 'interim_lead', 'IL-3: they are the interim lead');
reset role;
select ok(private.pod_leader(pg_temp.id('P')) = 'b1000000-0000-4000-8000-000000000002'
          and (select founder_id from private.pods where id = pg_temp.id('P')) is null,
  'IL-3: they lead the Pod, and nobody is made Founder');
select is((select count(*)::int from private.pod_lead_requests where pod_id = pg_temp.id('P')), 0, 'the requests for a lead are cleared');
set local role authenticated;
select pg_temp.as_member('3');
select is((select string_agg(n ->> 'kind', ',') from jsonb_array_elements(public.get_my_pod_notices()) n), 'lead_accepted',
  'IL-8: the other members get a Pod update');
select pg_temp.as_member('7');
select ok(pg_temp.in_discover(), 'IL-7: the Pod is back in Discover');
select is((select c ->> 'lead' from jsonb_array_elements(public.list_open_pods(null, null, false)) c where c ->> 'pod_id' = pg_temp.id('P')::text),
  'interim_lead', '... marked as led by an interim lead');
insert into ids select 'r7', public.request_to_join(pg_temp.id('P'), 'Hello', 'learner');
select pg_temp.as_member('3');
select throws_ok(format($$select public.decide_request('%s', true)$$, pg_temp.id('r7')), '42501', null, 'other members still cannot decide');
select pg_temp.as_member('2');
select lives_ok(format($$select public.decide_request('%s', true)$$, pg_temp.id('r7')), 'IL-3: the interim lead decides requests');
select is(public.get_pod(pg_temp.id('P')) ->> 'founder_is_me', 'true', 'the Pod page gives them the lead''s tools');
reset role;
select ok(private.is_pod_founder(pg_temp.id('P'), 'b1000000-0000-4000-8000-000000000002'), 'IL-3: and the workspace powers of the Founder');

-- ---------------------------------------------------------------------------------------- stepping down, leaving
set local role authenticated;
select pg_temp.as_member('2');
select lives_ok(format($$select public.step_down_as_lead('%s')$$, pg_temp.id('P')), 'IL-6: the interim lead steps down');
select is(pg_temp.role_of('2'), 'member', '... and is an ordinary member again');
select pg_temp.as_member('7');
select ok(not pg_temp.in_discover() and (select n ->> 'kind' from jsonb_array_elements(public.get_my_pod_notices()) n limit 1) = 'lead_stepped_down',
  'IL-6, IL-8: the Pod has no lead again (not in Discover) and members are told');
select pg_temp.as_member('9', 'aal2');
insert into ids select 'x3', public.propose_interim_lead(pg_temp.id('P'), 'b1000000-0000-4000-8000-000000000003', null);
select pg_temp.as_member('3');
select public.respond_to_lead_proposal(pg_temp.id('x3'), true);
select lives_ok(format($$select public.leave_pod('%s')$$, pg_temp.id('P')), 'IL-6: an interim lead may leave the Pod (unlike a Founder)');
reset role;
select is(private.pod_leader(pg_temp.id('P')), null, '... and the Pod has no lead again');

-- ------------------------------------------------------------------------------------ expiry, audit, deletion
insert into private.pod_lead_proposals (pod_id, member_id, status, expires_at) values (pg_temp.id('P'), 'b1000000-0000-4000-8000-000000000007', 'pending', now() - interval '1 day');
set local role authenticated;
select pg_temp.as_member('7');
select is(jsonb_array_length(public.get_my_lead_proposals()), 0, 'IL-5: a proposal expires after 14 days');
reset role;
select is((select string_agg(distinct action, ',' order by action) from audit.events where action like 'pod.lead_%'),
  'pod.lead_accepted,pod.lead_declined,pod.lead_proposed,pod.lead_requested,pod.lead_stepped_down', 'IL-8: every step is audited');
set local role authenticated;
select pg_temp.as_member('2');
select ok(exists (select 1 from public.access_log_entries where action = 'pod.lead_proposed'), '... and the proposed member sees the proposal in their access log');
reset role;
update private.pod_lead_proposals set status = 'withdrawn' where status = 'pending';
with x as (insert into private.pod_lead_proposals (pod_id, member_id)
  values (pg_temp.id('P'), 'b1000000-0000-4000-8000-000000000007') returning id)
insert into ids select 'x4', id from x;
set local role authenticated;
select pg_temp.as_member('7');
select public.respond_to_lead_proposal(pg_temp.id('x4'), true);
reset role;
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000007';
select is(private.pod_leader(pg_temp.id('P')), null, 'IL-9: when an interim lead''s account is deleted, the Pod is kept without a lead');

select * from finish();
rollback;
