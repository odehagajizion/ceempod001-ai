-- Phase 2 E2a: Pods and membership (E2a spec v1, approved 19 Nov 2026: E-1 to E-10; R-19, R-20, R-23).
--
-- Any onboarded member creates a Pod and is its Founder (E-2). Signed-in members see Pod CARDS only (name,
-- purpose, focus skills, open seats, the Founder by their profile rule); everything inside a Pod is for its members,
-- and anyone else gets "not found" (E-3, R-20). Members ask to join with a note and a Learner/Builder label; the
-- Founder accepts or declines, and that confirmation is recorded (E-4, R-19). Members can leave; the Founder cannot
-- remove anyone (R-23) and cannot leave while others are members; an empty Pod can be closed (E-5). Pilot limits:
-- 3 pending requests and 2 Pods per member. All tables are private (no API access); reads and writes go through
-- the functions below, which take the member from auth.uid() and audit every step (E-9).
-- Built features gain Pods: same Pod is a review/appeal conflict (D2, D4) and "My Pods" visibility reaches fellow
-- members (C3) (E-8).

create function private.pod_list(p_list text) returns text[]
  language sql immutable parallel safe set search_path = '' as $$
  select case p_list
    when 'weekly_time' then array['lt3', '3-6', '6-10', 'gt10']
    when 'rhythm' then array['async', 'weekly', 'live']
  end
$$;
revoke all on function private.pod_list(text) from public, anon, authenticated, service_role;

create table private.pods (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  name text not null check (private.line_ok(name, 60)),
  purpose text not null check (private.text_ok(purpose, 400) and char_length(purpose) >= 20),
  focus_skills text[] not null check (cardinality(focus_skills) between 1 and 3 and private.choices_ok(focus_skills, 'skills')),
  seats smallint not null check (seats between 3 and 6),
  weekly_time text not null check (weekly_time = any (private.pod_list('weekly_time'))),
  rhythm text not null check (rhythm = any (private.pod_list('rhythm'))),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status = 'closed') = (closed_at is not null))
);

create table private.pod_members (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references private.pods (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  role text not null check (role in ('founder', 'member')),
  label text not null check (label in ('learner', 'builder')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  check (left_at is null or left_at >= joined_at)
);
create unique index pod_members_one_active on private.pod_members (pod_id, member_id) where left_at is null;
create index pod_members_member on private.pod_members (member_id) where left_at is null;

create table private.join_requests (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references private.pods (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  note text check (private.text_ok(note, 500)),
  label text not null check (label in ('learner', 'builder')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  requested_at timestamptz not null default now(),
  decided_by uuid references public.members (id),
  decided_at timestamptz,
  decline_reason text check (private.text_ok(decline_reason, 300)),
  check ((status = 'pending') = (decided_at is null))
);
create unique index join_requests_one_pending on private.join_requests (pod_id, member_id) where status = 'pending';

alter table private.pods enable row level security;
alter table private.pod_members enable row level security;
alter table private.join_requests enable row level security;
revoke all on private.pods, private.pod_members, private.join_requests from public, anon, authenticated, service_role;

-- A decided request never changes; memberships only gain left_at, once (account deletion cascades).
create function private.pod_rows_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    raise exception '% rows are never deleted', tg_table_name using errcode = '42501';
  end if;
  -- One branch per table: PL/pgSQL evaluates a whole condition, so a field of the other table is never named.
  if tg_table_name = 'join_requests' then
    if to_jsonb(old) ->> 'status' = 'pending'
       and (to_jsonb(new) - 'status' - 'decided_by' - 'decided_at' - 'decline_reason')
         = (to_jsonb(old) - 'status' - 'decided_by' - 'decided_at' - 'decline_reason') then
      return new;
    end if;
  elsif tg_table_name = 'pod_members' then
    if to_jsonb(old) ->> 'left_at' is null and (to_jsonb(new) - 'left_at') = (to_jsonb(old) - 'left_at') then
      return new;
    end if;
  end if;
  raise exception '% rows do not change like that', tg_table_name using errcode = '42501';
end $$;
revoke all on function private.pod_rows_rules() from public, anon, authenticated, service_role;
create trigger join_requests_rules before update or delete on private.join_requests
  for each row execute function private.pod_rows_rules();
create trigger pod_members_rules before update or delete on private.pod_members
  for each row execute function private.pod_rows_rules();

-- -------------------------------------------------------------------------------------------- helpers
create function private.is_pod_member(p_pod uuid, p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from private.pod_members m where m.pod_id = p_pod and m.member_id = p_member and m.left_at is null)
$$;
revoke all on function private.is_pod_member(uuid, uuid) from public, anon, authenticated, service_role;

create function private.shares_pod(p_a uuid, p_b uuid) returns boolean
  language sql stable set search_path = '' as $$
  select p_a <> p_b and exists (select 1 from private.pod_members a join private.pod_members b on b.pod_id = a.pod_id
                                where a.member_id = p_a and b.member_id = p_b and a.left_at is null and b.left_at is null)
$$;
revoke all on function private.shares_pod(uuid, uuid) from public, anon, authenticated, service_role;

create function private.active_pod_count(p_member uuid) returns int
  language sql stable set search_path = '' as $$
  select count(*)::int from private.pod_members m join private.pods p on p.id = m.pod_id
  where m.member_id = p_member and m.left_at is null and p.status = 'open'
$$;
revoke all on function private.active_pod_count(uuid) from public, anon, authenticated, service_role;

-- The Founder as other members see them: by their own profile rule (C3), never more.
create function private.founder_label(p_pod uuid) returns text
  language sql stable set search_path = '' as $$
  select case when exists (select 1 from public.profile_visibility v where v.member_id = p.founder_id and v.field = 'name'
                                                                        and v.audience = 'all_members')
              then coalesce(pr.display_name, 'A Ceempod member') else 'A Ceempod member' end
  from private.pods p left join public.profiles pr on pr.member_id = p.founder_id where p.id = p_pod
$$;
revoke all on function private.founder_label(uuid) from public, anon, authenticated, service_role;

-- A member's name as another member may see it (R-08, C3): their own; shared with All members; or shared with My Pods
-- and the viewer shares a Pod with them. Otherwise "A Ceempod member".
create function private.visible_name(p_owner uuid, p_viewer uuid) returns text
  language sql stable set search_path = '' as $$
  select case when p_owner = p_viewer
                or exists (select 1 from public.profile_visibility v where v.member_id = p_owner and v.field = 'name'
                           and (v.audience = 'all_members' or (v.audience = 'my_pods' and private.shares_pod(p_owner, p_viewer))))
              then coalesce((select pr.display_name from public.profiles pr where pr.member_id = p_owner), 'A Ceempod member')
              else 'A Ceempod member' end
$$;
revoke all on function private.visible_name(uuid, uuid) from public, anon, authenticated, service_role;

create function private.pod_card(p private.pods) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object('pod_id', p.id, 'name', p.name, 'purpose', p.purpose, 'focus_skills', to_jsonb(p.focus_skills),
    'seats', p.seats, 'weekly_time', p.weekly_time, 'rhythm', p.rhythm,
    'open_seats', p.seats - (select count(*) from private.pod_members m where m.pod_id = p.id and m.left_at is null),
    'founder', private.founder_label(p.id))
$$;
revoke all on function private.pod_card(private.pods) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------- Pods
create function public.create_pod(p_name text, p_purpose text, p_focus_skills text[], p_seats int, p_weekly_time text,
                                  p_rhythm text, p_label text default 'builder') returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  new_id uuid;
begin
  if private.active_pod_count(me) >= 2 then
    raise exception 'at most 2 Pods per member in the pilot' using errcode = '54000';
  end if;
  insert into private.pods (founder_id, name, purpose, focus_skills, seats, weekly_time, rhythm)
  values (me, nullif(btrim(p_name), ''), nullif(btrim(p_purpose), ''), p_focus_skills, p_seats, p_weekly_time, p_rhythm)
  returning id into new_id;
  insert into private.pod_members (pod_id, member_id, role, label) values (new_id, me, 'founder', p_label);
  perform private.record_event(me, 'pod.created', me, 'pod', new_id, null, '{}');
  return new_id;
end $$;

-- Discover (E-7): open Pods as cards, optionally filtered. No fit labels, no per-member counts.
create function public.list_open_pods(p_skill text default null, p_weekly_time text default null, p_open_only boolean default true)
  returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(c order by c ->> 'name')
                   from (select private.pod_card(p) c from private.pods p
                         where p.status = 'open'
                           and (p_skill is null or p_skill = any (p.focus_skills))
                           and (p_weekly_time is null or p.weekly_time = p_weekly_time)) x
                   where not coalesce(p_open_only, true) or (c ->> 'open_seats')::int > 0), '[]'::jsonb);
end $$;

-- One Pod, for its members only (E-3): anyone else gets "not found" (P0002), whatever the Pod's state.
create function public.get_pod(p_pod uuid) returns jsonb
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
    'status', p.status, 'founder_is_me', p.founder_id = me,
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

-- My Pods (E-6): my active Pods and my own pending requests.
create function public.get_my_pods() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pods', (select coalesce(jsonb_agg(private.pod_card(p) || jsonb_build_object('role', m.role, 'label', m.label,
               'pending_requests', case when m.role = 'founder' then (select count(*) from private.join_requests r
                                                                       where r.pod_id = p.id and r.status = 'pending') else 0 end)
             order by m.joined_at), '[]'::jsonb)
             from private.pod_members m join private.pods p on p.id = m.pod_id
             where m.member_id = me and m.left_at is null and p.status = 'open'),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('request_id', r.id, 'pod_id', p.id, 'pod_name', p.name, 'label', r.label,
                                                              'requested_at', r.requested_at) order by r.requested_at), '[]'::jsonb)
                 from private.join_requests r join private.pods p on p.id = r.pod_id
                 where r.member_id = me and r.status = 'pending'));
end $$;

-- --------------------------------------------------------------------------------------------- joining
create function public.request_to_join(p_pod uuid, p_note text, p_label text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  p private.pods;
  new_id uuid;
begin
  select * into p from private.pods where id = p_pod and status = 'open';
  if not found then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if private.is_pod_member(p.id, me) then
    raise exception 'you are already in this Pod' using errcode = '55000';
  end if;
  if (select count(*) from private.join_requests where member_id = me and status = 'pending') >= 3 then
    raise exception 'at most 3 pending requests in the pilot' using errcode = '54000';
  end if;
  if private.active_pod_count(me) >= 2 then
    raise exception 'at most 2 Pods per member in the pilot' using errcode = '54000';
  end if;
  if (select (c ->> 'open_seats')::int from (select private.pod_card(p) c) x) <= 0 then
    raise exception 'this Pod has no open seats' using errcode = '55000';
  end if;
  -- A second pending request for the same Pod fails on join_requests_one_pending (23505).
  insert into private.join_requests (pod_id, member_id, note, label) values (p.id, me, nullif(btrim(p_note), ''), p_label)
  returning id into new_id;
  perform private.record_event(me, 'pod.join_requested', me, 'pod', p.id, null, '{}');
  return new_id;
end $$;

create function public.withdraw_request(p_request uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  r private.join_requests;
begin
  select * into r from private.join_requests where id = p_request and member_id = auth.uid() and status = 'pending' for update;
  if not found then
    raise exception 'no pending request of yours' using errcode = '42501';
  end if;
  update private.join_requests set status = 'withdrawn', decided_by = r.member_id, decided_at = now() where id = r.id;
  perform private.record_event(r.member_id, 'pod.join_withdrawn', r.member_id, 'pod', r.pod_id, null, '{}');
end $$;

-- The Founder accepts or declines (E-4). The confirmation is recorded and audited (E2 acceptance).
create function public.decide_request(p_request uuid, p_accept boolean, p_reason text default null) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r private.join_requests;
  p private.pods;
begin
  select * into r from private.join_requests where id = p_request for update;
  if not found then
    raise exception 'no such request' using errcode = '42501';
  end if;
  select * into p from private.pods where id = r.pod_id for update;
  if me is null or p.founder_id <> me then
    raise exception 'only the Founder decides' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'this request is already decided' using errcode = '55000';
  end if;
  if p_accept then
    if (select (c ->> 'open_seats')::int from (select private.pod_card(p) c) x) <= 0 then
      raise exception 'this Pod has no open seats' using errcode = '55000';
    end if;
    if private.active_pod_count(r.member_id) >= 2 then
      raise exception 'that member is already in 2 Pods' using errcode = '54000';
    end if;
    insert into private.pod_members (pod_id, member_id, role, label) values (p.id, r.member_id, 'member', r.label);
  end if;
  update private.join_requests set status = case when p_accept then 'accepted' else 'declined' end,
    decided_by = me, decided_at = now(), decline_reason = case when p_accept then null else nullif(btrim(p_reason), '') end
  where id = r.id;
  perform private.record_event(me, 'pod.join_decided', r.member_id, 'pod', p.id, null,
                               jsonb_build_object('outcome', case when p_accept then 'accepted' else 'declined' end));
end $$;

-- ------------------------------------------------------------------------------------- leaving, closing
create function public.leave_pod(p_pod uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m private.pod_members;
begin
  select * into m from private.pod_members where pod_id = p_pod and member_id = me and left_at is null for update;
  if me is null or not found then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if m.role = 'founder' then
    raise exception 'the Founder cannot leave while the Pod has members; close it when you are the only one' using errcode = '55000';
  end if;
  update private.pod_members set left_at = now() where id = m.id;
  perform private.record_event(me, 'pod.left', me, 'pod', p_pod, null, '{}');
end $$;

create function public.close_pod(p_pod uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod for update;
  if me is null or not found or p.founder_id <> me or p.status <> 'open' then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if (select count(*) from private.pod_members where pod_id = p.id and left_at is null) > 1 then
    raise exception 'a Pod with members cannot be closed (no removal in the pilot)' using errcode = '55000';
  end if;
  update private.pod_members set left_at = now() where pod_id = p.id and left_at is null;
  update private.join_requests set status = 'declined', decided_by = me, decided_at = now(), decline_reason = 'The Pod closed.'
  where pod_id = p.id and status = 'pending';
  update private.pods set status = 'closed', closed_at = now() where id = p.id;
  perform private.record_event(me, 'pod.closed', me, 'pod', p.id, null, '{}');
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.create_pod(text, text, text[], int, text, text, text)',
    'public.list_open_pods(text, text, boolean)', 'public.get_pod(uuid)', 'public.get_my_pods()',
    'public.request_to_join(uuid, text, text)', 'public.withdraw_request(uuid)',
    'public.decide_request(uuid, boolean, text)', 'public.leave_pod(uuid)', 'public.close_pod(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ----------------------------------------------------------------------- built features gain Pods (E-8)
create or replace function private.review_conflict(p_reviewer uuid, p_member uuid) returns text
  language sql stable set search_path = '' as $$
  select case
    when p_reviewer = p_member then 'self'
    when exists (select 1 from public.declared_links l where l.ended_at is null
                 and ((l.member_id = p_reviewer and l.other_member_id = p_member)
                   or (l.member_id = p_member and l.other_member_id = p_reviewer))) then 'declared_link'
    when private.shares_pod(p_reviewer, p_member) then 'same_pod'
    -- Shared venture: checked here once ventures exist (E1, GAP-06).
    else null
  end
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
      when 'pod.created' then '{}'::jsonb
      when 'pod.join_requested' then '{}'::jsonb
      when 'pod.join_withdrawn' then '{}'::jsonb
      when 'pod.join_decided' then jsonb_build_object('outcome', e.metadata -> 'outcome')
      when 'pod.left' then '{}'::jsonb
      when 'pod.closed' then '{}'::jsonb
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
