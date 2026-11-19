-- CI-only browser fixture for the D2 review checks (tests/review-real-supabase.mjs). It COMMITS, in the disposable
-- local stack only: the reviewer role for amara.member (01), and an assignment of ife.member's (03) newest
-- completed, unassigned evidence to her, made exactly as assign_review would make it (the Guild lead's screen needs
-- an authenticator-app sign-in in the browser; the assignment rules themselves are proven in pgTAP 105). No audit
-- event is written (test data, not a governance action). Never run against a real database: the CLI wrapper runs
-- `test db` only on the verified CI runner.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into public.role_assignments (member_id, role)
select 'b1000000-0000-4000-8000-000000000001', 'reviewer'
where not exists (select 1 from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000001'
                  and role = 'reviewer' and revoked_at is null);

with e as (
  select id, member_id from public.evidence
  where member_id = 'b1000000-0000-4000-8000-000000000003' and status = 'completed' and assigned_at is null
  order by submitted_at desc limit 1
), a as (
  insert into private.review_assignments (evidence_id, member_id, reviewer_id, assigned_by)
  select e.id, e.member_id, 'b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000009' from e
  returning evidence_id
)
select private.set_evidence_assignment(a.evidence_id, now()) from a;

select ok(exists (select 1 from public.role_assignments where member_id = 'b1000000-0000-4000-8000-000000000001'
                  and role = 'reviewer' and revoked_at is null), 'fixture: amara.member holds the reviewer role');
select is((select count(*)::int from private.review_assignments a join public.evidence e on e.id = a.evidence_id
           where a.reviewer_id = 'b1000000-0000-4000-8000-000000000001' and a.status = 'open' and e.assigned_at is not null), 1,
  'fixture: one open assignment of ife''s evidence to amara');

select * from finish();
commit;
