-- Phase 2 C2.1: per-skill self-assessment and one skill catalogue (docs/phase2/C2_1_SKILLS_PLAN.md; founder decisions
-- of 25 November 2026).
--
--   Catalogue  private.skill_catalogue(): the 8 existing skill keys, unchanged, plus "product" and "business". The
--              shared list (onboarding_list('skills')) stays at 8, so learning goals, evidence, reviewed levels (D3) and
--              Pod focus skills are unchanged. The separate "learning" list is folded into the catalogue.
--   public.member_skills        one row per skill a member lists: I want to learn this / I can contribute this (either
--                               or both), an optional SELF-ASSESSED level (exploring, practising, demonstrated) and, with
--                               a self-assessed "demonstrated" only, up to 3 optional evidence links. Members read their
--                               own; written only through save_my_skills(). Never a verified level: D3's reviewed levels
--                               (private.skill_level_events) are separate and unchanged.
--   private.member_skill_events every change (before and after), never edited: the full history.
--   Visibility  the self-assessed skills are part of the existing "Skills" profile row (default Only me), so other
--               members see them only when the member shares that row (get_member_profile). Nothing else reads them:
--               no matching, ranking or recommendation.
--   Existing answers  "Skills you have" and "What you want to learn" are carried into member_skills once (no level is
--               invented); the old columns are kept unchanged.

-- ------------------------------------------------------------------------------------------------ catalogue
-- The self-assessment catalogue: the 8 existing skill keys, unchanged and in order, then "product" and "business".
-- private.onboarding_list('skills') is NOT changed: learning goals and evidence (D1), reviewed levels (D3) and Pod focus
-- skills keep exactly the 8 keys they use today.
create function private.skill_catalogue() returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select private.onboarding_list('skills') || array['product', 'business']
$$;
revoke all on function private.skill_catalogue() from public, anon, authenticated, service_role;

-- --------------------------------------------------------------------------------------- member skills
create table public.member_skills (
  member_id uuid not null references public.members (id) on delete cascade,  -- leaves with the account (R-26)
  skill text not null check (skill = any (private.skill_catalogue())),
  wants_to_learn boolean not null default false,
  can_contribute boolean not null default false,
  -- SELF-ASSESSED level (the member's own view). Never a reviewed level: D3 (private.skill_level_events) is separate.
  self_level text check (self_level in ('exploring', 'practising', 'demonstrated')),
  links text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (member_id, skill),
  check (wants_to_learn or can_contribute),
  check (cardinality(links) <= 3 and array_position(links, null) is null),
  check (cardinality(links) = 0 or self_level = 'demonstrated')
);
alter table public.member_skills enable row level security;
revoke all on public.member_skills from public, anon, authenticated, service_role;
grant select on public.member_skills to authenticated;
create policy member_skills_read_own on public.member_skills for select to authenticated
  using (member_id = (select auth.uid()));

-- Every change, never edited: what the skill looked like before and after (null = not listed), and where it came from.
create table private.member_skill_events (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- leaves with the account (R-26)
  skill text not null,
  before jsonb,
  after jsonb,
  source text not null check (source in ('onboarding', 'profile', 'migration')),
  changed_at timestamptz not null default clock_timestamp(),
  check (before is not null or after is not null)
);
create index member_skill_events_member on private.member_skill_events (member_id, changed_at desc);
alter table private.member_skill_events enable row level security;
revoke all on private.member_skill_events from public, anon, authenticated, service_role;

create function private.member_skill_events_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- the account's own deletion only
  raise exception 'skill history is never changed or deleted' using errcode = '42501';
end $$;
revoke all on function private.member_skill_events_immutable() from public, anon, authenticated, service_role;
create trigger member_skill_events_immutable before update or delete on private.member_skill_events
  for each row execute function private.member_skill_events_immutable();
create trigger member_skill_events_no_truncate before truncate on private.member_skill_events
  for each statement execute function private.member_skill_events_immutable();

-- One skill as JSON (the shape every function returns and history stores).
create function private.member_skill_json(s public.member_skills) returns jsonb
  language sql immutable set search_path = '' as $$
  select jsonb_build_object('skill', s.skill, 'learn', s.wants_to_learn, 'contribute', s.can_contribute,
                            'level', s.self_level, 'links', to_jsonb(s.links))
$$;
revoke all on function private.member_skill_json(public.member_skills) from public, anon, authenticated, service_role;

-- A member's skills in catalogue order. Read only by get_member_profile, under the Skills row's visibility.
create function private.member_skills_json(p_member uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.member_skill_json(s) order by array_position(private.skill_catalogue(), s.skill)),
                  '[]'::jsonb)
  from public.member_skills s where s.member_id = p_member
$$;
revoke all on function private.member_skills_json(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------- saving
-- Replaces the CALLING member's whole skill list with p_skills: an array of
--   {"skill": key, "learn": bool, "contribute": bool, "level": null|"exploring"|"practising"|"demonstrated",
--    "links": [https, ...]}
-- Each skill at most once; learn or contribute (or both); links (up to 3) only with a self-assessed "demonstrated"
-- and never required. Every change is kept in the history; the audit event names the skills only. Before onboarding
-- is finished (onboarding's skills step) this needs only a session; afterwards the usual member checks apply
-- (require_onboarded, including the L2 declarations).
create function public.save_my_skills(p_skills jsonb) returns int
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  done timestamptz;
  src text;
  e jsonb;
  k text;
  lv text;
  lk text[];
  seen text[] := '{}';
  cur public.member_skills;
  after jsonb;
  changed text[] := '{}';
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at into done from public.members m where m.id = me;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if done is not null then
    perform private.require_onboarded();
  end if;
  src := case when done is null then 'onboarding' else 'profile' end;
  if p_skills is null or jsonb_typeof(p_skills) <> 'array' or jsonb_array_length(p_skills) > cardinality(private.skill_catalogue()) then
    raise exception 'skills must be a list, one entry per skill at most' using errcode = '22023';
  end if;

  -- Validate everything first: nothing changes unless the whole list is valid.
  for e in select value from jsonb_array_elements(p_skills) loop
    if jsonb_typeof(e) <> 'object' or exists (select 1 from jsonb_object_keys(e) x where x <> all (array['skill', 'learn', 'contribute', 'level', 'links'])) then
      raise exception 'a skill entry has an unknown field' using errcode = '22023';
    end if;
    k := e ->> 'skill';
    if k is null or k <> all (private.skill_catalogue()) or k = any (seen) then
      raise exception 'unknown or repeated skill' using errcode = '22023';
    end if;
    seen := seen || k;
    if jsonb_typeof(e -> 'learn') is distinct from 'boolean' or jsonb_typeof(e -> 'contribute') is distinct from 'boolean'
       or not ((e ->> 'learn')::boolean or (e ->> 'contribute')::boolean) then
      raise exception 'each skill is something you want to learn, can contribute, or both' using errcode = '22023';
    end if;
    lv := private.json_line(e, 'level');
    if lv is not null and lv not in ('exploring', 'practising', 'demonstrated') then
      raise exception 'unknown level' using errcode = '22023';
    end if;
    lk := private.json_choices(e, 'links');
    if cardinality(lk) > 3 or exists (select 1 from unnest(lk) l where not private.link_ok(l))
       or cardinality(lk) <> (select count(distinct l) from unnest(lk) l) then
      raise exception 'up to 3 different https links' using errcode = '22023';
    end if;
    if cardinality(lk) > 0 and lv is distinct from 'demonstrated' then
      raise exception 'links go with a self-assessed Demonstrated level only' using errcode = '22023';
    end if;
  end loop;

  -- Removed skills.
  for cur in select * from public.member_skills s where s.member_id = me and s.skill <> all (seen) for update loop
    delete from public.member_skills where member_id = me and skill = cur.skill;
    insert into private.member_skill_events (member_id, skill, before, after, source)
    values (me, cur.skill, private.member_skill_json(cur), null, src);
    changed := changed || cur.skill;
  end loop;
  -- Added or changed skills.
  for e in select value from jsonb_array_elements(p_skills) loop
    k := e ->> 'skill';
    lv := private.json_line(e, 'level');
    lk := private.json_choices(e, 'links');
    select * into cur from public.member_skills s where s.member_id = me and s.skill = k for update;
    if not found then
      insert into public.member_skills (member_id, skill, wants_to_learn, can_contribute, self_level, links)
      values (me, k, (e ->> 'learn')::boolean, (e ->> 'contribute')::boolean, lv, lk)
      returning * into cur;
      insert into private.member_skill_events (member_id, skill, before, after, source)
      values (me, k, null, private.member_skill_json(cur), src);
      changed := changed || k;
    else
      after := jsonb_build_object('skill', k, 'learn', (e ->> 'learn')::boolean, 'contribute', (e ->> 'contribute')::boolean,
                                  'level', lv, 'links', to_jsonb(lk));
      if after is distinct from private.member_skill_json(cur) then
        update public.member_skills set wants_to_learn = (e ->> 'learn')::boolean, can_contribute = (e ->> 'contribute')::boolean,
          self_level = lv, links = lk, updated_at = now()
        where member_id = me and skill = k;
        insert into private.member_skill_events (member_id, skill, before, after, source)
        values (me, k, private.member_skill_json(cur), after, src);
        changed := changed || k;
      end if;
    end if;
  end loop;
  if cardinality(changed) > 0 then
    perform private.record_event(me, 'skills.updated', me, 'member', me, null, jsonb_build_object('skills', to_jsonb(changed)));
  end if;
  return cardinality(changed);
end $$;

-- The CALLING member's own skill history, newest first (the last 50 changes).
create function public.get_my_skill_history() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('skill', h.skill, 'before', h.before, 'after', h.after,
                                                      'source', h.source, 'at', h.changed_at) order by h.changed_at desc, h.id)
                   from (select * from private.member_skill_events e where e.member_id = me
                         order by e.changed_at desc, e.id limit 50) h), '[]'::jsonb);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.save_my_skills(jsonb)', 'public.get_my_skill_history()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------- existing answers carried over
-- The old answers become the new structure, once: "Skills you have" -> can contribute; "What you want to learn",
-- mapped onto the one catalogue -> wants to learn. No level is invented (none was asked per skill). The old columns
-- stay as they were (nothing is deleted); the app no longer writes them.
create function private.carry_over_legacy_skills() returns int
  language plpgsql set search_path = '' as $$
declare
  n int;
begin
  with legacy as (
    select a.member_id, s.skill, true as contribute, false as learn
    from public.onboarding_answers a, unnest(a.skills) as s(skill)
    where not exists (select 1 from public.member_skills x where x.member_id = a.member_id)
    union all
    select a.member_id, m.skill, false, true
    from public.onboarding_answers a cross join unnest(a.learning) as l(item)
    join (values ('user_research', 'research'), ('product_design', 'design'), ('data_analysis', 'data'),
                 ('building_apps', 'front_end'), ('building_apps', 'back_end'), ('leading_team', 'project_help'))
         as m(item, skill) on m.item = l.item
    where not exists (select 1 from public.member_skills x where x.member_id = a.member_id)
  ), merged as (
    insert into public.member_skills (member_id, skill, wants_to_learn, can_contribute)
    select member_id, skill, bool_or(learn), bool_or(contribute) from legacy group by member_id, skill
    returning *
  )
  insert into private.member_skill_events (member_id, skill, before, after, source)
  select m.member_id, m.skill, null, private.member_skill_json(m), 'migration' from merged m;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.carry_over_legacy_skills() from public, anon, authenticated, service_role;
-- Members who already have a skill list are left alone (only those with none are carried over).
select private.carry_over_legacy_skills();

-- ------------------------------------------------------------------------------- profile: Skills row (C3, E2a)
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
    when p_preview_as is null and me <> p_member and private.shares_pod(me, p_member) then array['my_pods', 'all_members']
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
    -- C2.1: the self-assessed skills travel with the Skills row, so they are shared exactly when it is.
    out := out || jsonb_build_object('skills', jsonb_build_object('skills', v -> 'skills', 'learning', v -> 'learning',
                                                                  'interests', v -> 'interests',
                                                                  'self_assessed', private.member_skills_json(p_member)));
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
