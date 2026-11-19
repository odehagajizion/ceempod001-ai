-- Phase 2 D3: skill levels (D3 spec v1, approved 19 Nov 2026: S-1 to S-8; R-14, R-15).
--
-- Three levels per skill (R-14): Exploring (the start, no record), Practising, Demonstrated. A level rises by
-- exactly one step, only from a sent review that "meets" (D2) or an upheld appeal (D4), in the same transaction,
-- and each raise names its source (S-2, S-5). At most one raise per piece of evidence and its revisions (S-3).
-- Levels never go down in the pilot (R-15, S-4): skill_level_events is append-only, so a decrease is impossible,
-- including while an appeal is open (8.10-5).
-- Two new profile rows from the deferred C3 list (S-7): "Skill levels" and "Reviewed evidence", default Only me,
-- through the same visibility rule and preview. The member reads their own levels with get_my_levels().

create function private.level_rank(p_level text) returns int
  language sql immutable parallel safe set search_path = '' as $$
  select case p_level when 'exploring' then 1 when 'practising' then 2 when 'demonstrated' then 3 end
$$;
revoke all on function private.level_rank(text) from public, anon, authenticated, service_role;

create table private.skill_level_events (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  skill text not null check (skill = any (private.onboarding_list('skills'))),
  from_level text not null check (from_level in ('exploring', 'practising')),
  to_level text not null check (to_level in ('practising', 'demonstrated')),
  assignment_id uuid references private.review_assignments (id),
  appeal_id uuid,  -- D4 (an upheld appeal); its foreign key is added there
  evidence_root uuid not null references public.evidence (id),
  created_at timestamptz not null default now(),
  check (private.level_rank(to_level) = private.level_rank(from_level) + 1),
  check ((assignment_id is null) <> (appeal_id is null)),
  unique (member_id, evidence_root)
);
create index skill_level_events_member on private.skill_level_events (member_id, skill, created_at);
alter table private.skill_level_events enable row level security;
revoke all on private.skill_level_events from public, anon, authenticated, service_role;

create function private.skill_level_events_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- account deletion only
  raise exception 'skill levels never change or go down' using errcode = '42501';
end $$;
revoke all on function private.skill_level_events_immutable() from public, anon, authenticated, service_role;
create trigger skill_level_events_immutable before update or delete on private.skill_level_events
  for each row execute function private.skill_level_events_immutable();
create trigger skill_level_events_no_truncate before truncate on private.skill_level_events
  for each statement execute function private.skill_level_events_immutable();

-- The current level of one skill: the highest raise, or Exploring.
create function private.current_level(p_member uuid, p_skill text) returns text
  language sql stable set search_path = '' as $$
  select coalesce((select e.to_level from private.skill_level_events e where e.member_id = p_member and e.skill = p_skill
                   order by private.level_rank(e.to_level) desc limit 1), 'exploring')
$$;
revoke all on function private.current_level(uuid, text) from public, anon, authenticated, service_role;

-- The first item of a revision chain (S-3).
create function private.evidence_root(p_evidence uuid) returns uuid
  language sql stable set search_path = '' as $$
  with recursive chain(id, revision_of, depth) as (
    select e.id, e.revision_of, 0 from public.evidence e where e.id = p_evidence
    union all
    select e.id, e.revision_of, c.depth + 1 from public.evidence e join chain c on e.id = c.revision_of where c.depth < 100
  )
  select id from chain where revision_of is null limit 1
$$;
revoke all on function private.evidence_root(uuid) from public, anon, authenticated, service_role;

-- Raises the skill of this evidence by one step, once per evidence chain, never past Demonstrated. Exactly one
-- source: a sent "meets" review (assignment) or, in D4, an upheld appeal. Audited as a system action.
create function private.raise_level(p_evidence uuid, p_assignment uuid, p_appeal uuid) returns void
  language plpgsql set search_path = '' as $$
declare
  e public.evidence;
  root uuid;
  was text;
  next_level text;
begin
  select * into e from public.evidence where id = p_evidence;
  if not found then return; end if;
  root := coalesce(private.evidence_root(e.id), e.id);
  perform pg_advisory_xact_lock(hashtext('ceempod.level:' || e.member_id::text || ':' || e.skill));
  if exists (select 1 from private.skill_level_events where member_id = e.member_id and evidence_root = root) then
    return;  -- S-3: this evidence chain already raised a level
  end if;
  was := private.current_level(e.member_id, e.skill);
  next_level := case was when 'exploring' then 'practising' when 'practising' then 'demonstrated' end;
  if next_level is null then return; end if;  -- already Demonstrated
  insert into private.skill_level_events (member_id, skill, from_level, to_level, assignment_id, appeal_id, evidence_root)
  values (e.member_id, e.skill, was, next_level, p_assignment, p_appeal, root);
  perform private.record_event(null, 'skill_level.raised', e.member_id, 'evidence', e.id,
                               case when p_appeal is null then 'A review met the standard' else 'An appeal was upheld' end,
                               jsonb_build_object('skill', e.skill, 'from', was, 'to', next_level));
end $$;
revoke all on function private.raise_level(uuid, uuid, uuid) from public, anon, authenticated, service_role;

-- --------------------------------------------------------------------------------- send_review (D2) + raise
create or replace function public.send_review(p_assignment uuid, p_ratings text[], p_decision text, p_feedback text) returns void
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
  if p_decision = 'meets' then
    perform private.raise_level(a.evidence_id, a.id, null);  -- D3 S-2: one step, same transaction
  end if;
end $$;



-- --------------------------------------------------------------------------------------------- readers
-- Each skill with its level and the basis of each raise (evidence title, time). Stable order (S-1, S-6).
create function private.levels_json(p_member uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'skill', s.skill, 'level', private.current_level(p_member, s.skill),
           'basis', coalesce((select jsonb_agg(jsonb_build_object('title', ev.title, 'to', e.to_level, 'at', e.created_at)
                                               order by e.created_at)
                              from private.skill_level_events e join public.evidence ev on ev.id = e.evidence_root
                              where e.member_id = p_member and e.skill = s.skill), '[]'::jsonb))
           order by s.ord), '[]'::jsonb)
  from unnest(private.onboarding_list('skills')) with ordinality as s(skill, ord)
$$;
revoke all on function private.levels_json(uuid) from public, anon, authenticated, service_role;

-- Evidence that met the standard: title, skill and links (S-7 "Reviewed evidence"). Never feedback.
create function private.reviewed_evidence_json(p_member uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', ev.title, 'skill', ev.skill, 'links', to_jsonb(ev.links),
                                               'reviewed_at', r.sent_at) order by r.sent_at desc), '[]'::jsonb)
  from private.review_assignments a
  join private.reviews r on r.assignment_id = a.id and r.decision = 'meets'
  join public.evidence ev on ev.id = a.evidence_id
  where a.member_id = p_member
$$;
revoke all on function private.reviewed_evidence_json(uuid) from public, anon, authenticated, service_role;

create function public.get_my_levels() returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return private.levels_json(auth.uid());
end $$;
revoke all on function public.get_my_levels() from public, anon, authenticated, service_role;
grant execute on function public.get_my_levels() to authenticated;

-- ----------------------------------------------------------------- profile rows (C3) + get_member_profile
create or replace function private.profile_fields() returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select array['name', 'headline', 'about', 'links', 'location', 'participation', 'skills', 'availability',
               'levels', 'reviewed_evidence']
$$;

create or replace function public.get_member_profile(p_member uuid, p_preview_as text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner_view boolean;
  audiences text[];
  visible text[];
  v jsonb;
  out jsonb;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_preview_as is not null then
    if me is distinct from p_member then
      raise exception 'only the member can preview their own profile' using errcode = '42501';
    end if;
    if p_preview_as not in ('all_members', 'my_pods') then
      raise exception 'unknown audience' using errcode = '22023';
    end if;
  end if;
  owner_view := me = p_member and p_preview_as is null;
  -- What the viewer's relationship lets them see. Pod membership does not exist yet (E batches): until it
  -- does, nobody but the member is in "my_pods", so only a preview as a Pod member uses it.
  audiences := case
    when p_preview_as = 'my_pods' then array['my_pods', 'all_members']
    else array['all_members']
  end;
  if owner_view then
    visible := private.profile_fields();
  else
    select coalesce(array_agg(f order by array_position(private.profile_fields(), f)), '{}') into visible
    from unnest(private.profile_fields()) as f
    where exists (select 1 from public.profile_visibility pv
                  where pv.member_id = p_member and pv.field = f and pv.audience = any (audiences))
      and exists (select 1 from public.members m where m.id = p_member and m.onboarding_completed_at is not null);
  end if;

  v := coalesce(private.profile_values(p_member), '{}'::jsonb);
  out := jsonb_build_object(
    'member_id', p_member,
    'visible', to_jsonb(visible),
    'display_label', case when 'name' = any (visible) and v ->> 'display_name' is not null
                          then v ->> 'display_name' else 'A Ceempod member' end);
  if 'name' = any (visible) then out := out || jsonb_build_object('name', v -> 'display_name'); end if;
  if 'headline' = any (visible) then out := out || jsonb_build_object('headline', v -> 'headline'); end if;
  if 'about' = any (visible) then out := out || jsonb_build_object('about', v -> 'summary'); end if;
  if 'links' = any (visible) then out := out || jsonb_build_object('links', v -> 'links'); end if;
  if 'location' = any (visible) then
    out := out || jsonb_build_object('location', jsonb_build_object('country', v -> 'country', 'city', v -> 'city'));
  end if;
  if 'participation' = any (visible) then
    out := out || jsonb_build_object('participation', jsonb_build_object('experience', v -> 'experience', 'intents', v -> 'intents'));
  end if;
  if 'skills' = any (visible) then
    out := out || jsonb_build_object('skills', jsonb_build_object('skills', v -> 'skills', 'learning', v -> 'learning',
                                                                  'interests', v -> 'interests'));
  end if;
  if 'availability' = any (visible) then
    out := out || jsonb_build_object('availability', jsonb_build_object('hours', v -> 'hours', 'free_times', v -> 'free_times'));
  end if;

  if 'levels' = any (visible) then out := out || jsonb_build_object('levels', private.levels_json(p_member)); end if;
  if 'reviewed_evidence' = any (visible) then
    out := out || jsonb_build_object('reviewed_evidence', private.reviewed_evidence_json(p_member));
  end if;

  if owner_view then
    out := out || jsonb_build_object(
      'time_zone', v -> 'time_zone',
      'visibility', (select coalesce(jsonb_object_agg(pv.field, pv.audience), '{}'::jsonb)
                     from public.profile_visibility pv where pv.member_id = me),
      'onboarding_completed', (select m.onboarding_completed_at is not null from public.members m where m.id = me),
      'recent_changes', (select coalesce(jsonb_agg(jsonb_build_object('at', e.occurred_at, 'field', e.metadata ->> 'field',
                                                                      'from', e.metadata ->> 'from', 'to', e.metadata ->> 'to')
                                                   order by e.occurred_at desc), '[]'::jsonb)
                         from (select * from audit.events e
                               where e.subject_member_id = me and e.actor_id = me
                                 and e.action = 'profile.visibility_changed'
                               order by e.occurred_at desc, e.id limit 5) e));
  elsif me <> p_member and cardinality(visible) > 0
        and (authz.has_role('guild_reviewer') or authz.has_role('guild_safety_reviewer') or authz.has_role('guild_lead')) then
    -- R-06/R-09: every Guild view is logged; the member sees the role, never the person.
    perform private.record_event(me, 'profile.viewed', p_member, 'member', p_member, null,
                                 jsonb_build_object('fields', to_jsonb(visible)));
  end if;
  return out;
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
      when 'skill_level.raised' then
        jsonb_build_object('skill', e.metadata -> 'skill', 'from', e.metadata -> 'from', 'to', e.metadata -> 'to')
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
