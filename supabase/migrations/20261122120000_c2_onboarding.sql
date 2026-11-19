-- Phase 2 C2: onboarding persistence (C2 spec v1, approved 19 Nov 2026: C-1 to C-14; R-07).
--
-- What is stored, and where:
--   profiles.display_name        step 1 (required to finish)
--   members.time_zone            step 4, or at completion if the member skipped it (required to finish; any
--                                zone the database knows, pg_timezone_names, C-5)
--   onboarding_answers           everything else, one row per member; every value checked here against the
--                                fixed lists of the Onboarding board (C-1, C-2, C-6 to C-8)
--   conduct_acceptances          one row per accepted conduct-code version; never changed (C-4)
--   members.onboarding_completed_at, set once (C-12)
--
-- Who can read it: only the member, their own rows (RLS). Nobody else: no Guild, Pod or engine access until
-- C3 adds per-field visibility (C-9; R-08 every default Only me; GAP-01 open). City and country are private;
-- no region is derived (GAP-18).
--
-- How it is written: only through two SECURITY DEFINER functions that take the member from auth.uid(), never
-- from input. API roles hold no INSERT, UPDATE or DELETE on any of these tables.
--   public.save_onboarding_step(p_step, p_answers)    replaces the answers of one step (1-4); not audited (C-13)
--   public.complete_onboarding(p_conduct_version, p_time_zone)
--                                                      once: completion, conduct acceptance and two audit
--                                                      events (onboarding.completed, conduct.accepted) in one
--                                                      transaction (C-13)
-- Free text from members (name, city, intro) never goes into audit metadata.

-- ------------------------------------------------------------------------------------------- fixed lists
-- One source per list, used by the check constraints below. The same lists are in lib/onboarding.ts
-- (tests/unit/onboarding.test.ts compares them with this file).
create function private.onboarding_list(p_list text) returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select case p_list
    when 'intents' then array['learn_skills', 'join_pod', 'start_venture']
    when 'experience' then array['just_starting', 'some_basics', 'comfortable', 'experienced']
    when 'skills' then array['writing', 'design', 'front_end', 'back_end', 'data', 'research', 'marketing', 'project_help']
    when 'learning' then array['user_research', 'product_design', 'data_analysis', 'building_apps', 'leading_team']
    when 'interests' then array['local_markets', 'health', 'education', 'farming', 'climate']
    when 'hours' then array['3_5', '5_8', '8_12', '12_plus']
    when 'free_times' then array['weekday_mornings', 'weekday_evenings', 'weekends']
    when 'countries' then array[
      'AD','AE','AF','AG','AI','AL','AM','AO','AQ','AR','AS','AT','AU','AW','AX','AZ','BA','BB','BD','BE','BF',
      'BG','BH','BI','BJ','BL','BM','BN','BO','BQ','BR','BS','BT','BV','BW','BY','BZ','CA','CC','CD','CF','CG',
      'CH','CI','CK','CL','CM','CN','CO','CR','CU','CV','CW','CX','CY','CZ','DE','DJ','DK','DM','DO','DZ','EC',
      'EE','EG','EH','ER','ES','ET','FI','FJ','FK','FM','FO','FR','GA','GB','GD','GE','GF','GG','GH','GI','GL',
      'GM','GN','GP','GQ','GR','GS','GT','GU','GW','GY','HK','HM','HN','HR','HT','HU','ID','IE','IL','IM','IN',
      'IO','IQ','IR','IS','IT','JE','JM','JO','JP','KE','KG','KH','KI','KM','KN','KP','KR','KW','KY','KZ','LA',
      'LB','LC','LI','LK','LR','LS','LT','LU','LV','LY','MA','MC','MD','ME','MF','MG','MH','MK','ML','MM','MN',
      'MO','MP','MQ','MR','MS','MT','MU','MV','MW','MX','MY','MZ','NA','NC','NE','NF','NG','NI','NL','NO','NP',
      'NR','NU','NZ','OM','PA','PE','PF','PG','PH','PK','PL','PM','PN','PR','PS','PT','PW','PY','QA','RE','RO',
      'RS','RU','RW','SA','SB','SC','SD','SE','SG','SH','SI','SJ','SK','SL','SM','SN','SO','SR','SS','ST','SV',
      'SX','SY','SZ','TC','TD','TF','TG','TH','TJ','TK','TL','TM','TN','TO','TR','TT','TV','TW','TZ','UA','UG',
      'UM','US','UY','UZ','VA','VC','VE','VG','VI','VN','VU','WF','WS','YE','YT','ZA','ZM','ZW']
  end
$$;
revoke all on function private.onboarding_list(text) from public, anon, authenticated, service_role;

-- A multi-choice answer: only listed values, no duplicates, no nulls.
create function private.choices_ok(p_values text[], p_list text) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_values is not null
     and array_position(p_values, null) is null
     and p_values <@ private.onboarding_list(p_list)
     and cardinality(p_values) = (select count(distinct v) from unnest(p_values) as v)
$$;
revoke all on function private.choices_ok(text[], text) from public, anon, authenticated, service_role;

-- Member-written single-line text: trimmed, no control characters, within a length.
create function private.line_ok(p_value text, p_max int) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_value is null
      or (char_length(p_value) between 1 and p_max and p_value = btrim(p_value) and p_value !~ '[[:cntrl:]]')
$$;
revoke all on function private.line_ok(text, int) from public, anon, authenticated, service_role;

-- --------------------------------------------------------------------------------------- answers table
create table public.onboarding_answers (
  member_id uuid primary key references public.members (id) on delete cascade,  -- account deletion: GAP-10
  updated_at timestamptz not null default now(),
  last_saved_step smallint not null check (last_saved_step between 1 and 4),
  country text check (country is null or country = any (private.onboarding_list('countries'))),
  city text check (private.line_ok(city, 60)),
  intro text check (private.line_ok(intro, 140)),
  intents text[] not null default '{}' check (private.choices_ok(intents, 'intents')),
  experience text check (experience is null or experience = any (private.onboarding_list('experience'))),
  skills text[] not null default '{}' check (private.choices_ok(skills, 'skills')),
  learning text[] not null default '{}' check (private.choices_ok(learning, 'learning')),
  interests text[] not null default '{}' check (private.choices_ok(interests, 'interests')),
  hours text check (hours is null or hours = any (private.onboarding_list('hours'))),
  free_times text[] not null default '{}' check (private.choices_ok(free_times, 'free_times'))
);
alter table public.onboarding_answers enable row level security;
revoke all on public.onboarding_answers from public, anon, authenticated, service_role;
grant select on public.onboarding_answers to authenticated;
create policy onboarding_answers_read_own on public.onboarding_answers for select to authenticated
  using (member_id = (select auth.uid()));

-- ------------------------------------------------------------------------------ conduct acceptances
create table public.conduct_acceptances (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  version text not null check (version ~ '^[a-z0-9][a-z0-9.-]{0,31}$'),
  accepted_at timestamptz not null default now(),
  unique (member_id, version)
);
alter table public.conduct_acceptances enable row level security;
revoke all on public.conduct_acceptances from public, anon, authenticated, service_role;
grant select on public.conduct_acceptances to authenticated;
create policy conduct_acceptances_read_own on public.conduct_acceptances for select to authenticated
  using (member_id = (select auth.uid()));

-- Rows never change; they leave only with the member's account (ON DELETE CASCADE, GAP-10).
create function private.conduct_acceptances_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- cascade from the member's deletion
  raise exception 'conduct acceptances are never changed or deleted' using errcode = '42501';
end $$;
revoke all on function private.conduct_acceptances_immutable() from public, anon, authenticated, service_role;
create trigger conduct_acceptances_immutable before update or delete on public.conduct_acceptances
  for each row execute function private.conduct_acceptances_immutable();
create trigger conduct_acceptances_no_truncate before truncate on public.conduct_acceptances
  for each statement execute function private.conduct_acceptances_immutable();

-- The conduct-code version a member must accept now (C-4: draft text until the founder supplies the real
-- code; a new version asks members to accept again).
create function private.current_conduct_version() returns text
  language sql immutable parallel safe set search_path = '' as $$ select 'draft-1'::text $$;
revoke all on function private.current_conduct_version() from public, anon, authenticated, service_role;

-- True when the zone is one the database knows (any IANA zone, C-5).
create function private.time_zone_ok(p_zone text) returns boolean
  language sql stable set search_path = '' as $$
  select p_zone is not null and char_length(p_zone) between 1 and 64
     and exists (select 1 from pg_catalog.pg_timezone_names where name = p_zone)
$$;
revoke all on function private.time_zone_ok(text) from public, anon, authenticated, service_role;

-- --------------------------------------------------------------------------------------- input helpers
-- A JSON value that must be a string or null: trimmed text, empty as null. Anything else is refused.
create function private.json_line(p jsonb, p_key text) returns text
  language plpgsql immutable set search_path = '' as $$
declare
  v jsonb := p -> p_key;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if jsonb_typeof(v) <> 'string' then
    raise exception 'answer % must be text', p_key using errcode = '22023';
  end if;
  return nullif(btrim(v #>> '{}'), '');
end $$;
revoke all on function private.json_line(jsonb, text) from public, anon, authenticated, service_role;

-- A JSON value that must be an array of strings (or null, meaning none chosen).
create function private.json_choices(p jsonb, p_key text) returns text[]
  language plpgsql immutable set search_path = '' as $$
declare
  v jsonb := p -> p_key;
begin
  if v is null or jsonb_typeof(v) = 'null' then return '{}'; end if;
  if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string') then
    raise exception 'answer % must be a list of choices', p_key using errcode = '22023';
  end if;
  return array(select jsonb_array_elements_text(v));
end $$;
revoke all on function private.json_choices(jsonb, text) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------- save one step
-- Replaces the answers of one step for the CALLING member. Only that step's keys are accepted; values are
-- checked by the constraints above (a refused value raises check_violation, 23514). Refused after completion.
create function public.save_onboarding_step(p_step int, p_answers jsonb) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  allowed text[];
  done timestamptz;
  name text;
  zone text;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at into done from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if done is not null then
    raise exception 'onboarding is already complete' using errcode = '55000';
  end if;
  allowed := case p_step
    when 1 then array['display_name', 'country', 'city', 'intro', 'intents']
    when 2 then array['experience']
    when 3 then array['skills', 'learning', 'interests']
    when 4 then array['time_zone', 'hours', 'free_times']
  end;
  if allowed is null then
    raise exception 'unknown step' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'answers must be an object' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_answers) k where k <> all (allowed)) then
    raise exception 'an answer does not belong to this step' using errcode = '22023';
  end if;

  if p_step = 1 then
    name := private.json_line(p_answers, 'display_name');
    if name is null or not private.line_ok(name, 50) then
      raise exception 'a display name of 1 to 50 characters is required' using errcode = '22023';
    end if;
    insert into public.profiles (member_id, display_name) values (me, name)
    on conflict (member_id) do update set display_name = excluded.display_name, updated_at = now();
    insert into public.onboarding_answers as a (member_id, last_saved_step, country, city, intro, intents)
    values (me, 1, private.json_line(p_answers, 'country'), private.json_line(p_answers, 'city'),
            private.json_line(p_answers, 'intro'), private.json_choices(p_answers, 'intents'))
    on conflict (member_id) do update set
      country = excluded.country, city = excluded.city, intro = excluded.intro, intents = excluded.intents,
      last_saved_step = greatest(a.last_saved_step, 1), updated_at = now();
  elsif p_step = 2 then
    insert into public.onboarding_answers as a (member_id, last_saved_step, experience)
    values (me, 2, private.json_line(p_answers, 'experience'))
    on conflict (member_id) do update set
      experience = excluded.experience, last_saved_step = greatest(a.last_saved_step, 2), updated_at = now();
  elsif p_step = 3 then
    insert into public.onboarding_answers as a (member_id, last_saved_step, skills, learning, interests)
    values (me, 3, private.json_choices(p_answers, 'skills'), private.json_choices(p_answers, 'learning'),
            private.json_choices(p_answers, 'interests'))
    on conflict (member_id) do update set
      skills = excluded.skills, learning = excluded.learning, interests = excluded.interests,
      last_saved_step = greatest(a.last_saved_step, 3), updated_at = now();
  else
    zone := private.json_line(p_answers, 'time_zone');
    if not private.time_zone_ok(zone) then
      raise exception 'a known time zone is required' using errcode = '22023';
    end if;
    update public.members set time_zone = zone where id = me;
    insert into public.onboarding_answers as a (member_id, last_saved_step, hours, free_times)
    values (me, 4, private.json_line(p_answers, 'hours'), private.json_choices(p_answers, 'free_times'))
    on conflict (member_id) do update set
      hours = excluded.hours, free_times = excluded.free_times,
      last_saved_step = greatest(a.last_saved_step, 4), updated_at = now();
  end if;
end $$;
revoke all on function public.save_onboarding_step(int, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_onboarding_step(int, jsonb) to authenticated;

-- ------------------------------------------------------------------------------------------- complete
-- Completes onboarding for the CALLING member, once. Needs a display name, a known time zone (p_time_zone is
-- used only when the member has none yet, for example after skipping step 4) and the current conduct-code
-- version. Completion, acceptance and both audit events commit together or not at all.
create function public.complete_onboarding(p_conduct_version text, p_time_zone text default null)
  returns timestamptz
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  done timestamptz;
  zone text;
  acceptance uuid;
  version text := private.current_conduct_version();
  completed timestamptz := now();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at, m.time_zone into done, zone from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if done is not null then
    raise exception 'onboarding is already complete' using errcode = '55000';
  end if;
  if p_conduct_version is distinct from version then
    raise exception 'the conduct code must be accepted in its current version' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.member_id = me and p.display_name is not null) then
    raise exception 'a display name is required' using errcode = '22023';
  end if;
  if zone is null then
    if not private.time_zone_ok(p_time_zone) then
      raise exception 'a known time zone is required' using errcode = '22023';
    end if;
    zone := p_time_zone;
  end if;

  update public.members set onboarding_completed_at = completed, time_zone = zone where id = me;
  insert into public.conduct_acceptances (member_id, version, accepted_at)
  values (me, version, completed) returning id into acceptance;
  perform private.record_event(me, 'onboarding.completed', me, 'member', me, null, '{}');
  perform private.record_event(me, 'conduct.accepted', me, 'conduct_acceptance', acceptance, null,
                               jsonb_build_object('version', version));
  return completed;
end $$;
revoke all on function public.complete_onboarding(text, text) from public, anon, authenticated, service_role;
grant execute on function public.complete_onboarding(text, text) to authenticated;
