-- Phase 2 Fa: messaging and block (F spec v1, approved 20 Nov 2026: M-1 to M-14; R-21, R-24).
--
-- Every Pod has one conversation, read and written by its current members (M-2). Direct conversations are between
-- exactly two members, who must share a Pod to start one or to send; when they no longer do, the history stays
-- readable and nothing new can be sent (R-21). Messages are plain text, at most 2,000 characters, never edited or
-- deleted (M-3, R-21). Blocking stops direct messages both ways, not Pod conversations; the blocked member is not
-- told (M-6). No Guild or API role can read any conversation: every read goes through functions that check the
-- reader is a participant, and anyone else gets "not found" (M-8, 8.10-1). Message bodies never go into audit events
-- (8.6-7). Rate limits (R-24, M-5): 20 messages a minute and 300 a day; 10 new direct conversations a day.

-- ------------------------------------------------------------------------------------------------ tables
create table private.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pod', 'direct')),
  pod_id uuid unique references private.pods (id) on delete cascade,
  member_a uuid references public.members (id) on delete cascade,  -- direct: the pair, a < b
  member_b uuid references public.members (id) on delete cascade,
  created_by uuid references public.members (id) on delete set null,
  next_seq bigint not null default 1,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'pod') = (pod_id is not null)),
  check ((kind = 'direct') = (member_a is not null and member_b is not null)),
  check (member_a is null or member_a < member_b)
);
create unique index conversations_direct_pair on private.conversations (member_a, member_b) where kind = 'direct';

create table private.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references private.conversations (id) on delete cascade,
  seq bigint not null,
  sender_id uuid not null references public.members (id) on delete cascade,  -- M-13: until R-26 decides erasure
  body text not null check (private.text_ok(body, 2000)),
  sent_at timestamptz not null default now(),
  unique (conversation_id, seq)
);
create index messages_sender_time on private.messages (sender_id, sent_at);

create table private.message_reads (
  member_id uuid not null references public.members (id) on delete cascade,
  conversation_id uuid not null references private.conversations (id) on delete cascade,
  last_read_seq bigint not null default 0,
  primary key (member_id, conversation_id)
);

create table private.blocks (
  blocker_id uuid not null references public.members (id) on delete cascade,
  blocked_id uuid not null references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table private.conversations enable row level security;
alter table private.messages enable row level security;
alter table private.message_reads enable row level security;
alter table private.blocks enable row level security;
revoke all on private.conversations, private.messages, private.message_reads, private.blocks
  from public, anon, authenticated, service_role;

-- A message is never edited or deleted, by anyone (R-21, GAP-20); account deletion cascades.
create function private.message_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'messages are never edited or deleted' using errcode = '42501';
end $$;
revoke all on function private.message_rules() from public, anon, authenticated, service_role;
create trigger messages_rules before update or delete on private.messages
  for each row execute function private.message_rules();

-- ------------------------------------------------------------------------------------------------ helpers
create function private.is_blocked_between(p_a uuid, p_b uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from private.blocks b
                 where (b.blocker_id = p_a and b.blocked_id = p_b) or (b.blocker_id = p_b and b.blocked_id = p_a))
$$;
revoke all on function private.is_blocked_between(uuid, uuid) from public, anon, authenticated, service_role;

-- Shares an OPEN Pod (E2a shares_pod counts memberships; a closed Pod has none).
create function private.can_read_conversation(c private.conversations, p_me uuid) returns boolean
  language sql stable set search_path = '' as $$
  select p_me is not null and case c.kind
    when 'pod' then private.is_pod_member(c.pod_id, p_me)
    else p_me in (c.member_a, c.member_b)
  end
$$;
revoke all on function private.can_read_conversation(private.conversations, uuid) from public, anon, authenticated, service_role;

create function private.can_send(c private.conversations, p_me uuid) returns boolean
  language sql stable set search_path = '' as $$
  select private.can_read_conversation(c, p_me) and case c.kind
    when 'pod' then true
    else private.shares_pod(c.member_a, c.member_b) and not private.is_blocked_between(c.member_a, c.member_b)
  end
$$;
revoke all on function private.can_send(private.conversations, uuid) from public, anon, authenticated, service_role;

create function private.other_member(c private.conversations, p_me uuid) returns uuid
  language sql immutable set search_path = '' as $$
  select case when c.kind = 'direct' then case when c.member_a = p_me then c.member_b else c.member_a end end
$$;
revoke all on function private.other_member(private.conversations, uuid) from public, anon, authenticated, service_role;

-- A sender's name: by their profile rule; in a Pod conversation, "A former member" once they have left (as E2b).
create function private.sender_name(c private.conversations, p_sender uuid, p_me uuid) returns text
  language sql stable set search_path = '' as $$
  select case when c.kind = 'pod' then private.work_name(c.pod_id, p_sender, p_me)
              else private.visible_name(p_sender, p_me) end
$$;
revoke all on function private.sender_name(private.conversations, uuid, uuid) from public, anon, authenticated, service_role;

-- The conversation, if the signed-in member may read it; otherwise "not found" (M-8).
create function private.conversation_for(p_conversation uuid) returns private.conversations
  language plpgsql stable set search_path = '' as $$
declare
  c private.conversations;
begin
  select * into c from private.conversations where id = p_conversation;
  if not found or not private.can_read_conversation(c, auth.uid()) then
    raise exception 'no such conversation' using errcode = 'P0002';
  end if;
  return c;
end $$;
revoke all on function private.conversation_for(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ inbox
-- The member's conversations (M-7): one per Pod they are in (created on first look), and their direct ones.
create function public.get_inbox() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  insert into private.conversations (kind, pod_id)
  select 'pod', m.pod_id from private.pod_members m join private.pods p on p.id = m.pod_id
  where m.member_id = me and m.left_at is null and p.status = 'open'
  on conflict (pod_id) do nothing;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'conversation_id', c.id, 'kind', c.kind,
             'title', case when c.kind = 'pod' then (select p.name from private.pods p where p.id = c.pod_id)
                           else private.visible_name(private.other_member(c, me), me) end,
             'last_message_at', c.last_message_at,
             'unread', (select count(*) from private.messages msg
                        where msg.conversation_id = c.id and msg.sender_id <> me
                          and msg.seq > coalesce((select r.last_read_seq from private.message_reads r
                                                  where r.member_id = me and r.conversation_id = c.id), 0)),
             'can_send', private.can_send(c, me))
           order by c.last_message_at desc nulls last, c.created_at desc)
    from private.conversations c
    where private.can_read_conversation(c, me)), '[]'::jsonb);
end $$;

-- People the member may start a direct conversation with: those who share an open Pod with them (R-21).
create function public.get_messageable_members() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('member_id', x.member_id, 'name', private.visible_name(x.member_id, me),
                                        'blocked_by_me', exists (select 1 from private.blocks b
                                                                 where b.blocker_id = me and b.blocked_id = x.member_id))
                     order by private.visible_name(x.member_id, me))
    from (select distinct other.member_id
          from private.pod_members mine join private.pod_members other on other.pod_id = mine.pod_id
          where mine.member_id = me and mine.left_at is null and other.left_at is null and other.member_id <> me) x),
    '[]'::jsonb);
end $$;

-- Start (or return) the direct conversation with someone the member shares a Pod with (R-21, M-2).
create function public.start_direct(p_member uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  a uuid := least(me, p_member);
  b uuid := greatest(me, p_member);
  out_id uuid;
begin
  if p_member is null or p_member = me or not private.shares_pod(me, p_member) then
    raise exception 'you can message only people who share a Pod with you' using errcode = '42501';
  end if;
  select id into out_id from private.conversations where kind = 'direct' and member_a = a and member_b = b;
  if found then
    return out_id;
  end if;
  if private.is_blocked_between(me, p_member) then
    raise exception 'you cannot message this member' using errcode = '42501';
  end if;
  if (select count(*) from private.conversations
      where kind = 'direct' and created_by = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'at most 10 new direct conversations a day' using errcode = '54000';
  end if;
  insert into private.conversations (kind, member_a, member_b, created_by) values ('direct', a, b, me)
  on conflict (member_a, member_b) where kind = 'direct' do nothing
  returning id into out_id;
  if out_id is null then
    select id into out_id from private.conversations where kind = 'direct' and member_a = a and member_b = b;
  end if;
  return out_id;
end $$;

-- ------------------------------------------------------------------------------------------- conversation
-- A conversation's header and up to 50 messages before `p_before` (newest last) (M-4).
create function public.get_conversation(p_conversation uuid, p_before bigint default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
  page jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('message_id', x.id, 'seq', x.seq, 'body', x.body, 'sent_at', x.sent_at,
                                               'is_me', x.sender_id = me, 'sender', private.sender_name(c, x.sender_id, me))
                            order by x.seq), '[]'::jsonb)
  into page
  from (select * from private.messages m
        where m.conversation_id = c.id and (p_before is null or m.seq < p_before)
        order by m.seq desc limit 50) x;
  return jsonb_build_object(
    'conversation_id', c.id, 'kind', c.kind,
    'title', case when c.kind = 'pod' then (select p.name from private.pods p where p.id = c.pod_id)
                  else private.visible_name(private.other_member(c, me), me) end,
    'pod_id', c.pod_id,
    'other_member_id', private.other_member(c, me),
    'i_blocked', c.kind = 'direct' and exists (select 1 from private.blocks b
                                               where b.blocker_id = me and b.blocked_id = private.other_member(c, me)),
    'can_send', private.can_send(c, me),
    'messages', page,
    'has_more', exists (select 1 from private.messages m where m.conversation_id = c.id
                        and m.seq < coalesce((page -> 0 ->> 'seq')::bigint, 0)));
end $$;

create function public.send_message(p_conversation uuid, p_body text) returns bigint
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
  n bigint;
begin
  if not private.can_send(c, me) then
    raise exception 'you cannot send messages in this conversation' using errcode = '42501';
  end if;
  if (select count(*) from private.messages where sender_id = me and sent_at > now() - interval '1 minute') >= 20
     or (select count(*) from private.messages where sender_id = me and sent_at > now() - interval '1 day') >= 300 then
    raise exception 'message limit reached' using errcode = '54000';
  end if;
  -- Taking the next number locks the conversation row, so numbers are gap-free and in order.
  update private.conversations set next_seq = next_seq + 1, last_message_at = now() where id = c.id
  returning next_seq - 1 into n;
  insert into private.messages (conversation_id, seq, sender_id, body) values (c.id, n, me, nullif(btrim(p_body), ''));
  insert into private.message_reads (member_id, conversation_id, last_read_seq) values (me, c.id, n)
  on conflict (member_id, conversation_id) do update set last_read_seq = greatest(private.message_reads.last_read_seq, n);
  return n;
end $$;

create function public.mark_read(p_conversation uuid, p_seq bigint) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
  top bigint := least(coalesce(p_seq, 0), c.next_seq - 1);
begin
  insert into private.message_reads (member_id, conversation_id, last_read_seq) values (me, c.id, greatest(top, 0))
  on conflict (member_id, conversation_id) do update set last_read_seq = greatest(private.message_reads.last_read_seq, excluded.last_read_seq);
end $$;

-- ------------------------------------------------------------------------------------------------ block (M-6)
-- Only someone the member shares a Pod or a direct conversation with; anyone else is "not found".
create function private.knows(p_me uuid, p_other uuid) returns boolean
  language sql stable set search_path = '' as $$
  select private.shares_pod(p_me, p_other)
      or exists (select 1 from private.conversations c
                 where c.kind = 'direct' and c.member_a = least(p_me, p_other) and c.member_b = greatest(p_me, p_other))
$$;
revoke all on function private.knows(uuid, uuid) from public, anon, authenticated, service_role;

create function public.block_member(p_member uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_member is null or p_member = me or not private.knows(me, p_member) then
    raise exception 'no such member' using errcode = 'P0002';
  end if;
  insert into private.blocks (blocker_id, blocked_id) values (me, p_member) on conflict do nothing;
  if found then
    perform private.record_event(me, 'member.blocked', me, 'member', p_member, null, '{}');
  end if;
end $$;

create function public.unblock_member(p_member uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  delete from private.blocks where blocker_id = me and blocked_id = p_member;
  if found then
    perform private.record_event(me, 'member.unblocked', me, 'member', p_member, null, '{}');
  end if;
end $$;

create function public.get_my_blocks() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('member_id', b.blocked_id, 'name', private.visible_name(b.blocked_id, me),
                                                       'since', b.created_at) order by b.created_at)
                   from private.blocks b where b.blocker_id = me), '[]'::jsonb);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.get_inbox()', 'public.get_messageable_members()', 'public.start_direct(uuid)',
    'public.get_conversation(uuid, bigint)', 'public.send_message(uuid, text)', 'public.mark_read(uuid, bigint)',
    'public.block_member(uuid)', 'public.unblock_member(uuid)', 'public.get_my_blocks()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------- access log (C4 view)
create or replace view public.access_log_entries with (security_barrier = true) as
  select
    e.id,
    e.occurred_at,
    e.action,
    case
      when e.actor_id is null then 'system'
      when e.actor_id = e.subject_member_id then 'you'
      when 'guild_lead' = any (e.actor_roles) then 'guild_lead'
      when 'guild_safety_reviewer' = any (e.actor_roles) then 'guild_safety_reviewer'
      when 'guild_reviewer' = any (e.actor_roles) then 'guild_reviewer'
      when 'reviewer' = any (e.actor_roles) then 'reviewer'
      else 'member'
    end as actor,
    e.reason,
    e.target_type,
    e.corrects_event_id,
    jsonb_strip_nulls(case e.action
      when 'role.granted' then jsonb_build_object('role', e.metadata -> 'role')
      when 'role.revoked' then jsonb_build_object('role', e.metadata -> 'role')
      when 'role.bootstrapped' then jsonb_build_object('role', e.metadata -> 'role')
      when 'profile.updated' then jsonb_build_object('fields', e.metadata -> 'fields')
      when 'profile.visibility_changed' then
        jsonb_build_object('field', e.metadata -> 'field', 'from', e.metadata -> 'from', 'to', e.metadata -> 'to')
      when 'profile.viewed' then jsonb_build_object('fields', e.metadata -> 'fields')
      when 'conduct.accepted' then jsonb_build_object('version', e.metadata -> 'version')
      when 'goal.created' then jsonb_build_object('focus_skill', e.metadata -> 'focus_skill')
      when 'goal.closed' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'evidence.submitted' then jsonb_build_object('skill', e.metadata -> 'skill')
      when 'evidence.withdrawn' then jsonb_build_object('skill', e.metadata -> 'skill')
      when 'evidence.deleted' then jsonb_build_object('skill', e.metadata -> 'skill')
      when 'evidence.edited' then jsonb_build_object('fields', e.metadata -> 'fields', 'skill', e.metadata -> 'skill')
      when 'review.assigned' then jsonb_build_object('repeat_warning', e.metadata -> 'repeat_warning')
      when 'review.sent' then jsonb_build_object('decision', e.metadata -> 'decision')
      when 'review.declined' then '{}'::jsonb
      when 'review.conflict_declared' then '{}'::jsonb
      when 'review.opened' then '{}'::jsonb
      when 'review.question_asked' then '{}'::jsonb
      when 'review.reply' then '{}'::jsonb
      when 'review.correction_added' then '{}'::jsonb
      when 'pod.created' then '{}'::jsonb
      when 'pod.join_requested' then '{}'::jsonb
      when 'pod.join_withdrawn' then '{}'::jsonb
      when 'pod.join_decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'pod.left' then '{}'::jsonb
      when 'pod.closed' then '{}'::jsonb
      when 'pod.task_deleted' then '{}'::jsonb
      when 'member.blocked' then '{}'::jsonb
      when 'member.unblocked' then '{}'::jsonb
      when 'appeal.filed' then '{}'::jsonb
      when 'appeal.assigned' then '{}'::jsonb
      when 'appeal.decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'skill_level.raised' then
        jsonb_build_object('skill', e.metadata -> 'skill', 'from', e.metadata -> 'from', 'to', e.metadata -> 'to')
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
