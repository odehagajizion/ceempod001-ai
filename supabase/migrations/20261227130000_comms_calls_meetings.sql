-- Communication upgrade, part 2: one-to-one calls and Pod meetings (docs/phase2/COMMS_1_PLAN.md).
--
-- Every call and meeting belongs to a conversation, and private.can_send (the rule for sending a message there) decides
-- who may start, join and stay: a current Pod member; or a direct pair who share a Pod, with no block either way and
-- neither account closing. The provider carries sound and video only: it knows a room (the meeting's random id) and an
-- identity (the participant row's random id), never a name, address or account id. Nothing is recorded or transcribed.
--
--   status   scheduled -> live -> ended        a planned Pod meeting (missed: nobody came; cancelled)
--            ringing   -> live -> ended        a direct call (declined; missed: no answer, or the caller hung up)
--            live      -> ended                an instant Pod meeting
-- There is no scheduled job: a call that nobody is in any more is closed the next time anyone looks (settle_meeting).
-- Attendance says who came, never how long or how often (W-7: no per-member counts).

-- ------------------------------------------------------------------------------------------------ tables
create table private.meetings (
  id uuid primary key default gen_random_uuid(),  -- also the provider's room name
  conversation_id uuid not null references private.conversations (id) on delete cascade,
  kind text not null check (kind in ('direct', 'pod')),
  media text not null check (media in ('audio', 'video')),
  title text check (private.line_ok(title, 80)),
  description text check (private.text_ok(description, 500)),
  status text not null check (status in ('scheduled', 'ringing', 'live', 'ended', 'declined', 'missed', 'cancelled')),
  created_by uuid references public.members (id) on delete set null,
  scheduled_for timestamptz,
  planned_minutes smallint check (planned_minutes in (15, 30, 45, 60, 90, 120)),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  check (kind = 'pod' or (title is null and description is null and scheduled_for is null and status not in ('scheduled', 'cancelled'))),
  check (kind = 'direct' or status not in ('ringing', 'declined')),
  check ((scheduled_for is null) = (planned_minutes is null)),
  check (status <> 'scheduled' or scheduled_for is not null),
  check (status <> 'live' or started_at is not null),
  check ((status in ('scheduled', 'ringing', 'live')) = (ended_at is null))
);
create unique index meetings_one_open on private.meetings (conversation_id) where status in ('ringing', 'live');
create index meetings_conversation on private.meetings (conversation_id, created_at desc);
create index meetings_creator on private.meetings (created_by, created_at);

create table private.meeting_participants (
  id uuid primary key default gen_random_uuid(),  -- also the identity given to the provider
  meeting_id uuid not null references private.meetings (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  invited boolean not null,
  response text not null default 'invited' check (response in ('invited', 'accepted', 'declined')),
  first_joined_at timestamptz,
  last_seen_at timestamptz,
  left_at timestamptz,
  missed_seen_at timestamptz,  -- when the member saw that they missed this call
  unique (meeting_id, member_id),
  check (first_joined_at is not null or (last_seen_at is null and left_at is null))
);
create index meeting_participants_member on private.meeting_participants (member_id);

-- Follow-up work goes into the Pod's own tasks (E2b); a task can say which meeting it came from.
alter table private.pod_tasks add column meeting_id uuid references private.meetings (id) on delete set null;
create index pod_tasks_meeting on private.pod_tasks (meeting_id) where meeting_id is not null;

alter table private.meetings enable row level security;
alter table private.meeting_participants enable row level security;
revoke all on private.meetings, private.meeting_participants from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ helpers
-- In the call now: joined, not left, and heard from in the last 45 seconds (the app reports every 15).
create function private.is_present(p private.meeting_participants) returns boolean
  language sql stable set search_path = '' as $$
  select p.first_joined_at is not null and p.left_at is null and p.last_seen_at > now() - interval '45 seconds'
$$;

create function private.conversation_of(p_meeting private.meetings) returns private.conversations
  language sql stable set search_path = '' as $$
  select c from private.conversations c where c.id = p_meeting.conversation_id
$$;

-- Closes what is over: a call nobody answered in 45 seconds; a direct call with one side gone for 75 seconds or no
-- longer allowed; a Pod meeting with nobody in it for 2 minutes; a planned meeting nobody came to within its time and an hour.
create function private.settle_meeting(p_meeting uuid) returns void
  language plpgsql set search_path = '' as $$
declare
  m private.meetings;
  c private.conversations;
  last_seen timestamptz;
begin
  select * into m from private.meetings where id = p_meeting and status in ('scheduled', 'ringing', 'live') for update;
  if not found then
    return;
  end if;
  c := private.conversation_of(m);
  if m.status = 'scheduled' then
    if m.scheduled_for + make_interval(mins => m.planned_minutes + 60) < now() then
      update private.meetings set status = 'missed', ended_at = now() where id = m.id;
    end if;
    return;
  end if;
  if m.status = 'ringing' then
    if m.created_at < now() - interval '45 seconds' or not coalesce(private.can_send(c, m.created_by), false) then
      update private.meetings set status = 'missed', ended_at = now() where id = m.id;
    end if;
    return;
  end if;
  if (m.kind = 'direct' and (not coalesce(private.can_send(c, c.member_a), false)
                             or (select count(*) from private.meeting_participants p where p.meeting_id = m.id
                                 and p.left_at is null and p.last_seen_at > now() - interval '75 seconds') < 2))
     or (m.kind = 'pod' and not exists (select 1 from private.meeting_participants p where p.meeting_id = m.id
                                        and p.left_at is null and p.last_seen_at > now() - interval '2 minutes')) then
    select max(coalesce(p.left_at, p.last_seen_at)) into last_seen from private.meeting_participants p where p.meeting_id = m.id;
    update private.meetings set status = 'ended', ended_at = greatest(m.started_at, coalesce(last_seen, now())) where id = m.id;
  end if;
end $$;

create function private.settle_conversation(p_conversation uuid) returns void
  language plpgsql set search_path = '' as $$
declare
  x uuid;
begin
  for x in select id from private.meetings where conversation_id = p_conversation and status in ('scheduled', 'ringing', 'live') loop
    perform private.settle_meeting(x);
  end loop;
end $$;

-- The meeting, settled, if the signed-in member may read its conversation; otherwise "not found" (M-8).
create function private.meeting_for(p_meeting uuid) returns private.meetings
  language plpgsql set search_path = '' as $$
declare
  m private.meetings;
begin
  select * into m from private.meetings where id = p_meeting;
  if not found or not private.can_read_conversation(private.conversation_of(m), auth.uid()) then
    raise exception 'no such meeting' using errcode = 'P0002';
  end if;
  perform private.settle_meeting(m.id);
  select * into m from private.meetings where id = p_meeting;
  return m;
end $$;

-- A Pod's conversation is made on first look (Fa); a meeting may come before that. Members only.
create function private.pod_conversation(p_pod uuid) returns private.conversations
  language plpgsql set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
  c private.conversations;
begin
  insert into private.conversations (kind, pod_id) values ('pod', p_pod) on conflict (pod_id) do nothing;
  select * into c from private.conversations where pod_id = p_pod;
  if not private.can_send(c, me) then
    raise exception 'you cannot start meetings now' using errcode = '42501';
  end if;
  return c;
end $$;

create function private.can_manage_meeting(m private.meetings, p_me uuid) returns boolean
  language sql stable set search_path = '' as $$
  select coalesce(m.created_by = p_me, false)
      or (m.kind = 'pod' and coalesce(private.pod_leader((private.conversation_of(m)).pod_id) = p_me, false))
$$;

-- Adds the caller and the people they chose (null: every current member). Only current members of the Pod can be invited.
create function private.invite_to_meeting(p_meeting uuid, p_pod uuid, p_me uuid, p_invite uuid[]) returns void
  language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from unnest(p_invite) x where not private.is_pod_member(p_pod, x)) then
    raise exception 'only current members of this Pod can be invited' using errcode = '22023';
  end if;
  insert into private.meeting_participants (meeting_id, member_id, invited, response)
  select p_meeting, pm.member_id, true, case when pm.member_id = p_me then 'accepted' else 'invited' end
  from private.pod_members pm
  where pm.pod_id = p_pod and pm.left_at is null and (p_invite is null or pm.member_id = any (p_invite) or pm.member_id = p_me);
end $$;

create function private.meeting_json(m private.meetings, p_me uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'meeting_id', m.id, 'conversation_id', m.conversation_id, 'pod_id', c.pod_id, 'kind', m.kind, 'media', m.media, 'status', m.status,
    'title', case when m.kind = 'direct' then private.direct_title(c, p_me)
                  else coalesce(m.title, (select p.name from private.pods p where p.id = c.pod_id)) end,
    'description', m.description, 'scheduled_for', m.scheduled_for, 'planned_minutes', m.planned_minutes,
    'created_at', m.created_at, 'started_at', m.started_at, 'ended_at', m.ended_at,
    'elapsed_ms', case when m.started_at is not null
                       then floor(extract(epoch from coalesce(m.ended_at, now()) - m.started_at) * 1000) end,
    'created_by_me', coalesce(m.created_by = p_me, false), 'created_by', private.sender_name(c, m.created_by, p_me),
    'can_manage', private.can_manage_meeting(m, p_me),
    'can_join', private.can_send(c, p_me) and (m.status in ('ringing', 'live')
                 or (m.status = 'scheduled' and m.scheduled_for < now() + interval '10 minutes')),
    'participants', coalesce((select jsonb_agg(jsonb_build_object(
        'participant_id', p.id, 'name', private.sender_name(c, p.member_id, p_me), 'is_me', p.member_id = p_me,
        'response', p.response, 'attended', p.first_joined_at is not null,
        'present', m.status in ('ringing', 'live') and private.is_present(p)) order by p.member_id = p_me desc, p.id)
      from private.meeting_participants p where p.meeting_id = m.id), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'status', t.status) order by t.created_at)
      from private.pod_tasks t where t.meeting_id = m.id and t.archived_at is null), '[]'::jsonb))
  from private.conversations c where c.id = m.conversation_id
$$;

do $$
declare
  f text;
begin
  foreach f in array array['private.is_present(private.meeting_participants)', 'private.conversation_of(private.meetings)',
    'private.settle_meeting(uuid)', 'private.settle_conversation(uuid)', 'private.meeting_for(uuid)', 'private.pod_conversation(uuid)',
    'private.can_manage_meeting(private.meetings, uuid)', 'private.invite_to_meeting(uuid, uuid, uuid, uuid[])',
    'private.meeting_json(private.meetings, uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------------- losing the right to be there
-- Leaving a Pod takes the member out of its open meetings at once (and out of planned ones); a block ends a direct call.
create function private.leave_meetings_with_pod() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if old.left_at is null and new.left_at is not null then
    delete from private.meeting_participants p using private.meetings m, private.conversations c
     where p.member_id = new.member_id and m.id = p.meeting_id and c.id = m.conversation_id and c.pod_id = new.pod_id
       and m.status = 'scheduled';
    update private.meeting_participants p set left_at = now() from private.meetings m, private.conversations c
     where p.member_id = new.member_id and m.id = p.meeting_id and c.id = m.conversation_id and c.pod_id = new.pod_id
       and m.status = 'live' and p.first_joined_at is not null and p.left_at is null;
  end if;
  return new;
end $$;
revoke all on function private.leave_meetings_with_pod() from public, anon, authenticated, service_role;
create trigger pod_members_leave_meetings after update on private.pod_members
  for each row execute function private.leave_meetings_with_pod();

create function private.end_calls_on_block() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  update private.meetings m set status = case when m.status = 'ringing' then 'missed' else 'ended' end, ended_at = now()
    from private.conversations c
   where c.id = m.conversation_id and c.kind = 'direct' and m.status in ('ringing', 'live')
     and c.member_a = least(new.blocker_id, new.blocked_id) and c.member_b = greatest(new.blocker_id, new.blocked_id);
  return new;
end $$;
revoke all on function private.end_calls_on_block() from public, anon, authenticated, service_role;
create trigger blocks_end_calls after insert on private.blocks
  for each row execute function private.end_calls_on_block();

-- ------------------------------------------------------------------------------------------------ starting
-- Calls the other person. If a call is already open here (both pressed "call"), that one is returned to join.
create function public.start_direct_call(p_conversation uuid, p_media text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  c private.conversations := private.conversation_for(p_conversation);
  out_id uuid;
begin
  if c.kind <> 'direct' or not private.can_send(c, me) then
    raise exception 'you cannot call in this conversation' using errcode = '42501';
  end if;
  perform 1 from private.conversations where id = c.id for update;
  perform private.settle_conversation(c.id);
  select id into out_id from private.meetings where conversation_id = c.id and status in ('ringing', 'live');
  if found then
    return out_id;
  end if;
  if (select count(*) from private.meetings where conversation_id = c.id and created_by = me and created_at > now() - interval '10 minutes') >= 5
     or (select count(*) from private.meetings where created_by = me and created_at > now() - interval '1 day') >= 50 then
    raise exception 'call limit reached' using errcode = '54000';
  end if;
  insert into private.meetings (conversation_id, kind, media, status, created_by) values (c.id, 'direct', p_media, 'ringing', me)
  returning id into out_id;
  insert into private.meeting_participants (meeting_id, member_id, invited, response, first_joined_at, last_seen_at)
  values (out_id, me, true, 'accepted', now(), now()), (out_id, private.other_member(c, me), true, 'invited', null, null);
  return out_id;
end $$;

-- An instant Pod meeting. If one is already on, that one is returned to join.
create function public.start_pod_meeting(p_pod uuid, p_media text, p_title text default null, p_invite uuid[] default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  c private.conversations := private.pod_conversation(p_pod);
  out_id uuid;
begin
  perform 1 from private.conversations where id = c.id for update;
  perform private.settle_conversation(c.id);
  select id into out_id from private.meetings where conversation_id = c.id and status = 'live';
  if found then
    return out_id;
  end if;
  if (select count(*) from private.meetings where conversation_id = c.id and created_at > now() - interval '1 day') >= 30
     or (select count(*) from private.meetings where created_by = me and created_at > now() - interval '1 day') >= 50 then
    raise exception 'meeting limit reached' using errcode = '54000';
  end if;
  insert into private.meetings (conversation_id, kind, media, title, status, created_by, started_at)
  values (c.id, 'pod', p_media, nullif(btrim(p_title), ''), 'live', me, now()) returning id into out_id;
  perform private.invite_to_meeting(out_id, p_pod, me, p_invite);
  update private.meeting_participants set first_joined_at = now(), last_seen_at = now() where meeting_id = out_id and member_id = me;
  return out_id;
end $$;

create function public.schedule_pod_meeting(p_pod uuid, p_title text, p_description text, p_at timestamptz, p_minutes int,
                                            p_media text, p_invite uuid[] default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  c private.conversations := private.pod_conversation(p_pod);
  out_id uuid;
begin
  if nullif(btrim(p_title), '') is null or p_at is null or p_at < now() + interval '5 minutes' or p_at > now() + interval '90 days' then
    raise exception 'a planned meeting needs a title and a time from 5 minutes to 90 days ahead' using errcode = '22023';
  end if;
  perform 1 from private.conversations where id = c.id for update;
  perform private.settle_conversation(c.id);
  if (select count(*) from private.meetings where conversation_id = c.id and status = 'scheduled') >= 10
     or (select count(*) from private.meetings where conversation_id = c.id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'at most 10 planned meetings per Pod' using errcode = '54000';
  end if;
  insert into private.meetings (conversation_id, kind, media, title, description, status, created_by, scheduled_for, planned_minutes)
  values (c.id, 'pod', p_media, btrim(p_title), nullif(btrim(p_description), ''), 'scheduled', me, p_at, p_minutes) returning id into out_id;
  perform private.invite_to_meeting(out_id, p_pod, me, p_invite);
  return out_id;
end $$;

-- ---------------------------------------------------------------------------------------- joining, being there, leaving
-- The app issues a provider token ONLY for what this returns. Answering a ringing call and opening a planned meeting (from
-- 10 minutes before) happen here. Any current member may join their Pod's meeting, invited or not.
create function public.join_meeting(p_meeting uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  m private.meetings := private.meeting_for(p_meeting);
  c private.conversations := private.conversation_of(m);
begin
  if not private.can_send(c, me) then
    raise exception 'you cannot join this' using errcode = '42501';
  end if;
  perform 1 from private.conversations where id = c.id for update;
  select * into m from private.meetings where id = m.id for update;
  if m.status = 'scheduled' and m.scheduled_for < now() + interval '10 minutes' then
    if exists (select 1 from private.meetings where conversation_id = c.id and status = 'live') then
      raise exception 'another meeting is on in this Pod' using errcode = '55000';
    end if;
    update private.meetings set status = 'live', started_at = now() where id = m.id;
  elsif m.status = 'ringing' then
    if m.created_by is distinct from me then
      update private.meetings set status = 'live', started_at = now() where id = m.id;
    end if;
  elsif m.status <> 'live' then
    raise exception 'this is not open' using errcode = '55000';
  end if;
  insert into private.meeting_participants (meeting_id, member_id, invited, response, first_joined_at, last_seen_at)
  values (m.id, me, false, 'accepted', now(), now())
  on conflict (meeting_id, member_id) do update
    set response = 'accepted', first_joined_at = coalesce(private.meeting_participants.first_joined_at, now()), last_seen_at = now(), left_at = null;
  select * into m from private.meetings where id = m.id;
  return private.meeting_json(m, me);
end $$;

-- "I am still here", every 15 seconds. Returns the meeting, and who must be put out of the provider's room ('remove'):
-- people who were in it and may no longer be. Someone who may no longer be here gets "not found" or "not allowed".
create function public.meeting_beat(p_meeting uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m private.meetings;
  c private.conversations;
begin
  select * into m from private.meetings where id = p_meeting;
  if found and private.can_send(private.conversation_of(m), me) then
    update private.meeting_participants set last_seen_at = now()
     where meeting_id = m.id and member_id = me and first_joined_at is not null and left_at is null;
  end if;
  m := private.meeting_for(p_meeting);
  c := private.conversation_of(m);
  if not private.can_send(c, me) and m.status in ('ringing', 'live') then
    raise exception 'you cannot stay in this' using errcode = '42501';
  end if;
  return private.meeting_json(m, me) || jsonb_build_object('remove', coalesce(
    (select jsonb_agg(p.id) from private.meeting_participants p
     where p.meeting_id = m.id and p.first_joined_at is not null and not private.can_send(c, p.member_id)
       and coalesce(p.left_at, now()) > now() - interval '15 minutes'), '[]'::jsonb));
end $$;

-- Leaves (a former member may too). Hanging up ends a direct call for both; before an answer it is a missed call.
create function public.leave_meeting(p_meeting uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m private.meetings;
begin
  if me is null or not exists (select 1 from private.meeting_participants where meeting_id = p_meeting and member_id = me) then
    raise exception 'no such meeting' using errcode = 'P0002';
  end if;
  select * into m from private.meetings where id = p_meeting for update;
  update private.meeting_participants set left_at = now()
   where meeting_id = m.id and member_id = me and first_joined_at is not null and left_at is null;
  if m.kind = 'direct' and m.status = 'ringing' and m.created_by = me then
    update private.meetings set status = 'missed', ended_at = now() where id = m.id;
  elsif m.status = 'live' and (m.kind = 'direct' or not exists (select 1 from private.meeting_participants p
                                                                where p.meeting_id = m.id and private.is_present(p))) then
    update private.meetings set status = 'ended', ended_at = now() where id = m.id;
  end if;
end $$;

-- Decline a call, dismiss the notice of a meeting that is on, or answer an invitation to a planned one.
create function public.respond_to_meeting(p_meeting uuid, p_accept boolean) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m private.meetings := private.meeting_for(p_meeting);
begin
  if m.status not in ('scheduled', 'ringing', 'live') then
    raise exception 'this is over' using errcode = '55000';
  end if;
  if m.kind = 'direct' and m.created_by = me then
    raise exception 'you made this call' using errcode = '42501';
  end if;
  update private.meeting_participants set response = case when p_accept then 'accepted' else 'declined' end
   where meeting_id = m.id and member_id = me;
  if not found then
    raise exception 'you were not invited' using errcode = '42501';
  end if;
  if m.status = 'ringing' and not p_accept then
    update private.meetings set status = 'declined', ended_at = now() where id = m.id;
  end if;
end $$;

-- End for everyone, or cancel a planned one: the person who set it up, or the Pod's Founder or interim lead.
create function public.end_meeting(p_meeting uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m private.meetings := private.meeting_for(p_meeting);
begin
  if m.kind <> 'pod' or not private.can_manage_meeting(m, me) then
    raise exception 'only the organiser or the Pod''s Founder can do that' using errcode = '42501';
  end if;
  if m.status = 'scheduled' then
    update private.meetings set status = 'cancelled', ended_at = now() where id = m.id;
  elsif m.status = 'live' then
    update private.meetings set status = 'ended', ended_at = now() where id = m.id;
    update private.meeting_participants set left_at = now() where meeting_id = m.id and first_joined_at is not null and left_at is null;
  else
    raise exception 'this is already over' using errcode = '55000';
  end if;
end $$;

-- What the app must now undo at the provider for the calling member: rooms to close, and their own places to remove.
create function public.get_room_cleanup() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'close', coalesce((select jsonb_agg(m.id) from private.meetings m join private.meeting_participants p on p.meeting_id = m.id
      where p.member_id = me and m.started_at is not null and m.ended_at > now() - interval '15 minutes'), '[]'::jsonb),
    'remove', coalesce((select jsonb_agg(jsonb_build_object('meeting_id', m.id, 'participant_id', p.id))
      from private.meetings m join private.meeting_participants p on p.meeting_id = m.id join private.conversations c on c.id = m.conversation_id
      where p.member_id = me and m.status = 'live' and p.first_joined_at is not null
        and (p.left_at > now() - interval '15 minutes' or not private.can_send(c, me))), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------------------------------------ notices and lists
-- Asked every few seconds while someone is signed in: a call ringing, a meeting that started or is about to, and a call
-- they are still in (after a reload).
create function public.get_call_updates() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  x uuid;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  for x in select m.id from private.meeting_participants p join private.meetings m on m.id = p.meeting_id
            where p.member_id = me and (m.status in ('ringing', 'live') or (m.status = 'scheduled' and m.scheduled_for < now() + interval '10 minutes')) loop
    perform private.settle_meeting(x);
  end loop;
  return coalesce((
    select jsonb_agg(jsonb_build_object('meeting_id', y.id, 'conversation_id', y.conversation_id, 'pod_id', y.pod_id, 'kind', y.kind,
                                        'media', y.media, 'title', y.title, 'why', y.why) order by y.why)
    from (select m.id, m.conversation_id, c.pod_id, m.kind, m.media,
                 case when m.kind = 'direct' then private.direct_title(c, me)
                      else coalesce(m.title, (select pod.name from private.pods pod where pod.id = c.pod_id)) end as title,
                 case when m.status in ('ringing', 'live') and p.first_joined_at is not null and p.left_at is null then 'active'
                      when p.response = 'invited' and m.status = 'ringing' then 'incoming'
                      when p.response <> 'declined' and p.first_joined_at is null and m.kind = 'pod' and m.status = 'live' then 'started'
                      when p.response <> 'declined' and m.status = 'scheduled'
                           and m.scheduled_for between now() - interval '15 minutes' and now() + interval '10 minutes' then 'soon' end as why
          from private.meeting_participants p join private.meetings m on m.id = p.meeting_id join private.conversations c on c.id = m.conversation_id
          where p.member_id = me and m.status in ('ringing', 'live', 'scheduled') and private.can_send(c, me)) y
    where y.why is not null), '[]'::jsonb);
end $$;

-- The last calls in a direct conversation. Looking marks missed ones as seen.
create function public.get_conversation_calls(p_conversation uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
begin
  perform private.settle_conversation(c.id);
  update private.meeting_participants p set missed_seen_at = now() from private.meetings m
   where m.id = p.meeting_id and m.conversation_id = c.id and p.member_id = me and m.status = 'missed' and p.missed_seen_at is null;
  return coalesce((select jsonb_agg(private.meeting_json(m, me) order by m.created_at desc)
                   from (select * from private.meetings where conversation_id = c.id and kind = c.kind and status <> 'scheduled'
                         order by created_at desc limit 5) m), '[]'::jsonb);
end $$;

create function public.get_missed_calls() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(x.conversation_id, x.n) from (
    select m.conversation_id, count(*) n from private.meetings m join private.meeting_participants p on p.meeting_id = m.id
    where p.member_id = me and m.kind = 'direct' and m.created_by is distinct from me and p.missed_seen_at is null
      and (m.status = 'missed' or (m.status = 'ringing' and m.created_at < now() - interval '45 seconds'))
    group by m.conversation_id) x), '{}'::jsonb);
end $$;

create function public.get_pod_meetings(p_pod uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
  conv uuid;
begin
  select id into conv from private.conversations where pod_id = p_pod;
  perform private.settle_conversation(conv);
  return jsonb_build_object(
    'live', (select private.meeting_json(m, me) from private.meetings m where m.conversation_id = conv and m.status = 'live'),
    'upcoming', coalesce((select jsonb_agg(private.meeting_json(m, me) order by m.scheduled_for) from private.meetings m
                          where m.conversation_id = conv and m.status = 'scheduled'), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(private.meeting_json(m, me) order by m.ended_at desc)
                         from (select * from private.meetings where conversation_id = conv and ended_at is not null
                               order by ended_at desc limit 20) m), '[]'::jsonb));
end $$;

-- A follow-up from a meeting is an ordinary Pod task (E2b: same rules, same limits) that remembers the meeting.
create function public.add_meeting_task(p_meeting uuid, p_title text, p_assignee uuid, p_due date) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  m private.meetings := private.meeting_for(p_meeting);
  new_id uuid;
begin
  if m.kind <> 'pod' or m.started_at is null then
    raise exception 'follow-up tasks belong to a Pod meeting that took place' using errcode = '55000';
  end if;
  new_id := public.add_task((private.conversation_of(m)).pod_id, p_title, null, p_assignee, p_due);
  update private.pod_tasks set meeting_id = m.id where id = new_id;
  return new_id;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.start_direct_call(uuid, text)', 'public.start_pod_meeting(uuid, text, text, uuid[])',
    'public.schedule_pod_meeting(uuid, text, text, timestamptz, integer, text, uuid[])', 'public.join_meeting(uuid)',
    'public.meeting_beat(uuid)', 'public.leave_meeting(uuid)', 'public.respond_to_meeting(uuid, boolean)', 'public.end_meeting(uuid)',
    'public.get_room_cleanup()', 'public.get_call_updates()', 'public.get_conversation_calls(uuid)', 'public.get_missed_calls()',
    'public.get_pod_meetings(uuid)', 'public.add_meeting_task(uuid, text, uuid, date)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
