-- Guild people (20261203120000; Guild people spec v1 §3, §4). One transaction, rolled back.
-- L (…0009) Guild lead with a verified, bound TOTP factor; A (…0001) amara.member, no factor.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(17);

insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('9e000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'gp test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('9e000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('9e000000-0000-4000-8000-0000000000a9', '9e000000-0000-4000-8000-0000000000f9');

create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
grant execute on all functions in schema pg_temp to authenticated;

select ok(not exists (select 1 from unnest(array['find_member_for_grant(text)', 'get_role_holders()']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE')),
  'shape: both functions are for signed-in members only (and check the lead role inside)');

set local role authenticated;
select pg_temp.as_member('1');
select throws_ok($$select public.find_member_for_grant('amara.member@example.test')$$, '42501', null, 'P-1: a member cannot look people up');
select throws_ok($$select public.get_role_holders()$$, '42501', null, 'P-1: ... nor list role holders');
select pg_temp.as_member('9');
select throws_ok($$select public.find_member_for_grant('amara.member@example.test')$$, '42501', null, 'P-1: a Guild lead at aal1 is refused (step up first)');

select pg_temp.as_member('9', 'aal2');
select is(public.find_member_for_grant('amara.member@example.test') ->> 'member_id', 'b1000000-0000-4000-8000-000000000001',
  'P-2: a Guild lead at aal2 finds a person by their exact email');
select is(public.find_member_for_grant('  AMARA.Member@Example.TEST ') ->> 'member_id', 'b1000000-0000-4000-8000-000000000001',
  'P-2: the match ignores case and surrounding spaces');
select throws_ok($$select public.find_member_for_grant('amara.member')$$, '22023', null, 'P-2: a partial address is refused');
select throws_ok($$select public.find_member_for_grant('member@example.test')$$, 'P0002', null, 'P-2: no partial matching');
select ok(not (public.find_member_for_grant('amara.member@example.test')::text ~ '@'), 'P-2: the result carries no email address');
select is((public.find_member_for_grant('amara.member@example.test') ->> 'mfa_verified')::boolean, false, 'P-2: it says whether an authenticator is verified');

reset role;
select ok((select count(*) = 4 and bool_and(metadata = '{}'::jsonb and reason is null) from audit.events
           where action = 'member.looked_up' and subject_member_id = 'b1000000-0000-4000-8000-000000000001'),
  'P-2: every successful lookup is audited, with no email');
set local role authenticated;
select pg_temp.as_member('1');
select is((select string_agg(distinct actor, ',') from public.access_log_entries where action = 'member.looked_up'), 'guild_lead',
  'P-2: the looked-up member sees "looked up" by role in their access log');

select pg_temp.as_member('9', 'aal2');
select ok(exists (select 1 from jsonb_array_elements(public.get_role_holders()) h
                  where h ->> 'role' = 'guild_lead' and (h ->> 'factor_bound')::boolean and (h ->> 'is_me')::boolean),
  'P-1: the lead sees role holders, with whether a factor is bound');
select throws_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'guild_safety_reviewer', 'Pilot safety reviewer')$$,
  '42501', null, 'G-7: a Guild role still needs a verified authenticator (unchanged grant_role)');
select lives_ok($$select public.grant_role('b1000000-0000-4000-8000-000000000001', 'reviewer', 'Pilot reviewer, practice review done')$$,
  'G-7: the lead grants the reviewer role with a reason');
select ok(exists (select 1 from jsonb_array_elements(public.get_role_holders()) h
                  where h ->> 'member_id' = 'b1000000-0000-4000-8000-000000000001' and h ->> 'role' = 'reviewer'),
  'P-1: ... and it is listed');

-- P-3: at most 20 lookups an hour per lead (4 made above; 16 more recorded directly).
reset role;
select private.record_event('b1000000-0000-4000-8000-000000000009', 'member.looked_up', 'b1000000-0000-4000-8000-000000000002',
                            'member', 'b1000000-0000-4000-8000-000000000002', null, '{}')
from generate_series(1, 16);
set local role authenticated;
select pg_temp.as_member('9', 'aal2');
select throws_ok($$select public.find_member_for_grant('amara.member@example.test')$$, '54000', null, 'P-3: at most 20 lookups an hour');

select * from finish();
rollback;
