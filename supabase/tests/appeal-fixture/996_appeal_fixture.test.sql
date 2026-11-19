-- CI-only browser fixture for the D4 appeal checks (tests/review-real-supabase.mjs). It COMMITS, in the disposable
-- local stack only: the reviewer role for tunde.founder (02), and the assignment of ife.member's filed appeal to him
-- as the independent decider, exactly as assign_appeal would make it (the Guild lead's screen needs an
-- authenticator-app sign-in; the independence rules are proven in pgTAP 115). No audit event is written (test
-- data). Never run against a real database: the CLI wrapper runs `test db` only on the verified CI runner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into public.role_assignments (member_id, role)
select 'b1000000-0000-4000-8000-000000000002', 'reviewer'
where not exists (select 1 from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000002'
                  and role = 'reviewer' and revoked_at is null);

update private.appeals set status = 'assigned', decider_id = 'b1000000-0000-4000-8000-000000000002',
       assigned_by = 'b1000000-0000-4000-8000-000000000009', assigned_at = now()
where member_id = 'b1000000-0000-4000-8000-000000000003' and status = 'filed'
  and private.decider_conflict(id, 'b1000000-0000-4000-8000-000000000002') is null;

select ok(exists (select 1 from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000002'
                  and role = 'reviewer' and revoked_at is null), 'fixture: tunde.founder holds the reviewer role');
select is((select count(*)::int from private.appeals where member_id = 'b1000000-0000-4000-8000-000000000003'
             and decider_id = 'b1000000-0000-4000-8000-000000000002' and status = 'assigned'), 1,
  'fixture: ife''s appeal is assigned to an independent decider');

select * from finish();
commit;
