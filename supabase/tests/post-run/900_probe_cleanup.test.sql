-- B1 run 2 (B1 handoff rev 8 §6.4, T3 step j and T9 item 3; mechanism M1): a separate `supabase test db`
-- invocation over this folder only, started by `npm run db:test` after run 1 has returned. Every probe that
-- run 1 created inside a rolled-back transaction must be absent. This is a catalog lookup in a later
-- session, not an API response.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

select ok(to_regclass('public._rls_probe') is null, 'run 2: T3 probe public._rls_probe was rolled back');
select ok(to_regclass('public._t8_probe') is null, 'run 2: T8 self-test probe public._t8_probe was rolled back');
select ok(to_regclass('public._dp_probe_table') is null, 'run 2: T9 probe public._dp_probe_table was rolled back');
select ok(to_regclass('public._dp_probe_seq') is null, 'run 2: T9 probe public._dp_probe_seq was rolled back');
select ok(to_regprocedure('public._dp_probe_fn()') is null, 'run 2: T9 probe public._dp_probe_fn() was rolled back');
select ok(to_regclass('private._dp_probe_table') is null, 'run 2: T9 probe private._dp_probe_table was rolled back');
select ok(to_regclass('private._dp_probe_seq') is null, 'run 2: T9 probe private._dp_probe_seq was rolled back');
select ok(to_regprocedure('private._dp_probe_fn()') is null, 'run 2: T9 probe private._dp_probe_fn() was rolled back');
select ok(to_regclass('audit._dp_probe_table') is null, 'run 2: T9 probe audit._dp_probe_table was rolled back');
select ok(to_regclass('audit._dp_probe_seq') is null, 'run 2: T9 probe audit._dp_probe_seq was rolled back');
select ok(to_regprocedure('audit._dp_probe_fn()') is null, 'run 2: T9 probe audit._dp_probe_fn() was rolled back');
select ok(to_regclass('public.b1_probe') is null and to_regclass('public.b1_rls_probe') is null,
  'run 2: deny-by-default probes public.b1_probe and public.b1_rls_probe were rolled back');

-- B2: the role matrix (060) assigned roles and declared links inside its transaction only. Counted
-- through a helper so the control job (a stack without B2 tables) fails only on its planted probe.
create function pg_temp.rows_in(rel text) returns int language plpgsql as $f$
declare n int := 0;
begin
  if to_regclass(rel) is not null then execute format('select count(*)::int from %s', rel) into n; end if;
  return n;
end $f$;
select is(pg_temp.rows_in('public.role_assignments'), 0, 'run 2: no role assignment persists (B2 has no grant path; 060 rolled back)');
select is(pg_temp.rows_in('public.declared_links'), 0, 'run 2: no declared link persists (060 rolled back)');

select is(pg_temp.rows_in('audit.events'), 0, 'run 2: no audit event persists (070 rolled back)');

select is(pg_temp.rows_in('private.activity_signals'), 0, 'run 2: no activity signal persists (080 rolled back; no real sign-in has happened yet)');

select is(pg_temp.rows_in('private.role_assignment_factors'), 0, 'run 2: no grant-time factor binding persists (085 rolled back)');

select is(pg_temp.rows_in('public.onboarding_answers'), 0, 'run 2: no onboarding answers persist (090 rolled back)');
select is(pg_temp.rows_in('public.conduct_acceptances'), 0, 'run 2: no conduct acceptance persists (090 rolled back)');
select is(pg_temp.rows_in('public.profile_visibility'), 0, 'run 2: no profile visibility setting persists (095 rolled back)');
select is(pg_temp.rows_in('public.learning_goals'), 0, 'run 2: no learning goal persists (100 rolled back)');
select is(pg_temp.rows_in('public.evidence'), 0, 'run 2: no evidence persists (100 rolled back)');
select is(pg_temp.rows_in('private.review_assignments') + pg_temp.rows_in('private.reviews') + pg_temp.rows_in('private.review_questions') + pg_temp.rows_in('private.review_corrections'), 0,
  'run 2: no review rows persist (105 rolled back)');
select is(pg_temp.rows_in('private.skill_level_events'), 0, 'run 2: no skill level persists (110 rolled back)');
select is(pg_temp.rows_in('private.appeals'), 0, 'run 2: no appeal persists (115 rolled back)');
select is(pg_temp.rows_in('private.pods') + pg_temp.rows_in('private.pod_members') + pg_temp.rows_in('private.join_requests'), 0,
  'run 2: no Pod, membership or request persists (120 rolled back)');
select is(pg_temp.rows_in('private.pod_overview') + pg_temp.rows_in('private.pod_tasks') + pg_temp.rows_in('private.check_ins'), 0,
  'run 2: no workspace overview, task or check-in persists (125 rolled back)');
select is(pg_temp.rows_in('private.conversations') + pg_temp.rows_in('private.messages') + pg_temp.rows_in('private.message_reads') + pg_temp.rows_in('private.blocks'), 0,
  'run 2: no conversation, message, read position or block persists (130 rolled back)');
select is(pg_temp.rows_in('private.reports') + pg_temp.rows_in('private.report_notes') + pg_temp.rows_in('private.member_notices'), 0,
  'run 2: no report, note or notice persists (135 rolled back)');
select is(pg_temp.rows_in('private.venture_applications') + pg_temp.rows_in('private.venture_versions')
           + pg_temp.rows_in('private.venture_events') + pg_temp.rows_in('private.venture_notes'), 0,
  'run 2: no venture application, version, event or note persists (150 rolled back)');
select is(pg_temp.rows_in('private.matching_consent'), 0,
  'run 2: no consent for Pod suggestions persists (170 rolled back)');
select is((select string_agg(key || '=' || enabled::text, ',') from private.feature_settings), 'pod_suggestions=false',
  'run 2: the master switch for Pod suggestions is still off (170 rolled back)');

select * from finish();
rollback;
