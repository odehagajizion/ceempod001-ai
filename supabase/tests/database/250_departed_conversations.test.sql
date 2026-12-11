-- R-26b Part B: direct conversations after account deletion (20261212130000; DC-1 to DC-7). One transaction, rolled back:
-- the Auth users deleted here come back. G (…0007) founds Pod P; A (…0001), B (…0002), C (…0003) and E (…0005) join it.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(19);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000007');
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into public.profile_visibility (member_id, field, audience) values ('b1000000-0000-4000-8000-000000000001', 'name', 'all_members')
on conflict do nothing;

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.join_pod(n text) returns void language plpgsql as $$
begin
  perform pg_temp.as_member(n);
  insert into ids select 'r' || n, public.request_to_join(pg_temp.id('P'), null, 'learner');
  perform pg_temp.as_member('7');
  perform public.decide_request(pg_temp.id('r' || n), true);
end $$;
create function pg_temp.inbox_row(conv uuid) returns jsonb language sql as $$
  select x from jsonb_array_elements(public.get_inbox()) x where x ->> 'conversation_id' = conv::text
$$;
grant execute on all functions in schema pg_temp to authenticated;

select ok(has_function_privilege('authenticated', 'public.delete_departed_conversation(uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.delete_departed_conversation(uuid)', 'EXECUTE'),
  'shape: deleting a departed conversation is for signed-in members only');

set local role authenticated;
select pg_temp.as_member('7');
insert into ids select 'P', public.create_pod('Bus timetable', 'Turn the town bus timetable into a simple text service.', array['back_end'], 6, '3-6', 'weekly');
select pg_temp.join_pod('1');
select pg_temp.join_pod('2');
select pg_temp.join_pod('3');
select pg_temp.join_pod('5');
select pg_temp.as_member('1');
insert into ids select 'ab', public.start_direct('b1000000-0000-4000-8000-000000000002');
select public.send_message(pg_temp.id('ab'), 'Hello from Ada');
select pg_temp.as_member('2');
select public.send_message(pg_temp.id('ab'), 'Hi, this is B');
insert into ids select 'rep', public.report_message(
  (select (m ->> 'message_id')::uuid from jsonb_array_elements(public.get_conversation(pg_temp.id('ab')) -> 'messages') m where not (m ->> 'is_me')::boolean),
  'conduct', null);
select pg_temp.as_member('3');
insert into ids select 'ce', public.start_direct('b1000000-0000-4000-8000-000000000005');
select public.send_message(pg_temp.id('ce'), 'Hello E');
select pg_temp.as_member('2');
select throws_ok(format($$select public.delete_departed_conversation('%s')$$, pg_temp.id('ab')), '55000', null,
  'DC-4: an ordinary conversation cannot be deleted this way');
reset role;
select throws_ok(format($$update private.conversations set member_a = null where id = '%s'$$, pg_temp.id('ab')), '42501', null,
  'a participant is removed only with their account, never directly');

-- ---------------------------------------------------------------------------------------- A's account goes
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000001';
select is((select count(*)::int from private.conversations where id = pg_temp.id('ab')), 1, 'DC-1: the conversation stays for B');
select ok((select departed_at is not null and (member_a is null or member_b is null) from private.conversations where id = pg_temp.id('ab')),
  '... with A''s side empty, and when that happened');
select is((select string_agg(body, ',') from private.messages where conversation_id = pg_temp.id('ab')), 'Hi, this is B',
  'DC-1: A''s messages are erased; B''s own are kept');
select ok((select message_id is null and conversation_id is not null from private.reports where id = pg_temp.id('rep')),
  'DC-6: the report is kept; the reported message is gone');
set local role authenticated;
select pg_temp.as_member('2');
select is(pg_temp.inbox_row(pg_temp.id('ab')) ->> 'title', 'A former member', 'DC-2: B''s inbox shows "A former member"');
select is(pg_temp.inbox_row(pg_temp.id('ab')) ->> 'departed', 'true', '... marked as departed');
select is(pg_temp.inbox_row(pg_temp.id('ab')) ->> 'can_send', 'false', 'DC-3: nothing can be sent');
-- (B's own messages may still name A: free text the remaining member wrote is kept as written, DC-7.)
select ok(public.get_conversation(pg_temp.id('ab')) ->> 'other_member_id' is null
          and public.get_conversation(pg_temp.id('ab'))::text !~ '(Ada|b1000000-0000-4000-8000-000000000001)',
  'DC-2: no name or id of the departed member anywhere in the conversation');
select throws_ok(format($$select public.send_message('%s', 'Are you there?')$$, pg_temp.id('ab')), '42501', null, 'DC-3: sending is refused');
select pg_temp.as_member('3');
select throws_ok(format($$select public.get_conversation('%s')$$, pg_temp.id('ab')), 'P0002', null, 'nobody else can open it');
select throws_ok(format($$select public.delete_departed_conversation('%s')$$, pg_temp.id('ab')), 'P0002', null, 'nobody else can delete it');
select pg_temp.as_member('2');
select lives_ok(format($$select public.delete_departed_conversation('%s')$$, pg_temp.id('ab')), 'DC-4: B deletes it');
reset role;
select is((select count(*)::int from private.conversations where id = pg_temp.id('ab'))
        + (select count(*)::int from private.messages where conversation_id = pg_temp.id('ab')), 0, '... with B''s own messages');
select is((select count(*)::int from audit.events where action = 'conversation.deleted' and subject_member_id = 'b1000000-0000-4000-8000-000000000002'), 1,
  'the deletion is audited');

-- ------------------------------------------------------------------------------------- both sides leave
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000005';
select is((select count(*)::int from private.conversations where id = pg_temp.id('ce')), 1, 'C keeps the conversation after E leaves');
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000003';
select is((select count(*)::int from private.conversations where id = pg_temp.id('ce')), 0,
  'when the remaining member''s account goes too, the conversation is erased (nobody is left)');

select * from finish();
rollback;
