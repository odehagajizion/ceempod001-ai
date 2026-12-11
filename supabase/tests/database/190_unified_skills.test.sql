-- C2.2: one skill catalogue (20261208120000). Product and Business work in goals, evidence, reviewed levels, Pods and
-- self-assessment, through the unchanged rules. One transaction, rolled back.
-- A (…0001) member; B (…0002) member; R (…0005) reviewer; L (…0009) Guild lead with a verified, bound TOTP factor (aal2).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(26);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada'),
  ('b1000000-0000-4000-8000-000000000002', 'Bea')
on conflict (member_id) do update set display_name = excluded.display_name;
delete from public.member_skills where member_id = 'b1000000-0000-4000-8000-000000000001';
insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000005', 'reviewer');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('c2200000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'c2.2 test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('c2200000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('c2200000-0000-4000-8000-0000000000a9', 'c2200000-0000-4000-8000-0000000000f9');

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.submit(label text, skill text) returns void language plpgsql as $$
begin
  perform pg_temp.as_member('1');
  insert into ids select label, public.save_evidence(null, format('{"title":"%s","skill":"%s","links":["https://example.com/%s"],"summary":"Done."}', label, skill, label)::jsonb);
  perform public.submit_evidence((select id from ids i where i.label = submit.label));
end $$;
create function pg_temp.review(label text, decision text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000009","role":"authenticated","aal":"aal2"}', true);
  insert into ids select 'a_' || label, public.assign_review((select id from ids i where i.label = review.label), 'b1000000-0000-4000-8000-000000000005', true);
  perform set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal1"}', true);
  perform public.send_review((select id from ids i where i.label = 'a_' || review.label), array['meets','meets','meets','meets'], decision, 'Feedback.');
end $$;
create function pg_temp.level_of(skill text) returns text language sql as $$
  select l ->> 'level' from jsonb_array_elements(public.get_my_levels()) l where l ->> 'skill' = skill
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- --------------------------------------------------------------------------------------------- catalogue
select is(private.onboarding_list('skills'),
  array['writing', 'design', 'front_end', 'back_end', 'data', 'research', 'marketing', 'project_help', 'product', 'business'],
  'catalogue: exactly 10 skills; the 8 original keys unchanged and in order, then product and business');
select is(private.skill_catalogue(), private.onboarding_list('skills'), 'catalogue: self-assessment uses the same list (no divergence)');
select ok(not has_function_privilege('authenticated', 'private.skill_catalogue()', 'EXECUTE')
          and not has_function_privilege('anon', 'private.onboarding_list(text)', 'EXECUTE'),
  'catalogue: the list functions stay private');

-- -------------------------------------------------------------------------------------------------- D1
set local role authenticated;
select pg_temp.as_member('1');
select lives_ok($$insert into ids select 'g_product', public.create_goal('Write a product spec', 'product', null)$$,
  'D1: a learning goal for Product management');
select throws_ok($$select public.create_goal('Plan a business', 'business', null)$$, '23505', null,
  'D1: still one active goal at a time (R-12 unchanged)');
select lives_ok($$select public.close_goal((select id from ids where label = 'g_product'), 'finished')$$, 'D1: the goal closes as before');
select lives_ok($$insert into ids select 'g_business', public.create_goal('Plan a business', 'business', null)$$,
  'D1: a learning goal for Business and entrepreneurship');
select throws_ok($$select public.create_goal('Juggle', 'juggling', null)$$, '23514', null, 'D1: unknown skills are still refused');

-- ------------------------------------------------------------------------------------------- evidence
select lives_ok($$select pg_temp.submit('e_business', 'business')$$, 'evidence: submitted for Business and entrepreneurship');
select lives_ok($$select pg_temp.submit('e_product', 'product')$$, 'evidence: submitted for Product management');
select throws_ok($$select public.save_evidence(null, '{"title":"x","skill":"astrology","links":["https://example.com/x"],"summary":"Done."}'::jsonb)$$,
  '23514', null, 'evidence: unknown skills are still refused');
select pg_temp.as_member('2');
select is((select count(*)::int from public.evidence where skill in ('product', 'business')), 0,
  'evidence: another member still cannot read it (RLS unchanged)');

-- ------------------------------------------------------------------------------------------------- D3
select pg_temp.as_member('1');
select is(jsonb_array_length(public.get_my_levels()), 10, 'D3: all 10 catalogue skills are listed');
select is(pg_temp.level_of('product') || ',' || pg_temp.level_of('business'), 'exploring,exploring',
  'D3: the new skills start at Exploring (no level is created or assumed)');
select lives_ok($$select public.save_my_skills('[{"skill": "business", "learn": false, "contribute": true, "level": "demonstrated"}]')$$,
  'C2.1: a self-assessed Demonstrated in Business');
select is(pg_temp.level_of('business'), 'exploring', 'D3: a self-assessed Demonstrated never raises the reviewed level');
select pg_temp.review('e_business', 'not_yet');
select pg_temp.as_member('1');
select is(pg_temp.level_of('business'), 'exploring', 'D3: "not yet" changes nothing');
insert into ids select 'e_business_r', public.start_revision((select id from ids where label = 'e_business'));
select public.submit_evidence((select id from ids where label = 'e_business_r'));
select pg_temp.review('e_business_r', 'meets');
select pg_temp.as_member('1');
select is(pg_temp.level_of('business'), 'practising', 'D3: a "meets" raises Business one step, Exploring to Practising');
select pg_temp.review('e_product', 'meets');
select pg_temp.as_member('1');
select is(pg_temp.level_of('product'), 'practising', 'D3: the same for Product management: one step, never straight to Demonstrated');
select pg_temp.as_member('5');
select throws_ok($$select public.assign_review((select id from ids where label = 'e_product'), 'b1000000-0000-4000-8000-000000000005', true)$$,
  null, null, 'D2: assigning reviews still needs the Guild lead (reviewer permissions unchanged)');
reset role;
select is((select string_agg(skill || ':' || from_level || '>' || to_level, ',' order by skill) from private.skill_level_events
           where member_id = 'b1000000-0000-4000-8000-000000000001'),
  'business:exploring>practising,product:exploring>practising', 'D3: two raises, each referencing its review, one step each');
select is((select self_level from public.member_skills where member_id = 'b1000000-0000-4000-8000-000000000001' and skill = 'business'),
  'demonstrated', 'C2.1: the self-assessed level is kept separately and unchanged by the review');

-- ------------------------------------------------------------------------------------------------ Pods
set local role authenticated;
select pg_temp.as_member('2');
select lives_ok($$insert into ids select 'pod', public.create_pod('Market stall app', 'Plan and price a small market stall business.',
  array['product', 'business'], 4, '3-6', 'weekly')$$, 'Pods: Product and Business as focus skills');
select is((select c -> 'focus_skills' from jsonb_array_elements(public.list_open_pods('business')) c
           where (c ->> 'pod_id')::uuid = (select id from ids where label = 'pod')), '["product", "business"]'::jsonb,
  'Pods: Discover finds it when filtering by Business');
select throws_ok($$select public.create_pod('Too broad', 'Plan and price a small market stall business.', array['product', 'business', 'design', 'data'], 4, '3-6', 'weekly')$$,
  '23514', null, 'Pods: still 1 to 3 focus skills');
select throws_ok($$select public.create_pod('Unknown', 'Plan and price a small market stall business.', array['astrology'], 4, '3-6', 'weekly')$$,
  '23514', null, 'Pods: unknown skills are still refused');
reset role;

select * from finish();
rollback;
