-- Phase 2 D1: learning goals and evidence (D1 spec v1, approved 19 Nov 2026: G-1 to G-11; R-12, R-13).
--
-- learning_goals   written by the member: title, focus skill (the eight-skill list), optional why. ONE active
--                  goal per member, enforced by a partial unique index (R-12). Finished or set-aside goals stay,
--                  read-only, with their evidence (G-3).
-- evidence         against the active goal: title, the skill it shows, 1 to 3 https links, "what you did and what
--                  you learned". Links and text only, no files (R-13, M-17 open). States in D1: draft and
--                  completed ("Completed, review pending"); D2 adds assignment and review (G-5).
--
-- Editing stops when a reviewer is assigned (R-13, CF-22, G-6): a trigger refuses any change or deletion of
-- evidence once assigned_at is set, whoever the writer is (only an account deletion's cascade passes).
-- Who reads: the member only (G-8). Who writes: only the SECURITY DEFINER functions below, which take the member
-- from auth.uid(), need a completed onboarding, and audit every submitted change (G-9; no content in metadata).
-- The access-log view (C4) is recreated with detail allowlist entries for the new actions.

-- ------------------------------------------------------------------------------------------------ goals
create table public.learning_goals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  title text not null check (private.line_ok(title, 100)),
  focus_skill text not null check (focus_skill = any (private.onboarding_list('skills'))),
  why text check (private.line_ok(why, 300)),
  status text not null default 'active' check (status in ('active', 'finished', 'set_aside')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status = 'active') = (closed_at is null))
);
create unique index learning_goals_one_active on public.learning_goals (member_id) where status = 'active';
alter table public.learning_goals enable row level security;
revoke all on public.learning_goals from public, anon, authenticated, service_role;
grant select on public.learning_goals to authenticated;
create policy learning_goals_read_own on public.learning_goals for select to authenticated
  using (member_id = (select auth.uid()));

-- --------------------------------------------------------------------------------------------- evidence
create table public.evidence (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  goal_id uuid not null references public.learning_goals (id) on delete cascade,
  skill text not null check (skill = any (private.onboarding_list('skills'))),
  title text not null check (private.line_ok(title, 100)),
  links text[] not null default '{}' check (private.links_ok(links)),
  summary text check (private.text_ok(summary, 2000)),
  status text not null default 'draft' check (status in ('draft', 'completed')),
  ever_submitted boolean not null default false,
  submitted_at timestamptz,
  assigned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Completed evidence has at least one link and the summary (G-4); a draft may be unfinished.
  check (status = 'draft' or (cardinality(links) between 1 and 3 and summary is not null)),
  check ((status = 'completed') = (submitted_at is not null)),
  check (assigned_at is null or status = 'completed')
);
create index evidence_goal on public.evidence (goal_id, created_at);
create index evidence_member on public.evidence (member_id, status);
alter table public.evidence enable row level security;
revoke all on public.evidence from public, anon, authenticated, service_role;
grant select on public.evidence to authenticated;
create policy evidence_read_own on public.evidence for select to authenticated
  using (member_id = (select auth.uid()));

-- Once a reviewer is assigned, evidence never changes and cannot be deleted (G-6, G-7). Only the cascade of an
-- account deletion passes (GAP-10). D2 will extend this for the review states.
create function private.evidence_locked_after_assignment() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if old.assigned_at is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'evidence is locked once a reviewer is assigned' using errcode = '42501';
end $$;
revoke all on function private.evidence_locked_after_assignment() from public, anon, authenticated, service_role;
create trigger evidence_locked_after_assignment before update or delete on public.evidence
  for each row execute function private.evidence_locked_after_assignment();

-- ------------------------------------------------------------------------------------------- functions
-- The caller's own active goal, locked for this change; refuses when there is none.
create function private.my_active_goal(p_me uuid) returns public.learning_goals
  language plpgsql set search_path = '' as $$
declare
  g public.learning_goals;
begin
  select * into g from public.learning_goals where member_id = p_me and status = 'active' for update;
  if not found then
    raise exception 'add a learning goal first' using errcode = '55000';
  end if;
  return g;
end $$;
revoke all on function private.my_active_goal(uuid) from public, anon, authenticated, service_role;

-- The caller's own evidence on their ACTIVE goal, locked; anything else (another member's, a closed goal's,
-- unknown) is refused the same way, so ids of other members' evidence reveal nothing.
create function private.my_open_evidence(p_me uuid, p_evidence uuid) returns public.evidence
  language plpgsql set search_path = '' as $$
declare
  e public.evidence;
begin
  select ev.* into e from public.evidence ev
  join public.learning_goals g on g.id = ev.goal_id and g.status = 'active'
  where ev.id = p_evidence and ev.member_id = p_me
  for update of ev;
  if not found then
    raise exception 'no such evidence on your active goal' using errcode = '22023';
  end if;
  return e;
end $$;
revoke all on function private.my_open_evidence(uuid, uuid) from public, anon, authenticated, service_role;

create function public.create_goal(p_title text, p_focus_skill text, p_why text default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  new_id uuid;
begin
  -- A second active goal fails on learning_goals_one_active (unique_violation, 23505): R-12.
  insert into public.learning_goals (member_id, title, focus_skill, why)
  values (me, nullif(btrim(p_title), ''), p_focus_skill, nullif(btrim(p_why), ''))
  returning id into new_id;
  perform private.record_event(me, 'goal.created', me, 'learning_goal', new_id, null,
                               jsonb_build_object('focus_skill', p_focus_skill));
  return new_id;
end $$;

create function public.close_goal(p_goal uuid, p_outcome text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  g public.learning_goals := private.my_active_goal(me);
begin
  if p_goal is distinct from g.id then
    raise exception 'that is not your active goal' using errcode = '22023';
  end if;
  if p_outcome is null or p_outcome not in ('finished', 'set_aside') then
    raise exception 'unknown outcome' using errcode = '22023';
  end if;
  update public.learning_goals set status = p_outcome, closed_at = now() where id = g.id;
  perform private.record_event(me, 'goal.closed', me, 'learning_goal', g.id, null,
                               jsonb_build_object('outcome', p_outcome));
end $$;

-- Creates a draft on the active goal (p_evidence null) or updates the caller's draft or completed, unassigned
-- evidence. Only title, skill, links and summary; only the keys given. A change to completed evidence is audited
-- as evidence.edited with the changed field names (never values). Returns the evidence id.
create function public.save_evidence(p_evidence uuid, p_fields jsonb) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  g public.learning_goals := private.my_active_goal(me);
  e public.evidence;
  after public.evidence;
  allowed constant text[] := array['title', 'skill', 'links', 'summary'];
  changed text[];
  f jsonb := p_fields;
begin
  if f is null or jsonb_typeof(f) <> 'object' or f = '{}'::jsonb then
    raise exception 'fields must be a non-empty object' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(f) k where k <> all (allowed)) then
    raise exception 'unknown evidence field' using errcode = '22023';
  end if;

  if p_evidence is null then
    if (select count(*) from public.evidence where goal_id = g.id) >= 30 then
      raise exception 'at most 30 evidence items per goal' using errcode = '54000';
    end if;
    insert into public.evidence (member_id, goal_id, skill, title, links, summary)
    values (me, g.id, coalesce(private.json_line(f, 'skill'), g.focus_skill), private.json_line(f, 'title'),
            case when f ? 'links' then private.json_choices(f, 'links') else '{}' end, private.json_line(f, 'summary'))
    returning * into after;
    return after.id;
  end if;

  e := private.my_open_evidence(me, p_evidence);
  if e.assigned_at is not null then
    raise exception 'evidence is locked once a reviewer is assigned' using errcode = '42501';
  end if;
  update public.evidence set
    title = case when f ? 'title' then private.json_line(f, 'title') else title end,
    skill = case when f ? 'skill' then private.json_line(f, 'skill') else skill end,
    links = case when f ? 'links' then private.json_choices(f, 'links') else links end,
    summary = case when f ? 'summary' then private.json_line(f, 'summary') else summary end,
    updated_at = now()
  where id = e.id
  returning * into after;
  if e.status = 'completed' then
    select coalesce(array_agg(k order by k), '{}') into changed from unnest(allowed) as k
    where to_jsonb(e) -> k is distinct from to_jsonb(after) -> k;
    if cardinality(changed) > 0 then
      perform private.record_event(me, 'evidence.edited', me, 'evidence', e.id, null,
                                   jsonb_build_object('fields', to_jsonb(changed), 'skill', after.skill));
    end if;
  end if;
  return e.id;
end $$;

-- Draft to completed ("Completed, review pending"). Needs a title, 1-3 links and the summary (constraint, 23514).
create function public.submit_evidence(p_evidence uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  e public.evidence := private.my_open_evidence(me, p_evidence);
begin
  if e.status <> 'draft' then
    raise exception 'already submitted' using errcode = '55000';
  end if;
  update public.evidence set status = 'completed', submitted_at = now(), ever_submitted = true, updated_at = now()
  where id = e.id;
  perform private.record_event(me, 'evidence.submitted', me, 'evidence', e.id, null, jsonb_build_object('skill', e.skill));
end $$;

-- Completed and not yet assigned: back to draft (G-7).
create function public.withdraw_evidence(p_evidence uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  e public.evidence := private.my_open_evidence(me, p_evidence);
begin
  if e.status <> 'completed' then
    raise exception 'only submitted evidence can be withdrawn' using errcode = '55000';
  end if;
  if e.assigned_at is not null then
    raise exception 'evidence is locked once a reviewer is assigned' using errcode = '42501';
  end if;
  update public.evidence set status = 'draft', submitted_at = null, updated_at = now() where id = e.id;
  perform private.record_event(me, 'evidence.withdrawn', me, 'evidence', e.id, null, jsonb_build_object('skill', e.skill));
end $$;

-- Deletes a draft (G-7). Audited only if it had been submitted before (it then left a trace in the log).
create function public.delete_evidence_draft(p_evidence uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  e public.evidence := private.my_open_evidence(me, p_evidence);
begin
  if e.status <> 'draft' then
    raise exception 'only drafts can be deleted' using errcode = '55000';
  end if;
  delete from public.evidence where id = e.id;
  if e.ever_submitted then
    perform private.record_event(me, 'evidence.deleted', me, 'evidence', e.id, null, jsonb_build_object('skill', e.skill));
  end if;
end $$;

revoke all on function public.create_goal(text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.close_goal(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.save_evidence(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.submit_evidence(uuid) from public, anon, authenticated, service_role;
revoke all on function public.withdraw_evidence(uuid) from public, anon, authenticated, service_role;
revoke all on function public.delete_evidence_draft(uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_goal(text, text, text) to authenticated;
grant execute on function public.close_goal(uuid, text) to authenticated;
grant execute on function public.save_evidence(uuid, jsonb) to authenticated;
grant execute on function public.submit_evidence(uuid) to authenticated;
grant execute on function public.withdraw_evidence(uuid) to authenticated;
grant execute on function public.delete_evidence_draft(uuid) to authenticated;

-- ------------------------------------------------------------------------------- access log (C4 view)
-- Same view, with allowlist entries for the D1 actions (skill, outcome, field names; never content).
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
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
