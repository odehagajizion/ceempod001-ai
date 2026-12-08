-- Phase 2 E3a: consent for Pod suggestions (E3 Pod Engine spec v1, approved 25 Nov 2026: PE-1, PE-3, PE-4, PE-6, PE-14).
--
-- Consent only. Nothing reads these settings yet: the engine and its screens are E3b, and switching suggestions on is a
-- recorded founder decision in E3c. Decision R-19 (the pilot runs without the engine) stays in force.
--
--   * Member consent (PE-3, GAP-01): "Pod suggestions", OFF by default. An append-only history; the latest row is the
--     current state and no row means off. Giving and withdrawing are audited and appear in the member's access log.
--     Consent says nothing about who can see a profile row (GAP-02): visibility rules are unchanged.
--   * Pod consent (PE-4): the Founder sets "Open to suggested members" on the Pod, OFF by default. Audited.
--   * Pod interests (PE-6): an optional field of up to 2 interests, from the onboarding interest list, set by the
--     Founder and shown on the public Pod card. Audited.
--   * Master switch (PE-14): private.feature_settings 'pod_suggestions', OFF. No API role can change it; there is no
--     function to turn it on. Every change made to it is recorded in the audit trail.
--
-- All new tables are private with no API grants; the functions take the member from auth.uid().

-- --------------------------------------------------------------------------------------- member consent
create table private.matching_consent (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion (R-26)
  given boolean not null,
  -- clock_timestamp(): two changes in one transaction still have an order.
  at timestamptz not null default clock_timestamp()
);
create index matching_consent_latest on private.matching_consent (member_id, at desc, id desc);
alter table private.matching_consent enable row level security;
revoke all on private.matching_consent from public, anon, authenticated, service_role;

-- History never changes. Rows go only with the account (inside the deletion cascade).
create function private.matching_consent_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'consent history is append-only' using errcode = '42501';
end $$;
revoke all on function private.matching_consent_rules() from public, anon, authenticated, service_role;
create trigger matching_consent_rules before update or delete on private.matching_consent
  for each row execute function private.matching_consent_rules();

create function private.matching_consent_on(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select coalesce((select c.given from private.matching_consent c where c.member_id = p_member
                   order by c.at desc, c.id desc limit 1), false)
$$;
revoke all on function private.matching_consent_on(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------- master switch
create table private.feature_settings (
  key text primary key check (key in ('pod_suggestions')),
  enabled boolean not null default false,
  changed_at timestamptz not null default now()
);
alter table private.feature_settings enable row level security;
revoke all on private.feature_settings from public, anon, authenticated, service_role;
insert into private.feature_settings (key, enabled) values ('pod_suggestions', false);

-- A setting is never removed; every change is recorded (actor: whoever made it, or the system for an operator).
create function private.feature_settings_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'feature settings are never deleted' using errcode = '42501';
  end if;
  if new.key <> old.key then
    raise exception 'a setting keeps its key' using errcode = '42501';
  end if;
  if new.enabled is distinct from old.enabled then
    new.changed_at := now();
    perform private.record_event(auth.uid(), 'feature.switched', null, 'feature', null, null,
                                 jsonb_build_object('key', new.key, 'enabled', new.enabled));
  end if;
  return new;
end $$;
revoke all on function private.feature_settings_rules() from public, anon, authenticated, service_role;
create trigger feature_settings_rules before update or delete on private.feature_settings
  for each row execute function private.feature_settings_rules();

-- Off unless the row says on.
create function private.feature_enabled(p_key text) returns boolean
  language sql stable set search_path = '' as $$
  select coalesce((select f.enabled from private.feature_settings f where f.key = p_key), false)
$$;
revoke all on function private.feature_enabled(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------- Pod consent, interests
alter table private.pods
  add column open_to_suggestions boolean not null default false,
  add column interests text[] not null default '{}'
    check (cardinality(interests) <= 2 and private.choices_ok(interests, 'interests'));

-- The public Pod card gains its interests (PE-5, PE-6). Whether the Pod is open to suggestions is not on the card:
-- only its Founder sees that (get_pod).
create or replace function private.pod_card(p private.pods) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object('pod_id', p.id, 'name', p.name, 'purpose', p.purpose, 'focus_skills', to_jsonb(p.focus_skills),
    'seats', p.seats, 'weekly_time', p.weekly_time, 'rhythm', p.rhythm, 'interests', to_jsonb(p.interests),
    'open_seats', p.seats - (select count(*) from private.pod_members m where m.pod_id = p.id and m.left_at is null),
    'founder', private.founder_label(p.id))
$$;

-- As in R-26, plus the Founder's own view of the suggestion setting.
create or replace function public.get_pod(p_pod uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod;
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  return private.pod_card(p) || jsonb_build_object(
    'status', p.status, 'founder_is_me', coalesce(p.founder_id = me, false),
    'open_to_suggestions', case when p.founder_id = me then p.open_to_suggestions end,
    'members', (select jsonb_agg(jsonb_build_object('name', private.visible_name(m.member_id, me), 'role', m.role,
                                                    'label', m.label, 'is_me', m.member_id = me) order by m.joined_at)
                from private.pod_members m
                where m.pod_id = p.id and m.left_at is null),
    'requests', case when p.founder_id = me then
                  (select coalesce(jsonb_agg(jsonb_build_object('request_id', r.id, 'note', r.note, 'label', r.label,
                                                                'requested_at', r.requested_at,
                                                                'name', private.visible_name(r.member_id, me))
                                             order by r.requested_at), '[]'::jsonb)
                   from private.join_requests r
                   where r.pod_id = p.id and r.status = 'pending')
                else '[]'::jsonb end);
end $$;

-- The Founder's own open Pod, locked; otherwise the same answers as elsewhere: "not found" for anyone outside the Pod
-- (R-20), "only the Founder" for its other members, and "closed" for a closed Pod.
create function private.my_founded_pod(p_pod uuid) returns private.pods
  language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod for update;
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if p.founder_id is distinct from me then
    raise exception 'only the Founder changes this' using errcode = '42501';
  end if;
  if p.status <> 'open' then
    raise exception 'this Pod is closed' using errcode = '55000';
  end if;
  return p;
end $$;
revoke all on function private.my_founded_pod(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------- functions
-- PE-3. Saving the same choice again changes nothing and records nothing. Withdrawing will also delete the member's
-- stored suggestions once E3b creates them.
create function public.set_matching_consent(p_on boolean) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
begin
  if p_on is null then
    raise exception 'choose on or off' using errcode = '22023';
  end if;
  if private.matching_consent_on(me) is distinct from p_on then
    insert into private.matching_consent (member_id, given) values (me, p_on);
    perform private.record_event(me, case when p_on then 'matching.consent_given' else 'matching.consent_withdrawn' end,
                                 me, 'member', me, null, '{}');
  end if;
  return public.get_my_matching_consent();
end $$;

-- The member's own choice, when it was last changed, and whether Ceempod is making suggestions at all (PE-14), so the
-- screen can say plainly that nothing is suggested yet.
create function public.get_my_matching_consent() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'on', private.matching_consent_on(me),
    'changed_at', (select c.at from private.matching_consent c where c.member_id = me order by c.at desc, c.id desc limit 1),
    'suggestions_live', private.feature_enabled('pod_suggestions'));
end $$;

-- PE-4. Founder only; audited when it changes.
create function public.set_pod_suggestions(p_pod uuid, p_open boolean) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  p private.pods := private.my_founded_pod(p_pod);
begin
  if p_open is null then
    raise exception 'choose on or off' using errcode = '22023';
  end if;
  if p.open_to_suggestions is distinct from p_open then
    update private.pods set open_to_suggestions = p_open where id = p.id;
    perform private.record_event(me, 'pod.suggestions_changed', me, 'pod', p.id, null, jsonb_build_object('open', p_open));
  end if;
end $$;

-- PE-6. Founder only; up to 2 interests from the onboarding list (the column check refuses anything else, 23514).
create function public.set_pod_interests(p_pod uuid, p_interests text[]) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  p private.pods := private.my_founded_pod(p_pod);
  wanted text[] := coalesce(p_interests, '{}');
begin
  if p.interests is distinct from wanted then
    update private.pods set interests = wanted where id = p.id;
    perform private.record_event(me, 'pod.interests_changed', me, 'pod', p.id, null,
                                 jsonb_build_object('interests', to_jsonb(wanted)));
  end if;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.set_matching_consent(boolean)', 'public.get_my_matching_consent()',
    'public.set_pod_suggestions(uuid, boolean)', 'public.set_pod_interests(uuid, text[])'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------------------ access log
-- As in E1, plus the E3a events. Consent events carry no details; the Pod events carry only the setting's new value.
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
      when 'matching.consent_given' then '{}'::jsonb
      when 'matching.consent_withdrawn' then '{}'::jsonb
      when 'pod.suggestions_changed' then jsonb_build_object('open', e.metadata -> 'open')
      when 'pod.interests_changed' then jsonb_build_object('interests', e.metadata -> 'interests')
      else '{}'::jsonb
    end) as details
  from audit.events e
  where e.subject_member_id = (select auth.uid());

revoke all on public.access_log_entries from public, anon, authenticated, service_role;
grant select on public.access_log_entries to authenticated;
