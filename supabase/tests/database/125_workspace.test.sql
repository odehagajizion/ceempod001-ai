-- E2b: Pod workspace (20261130120000; E2b spec v1 §3, §4). One transaction, rolled back.
-- A (…0001) Founder; B (…0002) member; C (…0003) is not in the Pod.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(48);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003');

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.task(l text) returns jsonb language sql as $$
  select t from jsonb_array_elements(public.get_workspace((select id from ids where label = 'pod'), true) -> 'tasks') t
  where (t ->> 'task_id')::uuid = (select id from ids where label = l)
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- A Pod with A as Founder and B as a member (through the E2a functions).
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'pod', public.create_pod('Maps', 'Build a city map app for screen readers.', array['design'], 4, '3-6', 'weekly');
select pg_temp.as_member('2');
insert into ids select 'req', public.request_to_join(pg_temp.id('pod'), null, 'learner');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('req'), true);

-- ---------------------------------------------------------------------------------------------- shape
reset role;
select ok(not has_table_privilege('authenticated', 'private.pod_tasks', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.check_ins', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.pod_overview', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'private.pod_tasks', 'SELECT'),
  'shape: no direct reads or writes on workspace tables for any API role');
select ok(not exists (select 1 from unnest(array['get_workspace(uuid, boolean)', 'get_check_ins(uuid, date)',
            'save_overview(uuid, text, text, text, text)', 'add_task(uuid, text, text, uuid, date)',
            'update_task(uuid, text, text, uuid, date)', 'move_task(uuid, text)', 'assign_task_to_me(uuid)',
            'archive_task(uuid)', 'delete_task(uuid)', 'save_check_in(uuid, text, text, text)']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE')),
  'shape: the ten workspace functions are for signed-in members only');

-- ------------------------------------------------------------------------------------- members only (E-3)
set local role authenticated;
select pg_temp.as_member('2');
insert into ids select 't1', public.add_task(pg_temp.id('pod'), 'Sketch the map', 'zebra details', null, null);
select pg_temp.as_member('3');
select throws_ok(format($$select public.get_workspace('%s')$$, pg_temp.id('pod')), 'P0002', null, 'E-3: a non-member gets "not found" for the workspace');
select throws_ok($$select public.get_workspace('00000000-0000-4000-8000-0000000000ff')$$, 'P0002', null, 'E-3: ... the same as for no Pod at all');
select throws_ok(format($$select public.add_task('%s', 'x', null, null, null)$$, pg_temp.id('pod')), 'P0002', null, 'E-3: a non-member cannot add a task');
select throws_ok(format($$select public.move_task('%s', 'done')$$, pg_temp.id('t1')), 'P0002', null, 'E-3: ... or move one');
select throws_ok(format($$select public.save_check_in('%s', 'x', null, null)$$, pg_temp.id('pod')), 'P0002', null, 'E-3: ... or post a check-in');
select throws_ok(format($$select public.delete_task('%s')$$, pg_temp.id('t1')), 'P0002', null, 'E-3: ... or delete a task');

-- ------------------------------------------------------------------------------------------- overview (W-2)
select pg_temp.as_member('2');
select throws_ok(format($$select public.save_overview('%s', 'Maps fail blind users', null, null, null)$$, pg_temp.id('pod')), '42501', null,
  'W-2: only the Founder edits the overview');
select pg_temp.as_member('1');
select lives_ok(format($$select public.save_overview('%s', 'Maps fail blind users', 'Interview five people', null, '  ')$$, pg_temp.id('pod')),
  'W-2: the Founder writes the overview');
select pg_temp.as_member('2');
select is(public.get_workspace(pg_temp.id('pod')) -> 'overview',
  '{"focus": "Interview five people", "problem": "Maps fail blind users", "success": null, "how_we_work": null}'::jsonb,
  'W-2: members read it; blank fields are stored as empty');

-- ---------------------------------------------------------------------------------------------- tasks (W-3, W-4)
select throws_ok(format($$select public.add_task('%s', 'x', null, 'b1000000-0000-4000-8000-000000000003', null)$$, pg_temp.id('pod')), '22023', null,
  'W-3: the assignee must be a member of the Pod');
select throws_ok(format($$select public.add_task('%s', '  ', null, null, null)$$, pg_temp.id('pod')), '23502', null, 'W-3: a task needs a title');
select pg_temp.as_member('1');
insert into ids select 't2', public.add_task(pg_temp.id('pod'), 'Plan interviews', null, 'b1000000-0000-4000-8000-000000000002', current_date + 7);
select ok(pg_temp.id('t2') is not null, 'W-3: any member adds a task, optionally assigned and dated');
select lives_ok(format($$select public.move_task('%s', 'doing')$$, pg_temp.id('t1')), 'W-4: any member moves a task, not only its creator');
select throws_ok(format($$select public.move_task('%s', 'blocked')$$, pg_temp.id('t1')), '23514', null, 'W-3: only the four statuses');
select lives_ok(format($$select public.assign_task_to_me('%s')$$, pg_temp.id('t1')), 'W-4: any member takes a task');
select is(pg_temp.task('t1') ->> 'assigned_to_me', 'true', 'W-4: ... and it is theirs');
select lives_ok(format($$select public.update_task('%s', 'Sketch the map v2', null, null, null)$$, pg_temp.id('t1')),
  'W-4: the Founder edits a task someone else added');
select pg_temp.as_member('2');
select throws_ok(format($$select public.update_task('%s', 'Changed', null, null, null)$$, pg_temp.id('t2')), '42501', null,
  'W-4: a member who did not add the task cannot edit or reassign it');
select is(pg_temp.task('t2') ->> 'can_edit', 'false', 'W-4: ... and the board says so');
select throws_ok(format($$select public.delete_task('%s')$$, pg_temp.id('t2')), '42501', null, 'W-4: ... nor delete it');
select throws_ok(format($$select public.archive_task('%s')$$, pg_temp.id('t2')), '42501', null, 'W-4: ... nor archive it');
select throws_ok(format($$select public.delete_task('%s')$$, pg_temp.id('t1')), '55000', null, 'W-4: a task past To do cannot be deleted');
select public.move_task(pg_temp.id('t1'), 'todo');
select lives_ok(format($$select public.delete_task('%s')$$, pg_temp.id('t1')), 'W-4: its creator deletes a To-do task');
select is(pg_temp.task('t1'), null, 'W-4: ... and it is gone');

select pg_temp.as_member('1');
select lives_ok(format($$select public.archive_task('%s')$$, pg_temp.id('t2')), 'W-4: the Founder archives a task');
select ok(not exists (select 1 from jsonb_array_elements(public.get_workspace(pg_temp.id('pod')) -> 'tasks') t where t ->> 'task_id' = pg_temp.id('t2')::text),
  'W-4: archived tasks are hidden by default');
select is(pg_temp.task('t2') ->> 'archived', 'true', 'W-4: ... and kept, never erased');
select throws_ok(format($$select public.move_task('%s', 'done')$$, pg_temp.id('t2')), '55000', null, 'W-4: an archived task does not move');

-- ------------------------------------------------------------------------------------------- check-ins (W-6)
select pg_temp.as_member('2');
insert into ids select 'c1', public.save_check_in(pg_temp.id('pod'), 'Drafted questions', null, 'Book interviews');
select is(public.save_check_in(pg_temp.id('pod'), 'Drafted questions', 'No venue yet', 'Book interviews'), pg_temp.id('c1'),
  'W-6: a second save in the same week updates the one check-in');
select throws_ok(format($$select public.save_check_in('%s', ' ', null, '')$$, pg_temp.id('pod')), '23514', null, 'W-6: at least one answer');
select pg_temp.as_member('1');
select is((select c ->> 'blocked' from jsonb_array_elements(public.get_workspace(pg_temp.id('pod')) -> 'check_ins') c where c ->> 'is_me' = 'false'),
  'No venue yet', 'W-6: fellow members see it');
select throws_ok(format($$select public.get_check_ins('%s', '2026-11-18')$$, pg_temp.id('pod')), '22023', null,
  'W-6: older check-ins are asked for by week (a Monday; 18 Nov 2026 is a Wednesday)');

reset role;
insert into private.check_ins (pod_id, member_id, week_start, moved)
values (pg_temp.id('pod'), 'b1000000-0000-4000-8000-000000000002', private.this_week() - 28, 'An old week');
select throws_ok(format($$update private.check_ins set week_start = week_start - 7 where id = '%s'$$, pg_temp.id('c1')), '42501', null,
  'W-6: a check-in keeps its week and author');
select throws_ok(format($$delete from private.check_ins where id = '%s'$$, pg_temp.id('c1')), '42501', null, 'W-6: a check-in is never deleted');
set local role authenticated;
select pg_temp.as_member('1');
select is((select count(*)::int from jsonb_array_elements(public.get_workspace(pg_temp.id('pod')) -> 'check_ins') c where c ->> 'moved' = 'An old week'), 0,
  'W-6: the workspace shows the last 4 weeks');
select is((select c ->> 'moved' from jsonb_array_elements(
             public.get_check_ins(pg_temp.id('pod'), date_trunc('week', now() at time zone 'utc')::date - 21)) c),
  'An old week', 'W-6: older weeks on request');

-- ------------------------------------------------------------------------------------------ leaving (W-7, W-8)
select pg_temp.as_member('2');
insert into ids select 't3', public.add_task(pg_temp.id('pod'), 'Unfinished', null, 'b1000000-0000-4000-8000-000000000002', null);
insert into ids select 't4', public.add_task(pg_temp.id('pod'), 'Finished', null, 'b1000000-0000-4000-8000-000000000002', null);
select public.move_task(pg_temp.id('t4'), 'done');
select public.leave_pod(pg_temp.id('pod'));
select throws_ok(format($$select public.get_workspace('%s')$$, pg_temp.id('pod')), 'P0002', null, 'E-3: after leaving, the workspace is "not found"');
reset role;
select is((select assignee_id from private.pod_tasks where id = pg_temp.id('t3')), null, 'W-8: unfinished tasks return to unassigned');
select is((select assignee_id from private.pod_tasks where id = pg_temp.id('t4')), 'b1000000-0000-4000-8000-000000000002'::uuid,
  'W-8: finished work stays credited');
set local role authenticated;
select pg_temp.as_member('1');
select is((select string_agg(distinct c ->> 'name', ',') from jsonb_array_elements(public.get_workspace(pg_temp.id('pod')) -> 'check_ins') c),
  'A former member', 'W-7: a former member''s check-ins stay, credited as "A former member"');
select is(pg_temp.task('t3') ->> 'created_by', 'A former member', 'W-7: ... and so do their tasks');
select ok(not (public.get_workspace(pg_temp.id('pod'))::text ~* 'count|score|total'), 'W-7, CF-16: no per-member counts in the workspace');

-- ---------------------------------------------------------------------------------------------- limits, audit
reset role;
insert into private.pod_tasks (pod_id, title, created_by)
select pg_temp.id('pod'), 'Bulk ' || n, 'b1000000-0000-4000-8000-000000000001' from generate_series(1, 300) n;
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok(format($$select public.add_task('%s', 'One too many', null, null, null)$$, pg_temp.id('pod')), '54000', null,
  'W-11: at most 300 tasks that are not archived');
reset role;
select is((select string_agg(action, ',') from audit.events where action like 'pod.task%'), 'pod.task_deleted',
  'W-9: deleting a task is audited; ordinary work is not');
select ok(not exists (select 1 from audit.events where action like 'pod.%' and metadata::text ~* 'sketch|zebra|interview'),
  'W-9: no task or check-in text in any event');
set local role authenticated;
select pg_temp.as_member('2');
select is((select actor from public.access_log_entries where action = 'pod.task_deleted'), 'you',
  'W-9: the deletion appears in the deleter''s access log');

select * from finish();
rollback;
