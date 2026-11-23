-- Phase 2 E1 + H3: venture proposals and Guild review (E1+H3 spec v1, V-1 to V-10; R-18, R-05, R-06).
--
-- A member proposes a venture with the UI-1D form (V-2; "mentoring" is not offered, R-05). They have at most one
-- open application and at most 3 submissions a day (V-3). Guild reviewers and Guild leads at aal2 (authz.has_role:
-- aal2 and a bound factor) read the queue and the application and write confidential notes; only a Guild lead
-- decides (V-4). Nobody may open, note on or decide an application where private.review_conflict applies (self,
-- declared link, same Pod), and the queue hides its content from them (V-5). Statuses (V-6): submitted ->
-- in_review -> accepted | changes_requested | declined; every decision carries feedback for the applicant;
-- changes_requested lets the applicant resubmit a new version (earlier versions are kept); accepted and declined
-- are final (no Undo, R-18). Confidential notes never reach the applicant (V-7). Every Guild open of an
-- application is logged in the applicant's access log (R-06). Audit events never carry proposal, note or feedback
-- text (V-8). All tables are private; everything goes through the functions below (V-9).

-- ------------------------------------------------------------------------------------------------ lists
create function private.venture_list(p_list text) returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select case p_list
    when 'areas' then array['software', 'data-ai', 'design', 'product', 'marketing', 'business', 'content', 'hardware', 'other']
    when 'stage' then array['idea', 'prototype', 'users', 'revenue']
    when 'team' then array['solo', 'pod', 'others']
    when 'support' then array['teammates', 'feedback', 'technical', 'design', 'business']
  end
$$;
revoke all on function private.venture_list(text) from public, anon, authenticated, service_role;

-- Member-written text of min..max characters, already trimmed (line breaks allowed; other control characters not).
create function private.venture_text_ok(p_value text, p_min int, p_max int) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_value is not null and char_length(p_value) >= p_min and private.text_ok(p_value, p_max)
$$;
revoke all on function private.venture_text_ok(text, int, int) from public, anon, authenticated, service_role;

-- A multi-choice answer: min..max values from the list, no duplicates, no nulls.
create function private.venture_choices_ok(p_values text[], p_list text, p_min int, p_max int) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_values is not null and array_position(p_values, null) is null
     and cardinality(p_values) between p_min and p_max
     and p_values <@ private.venture_list(p_list)
     and cardinality(p_values) = (select count(distinct v) from unnest(p_values) as v)
$$;
revoke all on function private.venture_choices_ok(text[], text, int, int) from public, anon, authenticated, service_role;

-- A full https link people can open: no spaces, no credentials, a dotted host.
create function private.venture_link_ok(p_value text) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_value is not null and char_length(p_value) <= 500
     and p_value ~ '^https://[^/@[:space:]]+\.[^/@[:space:]]+(/[^[:space:]]*)?$'
$$;
revoke all on function private.venture_link_ok(text) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ tables
create table private.venture_applications (
  id uuid primary key default gen_random_uuid(),
  ref bigint generated always as identity (start with 2001) unique,
  applicant_id uuid not null references public.members (id) on delete cascade,  -- account deletion: until R-26
  status text not null default 'submitted'
    check (status in ('submitted', 'in_review', 'changes_requested', 'accepted', 'declined')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((status in ('accepted', 'declined')) = (decided_at is not null))
);
create unique index venture_one_open on private.venture_applications (applicant_id)
  where status in ('submitted', 'in_review', 'changes_requested');

create table private.venture_versions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references private.venture_applications (id) on delete cascade,
  version int not null check (version >= 1),
  name text not null check (private.venture_text_ok(name, 3, 60)),
  summary text not null check (private.venture_text_ok(summary, 20, 140)),
  areas text[] not null check (private.venture_choices_ok(areas, 'areas', 1, 3)),
  problem text not null check (private.venture_text_ok(problem, 40, 1200)),
  approach text not null check (private.venture_text_ok(approach, 40, 1200)),
  stage text not null check (stage = any (private.venture_list('stage'))),
  team text not null check (team = any (private.venture_list('team'))),
  support text[] not null check (private.venture_choices_ok(support, 'support', 1, 5)),
  links text[] not null default '{}' check (cardinality(links) <= 3 and array_position(links, null) is null),
  created_at timestamptz not null default clock_timestamp(),
  unique (application_id, version)
);

-- The applicant's history: each status change, with feedback on decisions. No Guild identity.
create table private.venture_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references private.venture_applications (id) on delete cascade,
  status text not null check (status in ('submitted', 'in_review', 'changes_requested', 'accepted', 'declined')),
  feedback text check (feedback is null or private.venture_text_ok(feedback, 40, 1500)),
  created_at timestamptz not null default clock_timestamp(),
  check ((status in ('changes_requested', 'accepted', 'declined')) = (feedback is not null))
);

-- Guild-only notes (V-7). Never returned to the applicant.
create table private.venture_notes (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references private.venture_applications (id) on delete cascade,
  author_id uuid references public.members (id) on delete set null,
  author_role text not null check (author_role in ('guild_reviewer', 'guild_lead')),
  note text not null check (private.venture_text_ok(note, 5, 1500)),
  created_at timestamptz not null default clock_timestamp()
);

alter table private.venture_applications enable row level security;
alter table private.venture_versions enable row level security;
alter table private.venture_events enable row level security;
alter table private.venture_notes enable row level security;
revoke all on private.venture_applications, private.venture_versions, private.venture_events, private.venture_notes
  from public, anon, authenticated, service_role;

-- Versions, events and notes never change; a decided application never changes. Account deletion cascades.
-- (created_at uses clock_timestamp(): several rows can be written in one transaction and must keep their order.)
create function private.venture_rows_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_table_name = 'venture_applications' and tg_op = 'UPDATE'
     and to_jsonb(old) ->> 'status' not in ('accepted', 'declined') then
    return new;
  end if;
  raise exception '% rows do not change like that', tg_table_name using errcode = '42501';
end $$;
revoke all on function private.venture_rows_rules() from public, anon, authenticated, service_role;
create trigger venture_applications_rules before update or delete on private.venture_applications
  for each row execute function private.venture_rows_rules();
create trigger venture_versions_rules before update or delete on private.venture_versions
  for each row execute function private.venture_rows_rules();
create trigger venture_events_rules before update or delete on private.venture_events
  for each row execute function private.venture_rows_rules();
create trigger venture_notes_rules before update or delete on private.venture_notes
  for each row execute function private.venture_rows_rules();

-- ------------------------------------------------------------------------------------------------ helpers
-- A Guild reviewer or lead at aal2 with a bound factor (V-4). Returns the caller and the role used.
create function private.require_venture_reviewer() returns uuid
  language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or not (authz.has_role('guild_reviewer') or authz.has_role('guild_lead')) then
    raise exception 'a Guild reviewer or lead with a confirmed authenticator app is required' using errcode = '42501';
  end if;
  return auth.uid();
end $$;
revoke all on function private.require_venture_reviewer() from public, anon, authenticated, service_role;

-- The application, if the caller may work on it (V-5). Anything else is refused the same way.
create function private.venture_for_reviewer(p_app uuid, p_me uuid) returns private.venture_applications
  language plpgsql set search_path = '' as $$
declare
  a private.venture_applications;
begin
  select * into a from private.venture_applications where id = p_app for update;
  if not found or private.review_conflict(p_me, a.applicant_id) is not null then
    raise exception 'no such application' using errcode = 'P0002';
  end if;
  return a;
end $$;
revoke all on function private.venture_for_reviewer(uuid, uuid) from public, anon, authenticated, service_role;

-- Inserts a validated version from the form JSON. Unknown keys and wrong types are refused (22023); values outside
-- the lists or limits fail the table checks (23514).
create function private.insert_venture_version(p_app uuid, p_version int, p jsonb) returns void
  language plpgsql set search_path = '' as $$
declare
  allowed constant text[] := array['name', 'summary', 'areas', 'problem', 'approach', 'stage', 'team', 'support', 'links'];
  k text;
  v_links text[];
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'the proposal must be an object' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p) loop
    if not (k = any (allowed)) then
      raise exception 'unknown field %', k using errcode = '22023';
    end if;
  end loop;
  foreach k in array array['name', 'summary', 'problem', 'approach', 'stage', 'team'] loop
    if jsonb_typeof(p -> k) is distinct from 'string' then
      raise exception '% must be text', k using errcode = '22023';
    end if;
  end loop;
  foreach k in array array['areas', 'support', 'links'] loop
    if p ? k and (jsonb_typeof(p -> k) <> 'array'
                  or exists (select 1 from jsonb_array_elements(p -> k) e where jsonb_typeof(e) <> 'string')) then
      raise exception '% must be a list of text', k using errcode = '22023';
    end if;
  end loop;
  v_links := array(select btrim(x) from jsonb_array_elements_text(coalesce(p -> 'links', '[]')) x where btrim(x) <> '');
  if exists (select 1 from unnest(v_links) l where not private.venture_link_ok(l)) then
    raise exception 'links must be full https addresses' using errcode = '22023';
  end if;
  insert into private.venture_versions (application_id, version, name, summary, areas, problem, approach, stage, team,
                                        support, links)
  values (p_app, p_version, btrim(p ->> 'name'), btrim(p ->> 'summary'),
          array(select jsonb_array_elements_text(coalesce(p -> 'areas', '[]'))),
          btrim(p ->> 'problem'), btrim(p ->> 'approach'), p ->> 'stage', p ->> 'team',
          array(select jsonb_array_elements_text(coalesce(p -> 'support', '[]'))), v_links);
end $$;
revoke all on function private.insert_venture_version(uuid, int, jsonb) from public, anon, authenticated, service_role;

-- V-3: at most 3 submissions (first or resubmitted) a day.
create function private.venture_daily_limit(p_me uuid) returns void
  language plpgsql set search_path = '' as $$
begin
  if (select count(*) from private.venture_versions v join private.venture_applications a on a.id = v.application_id
      where a.applicant_id = p_me and v.created_at > now() - interval '1 day') >= 3 then
    raise exception 'at most 3 submissions a day' using errcode = '54000';
  end if;
end $$;
revoke all on function private.venture_daily_limit(uuid) from public, anon, authenticated, service_role;

-- The latest version as the form's JSON.
create function private.venture_latest_json(p_app uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object('version', v.version, 'name', v.name, 'summary', v.summary, 'areas', to_jsonb(v.areas),
                            'problem', v.problem, 'approach', v.approach, 'stage', v.stage, 'team', v.team,
                            'support', to_jsonb(v.support), 'links', to_jsonb(v.links))
  from private.venture_versions v where v.application_id = p_app order by v.version desc limit 1
$$;
revoke all on function private.venture_latest_json(uuid) from public, anon, authenticated, service_role;

create function private.venture_history_json(p_app uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'status', e.status, 'feedback', e.feedback, 'at', e.created_at)
                            order by e.created_at, e.id), '[]'::jsonb)
  from private.venture_events e where e.application_id = p_app
$$;
revoke all on function private.venture_history_json(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ applicant side
create function public.submit_venture(p_proposal jsonb) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from private.venture_applications
             where applicant_id = me and status in ('submitted', 'in_review', 'changes_requested')) then
    raise exception 'you already have an open application' using errcode = '55000';
  end if;
  perform private.venture_daily_limit(me);
  insert into private.venture_applications (applicant_id) values (me) returning id into new_id;
  perform private.insert_venture_version(new_id, 1, p_proposal);
  insert into private.venture_events (application_id, status) values (new_id, 'submitted');
  perform private.record_event(me, 'venture.submitted', me, 'venture_application', new_id, null, '{}');
  return new_id;
end $$;

create function public.resubmit_venture(p_application uuid, p_proposal jsonb) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  a private.venture_applications;
  next_version int;
begin
  select * into a from private.venture_applications where id = p_application for update;
  if me is null or not found or a.applicant_id <> me then
    raise exception 'no such application' using errcode = 'P0002';
  end if;
  if a.status <> 'changes_requested' then
    raise exception 'only an application with changes requested can be resubmitted' using errcode = '55000';
  end if;
  perform private.venture_daily_limit(me);
  select coalesce(max(version), 0) + 1 into next_version from private.venture_versions where application_id = a.id;
  perform private.insert_venture_version(a.id, next_version, p_proposal);
  update private.venture_applications set status = 'submitted', updated_at = now() where id = a.id;
  insert into private.venture_events (application_id, status) values (a.id, 'submitted');
  perform private.record_event(me, 'venture.resubmitted', me, 'venture_application', a.id, null, '{}');
end $$;

-- The applicant's own applications: proposal, status and history with feedback. Never notes, never Guild names.
create function public.get_my_ventures() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('application_id', a.id, 'ref', a.ref, 'status', a.status,
                                                       'created_at', a.created_at, 'decided_at', a.decided_at,
                                                       'proposal', private.venture_latest_json(a.id),
                                                       'history', private.venture_history_json(a.id))
                                    order by a.created_at desc)
                   from private.venture_applications a where a.applicant_id = me), '[]'::jsonb);
end $$;

-- ------------------------------------------------------------------------------------------------ Guild side
-- The queue (V-5): every application, newest first. The venture name and summary only when the caller may
-- work on it; otherwise the reason it is hidden. No applicant name here: it is shown when an application is
-- opened, and every open is logged (R-09, R-06).
create function public.get_venture_queue() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_venture_reviewer();
begin
  return coalesce((select jsonb_agg(
             case when c.conflict is null then
               jsonb_build_object('application_id', a.id, 'ref', a.ref, 'status', a.status, 'created_at', a.created_at,
                                  'updated_at', a.updated_at, 'name', l ->> 'name', 'summary', l ->> 'summary')
             else
               jsonb_build_object('application_id', a.id, 'ref', a.ref, 'status', a.status, 'created_at', a.created_at,
                                  'updated_at', a.updated_at, 'conflict', c.conflict)
             end order by a.created_at desc)
           from private.venture_applications a
           cross join lateral (select private.review_conflict(me, a.applicant_id) as conflict) c
           cross join lateral (select private.venture_latest_json(a.id) as l) v(l)), '[]'::jsonb);
end $$;

-- One application for the Guild: proposal, history and confidential notes. Logged in the applicant's access log
-- every time it is opened (R-06, V-7).
create function public.get_venture_application(p_application uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_venture_reviewer();
  a private.venture_applications;
begin
  a := private.venture_for_reviewer(p_application, me);
  perform private.record_event(me, 'venture.opened', a.applicant_id, 'venture_application', a.id, null, '{}');
  return jsonb_build_object(
    'application_id', a.id, 'ref', a.ref, 'status', a.status, 'created_at', a.created_at, 'decided_at', a.decided_at,
    'applicant', coalesce((select pr.display_name from public.profiles pr where pr.member_id = a.applicant_id), 'A Ceempod member'),
    'proposal', private.venture_latest_json(a.id),
    'versions', (select count(*) from private.venture_versions v where v.application_id = a.id),
    'history', private.venture_history_json(a.id),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'at', n.created_at, 'text', n.note,
                                                           'author', case when n.author_id = me then 'you' else n.author_role end)
                                        order by n.created_at, n.id)
                       from private.venture_notes n where n.application_id = a.id), '[]'::jsonb),
    'can_decide', authz.has_role('guild_lead'));
end $$;

create function public.start_venture_review(p_application uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_venture_reviewer();
  a private.venture_applications;
begin
  a := private.venture_for_reviewer(p_application, me);
  if a.status <> 'submitted' then
    raise exception 'only a submitted application can move into review' using errcode = '55000';
  end if;
  update private.venture_applications set status = 'in_review', updated_at = now() where id = a.id;
  insert into private.venture_events (application_id, status) values (a.id, 'in_review');
  perform private.record_event(me, 'venture.review_started', a.applicant_id, 'venture_application', a.id, null, '{}');
end $$;

create function public.add_venture_note(p_application uuid, p_note text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_venture_reviewer();
  a private.venture_applications;
begin
  a := private.venture_for_reviewer(p_application, me);
  if a.status in ('accepted', 'declined') then
    raise exception 'this application is decided' using errcode = '55000';
  end if;
  insert into private.venture_notes (application_id, author_id, author_role, note)
  values (a.id, me, case when authz.has_role('guild_lead') then 'guild_lead' else 'guild_reviewer' end, btrim(p_note));
  perform private.record_event(me, 'venture.note_added', a.applicant_id, 'venture_application', a.id, null, '{}');
end $$;

-- Only a Guild lead decides (V-4), with feedback for the applicant (V-6). Accepted and declined are final.
create function public.decide_venture(p_application uuid, p_outcome text, p_feedback text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_guild_lead();
  a private.venture_applications;
  is_final boolean := p_outcome in ('accepted', 'declined');
begin
  a := private.venture_for_reviewer(p_application, me);
  if a.status not in ('submitted', 'in_review') then
    raise exception 'this application is not waiting for a decision' using errcode = '55000';
  end if;
  if p_outcome is null or p_outcome not in ('accepted', 'changes_requested', 'declined') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  insert into private.venture_events (application_id, status, feedback) values (a.id, p_outcome, btrim(p_feedback));
  update private.venture_applications
     set status = p_outcome, updated_at = now(), decided_at = case when is_final then now() end
   where id = a.id;
  perform private.record_event(me, 'venture.decided', a.applicant_id, 'venture_application', a.id, null,
                               jsonb_build_object('outcome', p_outcome));
end $$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.submit_venture(jsonb)', 'public.resubmit_venture(uuid, jsonb)', 'public.get_my_ventures()',
    'public.get_venture_queue()', 'public.get_venture_application(uuid)', 'public.start_venture_review(uuid)',
    'public.add_venture_note(uuid, text)', 'public.decide_venture(uuid, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------- access log (C4 view)
-- Unchanged from 20261203120000 except one line: venture.decided shows its outcome. Other venture events have no
-- details (the view's default), and no event carries proposal, note or feedback text.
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
      when 'member.looked_up' then '{}'::jsonb
      when 'report.closed' then jsonb_build_object('category', e.metadata -> 'category', 'outcome', e.metadata -> 'outcome')
      when 'appeal.filed' then '{}'::jsonb
      when 'appeal.assigned' then '{}'::jsonb
      when 'appeal.decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'venture.decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'skill_level.raised' then
        jsonb_build_object('skill', e.metadata -> 'skill', 'from', e.metadata -> 'from', 'to', e.metadata -> 'to')
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
