-- Fb: report a message and the safety queue (20261202120000; F spec v1 §3, §4; F4). One transaction, rolled back.
-- A (…0001) reporter; B (…0002) sender; both in a Pod with T (…0007), a safety reviewer IN the conversation.
-- C (…0003) not in the Pod; R (…0005) holds only the reviewer role; S (…0006) independent safety reviewer;
-- L (…0009) Guild lead. Guild roles are bound to a verified TOTP factor (aal2 needed).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(38);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
              'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000007');
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000002', 'Bea')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000005', 'reviewer');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  ('fb000000-0000-4000-8000-0000000000f6', 'b1000000-0000-4000-8000-000000000006', 'fb s', 'totp', 'verified', now(), now()),
  ('fb000000-0000-4000-8000-0000000000f7', 'b1000000-0000-4000-8000-000000000007', 'fb t', 'totp', 'verified', now(), now()),
  ('fb000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'fb l', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values
  ('fb000000-0000-4000-8000-0000000000a6', 'b1000000-0000-4000-8000-000000000006', 'guild_safety_reviewer'),
  ('fb000000-0000-4000-8000-0000000000a7', 'b1000000-0000-4000-8000-000000000007', 'guild_safety_reviewer'),
  ('fb000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values
  ('fb000000-0000-4000-8000-0000000000a6', 'fb000000-0000-4000-8000-0000000000f6'),
  ('fb000000-0000-4000-8000-0000000000a7', 'fb000000-0000-4000-8000-0000000000f7'),
  ('fb000000-0000-4000-8000-0000000000a9', 'fb000000-0000-4000-8000-0000000000f9');

create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
grant execute on all functions in schema pg_temp to authenticated;

-- A Pod with A (Founder), B and T; B and A each send one message in the Pod conversation.
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'pod', public.create_pod('Maps', 'Build a city map app for screen readers.', array['design'], 5, '3-6', 'weekly');
select pg_temp.as_member('2');
insert into ids select 'rb', public.request_to_join(pg_temp.id('pod'), null, 'learner');
select pg_temp.as_member('7');
insert into ids select 'rt', public.request_to_join(pg_temp.id('pod'), null, 'builder');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('rb'), true);
select public.decide_request(pg_temp.id('rt'), true);
insert into ids select 'pc', (public.get_inbox() -> 0 ->> 'conversation_id')::uuid;
select public.send_message(pg_temp.id('pc'), 'Welcome to the Pod');
select pg_temp.as_member('2');
select public.send_message(pg_temp.id('pc'), 'Bad words here');
reset role;
insert into ids select 'm1', id from private.messages where body = 'Bad words here';
insert into ids select 'm2', id from private.messages where body = 'Welcome to the Pod';

-- ---------------------------------------------------------------------------------------------- shape
select ok(not has_table_privilege('authenticated', 'private.reports', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.report_notes', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.member_notices', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'private.reports', 'SELECT'),
  'shape: no API role reads or writes reports, notes or notices directly');
select ok(not exists (select 1 from unnest(array['report_message(uuid, text, text)', 'add_report_note(uuid, text)', 'get_my_reports()',
            'get_my_notices()', 'get_report_queue()', 'get_safety_reviewers(uuid)', 'assign_report(uuid, uuid)',
            'get_my_safety_cases()', 'get_assigned_report(uuid)', 'close_report(uuid, text, text)']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE')),
  'shape: the ten report functions are for signed-in members only');

-- ---------------------------------------------------------------------------------------------- report (M-9)
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok(format($$select public.report_message('%s', 'conduct', null)$$, pg_temp.id('m2')), '22023', null, 'M-9: no reporting your own message');
select throws_ok(format($$select public.report_message('%s', 'rude', null)$$, pg_temp.id('m1')), '23514', null, 'M-9: three categories only');
insert into ids select 'r1', public.report_message(pg_temp.id('m1'), 'harassment', 'zebra note');
select ok(pg_temp.id('r1') is not null, 'M-9: a participant reports a message from someone else');
select throws_ok(format($$select public.report_message('%s', 'conduct', null)$$, pg_temp.id('m1')), '23505', null, 'M-9: once per message');
select is(public.get_my_reports() -> 0 ->> 'status', 'received', 'M-9: the reporter sees it waiting');
select lives_ok(format($$select public.add_report_note('%s', 'More context')$$, pg_temp.id('r1')), 'NEW-24: more can be added');
select pg_temp.as_member('3');
select throws_ok(format($$select public.report_message('%s', 'conduct', null)$$, pg_temp.id('m1')), 'P0002', null, 'M-9: a non-participant cannot report (not found)');
select pg_temp.as_member('2');
select throws_ok(format($$select public.add_report_note('%s', 'x')$$, pg_temp.id('r1')), 'P0002', null, 'M-9: only the reporter adds to a report');
select ok(public.get_my_notices() = '[]'::jsonb and not exists (select 1 from public.access_log_entries where action like 'report.%'),
  'R-21: the reported member is told nothing while the report is open');

-- ---------------------------------------------------------------------------------------------- queue (M-10)
select pg_temp.as_member('9');
select throws_ok($$select public.get_report_queue()$$, '42501', null, 'M-10: a Guild lead at aal1 is refused (step up first)');
select pg_temp.as_member('1');
select throws_ok($$select public.get_report_queue()$$, '42501', null, 'M-10: a member is refused');
select pg_temp.as_member('9', 'aal2');
select ok(jsonb_array_length(public.get_report_queue()) = 1 and not (public.get_report_queue()::text ~* 'bad words|zebra|b1000000'),
  'M-10: the queue shows category and age only: no message, note or member');
select is((select string_agg(r ->> 'reviewer_id' || '=' || coalesce(r ->> 'conflict', 'ok'), ',' order by r ->> 'reviewer_id')
           from jsonb_array_elements(public.get_safety_reviewers(pg_temp.id('r1'))) r),
  'b1000000-0000-4000-8000-000000000006=ok,b1000000-0000-4000-8000-000000000007=in_conversation',
  'M-10: a safety reviewer in the conversation is marked as a conflict');
select throws_ok(format($$select public.assign_report('%s', 'b1000000-0000-4000-8000-000000000007')$$, pg_temp.id('r1')), 'CEC01', null,
  'M-10: not to a reviewer who is in the conversation');
select throws_ok(format($$select public.assign_report('%s', 'b1000000-0000-4000-8000-000000000005')$$, pg_temp.id('r1')), '22023', null,
  'M-10: only to someone with the safety reviewer role');
select lives_ok(format($$select public.assign_report('%s', 'b1000000-0000-4000-8000-000000000006')$$, pg_temp.id('r1')),
  'M-10: the lead assigns an independent safety reviewer');

-- ---------------------------------------------------------------------------------------------- reading (F4)
select pg_temp.as_member('6');
select throws_ok(format($$select public.get_assigned_report('%s')$$, pg_temp.id('r1')), '42501', null, 'F4: the reviewer at aal1 is refused');
select pg_temp.as_member('7', 'aal2');
select throws_ok(format($$select public.get_assigned_report('%s')$$, pg_temp.id('r1')), 'P0002', null, 'F4: another safety reviewer reads nothing');
select pg_temp.as_member('9', 'aal2');
select throws_ok(format($$select public.get_assigned_report('%s')$$, pg_temp.id('r1')), '42501', null, '8.10-1: the Guild lead reads no message');
select pg_temp.as_member('6', 'aal2');
select is(public.get_assigned_report(pg_temp.id('r1')) -> 'message' ->> 'body', 'Bad words here', 'F4: the assigned reviewer reads the reported message');
select ok(not (public.get_assigned_report(pg_temp.id('r1'))::text ~* 'welcome to the pod'),
  'F4: ... and nothing else in the conversation');
select is((select string_agg(n ->> 'note', '|') from jsonb_array_elements(public.get_assigned_report(pg_temp.id('r1')) -> 'notes') n),
  'zebra note|More context', 'F4: ... with the reporter''s notes');
select throws_ok(format($$select public.get_conversation('%s')$$, pg_temp.id('pc')), 'P0002', null, '8.10-1: the reviewer cannot open the conversation');

-- ---------------------------------------------------------------------------------------------- close (M-11)
select throws_ok(format($$select public.close_report('%s', 'banned', null)$$, pg_temp.id('r1')), '23514', null, 'M-11: three outcomes only');
select lives_ok(format($$select public.close_report('%s', 'guidance', 'Spoke to the Guild lead')$$, pg_temp.id('r1')), 'M-11: the reviewer closes it');
select throws_ok(format($$select public.close_report('%s', 'no_action', null)$$, pg_temp.id('r1')), '55000', null, 'M-11: a closed report stays closed');
select pg_temp.as_member('1');
select throws_ok(format($$select public.add_report_note('%s', 'Late')$$, pg_temp.id('r1')), '55000', null, 'NEW-24: nothing is added after closing');
select is(public.get_my_notices() -> 0 ->> 'kind' || ':' || (public.get_my_notices() -> 0 ->> 'outcome'), 'report_closed_reporter:guidance',
  'M-11: the reporter is told the outcome');
select pg_temp.as_member('2');
select is(public.get_my_notices() -> 0 ->> 'kind' || ':' || (public.get_my_notices() -> 0 ->> 'category'), 'report_closed_reported:harassment',
  'M-11: the reported member is told at closing: the rule and the outcome');
select ok(not (public.get_my_notices()::text ~* '0001|reporter_id|zebra|context'), 'M-11: ... never who reported it, nor the notes');
select is((select actor || ' ' || details::text from public.access_log_entries where action = 'report.closed'),
  'guild_safety_reviewer {"outcome": "guidance", "category": "harassment"}', 'M-11: the closing is in the reported member''s access log by role');
select pg_temp.as_member('1');
select is((select string_agg(action, ',' order by action) from public.access_log_entries where action like 'report.%'),
  'report.assigned,report.closed,report.filed,report.message_viewed,report.message_viewed,report.message_viewed', 'audit: every step is in the reporter''s log');

reset role;
select ok(not exists (select 1 from audit.events where action like 'report.%' and (metadata::text ~* 'bad words|zebra|context|spoke' or coalesce(reason, '') <> '')),
  '8.6-7: no message or note text in any report event');
select throws_ok(format($$update private.reports set outcome = 'no_action' where id = '%s'$$, pg_temp.id('r1')), '42501', null,
  'M-11: a closed report never changes, even for the owner');
select throws_ok(format($$delete from private.report_notes where report_id = '%s'$$, pg_temp.id('r1')), '42501', null, 'notes are never deleted');

-- ---------------------------------------------------------------------------------------------- limit (M-5)
insert into private.messages (conversation_id, seq, sender_id, body)
select pg_temp.id('pc'), 100 + n, 'b1000000-0000-4000-8000-000000000002', 'Bulk ' || n from generate_series(1, 10) n;
insert into private.reports (message_id, conversation_id, reported_member_id, reporter_id, category)
select m.id, m.conversation_id, m.sender_id, 'b1000000-0000-4000-8000-000000000001', 'conduct'
from private.messages m where m.body ~ '^Bulk ' and m.seq <= 109;
insert into ids select 'm10', id from private.messages where body = 'Bulk 10';
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok(format($$select public.report_message('%s', 'conduct', null)$$, pg_temp.id('m10')),
  '54000', null, 'M-5: at most 10 reports a day');

select * from finish();
rollback;
