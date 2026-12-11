-- Phase 2 R-26b Part A: interim Pod leads (R-26b spec v1, approved 5 December 2026: IL-1 to IL-9).
--
-- A Pod whose Founder's account was deleted is kept for its members with no Founder (R-26). Now a GUILD LEAD (with MFA,
-- through authz.has_role) can PROPOSE a current member as INTERIM LEAD; nothing changes unless that member ACCEPTS
-- (no silent transfer, R-26). The Pod's founder_id stays empty: nobody becomes Founder. The interim lead may do what the
-- Founder could (decide requests, settings, workspace, close when alone) but never remove anyone (R-23), and may step
-- down or leave at any time. Members can ask the Guild for an interim lead.
--
--   private.pod_leader(pod)   the Founder, or else the current interim lead, or null. Every Founder check below now uses
--                             it; each function is copied from its latest definition with only that change.
--   pod_members.role          + 'interim_lead' (the only allowed role change: member <-> interim_lead, while in the Pod).
--   private.pod_lead_proposals, private.pod_lead_requests, private.pod_notices (Pod updates in My Pods, IL-8).

-- ------------------------------------------------------------------------------------------------ the leader
alter table private.pod_members drop constraint pod_members_role_check;
alter table private.pod_members add constraint pod_members_role_check check (role in ('founder', 'member', 'interim_lead'));
create unique index pod_members_one_interim_lead on private.pod_members (pod_id) where role = 'interim_lead' and left_at is null;

create function private.pod_interim_lead(p_pod uuid) returns uuid
  language sql stable set search_path = '' as $$
  select m.member_id from private.pod_members m where m.pod_id = p_pod and m.role = 'interim_lead' and m.left_at is null
$$;
create function private.pod_leader(p_pod uuid) returns uuid
  language sql stable set search_path = '' as $$
  select coalesce(p.founder_id, private.pod_interim_lead(p.id)) from private.pods p where p.id = p_pod
$$;
revoke all on function private.pod_interim_lead(uuid) from public, anon, authenticated, service_role;
revoke all on function private.pod_leader(uuid) from public, anon, authenticated, service_role;

-- E2b's workspace checks ("the Founder may edit any task", the overview) now mean the Pod's leader.
create or replace function private.is_pod_founder(p_pod uuid, p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select p_member is not null and private.pod_leader(p_pod) = p_member
$$;

-- Membership rows: as R-26, plus the one role change interim leads need (IL-3, IL-6).
create or replace function private.pod_rows_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    raise exception '% rows are never deleted', tg_table_name using errcode = '42501';
  end if;
  if tg_table_name = 'join_requests' then
    if pg_trigger_depth() > 1 and private.only_detached(to_jsonb(old), to_jsonb(new), array['decided_by']) then
      return new;
    end if;
    if to_jsonb(old) ->> 'status' = 'pending'
       and (to_jsonb(new) - 'status' - 'decided_by' - 'decided_at' - 'decline_reason')
         = (to_jsonb(old) - 'status' - 'decided_by' - 'decided_at' - 'decline_reason') then
      return new;
    end if;
  elsif tg_table_name = 'pod_members' then
    if to_jsonb(old) ->> 'left_at' is null and (to_jsonb(new) - 'left_at') = (to_jsonb(old) - 'left_at') then
      return new;
    end if;
    -- R-26b: a current member becomes interim lead, or steps down; nothing else changes.
    if to_jsonb(old) ->> 'left_at' is null and to_jsonb(new) ->> 'left_at' is null
       and (to_jsonb(old) ->> 'role', to_jsonb(new) ->> 'role') in (('member', 'interim_lead'), ('interim_lead', 'member'))
       and (to_jsonb(new) - 'role') = (to_jsonb(old) - 'role') then
      return new;
    end if;
  end if;
  raise exception '% rows do not change like that', tg_table_name using errcode = '42501';
end $$;

-- ------------------------------------------------------------------------------------------------ the card
-- Founder by their name rule; with no Founder, the interim lead by theirs; otherwise "The Founder left Ceempod".
create or replace function private.founder_label(p_pod uuid) returns text
  language sql stable set search_path = '' as $$
  select case when l.leader is null then 'The Founder left Ceempod'
              when exists (select 1 from public.profile_visibility v where v.member_id = l.leader and v.field = 'name'
                                                                        and v.audience = 'all_members')
              then coalesce(pr.display_name, 'A Ceempod member') else 'A Ceempod member' end
  from (select private.pod_leader(p_pod) as leader) l left join public.profiles pr on pr.member_id = l.leader
$$;

create or replace function private.pod_card(p private.pods) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object('pod_id', p.id, 'name', p.name, 'purpose', p.purpose, 'focus_skills', to_jsonb(p.focus_skills),
    'seats', p.seats, 'weekly_time', p.weekly_time, 'rhythm', p.rhythm, 'interests', to_jsonb(p.interests),
    'open_seats', p.seats - (select count(*) from private.pod_members m where m.pod_id = p.id and m.left_at is null),
    'founder', private.founder_label(p.id),
    'lead', case when p.founder_id is not null then 'founder'
                 when private.pod_interim_lead(p.id) is not null then 'interim_lead' else 'none' end)
$$;

-- ---------------------------------------------------------------------------- Pod functions (leader, not Founder; built on main's E3a)
create or replace function public.list_open_pods(p_skill text default null, p_weekly_time text default null, p_open_only boolean default true)
  returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(c order by c ->> 'name')
                   from (select private.pod_card(p) c from private.pods p
                         where p.status = 'open' and private.pod_leader(p.id) is not null
                           and (p_skill is null or p_skill = any (p.focus_skills))
                           and (p_weekly_time is null or p.weekly_time = p_weekly_time)) x
                   where not coalesce(p_open_only, true) or (c ->> 'open_seats')::int > 0), '[]'::jsonb);
end $$;

create or replace function public.get_pod(p_pod uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
  leader uuid;
begin
  select * into p from private.pods where id = p_pod;
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  leader := private.pod_leader(p.id);
  return private.pod_card(p) || jsonb_build_object(
    'status', p.status, 'founder_is_me', coalesce(leader = me, false),
    'open_to_suggestions', case when leader = me then p.open_to_suggestions end,
    'lead_requested', exists (select 1 from private.pod_lead_requests q where q.pod_id = p.id and q.member_id = me),
    'members', (select jsonb_agg(jsonb_build_object('name', private.visible_name(m.member_id, me), 'role', m.role,
                                                    'label', m.label, 'is_me', m.member_id = me) order by m.joined_at)
                from private.pod_members m
                where m.pod_id = p.id and m.left_at is null),
    'requests', case when leader = me then
                  (select coalesce(jsonb_agg(jsonb_build_object('request_id', r.id, 'note', r.note, 'label', r.label,
                                                                'requested_at', r.requested_at,
                                                                'name', private.visible_name(r.member_id, me))
                                             order by r.requested_at), '[]'::jsonb)
                   from private.join_requests r
                   where r.pod_id = p.id and r.status = 'pending')
                else '[]'::jsonb end);
end $$;

create or replace function public.get_my_pods() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pods', (select coalesce(jsonb_agg(private.pod_card(p) || jsonb_build_object('role', m.role, 'label', m.label,
               'pending_requests', case when m.role in ('founder', 'interim_lead') then (select count(*) from private.join_requests r
                                                                       where r.pod_id = p.id and r.status = 'pending') else 0 end)
             order by m.joined_at), '[]'::jsonb)
             from private.pod_members m join private.pods p on p.id = m.pod_id
             where m.member_id = me and m.left_at is null and p.status = 'open'),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('request_id', r.id, 'pod_id', p.id, 'pod_name', p.name, 'label', r.label,
                                                              'requested_at', r.requested_at) order by r.requested_at), '[]'::jsonb)
                 from private.join_requests r join private.pods p on p.id = r.pod_id
                 where r.member_id = me and r.status = 'pending'));
end $$;

create or replace function public.request_to_join(p_pod uuid, p_note text, p_label text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  p private.pods;
  new_id uuid;
begin
  select * into p from private.pods where id = p_pod and status = 'open' and private.pod_leader(id) is not null;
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
  insert into private.join_requests (pod_id, member_id, note, label) values (p.id, me, nullif(btrim(p_note), ''), p_label)
  returning id into new_id;
  perform private.record_event(me, 'pod.join_requested', me, 'pod', p.id, null, '{}');
  return new_id;
end $$;

create or replace function public.decide_request(p_request uuid, p_accept boolean, p_reason text default null) returns void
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
  if me is null or private.pod_leader(p.id) is distinct from me then
    raise exception 'only the Founder or interim lead decides' using errcode = '42501';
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

create or replace function public.close_pod(p_pod uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod for update;
  if me is null or not found or private.pod_leader(p.id) is distinct from me or p.status <> 'open' then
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

-- main's E3a helper behind set_pod_suggestions and set_pod_interests: the Pod's leader (Founder, else interim lead).
create or replace function private.my_founded_pod(p_pod uuid) returns private.pods
  language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod for update;
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if private.pod_leader(p.id) is distinct from me then
    raise exception 'only the Founder or interim lead changes this' using errcode = '42501';
  end if;
  if p.status <> 'open' then
    raise exception 'this Pod is closed' using errcode = '55000';
  end if;
  return p;
end $$;



create or replace function public.get_pod_suggested_requests(p_pod uuid) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod;
  if me is null or not found or not private.is_pod_member(p.id, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if private.pod_leader(p.id) is distinct from me then
    raise exception 'only the Founder or interim lead sees requests' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(r.id, jsonb_build_object('rules_version', s.rules_version, 'factors', s.factors))
                   from private.join_requests r join private.request_suggestions s on s.request_id = r.id
                   where r.pod_id = p.id and r.status = 'pending'), '{}'::jsonb);
end $$;

create or replace function private.suggestible_pods(p_member uuid) returns setof private.pods
  language sql stable set search_path = '' as $$
  select p.* from private.pods p
  where p.status = 'open' and private.pod_leader(p.id) is not null and p.open_to_suggestions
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

-- -------------------------------------------------------------------------------------- proposals, requests
create table private.pod_lead_proposals (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references private.pods (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  proposed_by uuid references public.members (id) on delete set null,
  note text check (note is null or private.text_ok(note, 500)),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired', 'withdrawn')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  decided_at timestamptz
);
create unique index pod_lead_proposals_one_pending on private.pod_lead_proposals (pod_id) where status = 'pending';
create table private.pod_lead_requests (
  pod_id uuid not null references private.pods (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  requested_at timestamptz not null default now(),
  primary key (pod_id, member_id)
);
-- Pod updates (IL-8), shown in My Pods. Wording is fixed by kind; no names.
create table private.pod_notices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  pod_id uuid not null references private.pods (id) on delete cascade,
  kind text not null check (kind in ('lead_accepted', 'lead_stepped_down')),
  created_at timestamptz not null default now()
);
create index pod_notices_member on private.pod_notices (member_id, created_at desc);
do $$
declare
  t text;
begin
  foreach t in array array['private.pod_lead_proposals', 'private.pod_lead_requests', 'private.pod_notices'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- A Pod that needs an interim lead: open, no Founder, no interim lead.
create function private.pod_needs_lead(p_pod uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from private.pods p where p.id = p_pod and p.status = 'open' and private.pod_leader(p.id) is null)
$$;

-- Tells every other current member of the Pod (IL-8).
create function private.notify_pod(p_pod uuid, p_kind text, p_except uuid) returns void
  language sql set search_path = '' as $$
  insert into private.pod_notices (member_id, pod_id, kind)
  select m.member_id, p_pod, p_kind from private.pod_members m
  where m.pod_id = p_pod and m.left_at is null and m.member_id is distinct from p_except
$$;

-- Expired proposals are marked so (14 days, IL-5).
create function private.expire_lead_proposals() returns void
  language sql set search_path = '' as $$
  update private.pod_lead_proposals set status = 'expired', decided_at = now() where status = 'pending' and expires_at <= now()
$$;
revoke all on function private.pod_needs_lead(uuid) from public, anon, authenticated, service_role;
revoke all on function private.notify_pod(uuid, text, uuid) from public, anon, authenticated, service_role;
revoke all on function private.expire_lead_proposals() from public, anon, authenticated, service_role;

-- For a GUILD LEAD (MFA, through authz.has_role): Pods without a Founder or lead (IL-4). Member names follow each
-- member's own rule for this viewer; nothing else about members.
create function public.list_founderless_pods() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not authz.has_role('guild_lead') then
    raise exception 'Guild leads only' using errcode = '42501';
  end if;
  perform private.expire_lead_proposals();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'pod_id', p.id, 'name', p.name,
      'members', (select jsonb_agg(jsonb_build_object('member_id', m.member_id, 'name', private.visible_name(m.member_id, me))
                                   order by m.joined_at)
                  from private.pod_members m where m.pod_id = p.id and m.left_at is null),
      'requests', (select count(*) from private.pod_lead_requests q where q.pod_id = p.id),
      'proposal', (select jsonb_build_object('name', private.visible_name(x.member_id, me), 'expires_at', x.expires_at)
                   from private.pod_lead_proposals x where x.pod_id = p.id and x.status = 'pending'))
      order by p.name)
    from private.pods p where private.pod_needs_lead(p.id)), '[]'::jsonb);
end $$;

-- A current member of a Pod without a lead asks the Guild for one (IL-4). Asking twice is fine.
create function public.request_interim_lead(p_pod uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
begin
  if not private.is_pod_member(p_pod, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  if not private.pod_needs_lead(p_pod) then
    raise exception 'this Pod has a Founder or interim lead' using errcode = '55000';
  end if;
  insert into private.pod_lead_requests (pod_id, member_id) values (p_pod, me) on conflict do nothing;
  if found then
    perform private.record_event(me, 'pod.lead_requested', me, 'pod', p_pod, null, '{}');
  end if;
end $$;

-- A Guild lead proposes a current member (IL-1, IL-2, IL-5). Nothing changes until the member accepts.
create function public.propose_interim_lead(p_pod uuid, p_member uuid, p_note text default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null or not authz.has_role('guild_lead') then
    raise exception 'Guild leads only' using errcode = '42501';
  end if;
  perform private.expire_lead_proposals();
  if not private.pod_needs_lead(p_pod) then
    raise exception 'this Pod does not need an interim lead' using errcode = '55000';
  end if;
  if not private.is_pod_member(p_pod, p_member) then
    raise exception 'only a current member of the Pod can be proposed' using errcode = '22023';
  end if;
  -- One open proposal per Pod (pod_lead_proposals_one_pending: 23505).
  insert into private.pod_lead_proposals (pod_id, member_id, proposed_by, note)
  values (p_pod, p_member, me, nullif(btrim(p_note), ''))
  returning id into new_id;
  perform private.record_event(me, 'pod.lead_proposed', p_member, 'pod', p_pod, null, '{}');
  return new_id;
end $$;

-- The CALLING member's open proposals.
create function public.get_my_lead_proposals() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  perform private.expire_lead_proposals();
  return coalesce((select jsonb_agg(jsonb_build_object('proposal_id', x.id, 'pod_id', p.id, 'pod_name', p.name, 'note', x.note,
                                                       'expires_at', x.expires_at) order by x.created_at)
                   from private.pod_lead_proposals x join private.pods p on p.id = x.pod_id
                   where x.member_id = me and x.status = 'pending'), '[]'::jsonb);
end $$;

-- The proposed member accepts or declines (IL-2). Accepting makes them interim lead, if the Pod still needs one.
create function public.respond_to_lead_proposal(p_proposal uuid, p_accept boolean) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  x private.pod_lead_proposals;
begin
  perform private.expire_lead_proposals();
  select * into x from private.pod_lead_proposals where id = p_proposal for update;
  if me is null or not found or x.member_id <> me then
    raise exception 'no such proposal' using errcode = 'P0002';
  end if;
  if x.status <> 'pending' or p_accept is null then
    raise exception 'this proposal is no longer open' using errcode = '55000';
  end if;
  if not p_accept then
    update private.pod_lead_proposals set status = 'declined', decided_at = now() where id = x.id;
    perform private.record_event(me, 'pod.lead_declined', me, 'pod', x.pod_id, null, '{}');
    return;
  end if;
  perform private.require_onboarded();
  if not private.pod_needs_lead(x.pod_id) or not private.is_pod_member(x.pod_id, me) then
    raise exception 'this Pod no longer needs an interim lead' using errcode = '55000';
  end if;
  update private.pod_members set role = 'interim_lead' where pod_id = x.pod_id and member_id = me and left_at is null;
  update private.pod_lead_proposals set status = 'accepted', decided_at = now() where id = x.id;
  delete from private.pod_lead_requests where pod_id = x.pod_id;
  perform private.notify_pod(x.pod_id, 'lead_accepted', me);
  perform private.record_event(me, 'pod.lead_accepted', me, 'pod', x.pod_id, null, '{}');
end $$;

-- The interim lead steps down (IL-6): back to an ordinary member; the Pod has no lead again.
create function public.step_down_as_lead(p_pod uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or private.pod_interim_lead(p_pod) is distinct from me then
    raise exception 'you are not the interim lead of this Pod' using errcode = '42501';
  end if;
  update private.pod_members set role = 'member' where pod_id = p_pod and member_id = me and left_at is null;
  perform private.notify_pod(p_pod, 'lead_stepped_down', me);
  perform private.record_event(me, 'pod.lead_stepped_down', me, 'pod', p_pod, null, '{}');
end $$;

-- Leaving: as the latest definition (R-26), plus an interim lead who leaves steps down (IL-6).
create or replace function public.leave_pod(p_pod uuid) returns void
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
  update private.pod_tasks set assignee_id = null, updated_at = now()
  where pod_id = p_pod and assignee_id = me and status <> 'done';
  perform private.record_event(me, 'pod.left', me, 'pod', p_pod, null, '{}');
  if m.role = 'interim_lead' then
    perform private.notify_pod(p_pod, 'lead_stepped_down', me);
    perform private.record_event(me, 'pod.lead_stepped_down', me, 'pod', p_pod, null, '{}');
  end if;
  if exists (select 1 from private.pods where id = p_pod and founder_id is null)
     and not exists (select 1 from private.pod_members where pod_id = p_pod and left_at is null) then
    delete from private.pods where id = p_pod;
    perform private.record_event(me, 'pod.erased', me, 'pod', p_pod, null, '{}');
  end if;
end $$;

-- The CALLING member's Pod updates (IL-8), newest first, the last 20.
create function public.get_my_pod_notices() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', n.kind, 'pod_id', n.pod_id, 'pod_name', p.name, 'at', n.created_at)
                                    order by n.created_at desc)
                   from (select * from private.pod_notices where member_id = me order by created_at desc limit 20) n
                   join private.pods p on p.id = n.pod_id), '[]'::jsonb);
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.list_founderless_pods()', 'public.request_interim_lead(uuid)',
                           'public.propose_interim_lead(uuid, uuid, text)', 'public.get_my_lead_proposals()',
                           'public.respond_to_lead_proposal(uuid, boolean)', 'public.step_down_as_lead(uuid)',
                           'public.get_my_pod_notices()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
