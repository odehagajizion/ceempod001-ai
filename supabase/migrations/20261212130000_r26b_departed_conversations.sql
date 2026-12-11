-- Phase 2 R-26b Part B: direct conversations after account deletion (R-26b spec v1, approved 5 December 2026: DC-1 to DC-7).
--
-- Before: a direct conversation was erased with either participant, including the other person's messages (R-26).
-- Now: the departed member's MESSAGES are still erased (messages.sender_id cascades, unchanged), but the conversation
-- STAYS for the other person with their own messages (DC-1). The departed side becomes empty (ON DELETE SET NULL) and is
-- shown as "A former member" with no name, id or date (DC-2). Nothing can be sent (DC-3). The remaining member can
-- delete it (DC-4); it is also erased when the remaining member's own account is deleted. No time limit here (DC-5: L5).
-- Reports keep their case as before; a reported message that is gone reads as unavailable (DC-6, unchanged).

alter table private.conversations add column departed_at timestamptz;
alter table private.conversations drop constraint conversations_check1;
alter table private.conversations add constraint conversations_direct_side
  check ((kind = 'direct') = (member_a is not null or member_b is not null));
alter table private.conversations drop constraint conversations_member_a_fkey;
alter table private.conversations drop constraint conversations_member_b_fkey;
alter table private.conversations add constraint conversations_member_a_fkey
  foreign key (member_a) references public.members (id) on delete set null;
alter table private.conversations add constraint conversations_member_b_fkey
  foreign key (member_b) references public.members (id) on delete set null;

-- Marks when one side left (only the account deletion's SET NULL removes a side; nothing else can).
create function private.conversation_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.kind = 'direct' and ((old.member_a is not null and new.member_a is null) or (old.member_b is not null and new.member_b is null)) then
    if pg_trigger_depth() <= 1 then
      raise exception 'a participant is removed only with their account' using errcode = '42501';
    end if;
    new.departed_at := now();
  end if;
  return new;
end $$;
revoke all on function private.conversation_rules() from public, anon, authenticated, service_role;
create trigger conversations_rules before update on private.conversations
  for each row execute function private.conversation_rules();

-- When the remaining member's account is deleted too, nobody is left: the conversation is erased (before SET NULL
-- would leave a conversation with no participants).
create function private.erase_lone_conversations() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  delete from private.conversations
  where kind = 'direct' and ((member_a = old.id and member_b is null) or (member_b = old.id and member_a is null));
  return old;
end $$;
revoke all on function private.erase_lone_conversations() from public, anon, authenticated, service_role;
create trigger members_erase_lone_conversations before delete on public.members
  for each row execute function private.erase_lone_conversations();

-- ---------------------------------------------------------------------------------------- reading, sending
-- With one side empty, "me in (member_a, member_b)" is NULL (unknown) for an outsider, and a caller that tests
-- "not can_read(...)" would let them through. Always a definite true or false.
create or replace function private.can_read_conversation(c private.conversations, p_me uuid) returns boolean
  language sql stable set search_path = '' as $$
  select p_me is not null and coalesce(case c.kind
    when 'pod' then private.is_pod_member(c.pod_id, p_me)
    else p_me = c.member_a or p_me = c.member_b
  end, false)
$$;

-- Nothing is sent when one side has left (DC-3).
create or replace function private.can_send(c private.conversations, p_me uuid) returns boolean
  language sql stable set search_path = '' as $$
  select private.can_read_conversation(c, p_me) and case c.kind
    when 'pod' then true
    else c.member_a is not null and c.member_b is not null
         and private.shares_pod(c.member_a, c.member_b) and not private.is_blocked_between(c.member_a, c.member_b)
  end
$$;

-- The other side's name: "A former member" once they have left; never an id or date (DC-2).
create function private.direct_title(c private.conversations, p_me uuid) returns text
  language sql stable set search_path = '' as $$
  select case when private.other_member(c, p_me) is null then 'A former member'
              else private.visible_name(private.other_member(c, p_me), p_me) end
$$;
revoke all on function private.direct_title(private.conversations, uuid) from public, anon, authenticated, service_role;

-- As fa_messaging, with the departed title and flag.
create or replace function public.get_inbox() returns jsonb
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
                           else private.direct_title(c, me) end,
             'departed', c.kind = 'direct' and private.other_member(c, me) is null,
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

create or replace function public.get_conversation(p_conversation uuid, p_before bigint default null) returns jsonb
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

-- The remaining member deletes a conversation whose other side has left, with their own messages (DC-4).
create function public.delete_departed_conversation(p_conversation uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  c private.conversations := private.conversation_for(p_conversation);
  me uuid := auth.uid();
begin
  if c.kind <> 'direct' or private.other_member(c, me) is not null then
    raise exception 'only a conversation with a former member can be deleted' using errcode = '55000';
  end if;
  delete from private.conversations where id = c.id;
  perform private.record_event(me, 'conversation.deleted', me, 'conversation', c.id, null, '{}');
end $$;
revoke all on function public.delete_departed_conversation(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_departed_conversation(uuid) to authenticated;
