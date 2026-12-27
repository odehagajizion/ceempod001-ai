-- Communication upgrade, part 1: voice notes (docs/phase2/COMMS_1_PLAN.md).
--
-- A voice note IS a message (kind of body: the fixed text 'Voice note') with one private audio file. So everything that
-- holds for messages holds for it: who may send and read (private.can_send, private.can_read_conversation), numbering,
-- unread counts, limits (M-5), reports (Fb), "never edited or deleted" (R-21) and account deletion (R-26).
--
-- The file is in the PRIVATE bucket 'voice-notes'. There is no public address and no privileged key: the app stores and
-- reads files as the signed-in member, and the policies below decide. The object's name is the note's random id.
--   store    only the sender, only for a note they just began, only while they may send in that conversation
--   read     only people who may read the conversation NOW (a former Pod member loses access), and the safety reviewer
--            assigned to a report about that one message, while it is assigned (F4: exactly the reported message)
--   change   nobody
--   delete   nobody, except files whose note is already gone (private.voice_erasures)

-- ------------------------------------------------------------------------------------------------ tables
create table private.voice_notes (
  id uuid primary key default gen_random_uuid(),  -- also the object's name
  conversation_id uuid not null references private.conversations (id) on delete cascade,
  sender_id uuid not null references public.members (id) on delete cascade,
  message_id uuid unique references private.messages (id) on delete cascade,  -- null until sent
  duration_ms int check (duration_ms between 500 and 301000),
  waveform smallint[] check (cardinality(waveform) between 1 and 64 and 0 <= all (waveform) and 100 >= all (waveform)),
  created_at timestamptz not null default now(),
  check ((message_id is null) = (duration_ms is null)),
  check ((message_id is null) = (waveform is null))
);
create index voice_notes_sender on private.voice_notes (sender_id, created_at);
create index voice_notes_conversation on private.voice_notes (conversation_id);

-- Files whose note is gone (never sent, or erased with an account, a Pod or a conversation) and still to be deleted.
-- SQL cannot delete a stored file, so the app does, through the Storage API (take_voice_erasures). A random id only.
create table private.voice_erasures (
  object_name text primary key,
  queued_at timestamptz not null default now()
);

alter table private.voice_notes enable row level security;
alter table private.voice_erasures enable row level security;
revoke all on private.voice_notes, private.voice_erasures from public, anon, authenticated, service_role;

create function private.queue_voice_erasure() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into private.voice_erasures (object_name) values (old.id::text) on conflict do nothing;
  return old;
end $$;
revoke all on function private.queue_voice_erasure() from public, anon, authenticated, service_role;
create trigger voice_notes_erasure after delete on private.voice_notes
  for each row execute function private.queue_voice_erasure();

-- ------------------------------------------------------------------------------------- the bucket and policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-notes', 'voice-notes', false, 4000000, array['audio/webm', 'audio/ogg', 'audio/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Policies run as the member, so their helpers live in authz (B2) and take the member from auth.uid().
create function authz.can_store_voice(p_name text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.voice_notes v join private.conversations c on c.id = v.conversation_id
                 where v.id::text = p_name and v.sender_id = auth.uid() and v.message_id is null
                   and v.created_at > now() - interval '10 minutes' and private.can_send(c, auth.uid()))
$$;

create function authz.can_hear_voice(p_name text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.voice_notes v join private.conversations c on c.id = v.conversation_id
                 where v.id::text = p_name and v.message_id is not null
                   and (private.can_read_conversation(c, auth.uid())
                        or (authz.has_role('guild_safety_reviewer')
                            and exists (select 1 from private.reports r where r.message_id = v.message_id
                                        and r.status = 'assigned' and r.assigned_to = auth.uid()))))
$$;

-- True only inside a delete request: Storage looks a file up before deleting it, and names the operation itself (the
-- caller cannot set it). So an erased note's file can be deleted by anyone signed in and listened to by no one.
create function authz.can_erase_voice(p_name text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and coalesce(current_setting('storage.operation', true), '') in ('storage.object.delete', 'storage.object.delete_many',
                                                                      'object.delete', 'object.delete_many')
     and exists (select 1 from private.voice_erasures e where e.object_name = p_name)
$$;

do $$
declare
  f text;
begin
  foreach f in array array['authz.can_store_voice(text)', 'authz.can_hear_voice(text)', 'authz.can_erase_voice(text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

create policy voice_notes_store on storage.objects for insert to authenticated
  with check (bucket_id = 'voice-notes' and authz.can_store_voice(name));
create policy voice_notes_hear on storage.objects for select to authenticated
  using (bucket_id = 'voice-notes' and (authz.can_hear_voice(name) or authz.can_erase_voice(name)));
create policy voice_notes_erase on storage.objects for delete to authenticated
  using (bucket_id = 'voice-notes' and authz.can_erase_voice(name));

-- ------------------------------------------------------------------------------------------------ sending
-- Step 1: reserve a note. Its id is the name the file must have. Refused exactly when a message would be.
create function public.begin_voice_note(p_conversation uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
  new_id uuid;
begin
  if not private.can_send(c, me) then
    raise exception 'you cannot send messages in this conversation' using errcode = '42501';
  end if;
  perform 1 from public.members m where m.id = me for update;  -- one at a time, so the limits hold
  if (select count(*) from private.voice_notes where sender_id = me and created_at > now() - interval '10 minutes') >= 20
     or (select count(*) from private.voice_notes where sender_id = me and created_at > now() - interval '1 day') >= 100 then
    raise exception 'voice note limit reached' using errcode = '54000';
  end if;
  insert into private.voice_notes (conversation_id, sender_id) values (c.id, me) returning id into new_id;
  return new_id;
end $$;

-- Step 2, after the file is stored: send it as a message. Same rules and limits as send_message (Fa).
create function public.send_voice_note(p_note uuid, p_duration_ms int, p_waveform smallint[]) returns bigint
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  v private.voice_notes;
  c private.conversations;
  n bigint;
  m uuid;
begin
  select * into v from private.voice_notes where id = p_note for update;
  if me is null or not found or v.sender_id <> me then
    raise exception 'no such voice note' using errcode = 'P0002';
  end if;
  c := private.conversation_for(v.conversation_id);
  if not private.can_send(c, me) then
    raise exception 'you cannot send messages in this conversation' using errcode = '42501';
  end if;
  if v.message_id is not null then
    raise exception 'this voice note was already sent' using errcode = '55000';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'voice-notes' and o.name = v.id::text) then
    raise exception 'the audio was not stored' using errcode = '55000';
  end if;
  if (select count(*) from private.messages where sender_id = me and sent_at > now() - interval '1 minute') >= 20
     or (select count(*) from private.messages where sender_id = me and sent_at > now() - interval '1 day') >= 300 then
    raise exception 'message limit reached' using errcode = '54000';
  end if;
  update private.conversations set next_seq = next_seq + 1, last_message_at = now() where id = c.id
  returning next_seq - 1 into n;
  insert into private.messages (conversation_id, seq, sender_id, body) values (c.id, n, me, 'Voice note') returning id into m;
  update private.voice_notes set message_id = m, duration_ms = p_duration_ms, waveform = p_waveform where id = v.id;
  insert into private.message_reads (member_id, conversation_id, last_read_seq) values (me, c.id, n)
  on conflict (member_id, conversation_id) do update set last_read_seq = greatest(private.message_reads.last_read_seq, n);
  return n;
end $$;

-- ------------------------------------------------------------------------------------------------ erasing
-- Names (random ids) of files to delete now. Also forgets reservations that were never sent, and entries already done.
create function public.take_voice_erasures() returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  delete from private.voice_notes where message_id is null and created_at < now() - interval '1 hour';
  delete from private.voice_erasures e
   where not exists (select 1 from storage.objects o where o.bucket_id = 'voice-notes' and o.name = e.object_name);
  return coalesce((select jsonb_agg(x.object_name) from (select object_name from private.voice_erasures
                                                         order by queued_at limit 50) x), '[]'::jsonb);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.begin_voice_note(uuid)', 'public.send_voice_note(uuid, integer, smallint[])',
                           'public.take_voice_erasures()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------------------------ reading
create function private.voice_json(p_message uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object('note_id', v.id, 'duration_ms', v.duration_ms, 'waveform', to_jsonb(v.waveform))
  from private.voice_notes v where v.message_id = p_message
$$;
revoke all on function private.voice_json(uuid) from public, anon, authenticated, service_role;

-- As R-26b, plus 'voice' on each message (null for text).
create or replace function public.get_conversation(p_conversation uuid, p_before bigint default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
  page jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('message_id', x.id, 'seq', x.seq, 'body', x.body, 'sent_at', x.sent_at,
                                               'is_me', x.sender_id = me, 'sender', private.sender_name(c, x.sender_id, me),
                                               'voice', private.voice_json(x.id))
                            order by x.seq), '[]'::jsonb)
  into page
  from (select * from private.messages m
        where m.conversation_id = c.id and (p_before is null or m.seq < p_before)
        order by m.seq desc limit 50) x;
  return jsonb_build_object(
    'conversation_id', c.id, 'kind', c.kind,
    'title', case when c.kind = 'pod' then (select p.name from private.pods p where p.id = c.pod_id)
                  else private.direct_title(c, me) end,
    'departed', c.kind = 'direct' and private.other_member(c, me) is null,
    'pod_id', c.pod_id,
    'other_member_id', private.other_member(c, me),
    'i_blocked', c.kind = 'direct' and private.other_member(c, me) is not null
                 and exists (select 1 from private.blocks b where b.blocker_id = me and b.blocked_id = private.other_member(c, me)),
    'can_send', private.can_send(c, me),
    'messages', page,
    'has_more', exists (select 1 from private.messages m where m.conversation_id = c.id
                        and m.seq < coalesce((page -> 0 ->> 'seq')::bigint, 0)));
end $$;

-- As Fb, plus the reported voice note itself, while the report is assigned.
create or replace function public.get_assigned_report(p_report uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_safety_reviewer();
  r private.reports;
  m private.messages;
begin
  select * into r from private.reports where id = p_report;
  if not found or r.assigned_to is distinct from me then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  select * into m from private.messages where id = r.message_id;
  -- Recorded in the reporter's log (the reported member hears only the outcome, R-21); never the text.
  perform private.record_event(me, 'report.message_viewed', r.reporter_id, 'report', r.id, null, '{}');
  return jsonb_build_object(
    'report_id', r.id, 'ref', r.ref, 'category', r.category, 'status', r.status, 'outcome', r.outcome,
    'created_at', r.created_at,
    'message', case when m.id is null then null else jsonb_build_object(
      'body', m.body, 'sent_at', m.sent_at,
      'voice', case when r.status = 'assigned' then private.voice_json(m.id) end,
      'sender', coalesce((select p.display_name from public.profiles p where p.member_id = m.sender_id), 'A Ceempod member')) end,
    'notes', coalesce((select jsonb_agg(jsonb_build_object('author', n.author_role, 'note', n.note, 'created_at', n.created_at)
                                        order by n.created_at)
                       from private.report_notes n where n.report_id = r.id), '[]'::jsonb));
end $$;
