-- Communication upgrade, security review of 28 Dec 2026 (docs/phase2/COMMS_1_SECURITY_REVIEW.md). Three ways a member could
-- keep what leaving a Pod takes away. Only tightens: no table, grant or policy changes, and the app needs no change.
--
-- 1. A member could ask Storage for a signed link to a voice note while allowed to hear it. Such a link needs no sign-in and
--    lives as long as its maker chooses, so it outlived the membership. 2. In the same way, a signed upload link could store a
--    file after its maker had left. Now a policy answers only for the one operation the app uses (Storage names the operation;
--    the caller cannot set it), so no link can be made. Hosted Storage says "object.get_authenticated_info" for a download, the local one
--    "storage.object.get_authenticated". If it is ever renamed again, voice notes stop playing rather than open up.
-- 3. Everyone still in a meeting has a former member put out on each heartbeat, but only for 15 minutes after they left. The
--    provider renews the pass of anyone who connects, so they could return after that. Now it lasts as long as the meeting.
create or replace function authz.can_store_voice(p_name text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce(current_setting('storage.operation', true), '') in ('storage.object.upload', 'object.upload')
     and exists (select 1 from private.voice_notes v join private.conversations c on c.id = v.conversation_id
                 where v.id::text = p_name and v.sender_id = auth.uid() and v.message_id is null
                   and v.created_at > now() - interval '10 minutes' and private.can_send(c, auth.uid()))
$$;

create or replace function authz.can_hear_voice(p_name text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce(current_setting('storage.operation', true), '') in
         ('storage.object.get_authenticated', 'object.get_authenticated', 'storage.object.get_authenticated_info', 'object.get_authenticated_info')
     and exists (select 1 from private.voice_notes v join private.conversations c on c.id = v.conversation_id
                 where v.id::text = p_name and v.message_id is not null
                   and (private.can_read_conversation(c, auth.uid())
                        or (authz.has_role('guild_safety_reviewer')
                            and exists (select 1 from private.reports r where r.message_id = v.message_id
                                        and r.status = 'assigned' and r.assigned_to = auth.uid()))))
$$;

create or replace function public.meeting_beat(p_meeting uuid) returns jsonb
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
     where p.meeting_id = m.id and p.first_joined_at is not null and not private.can_send(c, p.member_id)), '[]'::jsonb));
end $$;
