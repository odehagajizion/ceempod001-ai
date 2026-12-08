-- CI-only browser fixture for the report checks (tests/reports-real-supabase.mjs). It COMMITS, in the disposable
-- local stack only: a guild_safety_reviewer assignment for the fixture account eze.safety (07), bound to the
-- verified TOTP factor that account has just enrolled through the real Auth service, exactly as grant_role would
-- bind it; and the assignment of the open report from halima.reviewer (05) to that reviewer, as a Guild lead would
-- make it (assignment by the lead is covered by supabase/tests/database/135). No audit event is written (test data,
-- not a governance action). Never run against a real database: the CLI wrapper runs `test db` only on the verified
-- CI runner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

with ra as (
  insert into public.role_assignments (member_id, role)
  values ('b1000000-0000-4000-8000-000000000007', 'guild_safety_reviewer')
  returning id, member_id
)
insert into private.role_assignment_factors (assignment_id, factor_id)
select ra.id, f.id from ra join auth.mfa_factors f on f.user_id = ra.member_id
where f.factor_type::text = 'totp' and f.status::text = 'verified';

update private.reports set status = 'assigned', assigned_to = 'b1000000-0000-4000-8000-000000000007', assigned_at = now()
where status = 'received' and reporter_id = 'b1000000-0000-4000-8000-000000000005';

select is((select count(*)::int from private.role_assignment_factors b join public.role_assignments ra on ra.id = b.assignment_id
           where ra.member_id = 'b1000000-0000-4000-8000-000000000007' and ra.role = 'guild_safety_reviewer'), 1,
  'fixture: eze.safety holds guild_safety_reviewer, bound to the factor enrolled through Auth');
select is((select count(*)::int from private.reports
           where assigned_to = 'b1000000-0000-4000-8000-000000000007' and status = 'assigned'), 1,
  'fixture: the open report is assigned to that reviewer');

select * from finish();
commit;
