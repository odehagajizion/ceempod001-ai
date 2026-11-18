-- B1 run 2 (B1 handoff rev 8 §6.4, T3 step j and T9 item 3; mechanism M1): a separate `supabase test db`
-- invocation over this folder only, started by `npm run db:test` after run 1 has returned. Every probe that
-- run 1 created inside a rolled-back transaction must be absent. This is a catalog lookup in a later
-- session, not an API response.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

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

select * from finish();
rollback;
