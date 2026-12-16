-- CI-only TEST fixture for the sign-up declarations (L2). It COMMITS, in the disposable local stack only:
--   * three TEST policy versions (terms, privacy, age_eligibility 0.1), "published" so sign-up and the declarations
--     can be exercised. They match lib/legal/test-fixture.ts (the same SHA-256 of each test text; a unit test checks);
--     the app shows them only when CEEMPOD_TEST_POLICY_FIXTURE=on AND its Supabase URL is a loopback address.
--   * the three declarations for every member that already exists (the seeded fixture accounts), so the browser
--     checks that sign them in are not sent to /legal/accept. Members created later make the declarations themselves.
-- These are not Ceempod policies. Never run against a real database: the CLI wrapper runs `test db` only against a
-- verified local engine (a GitHub-hosted runner, or Docker Desktop on this machine with the explicit opt-in).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
values
  ('terms', '0.1', '2026-01-01', '2026-01-01', '2b7c2a04591a49b00c135055acfd59854051fae438346998a1d37803aa31fc5a', false),
  ('privacy', '0.1', '2026-01-01', '2026-01-01', '0e1b55ba5400304b7c61b0e7ea48788e9fbacf756a7400eeca4bdd96b407b4f4', false),
  ('age_eligibility', '0.1', '2026-01-01', '2026-01-01', '5c9762b424c8f3dc4bd67f6d84decfb762e8d28dd032d108b1e5397adb5717da', false)
on conflict (policy_id, version) do nothing;

insert into public.policy_acceptances (member_id, policy_id, version, declaration, kind, source, content_sha256)
select m.id, p.policy_id, p.version, private.declaration_for(p.policy_id),
       case when p.policy_id = 'privacy' then 'acknowledged' else 'accepted' end, 'signup', p.content_sha256
from public.members m cross join private.policy_publications p
where p.version = '0.1' and p.policy_id in ('terms', 'privacy', 'age_eligibility')
on conflict (member_id, policy_id, version) do nothing;

-- R1: the fixture accounts count as registered individuals, so the browser checks that sign them in are not sent to
-- /register/complete.
update public.members set account_category = 'individual' where account_category is null;

select is((select private.declarations_open()), true, 'fixture: the three TEST policy versions are in force');
select ok(not exists (select 1 from public.members m where not private.declarations_ok(m.id)),
  'fixture: every existing member has the declarations');

select * from finish();
commit;
