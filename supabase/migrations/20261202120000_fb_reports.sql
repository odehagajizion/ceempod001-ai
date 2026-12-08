-- Phase 2 Fb: report a message and the safety queue (F spec v1, approved 20 Nov 2026: M-9 to M-11; R-21; F4).
--
-- A participant reports one message sent by someone else, with one of three categories and an optional note; a
-- report cannot be withdrawn, and notes can be added while it is open (M-9, NEW-24). A Guild lead at aal2 assigns it
-- to a Guild safety reviewer who is not in the conversation and has no declared link to the reporter or the sender
-- (M-10). The assigned reviewer, at aal2, reads EXACTLY the reported message: its text, sender and time, nothing
-- before or after it (8.10-1, F4 acceptance). The queue shows category and age only. The reviewer closes it with an
-- outcome; the reporter is told, and the reported member is told only then: a message was reported, the rule and
-- the outcome, never who reported it (M-11, R-21). Until a safety reviewer exists (R-22) reports wait, honestly
-- labelled. Every step is audited by role; no message text or note text in any event. Limit: 10 reports a day (M-5).
-- Exceptional access to the rest of a conversation (G-4) is NOT built.

-- ------------------------------------------------------------------------------------------------ tables
create table private.reports (
  id uuid primary key default gen_random_uuid(),
  ref bigint generated always as identity (start with 1001) unique,
  message_id uuid references private.messages (id) on delete set null,  -- M-13: the report outlives the message
  conversation_id uuid references private.conversations (id) on delete set null,
  reported_member_id uuid references public.members (id) on delete set null,
  reporter_id uuid references public.members (id) on delete set null,
  category text not null check (category in ('safety', 'harassment', 'conduct')),
  status text not null default 'received' check (status in ('received', 'assigned', 'closed')),
  assigned_to uuid references public.members (id) on delete set null,
  assigned_at timestamptz,
  outcome text check (outcome in ('no_action', 'guidance', 'referred')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status = 'closed') = (outcome is not null and closed_at is not null)),
  check (status = 'received' or assigned_to is not null or closed_at is not null)
);
create unique index reports_one_per_reporter on private.reports (message_id, reporter_id) where message_id is not null;

create table private.report_notes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references private.reports (id) on delete cascade,
  author_id uuid references public.members (id) on delete set null,
  author_role text not null check (author_role in ('reporter', 'reviewer')),
  note text not null check (private.text_ok(note, 500)),
  created_at timestamptz not null default now()
);

create table private.member_notices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('report_closed_reporter', 'report_closed_reported')),
  report_ref bigint not null,
  category text not null,
  outcome text not null,
  created_at timestamptz not null default now()
);

alter table private.reports enable row level security;
alter table private.report_notes enable row level security;
alter table private.member_notices enable row level security;
revoke all on private.reports, private.report_notes, private.member_notices from public, anon, authenticated, service_role;

-- Notes and notices are never changed or deleted; a closed report never changes (account deletion cascades or sets
-- null, which is allowed).
create function private.report_rows_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_table_name = 'reports' and tg_op = 'UPDATE' and to_jsonb(old) ->> 'status' <> 'closed' then
    return new;
  end if;
  raise exception '% rows do not change like that', tg_table_name using errcode = '42501';
end $$;
revoke all on function private.report_rows_rules() from public, anon, authenticated, service_role;
create trigger reports_rules before update or delete on private.reports
  for each row execute function private.report_rows_rules();
create trigger report_notes_rules before update or delete on private.report_notes
  for each row execute function private.report_rows_rules();
create trigger member_notices_rules before update or delete on private.member_notices
  for each row execute function private.report_rows_rules();

-- ------------------------------------------------------------------------------------------------ helpers
create function private.require_safety_reviewer() returns uuid
  language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or not authz.has_role('guild_safety_reviewer') then
    raise exception 'a Guild safety reviewer with a confirmed authenticator app is required' using errcode = '42501';
  end if;
  return auth.uid();
end $$;
revoke all on function private.require_safety_reviewer() from public, anon, authenticated, service_role;

-- Was this member ever a participant of the conversation? (Pod: any membership, current or past.)
create function private.in_conversation(p_conversation uuid, p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from private.conversations c
                 where c.id = p_conversation
                   and (p_member in (c.member_a, c.member_b)
                        or exists (select 1 from private.pod_members m where m.pod_id = c.pod_id and m.member_id = p_member)))
$$;
revoke all on function private.in_conversation(uuid, uuid) from public, anon, authenticated, service_role;

-- Why a safety reviewer may not take this report (M-10): null when independent.
create function private.report_conflict(r private.reports, p_reviewer uuid) returns text
  language sql stable set search_path = '' as $$
  select case
    when not exists (select 1 from public.role_assignments a
                     where a.member_id = p_reviewer and a.role = 'guild_safety_reviewer' and a.revoked_at is null) then 'not_safety_reviewer'
    when p_reviewer in (r.reporter_id, r.reported_member_id) then 'involved'
    when r.conversation_id is not null and private.in_conversation(r.conversation_id, p_reviewer) then 'in_conversation'
    when exists (select 1 from public.declared_links l where l.ended_at is null
                 and ((l.member_id = p_reviewer and l.other_member_id in (r.reporter_id, r.reported_member_id))
                   or (l.other_member_id = p_reviewer and l.member_id in (r.reporter_id, r.reported_member_id)))) then 'declared_link'
    else null
  end
$$;
revoke all on function private.report_conflict(private.reports, uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ member side
create function public.report_message(p_message uuid, p_category text, p_note text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m private.messages;
  c private.conversations;
  new_id uuid;
begin
  select * into m from private.messages where id = p_message;
  if me is null or not found then
    raise exception 'no such message' using errcode = 'P0002';
  end if;
  select * into c from private.conversations where id = m.conversation_id;
  if not private.can_read_conversation(c, me) then
    raise exception 'no such message' using errcode = 'P0002';
  end if;
  if m.sender_id = me then
    raise exception 'you cannot report your own message' using errcode = '22023';
  end if;
  if (select count(*) from private.reports where reporter_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'at most 10 reports a day' using errcode = '54000';
  end if;
  -- A second report of the same message by the same member fails on reports_one_per_reporter (23505).
  insert into private.reports (message_id, conversation_id, reported_member_id, reporter_id, category)
  values (m.id, c.id, m.sender_id, me, p_category)
  returning id into new_id;
  if nullif(btrim(p_note), '') is not null then
    insert into private.report_notes (report_id, author_id, author_role, note) values (new_id, me, 'reporter', btrim(p_note));
  end if;
  perform private.record_event(me, 'report.filed', me, 'report', new_id, null, jsonb_build_object('category', p_category));
  return new_id;
end $$;

-- NEW-24: more can be added while the report is open; nothing can be taken back.
create function public.add_report_note(p_report uuid, p_note text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r private.reports;
begin
  select * into r from private.reports where id = p_report;
  if me is null or not found or r.reporter_id is distinct from me then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  if r.status = 'closed' then
    raise exception 'this report is closed' using errcode = '55000';
  end if;
  insert into private.report_notes (report_id, author_id, author_role, note) values (r.id, me, 'reporter', nullif(btrim(p_note), ''));
end $$;

create function public.get_my_reports() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('report_id', r.id, 'ref', r.ref, 'category', r.category,
                                                       'status', r.status, 'outcome', r.outcome,
                                                       'created_at', r.created_at, 'closed_at', r.closed_at,
                                                       'message_id', r.message_id)
                                    order by r.created_at desc)
                   from private.reports r where r.reporter_id = me), '[]'::jsonb);
end $$;

create function public.get_my_notices() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', n.kind, 'ref', n.report_ref, 'category', n.category,
                                                       'outcome', n.outcome, 'created_at', n.created_at)
                                    order by n.created_at desc)
                   from private.member_notices n where n.member_id = me), '[]'::jsonb);
end $$;

-- ------------------------------------------------------------------------------------------------ Guild lead
-- The queue (M-10): open reports with category and age only: no message, no names, no conversation.
create function public.get_report_queue() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_guild_lead();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('report_id', r.id, 'ref', r.ref, 'category', r.category,
                                                       'status', r.status, 'created_at', r.created_at,
                                                       'assigned_at', r.assigned_at)
                                    order by r.created_at)
                   from private.reports r where r.status <> 'closed'), '[]'::jsonb);
end $$;

create function public.get_safety_reviewers(p_report uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_guild_lead();
  r private.reports;
begin
  select * into r from private.reports where id = p_report;
  if not found then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('reviewer_id', a.member_id,
                                                       'name', coalesce(p.display_name, 'A safety reviewer'),
                                                       'conflict', private.report_conflict(r, a.member_id))
                                    order by p.display_name)
                   from public.role_assignments a left join public.profiles p on p.member_id = a.member_id
                   where a.role = 'guild_safety_reviewer' and a.revoked_at is null), '[]'::jsonb);
end $$;

create function public.assign_report(p_report uuid, p_reviewer uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_guild_lead();
  r private.reports;
  why text;
begin
  select * into r from private.reports where id = p_report for update;
  if not found then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  if r.status = 'closed' then
    raise exception 'this report is closed' using errcode = '55000';
  end if;
  why := private.report_conflict(r, p_reviewer);
  if why = 'not_safety_reviewer' then
    raise exception 'that member does not hold the safety reviewer role' using errcode = '22023';
  elsif why is not null then
    raise exception 'conflict: %', why using errcode = 'CEC01';
  end if;
  update private.reports set status = 'assigned', assigned_to = p_reviewer, assigned_at = now() where id = r.id;
  -- The reporter's log only: the reported member hears only the outcome (R-21).
  perform private.record_event(me, 'report.assigned', r.reporter_id, 'report', r.id, null, '{}');
end $$;

-- ------------------------------------------------------------------------------------------- safety reviewer
create function public.get_my_safety_cases() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_safety_reviewer();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('report_id', r.id, 'ref', r.ref, 'category', r.category,
                                                       'status', r.status, 'assigned_at', r.assigned_at)
                                    order by r.assigned_at)
                   from private.reports r where r.assigned_to = me), '[]'::jsonb);
end $$;

-- F4 acceptance: the assigned reviewer reads exactly the reported message and nothing else in the conversation.
create function public.get_assigned_report(p_report uuid) returns jsonb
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
      'sender', coalesce((select p.display_name from public.profiles p where p.member_id = m.sender_id), 'A Ceempod member')) end,
    'notes', coalesce((select jsonb_agg(jsonb_build_object('author', n.author_role, 'note', n.note, 'created_at', n.created_at)
                                        order by n.created_at)
                       from private.report_notes n where n.report_id = r.id), '[]'::jsonb));
end $$;

create function public.close_report(p_report uuid, p_outcome text, p_note text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_safety_reviewer();
  r private.reports;
begin
  select * into r from private.reports where id = p_report for update;
  if not found or r.assigned_to is distinct from me then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  if r.status = 'closed' then
    raise exception 'this report is already closed' using errcode = '55000';
  end if;
  if nullif(btrim(p_note), '') is not null then
    insert into private.report_notes (report_id, author_id, author_role, note) values (r.id, me, 'reviewer', btrim(p_note));
  end if;
  update private.reports set status = 'closed', outcome = p_outcome, closed_at = now() where id = r.id;
  if r.reporter_id is not null then
    insert into private.member_notices (member_id, kind, report_ref, category, outcome)
    values (r.reporter_id, 'report_closed_reporter', r.ref, r.category, p_outcome);
    perform private.record_event(me, 'report.closed', r.reporter_id, 'report', r.id, null,
                                 jsonb_build_object('category', r.category, 'outcome', p_outcome));
  end if;
  if r.reported_member_id is not null then
    insert into private.member_notices (member_id, kind, report_ref, category, outcome)
    values (r.reported_member_id, 'report_closed_reported', r.ref, r.category, p_outcome);
    perform private.record_event(me, 'report.closed', r.reported_member_id, 'report', r.id, null,
                                 jsonb_build_object('category', r.category, 'outcome', p_outcome));
  end if;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.report_message(uuid, text, text)', 'public.add_report_note(uuid, text)',
    'public.get_my_reports()', 'public.get_my_notices()', 'public.get_report_queue()', 'public.get_safety_reviewers(uuid)',
    'public.assign_report(uuid, uuid)', 'public.get_my_safety_cases()', 'public.get_assigned_report(uuid)',
    'public.close_report(uuid, text, text)'] loop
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
      when 'report.filed' then jsonb_build_object('category', e.metadata -> 'category')
      when 'report.assigned' then '{}'::jsonb
      when 'report.message_viewed' then '{}'::jsonb
      when 'report.closed' then jsonb_build_object('category', e.metadata -> 'category', 'outcome', e.metadata -> 'outcome')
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
