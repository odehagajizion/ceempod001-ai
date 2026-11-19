-- D1: learning goals and evidence (20261125120000; D1 spec v1 §4). One transaction, rolled back.
-- A (…0001) and B (…0002) have finished onboarding (set up here as the owner); D (…0004) has not.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(49);

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

-- ------------------------------------------------------------------------------------ privileges
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.learning_goals'::regclass, 'public.evidence'::regclass)),
  'shape: RLS is on for learning_goals and evidence');
select ok(not has_table_privilege('authenticated', 'public.learning_goals', 'INSERT, UPDATE, DELETE, TRUNCATE')
          and not has_table_privilege('authenticated', 'public.evidence', 'INSERT, UPDATE, DELETE, TRUNCATE'),
  'privileges: members cannot write goals or evidence directly (functions only)');
select ok(not has_function_privilege('anon', 'public.create_goal(text, text, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.save_evidence(uuid, jsonb)', 'EXECUTE')
          and not has_function_privilege('service_role', 'public.submit_evidence(uuid)', 'EXECUTE'),
  'privileges: anonymous visitors and service_role cannot call the learning functions');
select ok(has_function_privilege('authenticated', 'public.create_goal(text, text, text)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.close_goal(uuid, text)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.save_evidence(uuid, jsonb)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.submit_evidence(uuid)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.withdraw_evidence(uuid)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.delete_evidence_draft(uuid)', 'EXECUTE'),
  'privileges: signed-in members can call the six functions');

-- ------------------------------------------------------------------------------------------ goals
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$select public.save_evidence(null, '{"title":"Early"}')$$, '55000', null, 'evidence needs an active goal first');
select throws_ok($$select public.create_goal('Run interviews', 'interviewing', null)$$, '23514', null, 'goal: the focus skill must be one of the eight');
select throws_ok($$select public.create_goal('  ', 'research', null)$$, '23502', null, 'goal: a title is required');
select throws_ok(format($$select public.create_goal('%s', 'research', null)$$, repeat('x', 101)), '23514', null, 'goal: the title is at most 100 characters');
insert into ids select 'goal1', public.create_goal('Run a user interview on my own', 'research', 'For my Pod project');
select ok((select id from ids where label = 'goal1') is not null, 'goal: A adds an active goal');
select throws_ok($$select public.create_goal('A second goal', 'design', null)$$, '23505', null,
  'R-12: a second active goal is refused by the database (D1 acceptance)');

-- --------------------------------------------------------------------------------------- evidence
insert into ids select 'ev1', public.save_evidence(null, '{"title":"Interview guide"}');
select is((select status || '|' || skill from public.evidence where id = (select id from ids where label = 'ev1')), 'draft|research',
  'evidence: a draft needs only a title; the skill defaults to the goal''s');
select throws_ok(format($$select public.submit_evidence('%s')$$, (select id from ids where label = 'ev1')), '23514', null,
  'submit: refused without links and the write-up (G-4)');
select throws_ok(format($$select public.save_evidence('%s', '{"links":["http://example.com"]}')$$, (select id from ids where label = 'ev1')), '23514', null,
  'evidence: non-https links are refused');
select throws_ok(format($$select public.save_evidence('%s', '{"links":["https://a.com","https://b.com","https://c.com","https://d.com"]}')$$, (select id from ids where label = 'ev1')), '23514', null,
  'evidence: more than three links are refused');
select throws_ok(format($$select public.save_evidence('%s', '{"skill":"cooking"}')$$, (select id from ids where label = 'ev1')), '23514', null,
  'evidence: the skill must be one of the eight');
select throws_ok(format($$select public.save_evidence('%s', '{"summary":"%s"}')$$, (select id from ids where label = 'ev1'), repeat('x', 2001)), '23514', null,
  'evidence: the write-up is at most 2,000 characters');
select throws_ok(format($$select public.save_evidence('%s', '{"status":"completed"}')$$, (select id from ids where label = 'ev1')), '22023', null,
  'evidence: state cannot be set through save (unknown field)');
select lives_ok(format($$select public.save_evidence('%s', '{"links":["https://example.com/guide"],"summary":"I wrote a guide.\nThen tested it."}')$$, (select id from ids where label = 'ev1')),
  'evidence: links and a multi-line write-up are saved');
select lives_ok(format($$select public.submit_evidence('%s')$$, (select id from ids where label = 'ev1')), 'submit: a complete draft is submitted');
select is((select status || '|' || (submitted_at is not null)::text from public.evidence where id = (select id from ids where label = 'ev1')),
  'completed|true', 'submit: completed, review pending');
select throws_ok(format($$select public.submit_evidence('%s')$$, (select id from ids where label = 'ev1')), '55000', null, 'submit: twice is refused');
select lives_ok(format($$select public.save_evidence('%s', '{"title":"Interview guide v2"}')$$, (select id from ids where label = 'ev1')),
  'G-6: completed evidence is editable while no reviewer is assigned');
select lives_ok(format($$select public.withdraw_evidence('%s')$$, (select id from ids where label = 'ev1')), 'G-7: completed, unassigned evidence can be withdrawn');
select is((select status from public.evidence where id = (select id from ids where label = 'ev1')), 'draft', 'withdraw: back to draft');
select lives_ok(format($$select public.submit_evidence('%s')$$, (select id from ids where label = 'ev1')), 'submit again');
insert into ids select 'ev2', public.save_evidence(null, '{"title":"Notes","skill":"writing"}');
select lives_ok(format($$select public.delete_evidence_draft('%s')$$, (select id from ids where label = 'ev2')), 'G-7: a draft can be deleted');
select throws_ok(format($$select public.delete_evidence_draft('%s')$$, (select id from ids where label = 'ev1')), '55000', null,
  'G-7: submitted evidence cannot be deleted (only withdrawn)');

-- ------------------------------------------------------------------------------------ isolation (B)
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.learning_goals) + (select count(*)::int from public.evidence), 0,
  'RLS: B sees none of A''s goals or evidence');
select throws_ok(format($$select public.save_evidence('%s', '{"title":"Hijack"}')$$, (select id from ids where label = 'ev1')), '55000', null,
  'B cannot touch A''s evidence (B has no active goal)');
insert into ids select 'goalB', public.create_goal('Write better', 'writing', null);
select throws_ok(format($$select public.withdraw_evidence('%s')$$, (select id from ids where label = 'ev1')), '22023', null,
  'B cannot withdraw A''s evidence, and learns nothing about it');

-- ------------------------------------------------------------------------------------ assignment lock
reset role;
select private.set_evidence_assignment((select id from ids where label = 'ev1'), now());  -- the D2 assignment path (only it may set assigned_at)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select throws_ok(format($$select public.save_evidence('%s', '{"title":"Changed after assignment"}')$$, (select id from ids where label = 'ev1')), '42501', null,
  'R-13: once a reviewer is assigned, editing is refused (D1 acceptance)');
select throws_ok(format($$select public.withdraw_evidence('%s')$$, (select id from ids where label = 'ev1')), '42501', null,
  'R-13: once assigned, withdrawing is refused');
reset role;
select throws_ok(format($$update public.evidence set title = 'Owner edit' where id = '%s'$$, (select id from ids where label = 'ev1')), '42501', null,
  'the lock holds for every writer, the owner included (trigger)');
select throws_ok(format($$delete from public.evidence where id = '%s'$$, (select id from ids where label = 'ev1')), '42501', null,
  'assigned evidence cannot be deleted, even by the owner');

-- ---------------------------------------------------------------------------------- closing a goal
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$select public.close_goal(gen_random_uuid(), 'finished')$$, '22023', null, 'close: only your active goal');
select throws_ok(format($$select public.close_goal('%s', 'abandoned')$$, (select id from ids where label = 'goal1')), '22023', null, 'close: unknown outcome refused');
select lives_ok(format($$select public.close_goal('%s', 'finished')$$, (select id from ids where label = 'goal1')), 'close: A finishes the goal');
select is((select status || '|' || (closed_at is not null)::text from public.learning_goals where id = (select id from ids where label = 'goal1')),
  'finished|true', 'close: the goal is finished, with its evidence kept');
insert into ids select 'goal2', public.create_goal('Lead a retrospective', 'project_help', null);
select ok((select id from ids where label = 'goal2') is not null, 'R-12: after closing, a new goal can be added');
select is((select count(*)::int from public.evidence where goal_id = (select id from ids where label = 'goal1')), 1,
  'G-3: the closed goal keeps its evidence');

-- Per-goal limit (G-11).
select lives_ok($$select count(public.save_evidence(null, format('{"title":"Item %s"}', g)::jsonb)) from generate_series(1, 30) g$$,
  'limit: 30 items on one goal are accepted');
select throws_ok($$select public.save_evidence(null, '{"title":"One too many"}')$$, '54000', null, 'limit: the 31st is refused');

-- Not onboarded.
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$select public.create_goal('X', 'design', null)$$, '55000', null, 'learning waits for a completed onboarding');

-- --------------------------------------------------------------------------------------------- audit
reset role;
select is((select string_agg(action, ',' order by action) from audit.events
           where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action like 'goal.%'),
  'goal.closed,goal.created,goal.created', 'audit: goals created and closed');
select is((select string_agg(action, ',' order by action) from audit.events
           where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action like 'evidence.%'),
  'evidence.edited,evidence.submitted,evidence.submitted,evidence.withdrawn',
  'audit: submit, edit (after submission only), withdraw; draft saves and a never-submitted draft''s deletion are not audited');
select is((select metadata from audit.events where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action = 'evidence.edited'),
  '{"skill": "research", "fields": ["title"]}'::jsonb, 'audit: an edit records field names and the skill, never content');
select ok(not exists (select 1 from audit.events where (action like 'evidence.%' or action like 'goal.%')
                      and metadata::text ~* 'interview guide|wrote a guide|user interview'),
  'audit: no title or write-up text in any event');

-- The access log shows the new events with allowlisted details only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select details from public.access_log_entries where action = 'evidence.edited'),
  '{"skill": "research", "fields": ["title"]}'::jsonb, 'access log: an evidence edit shows field names and skill');
select is((select string_agg(details ->> 'outcome', ',') from public.access_log_entries where action = 'goal.closed'),
  'finished', 'access log: a closed goal shows the outcome');

select * from finish();
rollback;
