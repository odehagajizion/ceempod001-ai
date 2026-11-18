-- B1 T3: row-level security denies access even when table privileges are granted (B1 handoff rev 8 §6.4,
-- T3 specification, steps a to i; step j is the run-2 check in supabase/tests/post-run). One transaction,
-- rolled back: the probe table, its grants, its policy and the pgTAP grants below never persist.
begin;
create extension if not exists pgtap with schema extensions;
-- While impersonating anon and authenticated, pgTAP's own functions run as those roles. D-3 removed the
-- automatic EXECUTE, so they get it here for this transaction only (rolled back with the file).
grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
select plan(15);

-- Counts the rows a statement affected, run as the current role (security invoker), for step g.
create function pg_temp.rows_affected(stmt text) returns int language plpgsql as $fn$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $fn$;
grant execute on function pg_temp.rows_affected(text) to anon, authenticated;

-- Setup, as the creating role (postgres): an ordinary table, one row, RLS on, every needed privilege
-- granted to both test roles, and no policy.
create table public._rls_probe (note text);
insert into public._rls_probe values ('owner row');
alter table public._rls_probe enable row level security;
grant select, insert, update, delete on public._rls_probe to anon, authenticated;

-- a, b, c, d: catalog and owner.
select ok((select relrowsecurity from pg_class where oid = 'public._rls_probe'::regclass), 'T3a: RLS is enabled on the probe');
select ok(has_table_privilege('anon', 'public._rls_probe', 'SELECT'), 'T3b: anon holds SELECT, so a refusal is not privilege denial');
select ok(has_table_privilege('authenticated', 'public._rls_probe', 'SELECT'), 'T3b: authenticated holds SELECT, so a refusal is not privilege denial');
select is((select count(*)::int from pg_policy where polrelid = 'public._rls_probe'::regclass), 0, 'T3c: the probe has no policy');
select is((select count(*)::int from public._rls_probe), 1, 'T3d: the owner sees the row');

-- e: anon reads nothing, with no error.
set local role anon;
select is((select count(*)::int from public._rls_probe), 0, 'T3e: anon reads 0 rows, with no error (RLS filtered)');
-- g (anon): writes affect nothing, with no error.
select is(pg_temp.rows_affected('update public._rls_probe set note = ''anon'''), 0, 'T3g: anon UPDATE affects 0 rows, with no error');
select is(pg_temp.rows_affected('delete from public._rls_probe'), 0, 'T3g: anon DELETE affects 0 rows, with no error');
reset role;

-- f: a signed-in role, with the JWT claims set for this transaction (fixture identity).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public._rls_probe), 0, 'T3f: authenticated reads 0 rows, with no error (RLS filtered)');
-- g (authenticated).
select is(pg_temp.rows_affected('update public._rls_probe set note = ''authenticated'''), 0, 'T3g: authenticated UPDATE affects 0 rows, with no error');
select is(pg_temp.rows_affected('delete from public._rls_probe'), 0, 'T3g: authenticated DELETE affects 0 rows, with no error');
-- h: an INSERT is refused by RLS, matched on the message text (privilege denial shares SQLSTATE 42501).
select throws_like('insert into public._rls_probe values (''authenticated row'')', '%row-level security%',
  'T3h: authenticated INSERT is refused by row-level security, not by a missing privilege');
reset role;

select is((select note from public._rls_probe), 'owner row', 'T3g: the owner row is unchanged after the refused writes');

-- i: positive control. With a permissive policy the same roles see the row, so the zeros above mean RLS.
create policy _rls_probe_control on public._rls_probe for select to anon, authenticated using (true);
set local role anon;
select is((select count(*)::int from public._rls_probe), 1, 'T3i: with a policy, anon sees the row (positive control)');
reset role;
set local role authenticated;
select is((select count(*)::int from public._rls_probe), 1, 'T3i: with a policy, authenticated sees the row (positive control)');
reset role;

select * from finish();
rollback;
