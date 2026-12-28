-- Communication upgrade: voice notes (20261227120000, 20261228090000). One transaction, rolled back.
-- A (…0001) Founder; B (…0002) Pod member; C (…0003) not in the Pod; S (…0007) safety reviewer with a bound TOTP factor.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(45);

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
-- Storage names what it is doing before it asks the policies; these do the same as an upload and a download.
create function pg_temp.store(l text, op text default 'storage.object.upload') returns void language sql as $$
  select set_config('storage.operation', op, true);
  insert into storage.objects (bucket_id, name, metadata) values ('voice-notes', pg_temp.id(l)::text, '{"mimetype":"audio/webm","size":9000}')
$$;
create function pg_temp.files(l text, op text default 'storage.object.get_authenticated') returns int language sql as $$
  select set_config('storage.operation', op, true);
  select count(*)::int from storage.objects where bucket_id = 'voice-notes' and name = pg_temp.id(l)::text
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
select is((select format('%s %s %s', public, file_size_limit, array_to_string(allowed_mime_types, ',')) from storage.buckets where id = 'voice-notes'),
  'f 4000000 audio/webm,audio/ogg,audio/mp4', 'the bucket is private, 4 MB at most, three audio formats only');
select ok(not has_table_privilege('authenticated', 'private.voice_notes', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'private.voice_notes', 'SELECT')
          and not has_table_privilege('authenticated', 'private.voice_erasures', 'SELECT, INSERT, UPDATE, DELETE'),
  'no API role reaches the voice-note tables');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
           and (roles && array['anon', 'public']::name[] or cmd in ('UPDATE', 'ALL'))), 0, 'no file policy for visitors, and none that changes a file');

-- ---------------------------------------------------------------------------------------------- sending
set local role authenticated;
select pg_temp.as_member('3');
select throws_ok(format($$select public.begin_voice_note('%s')$$, pg_temp.id('pc')), 'P0002', null, 'an outsider cannot begin a note in the Pod conversation');
select throws_ok(format($$select public.begin_voice_note('%s')$$, pg_temp.id('dc')), 'P0002', null, '... nor in a direct one');
select pg_temp.as_member('1');
insert into ids select 'v1', public.begin_voice_note(pg_temp.id('pc'));
select throws_ok(format($$select public.send_voice_note('%s', 4000, '{1,50,100}')$$, pg_temp.id('v1')), '55000', null, 'a note without its file is not sent');
select pg_temp.as_member('2');
select throws_ok($$select pg_temp.store('v1')$$, '42501', null, 'another member cannot store a file for my note');
select pg_temp.as_member('1');
select throws_ok($$select pg_temp.store('v1', 'storage.object.sign_upload_url')$$, '42501', null, 'nobody makes an upload link, not even the sender: it would outlive their right to send');
select throws_ok($$select pg_temp.store('v1', '')$$, '42501', null, '... nor stores a file when the operation is not named');
select set_config('storage.operation', 'storage.object.upload', true);
select throws_ok($$insert into storage.objects (bucket_id, name) values ('voice-notes', gen_random_uuid()::text)$$, '42501', null, 'no file without a note');
select lives_ok($$select pg_temp.store('v1')$$, 'the sender stores the file');
select is(pg_temp.files('v1'), 0, 'nobody can listen before it is sent, not even the sender');
select throws_ok(format($$select public.send_voice_note('%s', 400000, '{1}')$$, pg_temp.id('v1')), '23514', null, 'too long is refused');
select throws_ok(format($$select public.send_voice_note('%s', 4000, '{1,101}')$$, pg_temp.id('v1')), '23514', null, 'a malformed waveform is refused');
select is(public.send_voice_note(pg_temp.id('v1'), 4000, '{1,50,100}'), 1::bigint, 'sent as message 1');
select throws_ok(format($$select public.send_voice_note('%s', 4000, '{1}')$$, pg_temp.id('v1')), '55000', null, 'sent once only');

-- ---------------------------------------------------------------------------------------------- listening
select pg_temp.as_member('2');
select is(public.get_conversation(pg_temp.id('pc')) -> 'messages' -> 0 -> 'voice' ->> 'duration_ms', '4000', 'the other member sees the note and its length');
select is(public.get_inbox() -> 0 ->> 'unread', '1', 'it counts as unread, like any message');
select is(pg_temp.files('v1'), 1, 'and may listen');
select is(pg_temp.files('v1', 'object.get_authenticated_info'), 1, '... also by the name hosted Storage gives a download');
select is(pg_temp.files('v1', op), 0, format('... but only by a download as themselves: "%s" finds nothing', op))
  from unnest(array['storage.object.sign', 'storage.object.sign_many', 'storage.object.list', 'storage.object.copy', 'storage.s3.object.get', '']) op;
set local storage.allow_delete_query = 'true'; -- as the Storage service does, so that the policy itself is what answers
select is_empty(format($$delete from storage.objects where name = '%s' returning name$$, pg_temp.id('v1')), 'nobody deletes a sent note''s file');
set local storage.allow_delete_query = 'false';
select is_empty(format($$update storage.objects set name = 'x' where name = '%s' returning name$$, pg_temp.id('v1')), 'nor changes it');
select pg_temp.as_member('3');
select is(pg_temp.files('v1'), 0, 'an outsider cannot listen');

-- ------------------------------------------------------------------------------------------- report (Fb, F4)
select pg_temp.as_member('2');
insert into ids select 'rep', public.report_message((public.get_conversation(pg_temp.id('pc')) -> 'messages' -> 0 ->> 'message_id')::uuid, 'safety', null);
select pg_temp.as_member('1');
insert into ids select 'v2', public.begin_voice_note(pg_temp.id('pc'));
select pg_temp.store('v2');
select public.send_voice_note(pg_temp.id('v2'), 3000, '{5}');
reset role;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('fa000000-0000-4000-8000-0000000000f7', 'b1000000-0000-4000-8000-000000000007', 'voice test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('fa000000-0000-4000-8000-0000000000a7', 'b1000000-0000-4000-8000-000000000007', 'guild_safety_reviewer');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('fa000000-0000-4000-8000-0000000000a7', 'fa000000-0000-4000-8000-0000000000f7');
set local role authenticated;
select pg_temp.as_member('7', 'aal2');
select is(pg_temp.files('v1'), 0, 'a safety reviewer hears nothing that is not assigned to them');
reset role;
update private.reports set status = 'assigned', assigned_to = 'b1000000-0000-4000-8000-000000000007', assigned_at = now() where id = pg_temp.id('rep');
set local role authenticated;
select is(pg_temp.files('v1'), 1, 'the assigned reviewer may listen to the reported note');
select is(public.get_assigned_report(pg_temp.id('rep')) -> 'message' -> 'voice' ->> 'note_id', pg_temp.id('v1')::text, '... and is given it');
select is(pg_temp.files('v2'), 0, 'F4: ... and to nothing else in the conversation');
select pg_temp.as_member('7', 'aal1');
select is(pg_temp.files('v1'), 0, '... and not without their authenticator app');
select pg_temp.as_member('7', 'aal2');
select public.close_report(pg_temp.id('rep'), 'no_action', null);
select is(pg_temp.files('v1'), 0, '... and not once the report is closed');

-- --------------------------------------------------------------------------------------- block, leaving, erasing
select pg_temp.as_member('2');
insert into ids select 'v3', public.begin_voice_note(pg_temp.id('dc'));
select pg_temp.store('v3');
select public.block_member('b1000000-0000-4000-8000-000000000001');
select throws_ok(format($$select public.send_voice_note('%s', 4000, '{1}')$$, pg_temp.id('v3')), '42501', null, 'M-6: a block stops a note already recorded');
select throws_ok(format($$select public.begin_voice_note('%s')$$, pg_temp.id('dc')), '42501', null, '... and new ones, for the blocker');
select pg_temp.as_member('1');
select throws_ok(format($$select public.begin_voice_note('%s')$$, pg_temp.id('dc')), '42501', null, '... and for the blocked member');
select pg_temp.as_member('2');
select public.leave_pod(pg_temp.id('pod'));
select is(pg_temp.files('v1'), 0, 'M-2: a former Pod member can no longer listen');
select throws_ok(format($$select public.begin_voice_note('%s')$$, pg_temp.id('pc')), 'P0002', null, '... nor send');
reset role;
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000001';
select ok(exists (select 1 from private.voice_erasures where object_name = pg_temp.id('v1')::text)
          and not exists (select 1 from private.voice_notes where id = pg_temp.id('v1')), 'R-26: an erased account''s notes are gone and their files queued');
set local role authenticated;
select is(pg_temp.files('v1'), 0, '... no one can listen to a queued file');
select is(pg_temp.files('v1', 'storage.object.get_authenticated'), 0, '... not through a download');
select is(pg_temp.files('v1', 'storage.object.sign'), 0, '... nor through a link');
select is(pg_temp.files('v1', 'storage.object.delete_many'), 1, '... only a delete request finds it');

select * from finish();
rollback;
