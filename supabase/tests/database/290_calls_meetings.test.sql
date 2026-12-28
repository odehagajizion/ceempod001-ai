-- Communication upgrade: calls and Pod meetings (20261227130000). One transaction, rolled back.
-- A (…0001) Founder; B (…0002) Pod member; C (…0003) never in the Pod; D (…0004) joins later. now() is fixed inside a
-- transaction, so time passes by moving rows back.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(72);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;
update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
              'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000004');
create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.upd(why text) returns text language sql as $$
  select u ->> 'meeting_id' from jsonb_array_elements(public.get_call_updates()) u where u ->> 'why' = $1 limit 1
$$;
create function pg_temp.status(l text) returns text language sql security definer as $$ select status from private.meetings where id = pg_temp.id(l) $$;
create function pg_temp.me(j jsonb) returns uuid language sql as $$
  select (p ->> 'participant_id')::uuid from jsonb_array_elements(j -> 'participants') p where (p ->> 'is_me')::boolean
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- A Pod with A (Founder) and B, and their direct conversation.
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'pod', public.create_pod('Maps', 'Build a city map app for screen readers.', array['design'], 4, '3-6', 'weekly');
select pg_temp.as_member('2');
insert into ids select 'rb', public.request_to_join(pg_temp.id('pod'), null, 'learner');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('rb'), true);
insert into ids select 'pc', (public.get_inbox() -> 0 ->> 'conversation_id')::uuid;
insert into ids select 'dc', public.start_direct('b1000000-0000-4000-8000-000000000002');

-- ---------------------------------------------------------------------------------------------- shape
reset role;
select ok(not has_table_privilege('authenticated', 'private.meetings', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.meeting_participants', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'private.meetings', 'SELECT'), 'no API role reaches the meeting tables');

-- ---------------------------------------------------------------------------------------------- direct calls
set local role authenticated;
select pg_temp.as_member('3');
select throws_ok(format($$select public.start_direct_call('%s', 'audio')$$, pg_temp.id('dc')), 'P0002', null, 'an outsider cannot call in someone else''s conversation');
select pg_temp.as_member('1');
select throws_ok(format($$select public.start_direct_call('%s', 'audio')$$, pg_temp.id('pc')), '42501', null, 'a direct call needs a direct conversation');
select throws_ok(format($$select public.start_direct_call('%s', 'hologram')$$, pg_temp.id('dc')), '23514', null, 'audio or video only');
insert into ids select 'c1', public.start_direct_call(pg_temp.id('dc'), 'audio');
select is(pg_temp.status('c1'), 'ringing', 'the call rings');
select is(pg_temp.upd('incoming'), null, 'the caller is not told they are being called');
select is(public.join_meeting(pg_temp.id('c1')) ->> 'status', 'ringing', 'the caller waits in the room; the call still rings');
select pg_temp.as_member('3');
select is(public.get_call_updates(), '[]'::jsonb, 'an outsider hears nothing');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('c1')), 'P0002', null, '... cannot join');
select throws_ok(format($$select public.meeting_beat('%s')$$, pg_temp.id('c1')), 'P0002', null, '... cannot look');
select throws_ok(format($$select public.leave_meeting('%s')$$, pg_temp.id('c1')), 'P0002', null, '... cannot hang up');
select throws_ok(format($$select public.respond_to_meeting('%s', false)$$, pg_temp.id('c1')), 'P0002', null, '... cannot decline');
select pg_temp.as_member('2');
select is(pg_temp.upd('incoming'), pg_temp.id('c1')::text, 'the other person is told');
select is(public.start_direct_call(pg_temp.id('dc'), 'audio'), pg_temp.id('c1'), 'calling back at the same moment finds the same call');
select is(public.join_meeting(pg_temp.id('c1')) ->> 'status', 'live', 'answering makes it live');
select is(pg_temp.upd('active'), pg_temp.id('c1')::text, 'after a reload they can find the call again');
select is(jsonb_array_length(public.meeting_beat(pg_temp.id('c1')) -> 'remove'), 0, 'nobody to remove');
select ok(public.meeting_beat(pg_temp.id('c1'))::text not like '%b1000000-%', 'no account id is given out with a call');
select throws_ok(format($$select public.end_meeting('%s')$$, pg_temp.id('c1')), '42501', null, 'a direct call is left, not "ended for everyone"');
select public.leave_meeting(pg_temp.id('c1'));
select is(pg_temp.status('c1'), 'ended', 'hanging up ends it for both');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('c1')), '55000', null, 'no way back into a call that ended');
select is(jsonb_array_length(public.get_room_cleanup() -> 'close'), 1, 'the app is told to close its room');

select pg_temp.as_member('1');
insert into ids select 'c2', public.start_direct_call(pg_temp.id('dc'), 'video');
select throws_ok(format($$select public.respond_to_meeting('%s', false)$$, pg_temp.id('c2')), '42501', null, 'the caller cannot decline their own call');
select pg_temp.as_member('2');
select public.respond_to_meeting(pg_temp.id('c2'), false);
select is(pg_temp.status('c2'), 'declined', 'declined');
select pg_temp.as_member('1');
select is(public.meeting_beat(pg_temp.id('c2')) ->> 'status', 'declined', '... and the caller sees it');
insert into ids select 'c3', public.start_direct_call(pg_temp.id('dc'), 'audio');
select public.leave_meeting(pg_temp.id('c3'));
select is(pg_temp.status('c3'), 'missed', 'hanging up before an answer leaves a missed call');
insert into ids select 'c4', public.start_direct_call(pg_temp.id('dc'), 'audio');
reset role;
update private.meetings set created_at = now() - interval '46 seconds' where id = pg_temp.id('c4');
set local role authenticated;
select pg_temp.as_member('2');
select is(public.get_missed_calls() ->> pg_temp.id('dc')::text, '2', 'two missed calls');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('c4')), '55000', null, 'too late to answer after 45 seconds');
select is((select c ->> 'status' from jsonb_array_elements(public.get_conversation_calls(pg_temp.id('dc'))) c where c ->> 'meeting_id' = pg_temp.id('c4')::text), 'missed', 'no answer: missed');
select is(public.get_missed_calls(), '{}'::jsonb, '... and seen once looked at');

-- One side disappears (closed tab, lost network).
select pg_temp.as_member('1');
insert into ids select 'c5', public.start_direct_call(pg_temp.id('dc'), 'audio');
select pg_temp.as_member('2');
select public.join_meeting(pg_temp.id('c5'));
reset role;
update private.meeting_participants set last_seen_at = now() - interval '60 seconds' where meeting_id = pg_temp.id('c5') and member_id::text like '%1';
set local role authenticated;
select is(public.meeting_beat(pg_temp.id('c5')) ->> 'status', 'live', 'a 60-second gap: they can still come back');
select is((select p ->> 'present' from jsonb_array_elements(public.meeting_beat(pg_temp.id('c5')) -> 'participants') p where p ->> 'is_me' = 'false'), 'false', '... shown as not connected');
select pg_temp.as_member('1');
select is(public.join_meeting(pg_temp.id('c5')) ->> 'status', 'live', '... and do (reconnection)');
reset role;
update private.meeting_participants set last_seen_at = now() - interval '80 seconds' where meeting_id = pg_temp.id('c5') and member_id::text like '%1';
set local role authenticated;
select pg_temp.as_member('2');
select is(public.meeting_beat(pg_temp.id('c5')) ->> 'status', 'ended', 'after 75 seconds the call is over');

-- Limits and blocks.
select pg_temp.as_member('1');
select throws_ok(format($$select public.start_direct_call('%s', 'audio')$$, pg_temp.id('dc')), '54000', null, 'at most 5 calls in 10 minutes in one conversation');
select pg_temp.as_member('2');
insert into ids select 'c6', public.start_direct_call(pg_temp.id('dc'), 'audio');
select pg_temp.as_member('1');
select public.join_meeting(pg_temp.id('c6'));
select public.block_member('b1000000-0000-4000-8000-000000000002');
select is(pg_temp.status('c6'), 'ended', 'M-6: a block ends the call at once');
select throws_ok(format($$select public.start_direct_call('%s', 'audio')$$, pg_temp.id('dc')), '42501', null, 'M-6: no calls while blocked (blocker)');
select pg_temp.as_member('2');
select throws_ok(format($$select public.start_direct_call('%s', 'audio')$$, pg_temp.id('dc')), '42501', null, 'M-6: no calls while blocked (blocked)');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('c6')), '42501', null, 'M-6: no way back in');
select pg_temp.as_member('1');
select public.unblock_member('b1000000-0000-4000-8000-000000000002');

-- ---------------------------------------------------------------------------------------------- Pod meetings
select pg_temp.as_member('3');
select throws_ok(format($$select public.start_pod_meeting('%s', 'video')$$, pg_temp.id('pod')), 'P0002', null, 'an outsider cannot start a meeting in a Pod');
select throws_ok(format($$select public.get_pod_meetings('%s')$$, pg_temp.id('pod')), 'P0002', null, '... nor see its meetings');
select pg_temp.as_member('1');
select throws_ok(format($$select public.start_pod_meeting('%s', 'video', null, array['b1000000-0000-4000-8000-000000000003']::uuid[])$$, pg_temp.id('pod')),
  '22023', null, 'only current members can be invited');
select throws_ok(format($$select public.schedule_pod_meeting('%s', 'Later', null, now() - interval '1 hour', 30, 'video')$$, pg_temp.id('pod')), '22023', null, 'not in the past');
insert into ids select 'm1', public.start_pod_meeting(pg_temp.id('pod'), 'video', 'Sketch review');
select pg_temp.as_member('2');
select is(pg_temp.upd('started'), pg_temp.id('m1')::text, 'the members are told it started');
select is(public.start_pod_meeting(pg_temp.id('pod'), 'audio'), pg_temp.id('m1'), 'one meeting at a time: starting finds the one that is on');
insert into ids select 'p2', pg_temp.me(public.join_meeting(pg_temp.id('m1')));
select throws_ok(format($$select public.end_meeting('%s')$$, pg_temp.id('m1')), '42501', null, 'a member who did not set it up cannot end it for everyone');
select pg_temp.as_member('3');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('m1')), 'P0002', null, 'an outsider cannot join');
insert into ids select 'rc', public.request_to_join(pg_temp.id('pod'), null, 'builder');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('m1')), 'P0002', null, '... nor while their request waits');
select pg_temp.as_member('4');
insert into ids select 'rd', public.request_to_join(pg_temp.id('pod'), null, 'builder');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('rd'), true);
select pg_temp.as_member('4');
select is(public.join_meeting(pg_temp.id('m1')) ->> 'status', 'live', 'someone who has just joined the Pod may come in, uninvited');

-- A member leaves the Pod during the meeting.
select pg_temp.as_member('2');
select public.leave_pod(pg_temp.id('pod'));
select throws_ok(format($$select public.meeting_beat('%s')$$, pg_temp.id('m1')), 'P0002', null, 'a former member is out');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('m1')), 'P0002', null, '... cannot come back');
select is(public.get_call_updates(), '[]'::jsonb, '... and is told nothing more');
select is(public.get_room_cleanup() -> 'remove' -> 0 ->> 'participant_id', pg_temp.id('p2')::text, '... and the app is told to remove their place');
select pg_temp.as_member('1');
select is(public.meeting_beat(pg_temp.id('m1')) -> 'remove', jsonb_build_array(pg_temp.id('p2')), '... as is everyone who stays, on each heartbeat');
reset role;
update private.meeting_participants set first_joined_at = now() - interval '4 hours', left_at = now() - interval '3 hours' where id = pg_temp.id('p2');
set local role authenticated;
select is(public.meeting_beat(pg_temp.id('m1')) -> 'remove', jsonb_build_array(pg_temp.id('p2')), '... for as long as the meeting is on, not only at first');
select ok(public.meeting_beat(pg_temp.id('m1'))::text like '%A former member%', '... and they show as "A former member"');

-- Follow-up tasks, end, attendance.
select isnt(public.add_meeting_task(pg_temp.id('m1'), 'Redraw the map key', 'b1000000-0000-4000-8000-000000000004', null), null, 'a follow-up task');
select throws_ok(format($$select public.add_meeting_task('%s', 'x', 'b1000000-0000-4000-8000-000000000002', null)$$, pg_temp.id('m1')), '22023', null, '... only for a current member');
select ok(exists (select 1 from jsonb_array_elements(public.get_workspace(pg_temp.id('pod')) -> 'tasks') t where t ->> 'title' = 'Redraw the map key'),
  '... is an ordinary task in the workspace');
select public.end_meeting(pg_temp.id('m1'));
select is(public.get_pod_meetings(pg_temp.id('pod')) -> 'history' -> 0 ->> 'status', 'ended', 'the Founder ends it; it is in the history');
select is((select count(*)::int from jsonb_array_elements(public.get_pod_meetings(pg_temp.id('pod')) -> 'history' -> 0 -> 'participants') p where (p ->> 'attended')::boolean),
  3, '... with who came');
select is(public.get_pod_meetings(pg_temp.id('pod')) -> 'history' -> 0 -> 'tasks' -> 0 ->> 'title', 'Redraw the map key', '... and its follow-up');

-- Planned meetings.
insert into ids select 'm2', public.schedule_pod_meeting(pg_temp.id('pod'), 'Weekly', 'Agenda', now() + interval '1 day', 30, 'video');
select throws_ok(format($$select public.join_meeting('%s')$$, pg_temp.id('m2')), '55000', null, 'a planned meeting is not open a day ahead');
select pg_temp.as_member('4');
select public.respond_to_meeting(pg_temp.id('m2'), true);
select is((select p ->> 'response' from jsonb_array_elements(public.get_pod_meetings(pg_temp.id('pod')) -> 'upcoming' -> 0 -> 'participants') p where (p ->> 'is_me')::boolean),
  'accepted', 'an invitation is accepted');
select throws_ok(format($$select public.end_meeting('%s')$$, pg_temp.id('m2')), '42501', null, 'an invited member cannot cancel it');
reset role;
update private.meetings set scheduled_for = now() + interval '5 minutes' where id = pg_temp.id('m2');
set local role authenticated;
select is(pg_temp.upd('soon'), pg_temp.id('m2')::text, 'told shortly before it starts');
select is(public.join_meeting(pg_temp.id('m2')) ->> 'status', 'live', '... and it opens 10 minutes before');
select public.leave_meeting(pg_temp.id('m2'));
select is(pg_temp.status('m2'), 'ended', 'when the last person leaves, it is over');
select pg_temp.as_member('1');
insert into ids select 'm3', public.schedule_pod_meeting(pg_temp.id('pod'), 'Cancelled one', null, now() + interval '2 days', 30, 'audio');
select public.end_meeting(pg_temp.id('m3'));
select is(pg_temp.status('m3'), 'cancelled', 'the organiser cancels a planned meeting');

-- ---------------------------------------------------------------------------------------- closing, deletion, audit
insert into ids select 'dd', public.start_direct('b1000000-0000-4000-8000-000000000004');
select pg_temp.as_member('4');
select public.request_account_closure(null);
select pg_temp.as_member('1');
select throws_ok(format($$select public.start_direct_call('%s', 'audio')$$, pg_temp.id('dd')), '42501', null, 'L3: no calls to an account that is closing');
reset role;
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000004';
select is((select count(*)::int from private.meeting_participants where member_id = 'b1000000-0000-4000-8000-000000000004'), 0, 'R-26: attendance goes with the account');
select ok(not exists (select 1 from audit.events where metadata::text ~* 'sketch|agenda|weekly'), 'no meeting text in the audit trail');

select * from finish();
rollback;
