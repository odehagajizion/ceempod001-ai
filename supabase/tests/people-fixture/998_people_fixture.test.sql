-- CI-only browser fixture for the Guild people checks (tests/people-real-supabase.mjs). It COMMITS, in the disposable
-- local stack only: a guild_lead assignment for the fixture account nwosu.guild (06), bound to the verified TOTP
-- factor that account has just enrolled through the real Auth service, as the owner-only bootstrap would bind it.
-- No audit event is written (test data, not a governance action). Never run against a real database: the CLI wrapper
-- runs `test db` only on the verified CI runner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

with ra as (
  insert into public.role_assignments (member_id, role)
  values ('b1000000-0000-4000-8000-000000000006', 'guild_lead')
  returning id, member_id
)
insert into private.role_assignment_factors (assignment_id, factor_id)
select ra.id, f.id from ra join auth.mfa_factors f on f.user_id = ra.member_id
where f.factor_type::text = 'totp' and f.status::text = 'verified';

select is((select count(*)::int from private.role_assignment_factors b join public.role_assignments ra on ra.id = b.assignment_id
           where ra.member_id = 'b1000000-0000-4000-8000-000000000006' and ra.role = 'guild_lead' and ra.revoked_at is null), 1,
  'fixture: nwosu.guild holds guild_lead, bound to the factor enrolled through Auth');

select * from finish();
commit;
