-- R-26 (founder decision, 24 November 2026): shared work after account deletion. GAP-10, data-model part.
--
-- An account is deleted by deleting its Auth user (an operator action today; the member-facing flow is L3). The
-- deletion cascades to public.members and from there to every table. Before this migration:
--   * deleting a Pod Founder deleted the WHOLE Pod (tasks, check-ins, the Pod conversation) of every other member;
--   * deleting a reviewer deleted the reviews they had written for OTHER members;
--   * deleting anyone who had granted or revoked a role, assigned a review or an appeal, decided an appeal or decided
--     a Pod join request FAILED (those references had no delete rule).
--
-- After it:
--   * Shared Pods are kept for their remaining members. The Founder reference is removed, nobody is silently made
--     Founder, pending requests are declined, and the Pod takes no new members. A Pod with nobody left in it is erased
--     (on the account's deletion, or when its last remaining member leaves).
--   * Records other members rely on keep their content; the departed person's reference is removed (set null):
--     reviews they wrote, appeals they decided, requests they decided, roles they granted or revoked.
--   * Their open review assignments are declined (the evidence returns to the queue), and appeals they were assigned
--     to decide return to "filed" for a Guild lead to reassign.
--   * Their own personal data still cascades away as before: profile, onboarding, goals, evidence, check-ins, their
--     messages (personal messages are not kept merely because they sit in a shared Pod), memberships, applications.
--   * The deletion itself is recorded in the audit trail as a system action (subject: the deleted id; no personal data).
--
-- Not done here (documented in docs/phase2/R26_ACCOUNT_DELETION.md): free text written by others can still name the
-- person (removing a reference is not anonymisation); audit events keep member ids indefinitely (L5 retention);
-- direct conversations are deleted with either participant; Founder succession is a product decision not taken.
--
-- Guards: every append-only/immutable table keeps its rules. The one new allowance is narrow: inside a cascade
-- (pg_trigger_depth() > 1), an UPDATE that ONLY sets the named member reference(s) to null.

-- -------------------------------------------------------------------------------------------------- helper
-- True when NEW differs from OLD only in the named columns, and each of those is unchanged or now null.
create function private.only_detached(p_old jsonb, p_new jsonb, p_cols text[]) returns boolean
  language sql immutable set search_path = '' as $$
  select (p_new - p_cols) = (p_old - p_cols)
     and not exists (select 1 from unnest(p_cols) as u(col)
                     where p_new -> u.col is distinct from p_old -> u.col and p_new -> u.col <> 'null'::jsonb)
$$;
revoke all on function private.only_detached(jsonb, jsonb, text[]) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------- references: set null
alter table private.pods alter column founder_id drop not null;
alter table private.review_assignments alter column reviewer_id drop not null;
alter table private.review_assignments alter column assigned_by drop not null;

do $$
declare
  r record;
  c text;
begin
  for r in select * from (values
      ('public.role_assignments', 'granted_by'), ('public.role_assignments', 'revoked_by'),
      ('private.review_assignments', 'reviewer_id'), ('private.review_assignments', 'assigned_by'),
      ('private.appeals', 'decider_id'), ('private.appeals', 'assigned_by'),
      ('private.join_requests', 'decided_by'), ('private.pods', 'founder_id')) v(t, col) loop
    select con.conname into strict c
      from pg_constraint con
      join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
     where con.conrelid = r.t::regclass and con.contype = 'f' and cardinality(con.conkey) = 1 and a.attname = r.col
       and con.confrelid = 'public.members'::regclass;
    execute format('alter table %s drop constraint %I, add constraint %I foreign key (%I) references public.members (id) on delete set null',
                   r.t, c, c, r.col);
  end loop;
end $$;

-- An appeal was "filed exactly when it has no decider". A decided appeal now keeps its outcome when the decider's
-- account is deleted, so: filed has no decider; assigned always has one; decided may have lost theirs.
do $$
declare
  c text;
begin
  select conname into strict c from pg_constraint
   where conrelid = 'private.appeals'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) like '%(status = ''filed''::text) = (decider_id IS NULL)%';
  execute format('alter table private.appeals drop constraint %I', c);
end $$;
alter table private.appeals add constraint appeals_filed_has_no_decider check (status <> 'filed' or decider_id is null),
  add constraint appeals_assigned_has_decider check (status <> 'assigned' or decider_id is not null);

-- ------------------------------------------------------------------------------- guards: the one allowance
create or replace function private.role_assignments_guard() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;  -- cascade from the member's deletion (GAP-10)
    raise exception 'role assignments are never deleted; revoke instead' using errcode = '42501';
  end if;
  -- R-26: the granting or revoking member's account was deleted; only their reference goes.
  if pg_trigger_depth() > 1 and private.only_detached(to_jsonb(old), to_jsonb(new), array['granted_by', 'revoked_by']) then
    return new;
  end if;
  if old.revoked_at is not null then
    raise exception 'a revoked role assignment cannot change' using errcode = '42501';
  end if;
  if new.id is distinct from old.id or new.member_id is distinct from old.member_id
     or new.role is distinct from old.role or new.granted_by is distinct from old.granted_by
     or new.granted_at is distinct from old.granted_at or new.revoked_at is null then
    raise exception 'only revoking (setting revoked_at once) is allowed' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function private.review_rows_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  -- R-26: the reviewer's or assigning lead's account was deleted; the review stays with the member it is for.
  if tg_table_name = 'review_assignments' and tg_op = 'UPDATE' and pg_trigger_depth() > 1
     and private.only_detached(to_jsonb(old), to_jsonb(new), array['reviewer_id', 'assigned_by']) then
    return new;
  end if;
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

create or replace function private.appeals_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    raise exception 'appeals are never deleted' using errcode = '42501';
  end if;
  if pg_trigger_depth() > 1 then
    -- R-26: the decider's or assigning lead's account was deleted; a decided appeal keeps its outcome.
    if private.only_detached(to_jsonb(old), to_jsonb(new), array['decider_id', 'assigned_by']) then
      return new;
    end if;
    -- R-26: an appeal assigned to a member whose account is being deleted returns to filed, for reassignment.
    if old.status = 'assigned' and new.status = 'filed' and new.decider_id is null and new.assigned_by is null
       and new.assigned_at is null
       and (to_jsonb(new) - 'status' - 'decider_id' - 'assigned_by' - 'assigned_at')
         = (to_jsonb(old) - 'status' - 'decider_id' - 'assigned_by' - 'assigned_at') then
      return new;
    end if;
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

create or replace function private.pod_rows_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    raise exception '% rows are never deleted', tg_table_name using errcode = '42501';
  end if;
  -- One branch per table: PL/pgSQL evaluates a whole condition, so a field of the other table is never named.
  if tg_table_name = 'join_requests' then
    -- R-26: the deciding Founder's account was deleted; the decision stands, their reference goes.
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
  end if;
  raise exception '% rows do not change like that', tg_table_name using errcode = '42501';
end $$;

-- ---------------------------------------------------------------------------- the account's own deletion
-- Runs before public.members loses the row (it is reached through the Auth user's deletion). SECURITY DEFINER: the
-- Auth service, which deletes users, has no rights on the private schema. Never callable through the API.
create function private.prepare_member_deletion() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  p record;
  a record;
  kept int := 0;
  erased int := 0;
begin
  -- Pods they founded: kept for the remaining members (no one is made Founder; pending requests are declined),
  -- or erased when nobody else is in them.
  for p in select id from private.pods where founder_id = old.id loop
    if exists (select 1 from private.pod_members m
               where m.pod_id = p.id and m.member_id <> old.id and m.left_at is null) then
      update private.join_requests
         set status = 'declined', decided_by = null, decided_at = now(), decline_reason = 'The Pod''s Founder left Ceempod.'
       where pod_id = p.id and status = 'pending';
      kept := kept + 1;
    else
      delete from private.pods where id = p.id;
      erased := erased + 1;
    end if;
  end loop;
  -- Pods that already have no Founder, where they are the last remaining member: nobody is left to keep them for.
  for p in select m.pod_id as id from private.pod_members m join private.pods pp on pp.id = m.pod_id
            where m.member_id = old.id and m.left_at is null and pp.founder_id is null loop
    if not exists (select 1 from private.pod_members m
                   where m.pod_id = p.id and m.member_id <> old.id and m.left_at is null) then
      delete from private.pods where id = p.id;
      erased := erased + 1;
    end if;
  end loop;
  -- Reviews they were asked to write and had not sent: declined exactly as decline_review does (D2), so the evidence
  -- is released and returns to the queue.
  for a in select id, evidence_id from private.review_assignments where reviewer_id = old.id and status = 'open' loop
    update private.review_assignments set status = 'declined', declined_at = now() where id = a.id;
    perform private.set_evidence_assignment(a.evidence_id, null);
  end loop;
  -- Appeals they were assigned to decide: back to filed, for a Guild lead to reassign.
  update private.appeals set status = 'filed', decider_id = null, assigned_by = null, assigned_at = null
   where decider_id = old.id and status = 'assigned';
  perform private.record_event(null, 'account.deleted', old.id, 'member', old.id, null,
                               jsonb_build_object('pods_kept', kept, 'pods_erased', erased));
  return old;
end $$;
revoke all on function private.prepare_member_deletion() from public, anon, authenticated, service_role;
create trigger members_prepare_deletion before delete on public.members
  for each row execute function private.prepare_member_deletion();

-- -------------------------------------------------------------------------- Pods without a Founder (R-26)
-- The card names no one as Founder once they have left.
create or replace function private.founder_label(p_pod uuid) returns text
  language sql stable set search_path = '' as $$
  select case when p.founder_id is null then 'The Founder left Ceempod'
              when exists (select 1 from public.profile_visibility v where v.member_id = p.founder_id and v.field = 'name'
                                                                        and v.audience = 'all_members')
              then coalesce(pr.display_name, 'A Ceempod member') else 'A Ceempod member' end
  from private.pods p left join public.profiles pr on pr.member_id = p.founder_id where p.id = p_pod
$$;

-- Discover: a Pod without a Founder takes no new members (nobody can accept them), so it is not listed.
create or replace function public.list_open_pods(p_skill text default null, p_weekly_time text default null, p_open_only boolean default true)
  returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(c order by c ->> 'name')
                   from (select private.pod_card(p) c from private.pods p
                         where p.status = 'open' and p.founder_id is not null
                           and (p_skill is null or p_skill = any (p.focus_skills))
                           and (p_weekly_time is null or p.weekly_time = p_weekly_time)) x
                   where not coalesce(p_open_only, true) or (c ->> 'open_seats')::int > 0), '[]'::jsonb);
end $$;

-- founder_is_me stays a boolean when the Pod has no Founder.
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

-- No new requests to a Pod without a Founder.
create or replace function public.request_to_join(p_pod uuid, p_note text, p_label text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  p private.pods;
  new_id uuid;
begin
  select * into p from private.pods where id = p_pod and status = 'open' and founder_id is not null;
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

-- "is distinct from": with no Founder, "founder_id <> me" is null and would not refuse the caller.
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
  if me is null or p.founder_id is distinct from me then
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

-- Based on the latest definition (E2b, W-8: a leaver's unfinished tasks return to unassigned). Added: when the last
-- remaining member leaves a Pod without a Founder, nobody is left to keep it for, so it is erased.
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
  if exists (select 1 from private.pods where id = p_pod and founder_id is null)
     and not exists (select 1 from private.pod_members where pod_id = p_pod and left_at is null) then
    delete from private.pods where id = p_pod;
    perform private.record_event(me, 'pod.erased', me, 'pod', p_pod, null, '{}');
  end if;
end $$;

create or replace function public.close_pod(p_pod uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p private.pods;
begin
  select * into p from private.pods where id = p_pod for update;
  if me is null or not found or p.founder_id is distinct from me or p.status <> 'open' then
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
