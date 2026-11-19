-- Phase 2 D2: evidence review (D2 spec v1, approved 19 Nov 2026: V-1 to V-13; R-15, R-16).
--
-- Tables live in `private` with no privilege for any API role: members, reviewers and the Guild lead see review
-- data only through the functions below, each returning exactly what that person may see (V-10: the member never
-- sees who reviewed; the reviewer sees the member's name, goal, skill and that evidence only).
--
--   review_assignments   Guild lead (aal2) assigns completed, unassigned evidence to a reviewer (V-2). Refused on a
--                        conflict: self, or an active declared link in either direction (same Pod and shared venture
--                        are checked here once Pods and ventures exist). A repeat (2 of the reviewer's last 3
--                        assignments are this member) needs the lead's confirmation and is recorded (AP-06).
--   reviews              one per sent assignment: four ratings, a decision, feedback. Never changes (V-6, V-7).
--   review_questions     "I need more information": one question, one reply, then a final decision (V-5).
--   review_corrections   append-only text added to a sent review (V-7).
--
-- Evidence (D1) stays `completed` throughout; assigned_at is set on assignment and cleared on decline. The D1 lock
-- trigger is replaced so that ONLY these functions can change assigned_at, and nothing else on assigned evidence
-- ever changes. Every action is audited with the member as subject (V-11); no text goes into metadata.

-- --------------------------------------------------------------------------------------------- evidence
alter table public.evidence add column revision_of uuid references public.evidence (id);

create or replace function private.evidence_locked_after_assignment() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.assigned_at is null or pg_trigger_depth() > 1 then return old; end if;
    raise exception 'evidence is locked once a reviewer is assigned' using errcode = '42501';
  end if;
  -- Assignment and decline (D2 functions only, flagged for this transaction) may change assigned_at alone.
  if current_setting('ceempod.review_assignment', true) = 'on'
     and (to_jsonb(new) - 'assigned_at' - 'updated_at') = (to_jsonb(old) - 'assigned_at' - 'updated_at') then
    return new;
  end if;
  if old.assigned_at is null and new.assigned_at is null then
    return new;
  end if;
  raise exception 'evidence is locked once a reviewer is assigned' using errcode = '42501';
end $$;

create function private.set_evidence_assignment(p_evidence uuid, p_at timestamptz) returns void
  language plpgsql set search_path = '' as $$
begin
  perform set_config('ceempod.review_assignment', 'on', true);
  update public.evidence set assigned_at = p_at, updated_at = now() where id = p_evidence;
  perform set_config('ceempod.review_assignment', 'off', true);
end $$;
revoke all on function private.set_evidence_assignment(uuid, timestamptz) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ tables
create table private.review_assignments (
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references public.evidence (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  reviewer_id uuid not null references public.members (id) on delete cascade,
  assigned_by uuid not null references public.members (id),
  assigned_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'declined', 'sent')),
  repeat_warning boolean not null default false,
  opened_at timestamptz,
  declined_at timestamptz,
  check (member_id <> reviewer_id),
  check ((status = 'declined') = (declined_at is not null))
);
create unique index review_assignments_one_live on private.review_assignments (evidence_id) where status in ('open', 'sent');
create index review_assignments_reviewer on private.review_assignments (reviewer_id, assigned_at desc);
create index review_assignments_member on private.review_assignments (member_id, assigned_at desc);

create table private.reviews (
  assignment_id uuid primary key references private.review_assignments (id) on delete cascade,
  rating_1 text not null check (rating_1 in ('not_yet', 'meets', 'strong')),
  rating_2 text not null check (rating_2 in ('not_yet', 'meets', 'strong')),
  rating_3 text not null check (rating_3 in ('not_yet', 'meets', 'strong')),
  rating_4 text not null check (rating_4 in ('not_yet', 'meets', 'strong')),
  decision text not null check (decision in ('meets', 'not_yet')),
  feedback text not null check (private.text_ok(feedback, 2000)),
  sent_at timestamptz not null default now()
);

create table private.review_questions (
  assignment_id uuid primary key references private.review_assignments (id) on delete cascade,
  question text not null check (private.text_ok(question, 2000)),
  asked_at timestamptz not null default now(),
  reply text check (private.text_ok(reply, 2000)),
  replied_at timestamptz,
  check ((reply is null) = (replied_at is null))
);

create table private.review_corrections (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references private.review_assignments (id) on delete cascade,
  body text not null check (private.text_ok(body, 2000)),
  added_at timestamptz not null default now()
);

alter table private.review_assignments enable row level security;
alter table private.reviews enable row level security;
alter table private.review_questions enable row level security;
alter table private.review_corrections enable row level security;
revoke all on private.review_assignments, private.reviews, private.review_questions, private.review_corrections
  from public, anon, authenticated, service_role;

-- Sent reviews and corrections never change (only an account deletion's cascade removes them). Assignments change
-- only along open -> declined | sent, with opened_at set once. A question never changes; its reply is set once.
create function private.review_rows_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  if tg_table_name = 'review_assignments' and tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'status' - 'opened_at' - 'declined_at') = (to_jsonb(old) - 'status' - 'opened_at' - 'declined_at')
       and (old.opened_at is null or new.opened_at = old.opened_at)
       and (old.status = 'open'  -- open -> declined | sent (and opened_at set once)
            or (new.status = old.status and new.declined_at is not distinct from old.declined_at
                and old.opened_at is null and new.opened_at is not null)) then  -- first view of a sent case
      return new;
    end if;
  end if;
  if tg_table_name = 'review_questions' and tg_op = 'UPDATE' then
    if old.reply is null and new.question = old.question and new.asked_at = old.asked_at then
      return new;
    end if;
  end if;
  raise exception '% rows are not changed or deleted', tg_table_name using errcode = '42501';
end $$;
revoke all on function private.review_rows_immutable() from public, anon, authenticated, service_role;
create trigger review_assignments_rules before update or delete on private.review_assignments
  for each row execute function private.review_rows_immutable();
create trigger reviews_immutable before update or delete on private.reviews
  for each row execute function private.review_rows_immutable();
create trigger review_questions_rules before update or delete on private.review_questions
  for each row execute function private.review_rows_immutable();
create trigger review_corrections_immutable before update or delete on private.review_corrections
  for each row execute function private.review_rows_immutable();

-- ------------------------------------------------------------------------------------------- helpers
create function private.require_guild_lead() returns uuid
  language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or not authz.has_role('guild_lead') then
    raise exception 'a Guild lead with a confirmed authenticator app is required' using errcode = '42501';
  end if;
  return auth.uid();
end $$;
revoke all on function private.require_guild_lead() from public, anon, authenticated, service_role;

-- The caller's own assignment, locked. Anything else is refused the same way (no information about others).
create function private.my_assignment(p_assignment uuid) returns private.review_assignments
  language plpgsql set search_path = '' as $$
declare
  a private.review_assignments;
begin
  select * into a from private.review_assignments
  where id = p_assignment and reviewer_id = auth.uid() for update;
  if not found or not authz.has_role('reviewer') then
    raise exception 'no such assignment for you' using errcode = '42501';
  end if;
  return a;
end $$;
revoke all on function private.my_assignment(uuid) from public, anon, authenticated, service_role;

-- Why a reviewer cannot take this member's evidence: 'self', 'declared_link', or null when there is no conflict.
create function private.review_conflict(p_reviewer uuid, p_member uuid) returns text
  language sql stable set search_path = '' as $$
  select case
    when p_reviewer = p_member then 'self'
    when exists (select 1 from public.declared_links l where l.ended_at is null
                 and ((l.member_id = p_reviewer and l.other_member_id = p_member)
                   or (l.member_id = p_member and l.other_member_id = p_reviewer))) then 'declared_link'
    -- Same Pod and shared venture: checked here once Pod membership and ventures exist (E batches, GAP-06).
    else null
  end
$$;
revoke all on function private.review_conflict(uuid, uuid) from public, anon, authenticated, service_role;

-- AP-06: the member is in 2 of the reviewer's last 3 live or sent assignments.
create function private.review_repeat(p_reviewer uuid, p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select (select count(*) from (select a.member_id from private.review_assignments a
                                where a.reviewer_id = p_reviewer and a.status in ('open', 'sent')
                                order by a.assigned_at desc limit 3) last3
          where last3.member_id = p_member) >= 2
$$;
revoke all on function private.review_repeat(uuid, uuid) from public, anon, authenticated, service_role;

create function private.active_reviewer(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from public.role_assignments r
                 where r.member_id = p_member and r.role = 'reviewer' and r.revoked_at is null)
$$;
revoke all on function private.active_reviewer(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------ Guild lead
-- The queue: completed, unassigned evidence. No member identity or content: the lead needs neither to assign.
create function public.get_assignment_queue() returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_guild_lead();
  return coalesce((select jsonb_agg(jsonb_build_object('evidence_id', e.id, 'skill', e.skill, 'submitted_at', e.submitted_at)
                                    order by e.submitted_at)
                   from public.evidence e where e.status = 'completed' and e.assigned_at is null), '[]'::jsonb);
end $$;

-- Reviewers for one piece of evidence, each with its conflict (refused) or repeat (needs confirmation) result.
create function public.get_reviewer_options(p_evidence uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  member uuid;
begin
  perform private.require_guild_lead();
  select e.member_id into member from public.evidence e
  where e.id = p_evidence and e.status = 'completed' and e.assigned_at is null;
  if member is null then
    raise exception 'that evidence is not waiting for a reviewer' using errcode = '22023';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
                     'reviewer_id', r.member_id,
                     'name', coalesce(p.display_name, 'A reviewer'),
                     'conflict', private.review_conflict(r.member_id, member),
                     'repeat', private.review_repeat(r.member_id, member)) order by p.display_name)
                   from public.role_assignments r left join public.profiles p on p.member_id = r.member_id
                   where r.role = 'reviewer' and r.revoked_at is null), '[]'::jsonb);
end $$;

create function public.assign_review(p_evidence uuid, p_reviewer uuid, p_confirm_repeat boolean default false) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  lead uuid := private.require_guild_lead();
  e public.evidence;
  repeat boolean;
  new_id uuid;
begin
  select * into e from public.evidence where id = p_evidence for update;
  if not found or e.status <> 'completed' or e.assigned_at is not null then
    raise exception 'that evidence is not waiting for a reviewer' using errcode = '22023';
  end if;
  if not private.active_reviewer(p_reviewer) then
    raise exception 'that member does not hold the reviewer role' using errcode = '22023';
  end if;
  if private.review_conflict(p_reviewer, e.member_id) is not null then
    raise exception 'conflict: %', private.review_conflict(p_reviewer, e.member_id) using errcode = 'CEC01';
  end if;
  repeat := private.review_repeat(p_reviewer, e.member_id);
  if repeat and not coalesce(p_confirm_repeat, false) then
    raise exception 'this reviewer reviewed this member in 2 of their last 3 reviews: confirm to continue' using errcode = 'CEW01';
  end if;
  insert into private.review_assignments (evidence_id, member_id, reviewer_id, assigned_by, repeat_warning)
  values (e.id, e.member_id, p_reviewer, lead, repeat) returning id into new_id;
  perform private.set_evidence_assignment(e.id, now());
  perform private.record_event(lead, 'review.assigned', e.member_id, 'evidence', e.id, null,
                               jsonb_build_object('repeat_warning', repeat));
  return new_id;
end $$;

-- ------------------------------------------------------------------------------------------- reviewer
create function public.get_my_assignments() returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not authz.has_role('reviewer') then
    raise exception 'the reviewer role is required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
                     'assignment_id', a.id, 'status', a.status, 'assigned_at', a.assigned_at, 'skill', e.skill,
                     'title', e.title, 'waiting_for_reply', (q.assignment_id is not null and q.reply is null))
                     order by a.assigned_at desc)
                   from private.review_assignments a
                   join public.evidence e on e.id = a.evidence_id
                   left join private.review_questions q on q.assignment_id = a.id
                   where a.reviewer_id = auth.uid() and a.status in ('open', 'sent')), '[]'::jsonb);
end $$;

-- The case record (V-10, R-09): the member's display name, goal, skill and this evidence; the question, the sent
-- review and corrections. The reviewer's FIRST view is logged (review.opened).
create function public.get_review_case(p_assignment uuid) returns jsonb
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
    'corrections', coalesce((select jsonb_agg(jsonb_build_object('body', c.body, 'added_at', c.added_at) order by c.added_at)
                             from private.review_corrections c where c.assignment_id = a.id), '[]'::jsonb));
end $$;

create function public.decline_review(p_assignment uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments := private.my_assignment(p_assignment);
begin
  if a.status <> 'open' then
    raise exception 'only an open assignment can be declined' using errcode = '55000';
  end if;
  update private.review_assignments set status = 'declined', declined_at = now() where id = a.id;
  perform private.set_evidence_assignment(a.evidence_id, null);
  perform private.record_event(a.reviewer_id, 'review.declined', a.member_id, 'evidence', a.evidence_id, null, '{}');
end $$;

-- V-3: declines and records a declared link, which blocks this pairing from then on (either direction).
create function public.declare_conflict(p_assignment uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments := private.my_assignment(p_assignment);
begin
  if a.status <> 'open' then
    raise exception 'only an open assignment can be declined' using errcode = '55000';
  end if;
  insert into public.declared_links (member_id, other_member_id, kind) values (a.reviewer_id, a.member_id, 'reviewer_conflict')
  on conflict do nothing;
  update private.review_assignments set status = 'declined', declined_at = now() where id = a.id;
  perform private.set_evidence_assignment(a.evidence_id, null);
  perform private.record_event(a.reviewer_id, 'review.conflict_declared', a.member_id, 'evidence', a.evidence_id, null, '{}');
end $$;

create function public.ask_for_more_information(p_assignment uuid, p_question text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments := private.my_assignment(p_assignment);
begin
  if a.status <> 'open' then
    raise exception 'the review is not open' using errcode = '55000';
  end if;
  if exists (select 1 from private.review_questions where assignment_id = a.id) then
    raise exception 'a question has already been asked' using errcode = '55000';
  end if;
  insert into private.review_questions (assignment_id, question) values (a.id, nullif(btrim(p_question), ''));
  perform private.record_event(a.reviewer_id, 'review.question_asked', a.member_id, 'evidence', a.evidence_id, null, '{}');
end $$;

-- V-6: all four ratings, a decision and feedback, or nothing (constraints refuse a partial review). After a
-- question, the reply must arrive first (V-5).
create function public.send_review(p_assignment uuid, p_ratings text[], p_decision text, p_feedback text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments := private.my_assignment(p_assignment);
begin
  if a.status <> 'open' then
    raise exception 'the review is not open' using errcode = '55000';
  end if;
  if exists (select 1 from private.review_questions q where q.assignment_id = a.id and q.reply is null) then
    raise exception 'wait for the member''s reply' using errcode = '55000';
  end if;
  if p_ratings is null or cardinality(p_ratings) <> 4 then
    raise exception 'rate all four criteria' using errcode = '22023';
  end if;
  insert into private.reviews (assignment_id, rating_1, rating_2, rating_3, rating_4, decision, feedback)
  values (a.id, p_ratings[1], p_ratings[2], p_ratings[3], p_ratings[4], p_decision, nullif(btrim(p_feedback), ''));
  update private.review_assignments set status = 'sent' where id = a.id;
  perform private.record_event(a.reviewer_id, 'review.sent', a.member_id, 'evidence', a.evidence_id, null,
                               jsonb_build_object('decision', p_decision));
end $$;

create function public.add_correction(p_assignment uuid, p_body text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments := private.my_assignment(p_assignment);
begin
  if a.status <> 'sent' then
    raise exception 'corrections are added to a sent review' using errcode = '55000';
  end if;
  insert into private.review_corrections (assignment_id, body) values (a.id, nullif(btrim(p_body), ''));
  perform private.record_event(a.reviewer_id, 'review.correction_added', a.member_id, 'evidence', a.evidence_id, null, '{}');
end $$;

-- ------------------------------------------------------------------------------------------------ member
-- The member's reviews of one piece of their evidence. The reviewer is never named (V-10).
create function public.get_evidence_reviews(p_evidence uuid) returns jsonb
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
                     'corrections', coalesce((select jsonb_agg(jsonb_build_object('body', c.body, 'added_at', c.added_at)
                                                               order by c.added_at)
                                              from private.review_corrections c where c.assignment_id = a.id), '[]'::jsonb))
                     order by a.assigned_at)
                   from private.review_assignments a
                   where a.evidence_id = p_evidence and a.member_id = auth.uid() and a.status in ('open', 'sent')), '[]'::jsonb);
end $$;

create function public.reply_to_reviewer(p_assignment uuid, p_reply text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  a private.review_assignments;
begin
  select * into a from private.review_assignments where id = p_assignment and member_id = auth.uid() for update;
  if not found or a.status <> 'open' then
    raise exception 'no open review question for you' using errcode = '42501';
  end if;
  update private.review_questions set reply = nullif(btrim(p_reply), ''), replied_at = now()
  where assignment_id = a.id and reply is null;
  if not found then
    raise exception 'there is no question waiting for a reply' using errcode = '55000';
  end if;
  perform private.record_event(auth.uid(), 'review.reply', a.member_id, 'evidence', a.evidence_id, null, '{}');
end $$;

-- V-9: after "Not yet", a new draft on the active goal, prefilled from the reviewed item and linked to it.
create function public.start_revision(p_evidence uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  g public.learning_goals := private.my_active_goal(me);
  e public.evidence;
  new_id uuid;
begin
  select * into e from public.evidence where id = p_evidence and member_id = me;
  if not found or not exists (select 1 from private.review_assignments a join private.reviews r on r.assignment_id = a.id
                              where a.evidence_id = e.id and r.decision = 'not_yet') then
    raise exception 'only evidence reviewed as "not yet" can be revised' using errcode = '22023';
  end if;
  if (select count(*) from public.evidence where goal_id = g.id) >= 30 then
    raise exception 'at most 30 evidence items per goal' using errcode = '54000';
  end if;
  insert into public.evidence (member_id, goal_id, skill, title, links, summary, revision_of)
  values (me, g.id, e.skill, e.title, e.links, e.summary, e.id) returning id into new_id;
  return new_id;
end $$;

-- ------------------------------------------------------------------------------------------------ grants
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.get_assignment_queue()', 'public.get_reviewer_options(uuid)', 'public.assign_review(uuid, uuid, boolean)',
    'public.get_my_assignments()', 'public.get_review_case(uuid)', 'public.decline_review(uuid)',
    'public.declare_conflict(uuid)', 'public.ask_for_more_information(uuid, text)',
    'public.send_review(uuid, text[], text, text)', 'public.add_correction(uuid, text)',
    'public.get_evidence_reviews(uuid)', 'public.reply_to_reviewer(uuid, text)', 'public.start_revision(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------- access log (C4 view)
-- Allowlist entries for the review actions: the decision and the repeat flag only; never feedback, questions,
-- replies or corrections. The reviewer appears as "reviewer" (role), the Guild lead as "guild_lead".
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
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
