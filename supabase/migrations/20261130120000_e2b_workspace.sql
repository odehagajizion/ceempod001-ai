-- Phase 2 E2b: Pod workspace (E2b spec v1, approved 19 Nov 2026: W-1 to W-12; R-20, R-23, R-28).
--
-- A Pod's workspace is for its members only: every function answers "not found" (P0002) to anyone else, exactly as
-- get_pod does (E2a E-3). Three parts (W-1): an overview the Founder writes (W-2); tasks any member adds, moves and
-- takes, which only the creator or the Founder edits, reassigns, archives or deletes, and only To-do tasks are ever
-- deleted (W-3, W-4); one Moved / Blocked / Next check-in per member per UTC week, editable in its week, never
-- deleted (W-6). Names follow each member's profile rule; former members show as "A former member"; no per-member
-- counts anywhere (W-7, CF-16). Leaving returns the member's unfinished tasks to unassigned (W-8). Ordinary work is
-- not audited; deleting a To-do task is (W-9). All tables are private (no API access).

-- ------------------------------------------------------------------------------------------------ tables
create table private.pod_overview (
  pod_id uuid primary key references private.pods (id) on delete cascade,
  problem text check (private.text_ok(problem, 400)),
  focus text check (private.text_ok(focus, 200)),
  success text check (private.text_ok(success, 400)),
  how_we_work text check (private.text_ok(how_we_work, 400)),
  updated_by uuid references public.members (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table private.pod_tasks (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references private.pods (id) on delete cascade,
  title text not null check (private.line_ok(title, 120)),
  description text check (private.text_ok(description, 1000)),
  status text not null default 'todo' check (status in ('todo', 'doing', 'review', 'done')),
  assignee_id uuid references public.members (id) on delete set null,
  due_on date,
  created_by uuid references public.members (id) on delete set null,  -- account deletion: GAP-10
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index pod_tasks_pod on private.pod_tasks (pod_id) where archived_at is null;

create table private.check_ins (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references private.pods (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  moved text check (private.text_ok(moved, 500)),
  blocked text check (private.text_ok(blocked, 500)),
  next_step text check (private.text_ok(next_step, 500)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (coalesce(moved, blocked, next_step) is not null),
  unique (pod_id, member_id, week_start)
);

alter table private.pod_overview enable row level security;
alter table private.pod_tasks enable row level security;
alter table private.check_ins enable row level security;
revoke all on private.pod_overview, private.pod_tasks, private.check_ins from public, anon, authenticated, service_role;

-- A check-in keeps its Pod, author and week; only its three answers change; it is never deleted (account deletion
-- cascades).
create function private.check_in_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;
    raise exception 'check-ins are never deleted' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'moved' - 'blocked' - 'next_step' - 'updated_at')
     = (to_jsonb(old) - 'moved' - 'blocked' - 'next_step' - 'updated_at') then
    return new;
  end if;
  raise exception 'check-ins do not change like that' using errcode = '42501';
end $$;
revoke all on function private.check_in_rules() from public, anon, authenticated, service_role;
create trigger check_ins_rules before update or delete on private.check_ins
  for each row execute function private.check_in_rules();

-- ------------------------------------------------------------------------------------------------ helpers
-- The current UTC week's Monday (W-6).
create function private.this_week() returns date
  language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'utc')::date
$$;
revoke all on function private.this_week() from public, anon, authenticated, service_role;

-- The signed-in member, if they are a current member of the open Pod; otherwise "not found" (E-3).
create function private.require_pod_member(p_pod uuid) returns uuid
  language plpgsql stable set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_pod is null
     or not exists (select 1 from private.pods p where p.id = p_pod and p.status = 'open')
     or not private.is_pod_member(p_pod, me) then
    raise exception 'no such Pod' using errcode = 'P0002';
  end if;
  return me;
end $$;
revoke all on function private.require_pod_member(uuid) from public, anon, authenticated, service_role;

-- A name on Pod work: current members by their profile rule; anyone else "A former member" (W-7).
create function private.work_name(p_pod uuid, p_owner uuid, p_viewer uuid) returns text
  language sql stable set search_path = '' as $$
  select case when p_owner is null or not private.is_pod_member(p_pod, p_owner) then 'A former member'
              else private.visible_name(p_owner, p_viewer) end
$$;
revoke all on function private.work_name(uuid, uuid, uuid) from public, anon, authenticated, service_role;

create function private.is_pod_founder(p_pod uuid, p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from private.pods p where p.id = p_pod and p.founder_id = p_member)
$$;
revoke all on function private.is_pod_founder(uuid, uuid) from public, anon, authenticated, service_role;

create function private.task_json(t private.pod_tasks, p_viewer uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'task_id', t.id, 'title', t.title, 'description', t.description, 'status', t.status, 'due_on', t.due_on,
    'assignee_id', case when private.is_pod_member(t.pod_id, t.assignee_id) then t.assignee_id end,
    'assignee', case when t.assignee_id is not null and private.is_pod_member(t.pod_id, t.assignee_id)
                     then private.visible_name(t.assignee_id, p_viewer) end,
    'assigned_to_me', t.assignee_id = p_viewer,
    'created_by', private.work_name(t.pod_id, t.created_by, p_viewer),
    'can_edit', t.created_by = p_viewer or private.is_pod_founder(t.pod_id, p_viewer),
    'archived', t.archived_at is not null,
    'updated_at', t.updated_at)
$$;
revoke all on function private.task_json(private.pod_tasks, uuid) from public, anon, authenticated, service_role;

create function private.check_ins_json(p_pod uuid, p_viewer uuid, p_from date, p_before date) returns jsonb
  language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'check_in_id', c.id, 'week_start', c.week_start, 'name', private.work_name(p_pod, c.member_id, p_viewer),
           'is_me', c.member_id = p_viewer, 'moved', c.moved, 'blocked', c.blocked, 'next', c.next_step,
           'updated_at', c.updated_at) order by c.week_start desc, c.created_at), '[]'::jsonb)
  from private.check_ins c
  where c.pod_id = p_pod and c.week_start >= p_from and c.week_start < p_before
$$;
revoke all on function private.check_ins_json(uuid, uuid, date, date) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ reads
-- The workspace (W-1): overview, current members (for assigning), tasks not archived, the last 4 weeks of check-ins.
create function public.get_workspace(p_pod uuid, p_archived boolean default false) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
  wk date := private.this_week();
begin
  return jsonb_build_object(
    'pod_id', p_pod,
    'founder_is_me', private.is_pod_founder(p_pod, me),
    'this_week', wk,
    'overview', coalesce((select jsonb_build_object('problem', o.problem, 'focus', o.focus, 'success', o.success,
                                                    'how_we_work', o.how_we_work)
                          from private.pod_overview o where o.pod_id = p_pod), '{}'::jsonb),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('member_id', m.member_id,
                                                             'name', private.visible_name(m.member_id, me),
                                                             'is_me', m.member_id = me) order by m.joined_at), '[]'::jsonb)
                from private.pod_members m where m.pod_id = p_pod and m.left_at is null),
    'tasks', (select coalesce(jsonb_agg(private.task_json(t, me)
                order by array_position(array['todo', 'doing', 'review', 'done'], t.status), t.created_at), '[]'::jsonb)
              from private.pod_tasks t
              where t.pod_id = p_pod and (t.archived_at is null or coalesce(p_archived, false))),
    'check_ins', private.check_ins_json(p_pod, me, wk - 21, wk + 1));
end $$;

-- Older check-ins (W-6): the 8 weeks before the given Monday.
create function public.get_check_ins(p_pod uuid, p_before date) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
begin
  if p_before is null or extract(isodow from p_before) <> 1 then
    raise exception 'give a Monday' using errcode = '22023';
  end if;
  return private.check_ins_json(p_pod, me, p_before - 56, p_before);
end $$;

-- ------------------------------------------------------------------------------------------------ overview
create function public.save_overview(p_pod uuid, p_problem text, p_focus text, p_success text, p_how_we_work text)
  returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
begin
  if not private.is_pod_founder(p_pod, me) then
    raise exception 'only the Founder edits the overview' using errcode = '42501';
  end if;
  insert into private.pod_overview (pod_id, problem, focus, success, how_we_work, updated_by)
  values (p_pod, nullif(btrim(p_problem), ''), nullif(btrim(p_focus), ''), nullif(btrim(p_success), ''),
          nullif(btrim(p_how_we_work), ''), me)
  on conflict (pod_id) do update set problem = excluded.problem, focus = excluded.focus, success = excluded.success,
    how_we_work = excluded.how_we_work, updated_by = me, updated_at = now();
end $$;

-- ------------------------------------------------------------------------------------------------ tasks
-- The task, locked, if the signed-in member is in its Pod; otherwise "not found".
create function private.pod_task_for(p_task uuid) returns private.pod_tasks
  language plpgsql set search_path = '' as $$
declare
  t private.pod_tasks;
begin
  select * into t from private.pod_tasks where id = p_task for update;
  if not found then
    raise exception 'no such task' using errcode = 'P0002';
  end if;
  perform private.require_pod_member(t.pod_id);
  return t;
end $$;
revoke all on function private.pod_task_for(uuid) from public, anon, authenticated, service_role;

create function private.check_assignee(p_pod uuid, p_assignee uuid) returns void
  language plpgsql stable set search_path = '' as $$
begin
  if p_assignee is not null and not private.is_pod_member(p_pod, p_assignee) then
    raise exception 'the assignee must be a member of this Pod' using errcode = '22023';
  end if;
end $$;
revoke all on function private.check_assignee(uuid, uuid) from public, anon, authenticated, service_role;

create function public.add_task(p_pod uuid, p_title text, p_description text, p_assignee uuid, p_due date)
  returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
  new_id uuid;
begin
  perform private.check_assignee(p_pod, p_assignee);
  if (select count(*) from private.pod_tasks where pod_id = p_pod and archived_at is null) >= 300 then
    raise exception 'at most 300 tasks per Pod; archive some first' using errcode = '54000';
  end if;
  insert into private.pod_tasks (pod_id, title, description, assignee_id, due_on, created_by)
  values (p_pod, nullif(btrim(p_title), ''), nullif(btrim(p_description), ''), p_assignee, p_due, me)
  returning id into new_id;
  return new_id;
end $$;

-- Text, assignee and due date: the creator or the Founder only (W-4).
create function public.update_task(p_task uuid, p_title text, p_description text, p_assignee uuid, p_due date)
  returns void
  language plpgsql security definer set search_path = '' as $$
declare
  t private.pod_tasks := private.pod_task_for(p_task);
  me uuid := auth.uid();
begin
  if t.archived_at is not null then
    raise exception 'this task is archived' using errcode = '55000';
  end if;
  if t.created_by is distinct from me and not private.is_pod_founder(t.pod_id, me) then
    raise exception 'only the creator or the Founder edits a task' using errcode = '42501';
  end if;
  perform private.check_assignee(t.pod_id, p_assignee);
  update private.pod_tasks set title = nullif(btrim(p_title), ''), description = nullif(btrim(p_description), ''),
    assignee_id = p_assignee, due_on = p_due, updated_at = now()
  where id = t.id;
end $$;

-- Any member moves a task (W-3, W-4); "In review" is a column only (W-5).
create function public.move_task(p_task uuid, p_status text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  t private.pod_tasks := private.pod_task_for(p_task);
begin
  if t.archived_at is not null then
    raise exception 'this task is archived' using errcode = '55000';
  end if;
  update private.pod_tasks set status = p_status, updated_at = now() where id = t.id;
end $$;

create function public.assign_task_to_me(p_task uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  t private.pod_tasks := private.pod_task_for(p_task);
begin
  if t.archived_at is not null then
    raise exception 'this task is archived' using errcode = '55000';
  end if;
  update private.pod_tasks set assignee_id = auth.uid(), updated_at = now() where id = t.id;
end $$;

create function public.archive_task(p_task uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  t private.pod_tasks := private.pod_task_for(p_task);
  me uuid := auth.uid();
begin
  if t.created_by is distinct from me and not private.is_pod_founder(t.pod_id, me) then
    raise exception 'only the creator or the Founder archives a task' using errcode = '42501';
  end if;
  if t.archived_at is not null then
    raise exception 'this task is already archived' using errcode = '55000';
  end if;
  update private.pod_tasks set archived_at = now(), updated_at = now() where id = t.id;
end $$;

-- The only erasure (W-4, W-9): a To-do task, by its creator or the Founder; audited without the title.
create function public.delete_task(p_task uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  t private.pod_tasks := private.pod_task_for(p_task);
  me uuid := auth.uid();
begin
  if t.created_by is distinct from me and not private.is_pod_founder(t.pod_id, me) then
    raise exception 'only the creator or the Founder deletes a task' using errcode = '42501';
  end if;
  if t.status <> 'todo' or t.archived_at is not null then
    raise exception 'only a To-do task can be deleted; archive it instead' using errcode = '55000';
  end if;
  delete from private.pod_tasks where id = t.id;
  perform private.record_event(me, 'pod.task_deleted', me, 'pod', t.pod_id, null, '{}');
end $$;

-- ------------------------------------------------------------------------------------------------ check-ins
-- This week's check-in for the signed-in member: created, or replaced while the week lasts (W-6).
create function public.save_check_in(p_pod uuid, p_moved text, p_blocked text, p_next text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_pod_member(p_pod);
  wk date := private.this_week();
  out_id uuid;
begin
  insert into private.check_ins (pod_id, member_id, week_start, moved, blocked, next_step)
  values (p_pod, me, wk, nullif(btrim(p_moved), ''), nullif(btrim(p_blocked), ''), nullif(btrim(p_next), ''))
  on conflict (pod_id, member_id, week_start) do update
    set moved = excluded.moved, blocked = excluded.blocked, next_step = excluded.next_step, updated_at = now()
  returning id into out_id;
  return out_id;
end $$;

-- ------------------------------------------------------------------------------------------------ leaving (W-8)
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
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.get_workspace(uuid, boolean)', 'public.get_check_ins(uuid, date)',
    'public.save_overview(uuid, text, text, text, text)', 'public.add_task(uuid, text, text, uuid, date)',
    'public.update_task(uuid, text, text, uuid, date)', 'public.move_task(uuid, text)',
    'public.assign_task_to_me(uuid)', 'public.archive_task(uuid)', 'public.delete_task(uuid)',
    'public.save_check_in(uuid, text, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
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
      when 'pod.task_deleted' then '{}'::jsonb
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
