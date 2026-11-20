-- Fa: messaging and block (20261201120000; F spec v1 §3, §4). One transaction, rolled back.
-- A (…0001) Founder; B (…0002) Pod member; C (…0003) not in the Pod; D (…0004) joins later;
-- L (…0009) Guild lead with a verified, bound TOTP factor (aal2).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(38);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
              'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000004');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('fa000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'fa test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('fa000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('fa000000-0000-4000-8000-0000000000a9', 'fa000000-0000-4000-8000-0000000000f9');

create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.conv(l text) returns jsonb language sql as $$ select public.get_conversation((select id from ids where label = l)) $$;
grant execute on all functions in schema pg_temp to authenticated;

-- A Pod with A (Founder) and B, through the E2a functions.
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'pod', public.create_pod('Maps', 'Build a city map app for screen readers.', array['design'], 4, '3-6', 'weekly');
select pg_temp.as_member('2');
insert into ids select 'rb', public.request_to_join(pg_temp.id('pod'), null, 'learner');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('rb'), true);

-- ---------------------------------------------------------------------------------------------- shape
reset role;
select ok(not has_table_privilege('authenticated', 'private.messages', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.conversations', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.blocks', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.message_reads', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'private.messages', 'SELECT')
          and not has_table_privilege('anon', 'private.messages', 'SELECT'),
  'M-8: no API role reads or writes conversations, messages, reads or blocks directly');
select ok(not exists (select 1 from unnest(array['get_inbox()', 'get_messageable_members()', 'start_direct(uuid)',
            'get_conversation(uuid, bigint)', 'send_message(uuid, text)', 'mark_read(uuid, bigint)', 'block_member(uuid)',
            'unblock_member(uuid)', 'get_my_blocks()']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE')),
  'shape: the nine messaging functions are for signed-in members only');

-- ------------------------------------------------------------------------------------------ Pod conversation
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'pc', (public.get_inbox() -> 0 ->> 'conversation_id')::uuid;
select is(public.get_inbox() -> 0 ->> 'title', 'Maps', 'M-2: the Pod conversation is in the Founder''s Inbox');
select is(public.send_message(pg_temp.id('pc'), 'Hello zebra'), 1::bigint, 'M-4: messages are numbered in order');
select pg_temp.as_member('2');
select is(public.send_message(pg_temp.id('pc'), 'Hi from B'), 2::bigint, 'M-2: a member writes to the Pod conversation');
select is((select string_agg(m ->> 'seq' || ':' || (m ->> 'body'), ',') from jsonb_array_elements(pg_temp.conv('pc') -> 'messages') m),
  '1:Hello zebra,2:Hi from B', 'M-4: members read the messages in order');

select pg_temp.as_member('3');
select throws_ok(format($$select public.get_conversation('%s')$$, pg_temp.id('pc')), 'P0002', null, 'M-8: a non-member gets "not found"');
select throws_ok(format($$select public.send_message('%s', 'x')$$, pg_temp.id('pc')), 'P0002', null, 'M-8: ... and cannot send');
select is(public.get_inbox(), '[]'::jsonb, 'M-8: a non-member''s Inbox shows nothing of the Pod');
select pg_temp.as_member('9', 'aal2');
select throws_ok(format($$select public.get_conversation('%s')$$, pg_temp.id('pc')), 'P0002', null,
  '8.10-1: a Guild lead at aal2 reads 0 messages of a conversation they are not in');

select pg_temp.as_member('1');
select is((public.get_inbox() -> 0 ->> 'unread')::int, 1, 'M-4: unread counts the other member''s messages only');
select public.mark_read(pg_temp.id('pc'), 2);
select is((public.get_inbox() -> 0 ->> 'unread')::int, 0, 'M-4: reading clears it');
select throws_ok(format($$select public.send_message('%s', '   ')$$, pg_temp.id('pc')), '23502', null, 'M-3: an empty message is refused');
select throws_ok(format($$select public.send_message('%s', repeat('x', 2001))$$, pg_temp.id('pc')), '23514', null, 'M-3: at most 2,000 characters');

-- ------------------------------------------------------------------------------------------------- direct
select throws_ok($$select public.start_direct('b1000000-0000-4000-8000-000000000003')$$, '42501', null,
  'R-21: no direct conversation with someone who shares no Pod');
select is((select string_agg(p ->> 'member_id', ',') from jsonb_array_elements(public.get_messageable_members()) p),
  'b1000000-0000-4000-8000-000000000002', 'R-21: only Pod-mates are offered');
insert into ids select 'dc', public.start_direct('b1000000-0000-4000-8000-000000000002');
select is(public.start_direct('b1000000-0000-4000-8000-000000000002'), pg_temp.id('dc'), 'M-2: one direct conversation per pair');
select pg_temp.as_member('2');
select lives_ok(format($$select public.send_message('%s', 'Direct hello')$$, pg_temp.id('dc')), 'M-2: the other member replies');
select pg_temp.as_member('3');
select throws_ok(format($$select public.get_conversation('%s')$$, pg_temp.id('dc')), 'P0002', null, 'M-8: a third member cannot read a direct conversation');

reset role;
select throws_ok(format($$update private.messages set body = 'edited' where conversation_id = '%s'$$, pg_temp.id('pc')), '42501', null,
  'R-21: a message is never edited, even by the database owner');
select throws_ok(format($$delete from private.messages where conversation_id = '%s'$$, pg_temp.id('pc')), '42501', null,
  'R-21: ... nor deleted');

-- -------------------------------------------------------------------------------------------------- block
set local role authenticated;
select pg_temp.as_member('2');
select lives_ok($$select public.block_member('b1000000-0000-4000-8000-000000000001')$$, 'M-6: B blocks A');
select pg_temp.as_member('1');
select throws_ok(format($$select public.send_message('%s', 'Still there?')$$, pg_temp.id('dc')), '42501', null, 'M-6: the blocked member cannot send directly');
select is(pg_temp.conv('dc') ->> 'i_blocked', 'false', 'M-6: the blocked member is not told who blocked whom');
select lives_ok(format($$select public.send_message('%s', 'Pod update')$$, pg_temp.id('pc')), 'M-6: Pod conversations are not affected');
select pg_temp.as_member('2');
select throws_ok(format($$select public.send_message('%s', 'x')$$, pg_temp.id('dc')), '42501', null, 'M-6: blocking stops both directions');
select is((select actor from public.access_log_entries where action = 'member.blocked'), 'you', 'M-6: the block is in the blocker''s access log');
select pg_temp.as_member('1');
select is((select count(*)::int from public.access_log_entries where action like 'member.%block%'), 0, 'M-6: ... and not in the blocked member''s');
select throws_ok($$select public.block_member('b1000000-0000-4000-8000-000000000003')$$, 'P0002', null, 'M-6: no blocking strangers (no shared Pod or conversation)');
select pg_temp.as_member('2');
select public.unblock_member('b1000000-0000-4000-8000-000000000001');
select pg_temp.as_member('1');
select lives_ok(format($$select public.send_message('%s', 'Thanks')$$, pg_temp.id('dc')), 'M-6: after unblocking, direct messages work again');

-- ------------------------------------------------------------------------------------------ leaving (M-2)
select pg_temp.as_member('2');
select public.leave_pod(pg_temp.id('pod'));
select throws_ok(format($$select public.get_conversation('%s')$$, pg_temp.id('pc')), 'P0002', null, 'M-2: a former member loses the Pod conversation');
select pg_temp.as_member('1');
select is((select m ->> 'sender' from jsonb_array_elements(pg_temp.conv('pc') -> 'messages') m where m ->> 'seq' = '2'), 'A former member',
  'M-2: their past messages stay, shown as "A former member"');
select is(pg_temp.conv('dc') ->> 'can_send', 'false', 'R-21: with no shared Pod, nothing new can be sent directly');
select is(jsonb_array_length(pg_temp.conv('dc') -> 'messages'), 2, 'M-2: ... and the history stays readable');

-- -------------------------------------------------------------------------------------------- limits (M-5)
reset role;
insert into private.messages (conversation_id, seq, sender_id, body)
select pg_temp.id('pc'), 1000 + n, 'b1000000-0000-4000-8000-000000000001', 'Bulk ' || n from generate_series(1, 20) n;
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok(format($$select public.send_message('%s', 'One too many')$$, pg_temp.id('pc')), '54000', null, 'M-5: at most 20 messages a minute');
reset role;
insert into private.conversations (kind, member_a, member_b, created_by)
select 'direct', a.id, b.id, 'b1000000-0000-4000-8000-000000000001'::uuid
from (values (5), (6), (7), (8)) x(n)
join lateral (select format('b1000000-0000-4000-8000-%s', lpad(x.n::text, 12, '0'))::uuid id) a on true
join lateral (select format('b1000000-0000-4000-8000-%s', lpad(y.n::text, 12, '0'))::uuid id from (values (9), (10)) y(n)) b on true
union all
select 'direct', 'b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000001'
union all
select 'direct', 'b1000000-0000-4000-8000-000000000007', 'b1000000-0000-4000-8000-000000000008', 'b1000000-0000-4000-8000-000000000001';
set local role authenticated;
select pg_temp.as_member('4');
insert into ids select 'rd', public.request_to_join(pg_temp.id('pod'), null, 'builder');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('rd'), true);
select throws_ok($$select public.start_direct('b1000000-0000-4000-8000-000000000004')$$, '54000', null, 'M-5: at most 10 new direct conversations a day');

-- ---------------------------------------------------------------------------------------------------- audit
reset role;
select ok(not exists (select 1 from audit.events where metadata::text ~* 'zebra|hello|bulk' or coalesce(reason, '') ~* 'zebra|hello'),
  '8.6-7: no message text in any audit event');
select is((select count(*)::int from audit.events where action like 'message%' or action like 'conversation%'), 0,
  'M-8: sending is not audited (content, not a consequential action)');

select * from finish();
rollback;
