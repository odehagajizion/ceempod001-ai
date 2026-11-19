-- Phase 2 C3: profile and privacy (C3 spec v1, approved 19 Nov 2026: P-1 to P-16; R-08 to R-11).
--
-- The profile is the member's onboarding answers (C2) plus About and Links, in eight visibility rows (P-1):
--   name           profiles.display_name
--   headline       onboarding_answers.intro            (C2's "a line about you")
--   about          profiles.summary                    (new)
--   links          profiles.links                      (new; up to 3 https addresses, P-15)
--   location       onboarding_answers.country, city
--   participation  onboarding_answers.experience, intents
--   skills         onboarding_answers.skills, learning, interests   (self-declared, not reviewed: AP-05)
--   availability   onboarding_answers.hours, free_times
-- The time zone (members.time_zone) is editable here but never shown to anyone else (P-11).
--
-- Who sees what (R-08, P-3, P-4, P-8, P-9):
--   profile_visibility holds one row per SHARED row; no row means Only me, so a new profile is private.
--   all_members  any signed-in member, and the Guild (R-09: exactly what all members see, nothing more)
--   my_pods      members who share a Pod with the member: nobody until Pod membership exists (E batches)
-- Others read a profile only through get_member_profile(), which returns only the visible rows. A Guild role
-- holder's view is logged to the member's access log (profile.viewed, R-06/R-09); other members' views are not.
--
-- How it is written: only through SECURITY DEFINER functions taking the member from auth.uid(); API roles hold
-- no INSERT, UPDATE or DELETE. Every edit and every visibility change is audited in the same transaction
-- (profile.updated with field names only, never values; profile.visibility_changed with row, from and to; P-7).
-- Editing waits until onboarding is complete (P-12).

-- --------------------------------------------------------------------------------------- profile columns
-- An https address: host with a dot, optional port and path, no spaces, credentials or control characters.
create function private.link_ok(p_link text) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_link is not null and char_length(p_link) <= 500
     and p_link ~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?(/[^[:space:][:cntrl:]]*)?$'
$$;
revoke all on function private.link_ok(text) from public, anon, authenticated, service_role;

create function private.links_ok(p_links text[]) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_links is not null and cardinality(p_links) <= 3
     and array_position(p_links, null) is null
     and coalesce((select bool_and(private.link_ok(l)) from unnest(p_links) as l), true)
     and cardinality(p_links) = (select count(distinct l) from unnest(p_links) as l)
$$;
revoke all on function private.links_ok(text[]) from public, anon, authenticated, service_role;

-- About may span lines (newlines and tabs allowed), but no other control characters.
create function private.text_ok(p_value text, p_max int) returns boolean
  language sql immutable parallel safe set search_path = '' as $$
  select p_value is null
      or (char_length(p_value) between 1 and p_max and p_value = btrim(p_value)
          and translate(p_value, E'\n\r\t', '') !~ '[[:cntrl:]]')
$$;
revoke all on function private.text_ok(text, int) from public, anon, authenticated, service_role;

alter table public.profiles
  add column summary text check (private.text_ok(summary, 600)),
  add column links text[] not null default '{}' check (private.links_ok(links));

-- ------------------------------------------------------------------------------------ visibility table
create function private.profile_fields() returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select array['name', 'headline', 'about', 'links', 'location', 'participation', 'skills', 'availability']
$$;
revoke all on function private.profile_fields() from public, anon, authenticated, service_role;

create table public.profile_visibility (
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  field text not null check (field = any (private.profile_fields())),
  audience text not null check (audience in ('my_pods', 'all_members')),  -- Only me is the absence of a row
  updated_at timestamptz not null default now(),
  primary key (member_id, field)
);
alter table public.profile_visibility enable row level security;
revoke all on public.profile_visibility from public, anon, authenticated, service_role;
grant select on public.profile_visibility to authenticated;
create policy profile_visibility_read_own on public.profile_visibility for select to authenticated
  using (member_id = (select auth.uid()));

-- Editing and sharing wait for a completed onboarding (P-12). Returns the member, locked for this change.
create function private.require_onboarded() returns uuid
  language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  done timestamptz;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at into done from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if done is null then
    raise exception 'finish onboarding first' using errcode = '55000';
  end if;
  return me;
end $$;
revoke all on function private.require_onboarded() from public, anon, authenticated, service_role;

-- The member's profile values as JSON, with stable keys (used to find what changed, and to show it).
create function private.profile_values(p_member uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'display_name', p.display_name, 'summary', p.summary, 'links', to_jsonb(coalesce(p.links, '{}')),
    'headline', a.intro, 'country', a.country, 'city', a.city,
    'experience', a.experience, 'intents', to_jsonb(coalesce(a.intents, '{}')),
    'skills', to_jsonb(coalesce(a.skills, '{}')), 'learning', to_jsonb(coalesce(a.learning, '{}')),
    'interests', to_jsonb(coalesce(a.interests, '{}')),
    'hours', a.hours, 'free_times', to_jsonb(coalesce(a.free_times, '{}')),
    'time_zone', m.time_zone)
  from public.members m
  left join public.profiles p on p.member_id = m.id
  left join public.onboarding_answers a on a.member_id = m.id
  where m.id = p_member
$$;
revoke all on function private.profile_values(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------- edit
-- Updates only the keys given, for the CALLING member. Values are checked by the constraints (23514) and the
-- helpers below (22023). One profile.updated event names the fields that actually changed (no values); an
-- edit that changes nothing records nothing. Returns those field names.
create function public.update_profile(p_changes jsonb) returns text[]
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  allowed constant text[] := array['display_name', 'headline', 'summary', 'links', 'country', 'city', 'experience',
                                   'intents', 'skills', 'learning', 'interests', 'hours', 'free_times', 'time_zone'];
  before jsonb;
  after jsonb;
  changed text[];
  c jsonb := p_changes;
begin
  if c is null or jsonb_typeof(c) <> 'object' or c = '{}'::jsonb then
    raise exception 'changes must be a non-empty object' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(c) k where k <> all (allowed)) then
    raise exception 'unknown profile field' using errcode = '22023';
  end if;
  before := private.profile_values(me);

  if c ? 'display_name' then
    if private.json_line(c, 'display_name') is null or not private.line_ok(private.json_line(c, 'display_name'), 50) then
      raise exception 'a display name of 1 to 50 characters is required' using errcode = '22023';
    end if;
  end if;
  if c ? 'time_zone' and not private.time_zone_ok(private.json_line(c, 'time_zone')) then
    raise exception 'a known time zone is required' using errcode = '22023';
  end if;

  if c ?| array['display_name', 'summary', 'links'] then
    insert into public.profiles (member_id) values (me) on conflict (member_id) do nothing;
    update public.profiles set
      display_name = case when c ? 'display_name' then private.json_line(c, 'display_name') else display_name end,
      summary = case when c ? 'summary' then private.json_line(c, 'summary') else summary end,
      links = case when c ? 'links' then private.json_choices(c, 'links') else links end,
      updated_at = now()
    where member_id = me;
  end if;
  if c ?| array['headline', 'country', 'city', 'experience', 'intents', 'skills', 'learning', 'interests', 'hours', 'free_times'] then
    insert into public.onboarding_answers (member_id, last_saved_step) values (me, 4) on conflict (member_id) do nothing;
    update public.onboarding_answers set
      intro = case when c ? 'headline' then private.json_line(c, 'headline') else intro end,
      country = case when c ? 'country' then private.json_line(c, 'country') else country end,
      city = case when c ? 'city' then private.json_line(c, 'city') else city end,
      experience = case when c ? 'experience' then private.json_line(c, 'experience') else experience end,
      intents = case when c ? 'intents' then private.json_choices(c, 'intents') else intents end,
      skills = case when c ? 'skills' then private.json_choices(c, 'skills') else skills end,
      learning = case when c ? 'learning' then private.json_choices(c, 'learning') else learning end,
      interests = case when c ? 'interests' then private.json_choices(c, 'interests') else interests end,
      hours = case when c ? 'hours' then private.json_line(c, 'hours') else hours end,
      free_times = case when c ? 'free_times' then private.json_choices(c, 'free_times') else free_times end,
      updated_at = now()
    where member_id = me;
  end if;
  if c ? 'time_zone' then
    update public.members set time_zone = private.json_line(c, 'time_zone') where id = me;
  end if;

  after := private.profile_values(me);
  select coalesce(array_agg(k order by k), '{}') into changed
  from unnest(allowed) as k where before -> k is distinct from after -> k;
  if cardinality(changed) > 0 then
    perform private.record_event(me, 'profile.updated', me, 'member', me, null,
                                 jsonb_build_object('fields', to_jsonb(changed)));
  end if;
  return changed;
end $$;
revoke all on function public.update_profile(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.update_profile(jsonb) to authenticated;

-- ------------------------------------------------------------------------------------- visibility
-- Sets who can see one row, for the CALLING member: only_me (removes the row), my_pods or all_members. A change
-- records profile.visibility_changed {field, from, to}; setting the current value records nothing. Whether the
-- member confirmed a widening is the interface's job (R-10); the database records every change either way.
create function public.set_profile_visibility(p_field text, p_audience text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  was text;
begin
  if p_field is null or p_field <> all (private.profile_fields()) then
    raise exception 'unknown profile row' using errcode = '22023';
  end if;
  if p_audience is null or p_audience not in ('only_me', 'my_pods', 'all_members') then
    raise exception 'unknown audience' using errcode = '22023';
  end if;
  select coalesce((select v.audience from public.profile_visibility v where v.member_id = me and v.field = p_field), 'only_me')
    into was;
  if was = p_audience then
    return;
  end if;
  if p_audience = 'only_me' then
    delete from public.profile_visibility where member_id = me and field = p_field;
  else
    insert into public.profile_visibility (member_id, field, audience) values (me, p_field, p_audience)
    on conflict (member_id, field) do update set audience = excluded.audience, updated_at = now();
  end if;
  perform private.record_event(me, 'profile.visibility_changed', me, 'member', me, null,
                               jsonb_build_object('field', p_field, 'from', was, 'to', p_audience));
end $$;
revoke all on function public.set_profile_visibility(text, text) from public, anon, authenticated, service_role;
grant execute on function public.set_profile_visibility(text, text) to authenticated;

-- ---------------------------------------------------------------------------------------- read
-- One rule for every viewer (P-8, P-10). Returns JSON with only the rows the caller may see:
--   the member themselves: every row, plus their settings (visibility, time zone, recent visibility changes);
--   the member previewing (p_preview_as all_members or my_pods): exactly what that audience would see;
--   anyone else signed in: the all_members rows (my_pods rows need a shared Pod: none exist yet).
-- A private name is shown as "A Ceempod member". A Guild role holder's view of at least one row is logged.
create function public.get_member_profile(p_member uuid, p_preview_as text default null) returns jsonb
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
revoke all on function public.get_member_profile(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.get_member_profile(uuid, text) to authenticated;
