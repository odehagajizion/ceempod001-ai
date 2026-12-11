-- E3: Pod skill coverage and the "My Pods" audience (20261209120000). One transaction, rolled back.
-- A (…0001) Founder; B (…0002) and C (…0003) join; F (…0008) joins then leaves; E (…0007) is not a member.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(21);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;
create temp table snap (j jsonb);
grant select, insert on snap to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000007', 'b1000000-0000-4000-8000-000000000008');
insert into public.profiles (member_id, display_name) values
  ('b1000000-0000-4000-8000-000000000001', 'Ada'), ('b1000000-0000-4000-8000-000000000002', 'Bea'),
  ('b1000000-0000-4000-8000-000000000003', 'Cai'), ('b1000000-0000-4000-8000-000000000008', 'Fen')
on conflict (member_id) do update set display_name = excluded.display_name;
delete from public.member_skills where member_id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
  'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000008');
delete from public.profile_visibility where member_id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
  'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000008');

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.cov() returns jsonb language sql as $$ select public.get_pod_skill_coverage(pg_temp.id('pod')) $$;
create function pg_temp.line(skill text) returns text language sql as $$
  select (s ->> 'contribute') || '/' || (s ->> 'learn') from jsonb_array_elements(pg_temp.cov() -> 'skills') s where s ->> 'skill' = skill
$$;
create function pg_temp.join_pod(n text) returns void language plpgsql as $$
begin
  perform pg_temp.as_member(n);
  insert into ids select 'r' || n, public.request_to_join(pg_temp.id('pod'), null, 'builder');
  perform pg_temp.as_member('1');
  perform public.decide_request(pg_temp.id('r' || n), true);
end $$;
grant execute on all functions in schema pg_temp to authenticated;

select ok(has_function_privilege('authenticated', 'public.get_pod_skill_coverage(uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.get_pod_skill_coverage(uuid)', 'EXECUTE')
          and not has_function_privilege('service_role', 'public.get_pod_skill_coverage(uuid)', 'EXECUTE'),
  'shape: only signed-in members can call it');

-- ------------------------------------------------------------------------------------------------ set-up
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'pod', public.create_pod('Market stall app', 'Plan, build and price a small market stall app together.',
  array['design', 'product', 'business'], 5, '3-6', 'weekly');
select pg_temp.join_pod('2');
select pg_temp.join_pod('3');
select pg_temp.join_pod('8');

select is(pg_temp.cov() -> 'sharing', '0'::jsonb, 'nobody shares yet: nothing is counted');
select is(pg_temp.line('design') || ',' || pg_temp.line('product') || ',' || pg_temp.line('business'), '0/0,0/0,0/0',
  'every focus skill is listed, in the Pod''s order, with zero counts');

-- Skills (C2.1) and who may see them.
select pg_temp.as_member('1');
select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true}, {"skill": "product", "learn": true, "contribute": false}]');
select public.set_profile_visibility('skills', 'my_pods');
select pg_temp.as_member('2');
select public.save_my_skills('[{"skill": "design", "learn": true, "contribute": false}, {"skill": "business", "learn": false, "contribute": true, "level": "practising"}]');
select public.set_profile_visibility('skills', 'all_members');
select pg_temp.as_member('3');
select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true}, {"skill": "business", "learn": true, "contribute": false}]');
-- C keeps Skills private (Only me): never counted.
select pg_temp.as_member('8');
select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true}]');
select public.set_profile_visibility('skills', 'my_pods');

-- ------------------------------------------------------------------------------------------------ coverage
select pg_temp.as_member('2');
select is((pg_temp.cov() ->> 'members') || '/' || (pg_temp.cov() ->> 'sharing'), '4/3', 'four current members; three share their Skills row');
select is(pg_temp.line('design'), '2/1', 'Design: A and F contribute, B is learning; C (private) is not counted');
select is(pg_temp.line('product'), '0/1', 'Product management: nobody contributes, A is learning');
select is(pg_temp.line('business'), '1/0', 'Business and entrepreneurship: B contributes; C (private) is not counted as learning');
select ok(pg_temp.cov()::text !~* '(Ada|Bea|Cai|Fen|b1000000|practising|level|link)',
  'counts only: no names, ids, levels or links');
insert into snap select pg_temp.cov();
select pg_temp.as_member('3');
select is(pg_temp.cov(), (select j from snap), 'every member sees the same counts (C, who keeps Skills private, too)');

-- F leaves: no longer counted, and can no longer read the Pod's coverage.
select pg_temp.as_member('8');
select public.leave_pod(pg_temp.id('pod'));
select throws_ok(format($$select public.get_pod_skill_coverage('%s')$$, pg_temp.id('pod')), 'P0002', null,
  'a former member gets "no such Pod"');
select pg_temp.as_member('2');
select is((pg_temp.cov() ->> 'members') || '/' || (pg_temp.cov() ->> 'sharing') || ' ' || pg_temp.line('design'), '3/2 1/1',
  'after F leaves: 3 members, 2 sharing; Design 1 contributing, 1 learning');

-- Non-members, and nonsense.
select pg_temp.as_member('7');
select throws_ok(format($$select public.get_pod_skill_coverage('%s')$$, pg_temp.id('pod')), 'P0002', null,
  'a non-member gets "no such Pod" (the same as get_pod)');
select throws_ok($$select public.get_pod_skill_coverage('00000000-0000-4000-8000-000000000000')$$, 'P0002', null,
  'an unknown Pod gets "no such Pod"');
select set_config('request.jwt.claims', '', true);
select throws_ok(format($$select public.get_pod_skill_coverage('%s')$$, pg_temp.id('pod')), 'P0002', null,
  'no session: "no such Pod"');
reset role;

-- ------------------------------------------------------------------------------- A: the "My Pods" audience
set local role authenticated;
select pg_temp.as_member('2');
select ok(public.get_member_profile('b1000000-0000-4000-8000-000000000001') ? 'skills',
  'My Pods: a current member of a shared Pod sees a row shared with My Pods');
select ok(not (public.get_member_profile('b1000000-0000-4000-8000-000000000003') ? 'skills'),
  'Only me: a Pod member does not see a private row');
select pg_temp.as_member('7');
select ok(not (public.get_member_profile('b1000000-0000-4000-8000-000000000001') ? 'skills'),
  'My Pods: a member who shares no Pod does not see it');
select ok(public.get_member_profile('b1000000-0000-4000-8000-000000000002') ? 'skills',
  'All members: any signed-in member sees it');
select pg_temp.as_member('8');
select ok(not (public.get_member_profile('b1000000-0000-4000-8000-000000000001') ? 'skills'),
  'My Pods: after leaving the Pod, a former member no longer sees it');
select pg_temp.as_member('1');
select ok(not (public.get_member_profile('b1000000-0000-4000-8000-000000000008') ? 'skills'),
  'My Pods: and the Pod no longer sees the leaver''s My Pods rows');
reset role;
select ok(obj_description('public.get_member_profile(uuid, text)'::regprocedure, 'pg_proc') ~ 'current members of a Pod both belong to',
  'the rule is recorded on the function');

select * from finish();
rollback;
