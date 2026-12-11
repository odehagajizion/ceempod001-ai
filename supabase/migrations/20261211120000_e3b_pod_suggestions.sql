-- Phase 2 E3b: Pod suggestions, rules v1 (E3 Pod Engine spec v1, approved 25 November 2026: PE-2, PE-5 to PE-13, PE-15).
-- BUILT BEHIND THE MASTER SWITCH, WHICH STAYS OFF (PE-14): with it off, nothing is computed, shown or stored. Decision R-19
-- (the pilot runs without the Pod Engine) stays in force until E3c (fairness review and a founder decision).
--
--   (Built on main's E3a, 20261206120000: matching_consent, feature_settings, pods.open_to_suggestions and interests.)
--   What is suggested   Pods, to members who turned "Pod suggestions" on (E3a), and only Pods whose Founder turned
--                       "Open to suggested members" on (PE-2, PE-4).
--   What is read        ONLY profile rows the member shares with ALL MEMBERS (PE-5): Skills (C2.1 learn/contribute, the
--                       self-assessed level, interests), Skill levels (D3, reviewed) and Availability (hours). Only-me and
--                       My Pods rows are never read. Learning goals (D1) are never read (PE-6). For the Pod: its public card,
--                       plus the Founder's optional interests.
--   rules v1 (PE-7)     each factor is 'fits', 'partly', 'unknown' (we do not know), or 'none' (known, and it does not fit:
--                       never shown as a label). No overall label, no number shown or stored as a score. Levels are
--                       explanation only: they never change which Pods are suggested or their order (PE-13).
--   Order (PE-8)        eligible = a learning or contribution fit; up to 3; by how many factors fit, then open seats, then
--                       the oldest Pod. No popularity, activity or member signals.
--   Mutual (PE-9)       "Ask to join" makes an ordinary request (the usual limits); the Founder sees it tagged, with the
--                       stored reasons, and decides as today. Nothing joins anyone automatically.
--   Records (PE-11)     each suggestion shown is stored (rules version and factors) for 90 days, then deleted; also deleted
--                       when the member turns suggestions off or deletes their account. "Not for me" hides a Pod 90 days.

-- ------------------------------------------------------------------------------------------------- tables
create table private.suggestion_snapshots (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  pod_id uuid not null references private.pods (id) on delete cascade,
  rules_version text not null,
  factors jsonb not null,
  shown_on date not null default current_date,
  shown_at timestamptz not null default now(),
  unique (member_id, pod_id, rules_version, shown_on)
);
create index suggestion_snapshots_shown on private.suggestion_snapshots (shown_at);
create table private.suggestion_hides (
  member_id uuid not null references public.members (id) on delete cascade,
  pod_id uuid not null references private.pods (id) on delete cascade,
  reason text check (reason in ('time', 'goal', 'team_size', 'other')),
  hidden_at timestamptz not null default now(),
  primary key (member_id, pod_id)
);
-- The reasons a Founder sees on a request made from a suggestion (a copy: the request is the Founder's record).
create table private.request_suggestions (
  request_id uuid primary key references private.join_requests (id) on delete cascade,
  rules_version text not null,
  factors jsonb not null,
  created_at timestamptz not null default now()
);
do $$
declare
  t text;
begin
  foreach t in array array['private.suggestion_snapshots', 'private.suggestion_hides', 'private.request_suggestions'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ----------------------------------------------------------------------------------------------- rules v1
create function private.shared_with_all(p_member uuid, p_field text) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from public.profile_visibility v
                 where v.member_id = p_member and v.field = p_field and v.audience = 'all_members')
$$;

-- Commitment (spec §3.3): the member's hours band against the Pod's weekly-time band.
create function private.commitment_result(p_hours text, p_weekly text) returns text
  language sql immutable set search_path = '' as $$
  select case
    when p_hours is null or p_weekly is null then 'unknown'
    when (p_hours, p_weekly) in (('3_5', 'lt3'), ('3_5', '3-6'), ('5_8', '3-6'), ('5_8', '6-10'),
                                 ('8_12', '6-10'), ('8_12', 'gt10'), ('12_plus', 'gt10')) then 'fits'
    when (p_hours, p_weekly) in (('3_5', '6-10'), ('5_8', 'lt3'), ('5_8', 'gt10'), ('8_12', '3-6'), ('12_plus', '6-10')) then 'partly'
    else 'none'
  end
$$;

-- One member against one Pod. Reads ONLY All-members rows. Returns the factors and how many of them fit.
create function private.suggestion_factors(p_member uuid, p_pod uuid) returns jsonb
  language plpgsql stable set search_path = '' as $$
declare
  p private.pods;
  skills_ok boolean := private.shared_with_all(p_member, 'skills');
  levels_ok boolean := private.shared_with_all(p_member, 'levels');
  avail_ok boolean := private.shared_with_all(p_member, 'availability');
  learn text[] := '{}';
  contribute text[] := '{}';
  mine text[] := '{}';
  common text[] := '{}';
  hours text;
  pair jsonb;
  modes text[] := '{}';
  levels jsonb := '[]';
  r_learn text; r_contribute text; r_comp text; r_interests text; r_commit text; r_dev text;
begin
  select * into p from private.pods where id = p_pod;
  if skills_ok then
    learn := array(select s.skill from public.member_skills s where s.member_id = p_member and s.wants_to_learn
                   and s.skill = any (p.focus_skills) order by array_position(p.focus_skills, s.skill));
    contribute := array(select s.skill from public.member_skills s where s.member_id = p_member and s.can_contribute
                        and s.skill = any (p.focus_skills) order by array_position(p.focus_skills, s.skill));
    mine := coalesce((select a.interests from public.onboarding_answers a where a.member_id = p_member), '{}');
    common := array(select i from unnest(mine) i where i = any (p.interests) order by i);
  end if;
  if avail_ok then
    hours := (select a.hours from public.onboarding_answers a where a.member_id = p_member);
  end if;

  r_learn := case when not skills_ok then 'unknown' when cardinality(learn) > 0 then 'fits' else 'none' end;
  r_contribute := case when not skills_ok then 'unknown' when cardinality(contribute) > 0 then 'fits' else 'none' end;
  pair := (select jsonb_build_object('contribute', c, 'learn', l)
           from unnest(contribute) c, unnest(learn) l where c <> l
           order by array_position(p.focus_skills, c), array_position(p.focus_skills, l) limit 1);
  r_comp := case when not skills_ok then 'unknown' when pair is not null then 'fits'
                 when cardinality(learn) > 0 or cardinality(contribute) > 0 then 'partly' else 'none' end;
  r_interests := case when not skills_ok or cardinality(mine) = 0 or cardinality(p.interests) = 0 then 'unknown'
                      when cardinality(common) > 0 then 'fits' else 'none' end;
  r_commit := case when not avail_ok then 'unknown' else private.commitment_result(hours, p.weekly_time) end;

  -- Skill development: explanation only (PE-13). It names the collaboration modes and any shared levels.
  if skills_ok then
    if exists (select 1 from unnest(learn) l where l = any (contribute)) then modes := array_append(modes, 'same_skill'); end if;
    if cardinality(learn) > 0 then modes := array_append(modes, 'supported_learning'); end if;
    if pair is not null then modes := array_append(modes, 'cross_skill'); end if;
    levels := coalesce((select jsonb_agg(jsonb_build_object(
                'skill', s.skill,
                'self', s.self_level,
                'reviewed', case when levels_ok then private.current_level(p_member, s.skill) end)
                order by array_position(p.focus_skills, s.skill))
              from public.member_skills s
              where s.member_id = p_member and s.skill = any (p.focus_skills)), '[]');
  end if;
  r_dev := case when not skills_ok then 'unknown' else 'explain' end;

  return jsonb_build_object(
    'learn', jsonb_build_object('result', r_learn, 'skills', to_jsonb(learn)),
    'contribute', jsonb_build_object('result', r_contribute, 'skills', to_jsonb(contribute)),
    'complementary', jsonb_build_object('result', r_comp, 'pair', pair),
    'development', jsonb_build_object('result', r_dev, 'modes', to_jsonb(modes), 'levels', levels),
    'interests', jsonb_build_object('result', r_interests, 'common', to_jsonb(common)),
    'commitment', jsonb_build_object('result', r_commit, 'hours', hours, 'weekly_time', p.weekly_time),
    'fits', (select count(*) from unnest(array[r_learn, r_contribute, r_comp, r_interests, r_commit]) r where r = 'fits'));
end $$;

-- Which Pods may be suggested to this member at all (spec §3.2), before any factor.
create function private.suggestible_pods(p_member uuid) returns setof private.pods
  language sql stable set search_path = '' as $$
  select p.* from private.pods p
  where p.status = 'open' and p.founder_id is not null and p.open_to_suggestions
    and p.seats > (select count(*) from private.pod_members m where m.pod_id = p.id and m.left_at is null)
    and not private.is_pod_member(p.id, p_member)
    and not exists (select 1 from private.join_requests r
                    where r.pod_id = p.id and r.member_id = p_member and r.status in ('pending', 'declined'))
    and not exists (select 1 from private.suggestion_hides h
                    where h.pod_id = p.id and h.member_id = p_member and h.hidden_at > now() - interval '90 days')
    and not exists (select 1 from private.pod_members m join private.blocks b
                      on (b.blocker_id = p_member and b.blocked_id = m.member_id)
                      or (b.blocker_id = m.member_id and b.blocked_id = p_member)
                    where m.pod_id = p.id and m.left_at is null)
$$;

-- Why a member gets no suggestions right now ('' when they can get some).
create function private.suggestion_block(p_member uuid) returns text
  language sql stable set search_path = '' as $$
  select case
    when not private.feature_enabled('pod_suggestions') then 'not_live'
    when not private.matching_consent_on(p_member) then 'no_consent'
    when (select m.onboarding_completed_at from public.members m where m.id = p_member) is null
         or not private.declarations_ok(p_member) then 'setup'
    when private.active_pod_count(p_member) >= 2
         or (select count(*) from private.join_requests r where r.member_id = p_member and r.status = 'pending') >= 3 then 'limits'
    else ''
  end
$$;

-- ---------------------------------------------------------------------------------------------- functions
-- The CALLING member's suggestions (up to 3), each with the Pod's public card and the factors. Each one shown is stored.
create function public.get_my_pod_suggestions() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  why text;
  out jsonb;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  -- Records older than 90 days go, for everyone (PE-11).
  delete from private.suggestion_snapshots where shown_at < now() - interval '90 days';
  delete from private.suggestion_hides where hidden_at < now() - interval '90 days';
  why := private.suggestion_block(me);
  if why <> '' then
    return jsonb_build_object('live', private.feature_enabled('pod_suggestions'), 'blocked', why, 'suggestions', '[]'::jsonb);
  end if;
  with scored as (
    select p, private.suggestion_factors(me, p.id) f,
           p.seats - (select count(*) from private.pod_members m where m.pod_id = p.id and m.left_at is null) as open_seats
    from private.suggestible_pods(me) p
  ), chosen as (
    select * from scored
    where f -> 'learn' ->> 'result' = 'fits' or f -> 'contribute' ->> 'result' = 'fits'
    order by (f ->> 'fits')::int desc, open_seats desc, (p).created_at, (p).id
    limit 3
  ), stored as (
    insert into private.suggestion_snapshots (member_id, pod_id, rules_version, factors)
    select me, (c.p).id, 'v1', c.f - 'fits' from chosen c
    on conflict (member_id, pod_id, rules_version, shown_on)
      do update set factors = excluded.factors, shown_at = now()
    returning pod_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('pod', private.pod_card(c.p) || jsonb_build_object('interests', to_jsonb((c.p).interests)),
                                               'rules_version', 'v1', 'factors', c.f - 'fits')
                            order by (c.f ->> 'fits')::int desc, c.open_seats desc, (c.p).created_at, (c.p).id), '[]'::jsonb)
  into out
  from chosen c where (c.p).id in (select pod_id from stored);
  return jsonb_build_object('live', true, 'blocked', '', 'suggestions', out);
end $$;

-- "Not for me": hides that Pod's suggestion for 90 days, with an optional reason.
create function public.hide_pod_suggestion(p_pod uuid, p_reason text default null) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_reason is not null and p_reason not in ('time', 'goal', 'team_size', 'other') then
    raise exception 'unknown reason' using errcode = '22023';
  end if;
  if not exists (select 1 from private.pods where id = p_pod) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  insert into private.suggestion_hides (member_id, pod_id, reason) values (me, p_pod, p_reason)
  on conflict (member_id, pod_id) do update set reason = excluded.reason, hidden_at = now();
end $$;

-- "Ask to join" from a suggestion that was shown: an ordinary request (public.request_to_join: seats, limits, one pending
-- request), plus the stored reasons for the Founder. Re-checks that the Pod may still be suggested to this member.
create function public.request_to_join_from_suggestion(p_pod uuid, p_note text, p_label text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  snap private.suggestion_snapshots;
  new_id uuid;
begin
  if private.suggestion_block(me) not in ('', 'limits') then
    raise exception 'Pod suggestions are not available to you' using errcode = '55000';
  end if;
  select * into snap from private.suggestion_snapshots s
  where s.member_id = me and s.pod_id = p_pod and s.shown_at > now() - interval '90 days'
  order by s.shown_at desc limit 1;
  if not found or not exists (select 1 from private.suggestible_pods(me) p where p.id = p_pod) then
    raise exception 'no such suggestion' using errcode = 'P0002';
  end if;
  new_id := public.request_to_join(p_pod, p_note, p_label);
  insert into private.request_suggestions (request_id, rules_version, factors) values (new_id, snap.rules_version, snap.factors);
  perform private.record_event(me, 'suggestion.accepted', me, 'pod', p_pod, null, '{}'::jsonb);
  return new_id;
end $$;

-- For the Founder: the stored reasons of pending requests that came from a suggestion, by request id.
create function public.get_pod_suggested_requests(p_pod uuid) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod;
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if p.founder_id is distinct from me then
    raise exception 'only the Founder sees requests' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(r.id, jsonb_build_object('rules_version', s.rules_version, 'factors', s.factors))
                   from private.join_requests r join private.request_suggestions s on s.request_id = r.id
                   where r.pod_id = p.id and r.status = 'pending'), '{}'::jsonb);
end $$;

-- The CALLING member's stored suggestions (the last 90 days), newest first.
create function public.get_my_suggestion_snapshots() returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('pod_name', p.name, 'rules_version', s.rules_version,
                                                       'factors', s.factors, 'shown_at', s.shown_at) order by s.shown_at desc)
                   from private.suggestion_snapshots s join private.pods p on p.id = s.pod_id
                   where s.member_id = me and s.shown_at > now() - interval '90 days'), '[]'::jsonb);
end $$;

-- E3a's consent function (main, 20261206120000), unchanged except: turning suggestions OFF also deletes the member's
-- stored suggestions and hides (PE-3, PE-11), as E3a's own comment anticipated. Requests already sent keep their reasons:
-- they are the Founder's record of that request.
create or replace function public.set_matching_consent(p_on boolean) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
begin
  if p_on is null then
    raise exception 'choose on or off' using errcode = '22023';
  end if;
  if not p_on then
    delete from private.suggestion_snapshots where member_id = me;
    delete from private.suggestion_hides where member_id = me;
  end if;
  if private.matching_consent_on(me) is distinct from p_on then
    insert into private.matching_consent (member_id, given) values (me, p_on);
    perform private.record_event(me, case when p_on then 'matching.consent_given' else 'matching.consent_withdrawn' end,
                                 me, 'member', me, null, '{}');
  end if;
  return public.get_my_matching_consent();
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['private.shared_with_all(uuid, text)', 'private.commitment_result(text, text)',
                           'private.suggestion_factors(uuid, uuid)', 'private.suggestible_pods(uuid)',
                           'private.suggestion_block(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['public.get_my_pod_suggestions()', 'public.hide_pod_suggestion(uuid, text)',
                           'public.request_to_join_from_suggestion(uuid, text, text)', 'public.get_pod_suggested_requests(uuid)',
                           'public.get_my_suggestion_snapshots()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
