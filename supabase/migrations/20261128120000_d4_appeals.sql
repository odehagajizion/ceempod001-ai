-- Phase 2 D4: evidence appeals (D4 spec v1, approved 19 Nov 2026: A-1 to A-11; R-15, R-17).
--
-- A member can appeal a "Not yet" review within 14 days of it being sent (A-1, A-2), once per review (A-6), with
-- a reason. The Guild lead (aal2) assigns an INDEPENDENT decider (A-4, R-17): a reviewer role holder who is not
-- the original reviewer, not the member, and has no declared link with the member (same Pod and shared venture
-- once those exist). The decider upholds or not, with reasoning (A-5); upheld raises the level one step through
-- D3 (raise_level with the appeal as source). The original review never changes and stays visible (A-7); levels
-- never go down, including while an appeal is open (A-8, R-15, 8.10-5). The member never learns who decided, and
-- the original reviewer sees the outcome only (A-9). Every step is audited by role (A-10). No API table access.

create table private.appeals (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references private.review_assignments (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  reason text not null check (private.text_ok(reason, 2000)),
  filed_at timestamptz not null default now(),
  status text not null default 'filed' check (status in ('filed', 'assigned', 'decided')),
  decider_id uuid references public.members (id),
  assigned_by uuid references public.members (id),
  assigned_at timestamptz,
  outcome text check (outcome in ('upheld', 'not_upheld')),
  reasoning text check (private.text_ok(reasoning, 2000)),
  decided_at timestamptz,
  check ((status = 'filed') = (decider_id is null)),
  check ((status = 'decided') = (outcome is not null and reasoning is not null and decided_at is not null)),
  check (decider_id is null or decider_id <> member_id)
);
alter table private.appeals enable row level security;
revoke all on private.appeals from public, anon, authenticated, service_role;

-- Filed -> assigned -> decided; nothing changes after the decision; never deleted (account deletion cascades).
create function private.appeals_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    raise exception 'appeals are never deleted' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'status' - 'decider_id' - 'assigned_by' - 'assigned_at' - 'outcome' - 'reasoning' - 'decided_at')
       <> (to_jsonb(old) - 'status' - 'decider_id' - 'assigned_by' - 'assigned_at' - 'outcome' - 'reasoning' - 'decided_at')
     or not ((old.status = 'filed' and new.status = 'assigned' and new.outcome is null)
          or (old.status = 'assigned' and new.status = 'decided' and new.decider_id = old.decider_id
              and new.assigned_at = old.assigned_at and new.assigned_by = old.assigned_by)) then
    raise exception 'an appeal only moves from filed to assigned to decided, and never changes after' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.appeals_rules() from public, anon, authenticated, service_role;
create trigger appeals_rules before update or delete on private.appeals
  for each row execute function private.appeals_rules();

alter table private.skill_level_events
  add constraint skill_level_events_appeal_fk foreign key (appeal_id) references private.appeals (id);

-- ------------------------------------------------------------------------------------------------ member
create function public.file_appeal(p_assignment uuid, p_reason text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments;
  r private.reviews;
  new_id uuid;
begin
  select * into a from private.review_assignments where id = p_assignment and member_id = auth.uid() and status = 'sent';
  if not found then
    raise exception 'no sent review of yours' using errcode = '42501';
  end if;
  select * into r from private.reviews where assignment_id = a.id;
  if r.decision <> 'not_yet' then
    raise exception 'only a "not yet" decision can be appealed' using errcode = '22023';
  end if;
  if now() > r.sent_at + interval '14 days' then
    raise exception 'the 14 days to appeal have passed' using errcode = '55000';
  end if;
  -- A second appeal of the same review fails on the unique assignment_id (23505): A-6.
  insert into private.appeals (assignment_id, member_id, reason) values (a.id, a.member_id, nullif(btrim(p_reason), ''))
  returning id into new_id;
  perform private.record_event(auth.uid(), 'appeal.filed', a.member_id, 'evidence', a.evidence_id, null, '{}');
  return new_id;
end $$;

-- ------------------------------------------------------------------------------------------- Guild lead
-- Why a person cannot decide this appeal, or null (A-4): not a reviewer, the original reviewer, the member, or linked.
create function private.decider_conflict(p_appeal uuid, p_decider uuid) returns text
  language sql stable set search_path = '' as $$
  select case
    when not private.active_reviewer(p_decider) then 'not_reviewer'
    when p_decider = a.reviewer_id then 'original_reviewer'
    else private.review_conflict(p_decider, ap.member_id)
  end
  from private.appeals ap join private.review_assignments a on a.id = ap.assignment_id
  where ap.id = p_appeal
$$;
revoke all on function private.decider_conflict(uuid, uuid) from public, anon, authenticated, service_role;

create function public.get_appeal_queue() returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_guild_lead();
  return coalesce((select jsonb_agg(jsonb_build_object(
                     'appeal_id', ap.id, 'filed_at', ap.filed_at, 'skill', e.skill,
                     'options', (select coalesce(jsonb_agg(jsonb_build_object(
                                   'reviewer_id', r.member_id, 'name', coalesce(p.display_name, 'A reviewer'),
                                   'conflict', private.decider_conflict(ap.id, r.member_id)) order by p.display_name), '[]'::jsonb)
                                 from public.role_assignments r left join public.profiles p on p.member_id = r.member_id
                                 where r.role = 'reviewer' and r.revoked_at is null))
                     order by ap.filed_at)
                   from private.appeals ap
                   join private.review_assignments a on a.id = ap.assignment_id
                   join public.evidence e on e.id = a.evidence_id
                   where ap.status = 'filed'), '[]'::jsonb);
end $$;

create function public.assign_appeal(p_appeal uuid, p_decider uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  lead uuid := private.require_guild_lead();
  ap private.appeals;
  why text;
begin
  select * into ap from private.appeals where id = p_appeal for update;
  if not found or ap.status <> 'filed' then
    raise exception 'that appeal is not waiting for a decider' using errcode = '22023';
  end if;
  why := private.decider_conflict(ap.id, p_decider);
  if why = 'not_reviewer' then
    raise exception 'that member does not hold the reviewer role' using errcode = '22023';
  elsif why is not null then
    raise exception 'conflict: %', why using errcode = 'CEC01';
  end if;
  update private.appeals set status = 'assigned', decider_id = p_decider, assigned_by = lead, assigned_at = now() where id = ap.id;
  perform private.record_event(lead, 'appeal.assigned', ap.member_id, 'appeal', ap.id, null, '{}');
end $$;

-- ---------------------------------------------------------------------------------------------- decider
create function private.my_appeal(p_appeal uuid) returns private.appeals
  language plpgsql set search_path = '' as $$
declare
  ap private.appeals;
begin
  select * into ap from private.appeals where id = p_appeal and decider_id = auth.uid() for update;
  if not found or not authz.has_role('reviewer') then
    raise exception 'no such appeal for you' using errcode = '42501';
  end if;
  return ap;
end $$;
revoke all on function private.my_appeal(uuid) from public, anon, authenticated, service_role;

create function public.get_my_appeal_cases() returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not authz.has_role('reviewer') then
    raise exception 'the reviewer role is required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('appeal_id', ap.id, 'status', ap.status, 'assigned_at', ap.assigned_at,
                                                       'skill', e.skill, 'title', e.title) order by ap.assigned_at desc)
                   from private.appeals ap
                   join private.review_assignments a on a.id = ap.assignment_id
                   join public.evidence e on e.id = a.evidence_id
                   where ap.decider_id = auth.uid()), '[]'::jsonb);
end $$;

-- The appeal case (A-9): the evidence record as in D2, the original review and corrections, the member's reason.
create function public.get_appeal_case(p_appeal uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  ap private.appeals := private.my_appeal(p_appeal);
  a private.review_assignments;
  e public.evidence;
begin
  select * into a from private.review_assignments where id = ap.assignment_id;
  select * into e from public.evidence where id = a.evidence_id;
  return jsonb_build_object(
    'appeal_id', ap.id, 'status', ap.status, 'reason', ap.reason, 'filed_at', ap.filed_at,
    'outcome', ap.outcome, 'reasoning', ap.reasoning, 'decided_at', ap.decided_at,
    'member_name', coalesce((select p.display_name from public.profiles p where p.member_id = a.member_id), 'A Ceempod member'),
    'goal_title', (select g.title from public.learning_goals g where g.id = e.goal_id),
    'skill', e.skill, 'title', e.title, 'links', to_jsonb(e.links), 'summary', e.summary, 'submitted_at', e.submitted_at,
    'review', (select to_jsonb(r) - 'assignment_id' from private.reviews r where r.assignment_id = a.id),
    'corrections', coalesce((select jsonb_agg(jsonb_build_object('body', c.body, 'added_at', c.added_at) order by c.added_at)
                             from private.review_corrections c where c.assignment_id = a.id), '[]'::jsonb));
end $$;

create function public.decide_appeal(p_appeal uuid, p_outcome text, p_reasoning text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  ap private.appeals := private.my_appeal(p_appeal);
  ev_id uuid;
begin
  if ap.status <> 'assigned' then
    raise exception 'this appeal is already decided' using errcode = '55000';
  end if;
  if p_outcome is null or p_outcome not in ('upheld', 'not_upheld') then
    raise exception 'choose upheld or not upheld' using errcode = '22023';
  end if;
  update private.appeals set status = 'decided', outcome = p_outcome, reasoning = nullif(btrim(p_reasoning), ''), decided_at = now()
  where id = ap.id;
  select a.evidence_id into ev_id from private.review_assignments a where a.id = ap.assignment_id;
  perform private.record_event(ap.decider_id, 'appeal.decided', ap.member_id, 'appeal', ap.id, null,
                               jsonb_build_object('outcome', p_outcome));
  if p_outcome = 'upheld' then
    perform private.raise_level(ev_id, null, ap.id);  -- A-5 through D3: one step, once per evidence chain
  end if;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.file_appeal(uuid, text)', 'public.get_appeal_queue()', 'public.assign_appeal(uuid, uuid)',
                           'public.get_my_appeal_cases()', 'public.get_appeal_case(uuid)', 'public.decide_appeal(uuid, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ----------------------------------------------------------------- D2 readers gain the appeal (A-7, A-9)
create or replace function public.get_review_case(p_assignment uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments := private.my_assignment(p_assignment);
  e public.evidence;
begin
  if a.status = 'declined' then
    raise exception 'no such assignment for you' using errcode = '42501';
  end if;
  if a.opened_at is null then
    update private.review_assignments set opened_at = now() where id = a.id;
    perform private.record_event(a.reviewer_id, 'review.opened', a.member_id, 'evidence', a.evidence_id, null, '{}');
  end if;
  select * into e from public.evidence where id = a.evidence_id;
  return jsonb_build_object(
    'assignment_id', a.id, 'status', a.status, 'assigned_at', a.assigned_at,
    'member_name', coalesce((select p.display_name from public.profiles p where p.member_id = a.member_id), 'A Ceempod member'),
    'goal_title', (select g.title from public.learning_goals g where g.id = e.goal_id),
    'skill', e.skill, 'title', e.title, 'links', to_jsonb(e.links), 'summary', e.summary, 'submitted_at', e.submitted_at,
    'question', (select jsonb_build_object('question', q.question, 'asked_at', q.asked_at, 'reply', q.reply, 'replied_at', q.replied_at)
                 from private.review_questions q where q.assignment_id = a.id),
    'review', (select to_jsonb(r) - 'assignment_id' from private.reviews r where r.assignment_id = a.id),
    'appeal_outcome', (select ap.outcome from private.appeals ap where ap.assignment_id = a.id and ap.status = 'decided'),
    'corrections', coalesce((select jsonb_agg(jsonb_build_object('body', c.body, 'added_at', c.added_at) order by c.added_at)
                             from private.review_corrections c where c.assignment_id = a.id), '[]'::jsonb));
end $$;

create or replace function public.get_evidence_reviews(p_evidence uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
                     'assignment_id', a.id, 'status', a.status, 'assigned_at', a.assigned_at,
                     'question', (select jsonb_build_object('question', q.question, 'asked_at', q.asked_at,
                                                            'reply', q.reply, 'replied_at', q.replied_at)
                                  from private.review_questions q where q.assignment_id = a.id),
                     'review', (select to_jsonb(r) - 'assignment_id' from private.reviews r where r.assignment_id = a.id),
                     'appeal', (select jsonb_build_object('status', ap.status, 'reason', ap.reason, 'filed_at', ap.filed_at,
                                                          'outcome', ap.outcome, 'reasoning', ap.reasoning, 'decided_at', ap.decided_at)
                                from private.appeals ap where ap.assignment_id = a.id),
                     'appeal_until', (select r.sent_at + interval '14 days' from private.reviews r
                                      where r.assignment_id = a.id and r.decision = 'not_yet'),
                     'corrections', coalesce((select jsonb_agg(jsonb_build_object('body', c.body, 'added_at', c.added_at)
                                                               order by c.added_at)
                                              from private.review_corrections c where c.assignment_id = a.id), '[]'::jsonb))
                     order by a.assigned_at)
                   from private.review_assignments a
                   where a.evidence_id = p_evidence and a.member_id = auth.uid() and a.status in ('open', 'sent')), '[]'::jsonb);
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
