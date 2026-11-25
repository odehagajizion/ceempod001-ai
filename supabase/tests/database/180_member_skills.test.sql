-- C2.1: per-skill self-assessment (20261207120000). One transaction, rolled back. A (…0001) onboarded; B (…0002)
-- onboarded, another member; D (…0004) still onboarding.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(37);

update public.members set onboarding_completed_at = now() where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
update public.members set onboarding_completed_at = null where id = 'b1000000-0000-4000-8000-000000000004';
delete from public.member_skills where member_id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000004');

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ------------------------------------------------------------------------------------------------- shape
select is(private.skill_catalogue(),
  array['writing', 'design', 'front_end', 'back_end', 'data', 'research', 'marketing', 'project_help', 'product', 'business'],
  'catalogue: the 8 existing keys unchanged and in order, plus product and business');
select is(private.onboarding_list('skills'),
  array['writing', 'design', 'front_end', 'back_end', 'data', 'research', 'marketing', 'project_help'],
  'the shared list stays at 8: goals, evidence, reviewed levels (D3) and Pod focus skills are unchanged');
select ok(has_table_privilege('authenticated', 'public.member_skills', 'SELECT')
          and not has_table_privilege('authenticated', 'public.member_skills', 'INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'public.member_skills', 'SELECT'),
  'shape: members only read their own skills; nobody writes them directly');
select ok(not has_table_privilege('authenticated', 'private.member_skill_events', 'SELECT')
          and not has_table_privilege('anon', 'private.member_skill_events', 'SELECT'),
  'shape: the history table is not readable directly');
select ok(has_function_privilege('authenticated', 'public.save_my_skills(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.save_my_skills(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.get_my_skill_history()', 'EXECUTE'),
  'shape: only signed-in members call the skill functions');

-- ------------------------------------------------------------------------------------------------ saving
set local role authenticated;
select pg_temp.as_member('1');
select is(public.save_my_skills('[
  {"skill": "design", "learn": false, "contribute": true, "level": "demonstrated", "links": ["https://example.com/portfolio"]},
  {"skill": "data", "learn": true, "contribute": false, "level": "exploring"},
  {"skill": "product", "learn": true, "contribute": true}
]'::jsonb), 3, 'a member lists three skills: learn, contribute or both, each with its own optional level');
select is((select string_agg(skill || ':' || wants_to_learn || '/' || can_contribute || '/' || coalesce(self_level, '-') || '/' || cardinality(links), ', ' order by skill)
           from public.member_skills),
  'data:true/false/exploring/0, design:false/true/demonstrated/1, product:true/true/-/0',
  'per skill: learn and contribute independently, a self-assessed level, optional links');
select throws_ok($$select public.save_my_skills('[{"skill": "hacking", "learn": true, "contribute": false}]')$$, '22023', null, 'unknown skills are refused');
select throws_ok($$select public.save_my_skills('[{"skill": "data", "learn": true, "contribute": false}, {"skill": "data", "learn": false, "contribute": true}]')$$,
  '22023', null, 'a skill appears once');
select throws_ok($$select public.save_my_skills('[{"skill": "data", "learn": false, "contribute": false}]')$$, '22023', null,
  'a listed skill is something to learn, to contribute, or both');
select throws_ok($$select public.save_my_skills('[{"skill": "data", "learn": true, "contribute": false, "level": "expert"}]')$$, '22023', null,
  'only the three levels exist');
select throws_ok($$select public.save_my_skills('[{"skill": "data", "learn": true, "contribute": false, "level": "practising", "links": ["https://example.com/a"]}]')$$,
  '22023', null, 'evidence links go with a self-assessed Demonstrated only');
select throws_ok($$select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "level": "demonstrated", "links": ["https://a.example/1", "https://a.example/2", "https://a.example/3", "https://a.example/4"]}]')$$,
  '22023', null, 'at most three links');
select throws_ok($$select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "level": "demonstrated", "links": ["http://insecure.example"]}]')$$,
  '22023', null, 'links are https addresses');
select throws_ok($$select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "role": "lead"}]')$$, '22023', null,
  'unknown fields are refused');
select is((select count(*)::int from public.member_skills), 3, 'a refused list changes nothing');
select lives_ok($$select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "level": "demonstrated"}]')$$,
  'Demonstrated without links is fine: evidence is never required');

-- ------------------------------------------------------------------------------------------------ history
select lives_ok($$select public.save_my_skills('[{"skill": "design", "learn": true, "contribute": true, "level": "practising"}, {"skill": "business", "learn": true, "contribute": false}]')$$,
  'the member updates their skills');
select is((select count(*)::int from public.member_skills), 2, 'the list is replaced: removed skills go');
select is(jsonb_array_length(public.get_my_skill_history()), 8,
  'history: every add, change and removal is kept (3 added; design changed, data and product removed; design changed, business added)');
select is((select string_agg(h ->> 'skill', ',' order by h ->> 'skill') from jsonb_array_elements(public.get_my_skill_history()) h
           where jsonb_typeof(h -> 'after') = 'null' and h -> 'before' ->> 'skill' = h ->> 'skill'), 'data,product',
  'history: removals are kept, with what was removed');
select is((select count(*)::int from jsonb_array_elements(public.get_my_skill_history()) h where h ->> 'source' = 'profile'), 8,
  'history: changes after onboarding are marked as profile changes');
select is(public.save_my_skills('[{"skill": "design", "learn": true, "contribute": true, "level": "practising"}, {"skill": "business", "learn": true, "contribute": false}]'), 0,
  'saving the same list changes nothing and adds no history');
reset role;
select throws_ok($$update private.member_skill_events set source = 'onboarding'$$, '42501', null, 'history never changes, even for the database owner');
select is((select count(*)::int from audit.events where action = 'skills.updated' and subject_member_id = 'b1000000-0000-4000-8000-000000000001'), 3,
  'each save that changes something is audited (skill names only)');

-- ------------------------------------------------------------------------- separate from reviewed levels (D3)
select is((select count(*)::int from private.skill_level_events where member_id = 'b1000000-0000-4000-8000-000000000001'), 0,
  'a self-assessed Demonstrated never creates a reviewed level (D3 is untouched)');
select is(private.current_level('b1000000-0000-4000-8000-000000000001', 'design'), 'exploring',
  'the reviewed level stays Exploring until reviewed evidence says otherwise');

-- --------------------------------------------------------------------------------------------- visibility
set local role authenticated;
select pg_temp.as_member('2');
select ok(not (public.get_member_profile('b1000000-0000-4000-8000-000000000001') ? 'skills'),
  'private by default: another member sees no skills');
select is((select count(*)::int from public.member_skills), 0, 'RLS: a member cannot read another member''s skills');
reset role;
insert into public.profile_visibility (member_id, field, audience) values ('b1000000-0000-4000-8000-000000000001', 'skills', 'all_members');
set local role authenticated;
select pg_temp.as_member('2');
select is(jsonb_array_length(public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'skills' -> 'self_assessed'), 2,
  'shared only when the member shares the Skills row');

-- ----------------------------------------------------------------------------------------- during onboarding
select pg_temp.as_member('4');
select lives_ok($$select public.save_my_skills('[{"skill": "research", "learn": true, "contribute": false, "level": "exploring"}]')$$,
  'during onboarding, skills can be saved (and skipped: the step is optional)');
reset role;
select is((select source from private.member_skill_events where member_id = 'b1000000-0000-4000-8000-000000000004'), 'onboarding',
  'history marks changes made during onboarding');

-- ------------------------------------------------------------------------------- existing answers carried over
update public.onboarding_answers set skills = array['design', 'marketing'], learning = array['product_design', 'building_apps', 'leading_team']
where member_id = 'b1000000-0000-4000-8000-000000000002';
insert into public.onboarding_answers (member_id, last_saved_step, skills, learning)
select 'b1000000-0000-4000-8000-000000000002', 3, array['design', 'marketing'], array['product_design', 'building_apps', 'leading_team']
where not exists (select 1 from public.onboarding_answers where member_id = 'b1000000-0000-4000-8000-000000000002');
select is(private.carry_over_legacy_skills() >= 5, true, 'existing answers are carried over once');
select is((select string_agg(skill || ':' || wants_to_learn || '/' || can_contribute || '/' || coalesce(self_level, '-'), ', ' order by skill)
           from public.member_skills where member_id = 'b1000000-0000-4000-8000-000000000002'),
  'back_end:true/false/-, design:true/true/-, front_end:true/false/-, marketing:false/true/-, project_help:true/false/-',
  'mapping: skills you have -> contribute; what you wanted to learn -> learn (product design -> design, building apps -> front-end and back-end, leading a team -> project coordination); no level invented');
select is(private.carry_over_legacy_skills(), 0, 'carried over only once (members with a list are left alone)');
select is((select array_agg(distinct source) from private.member_skill_events where member_id = 'b1000000-0000-4000-8000-000000000002'),
  array['migration'], 'the carry-over is in the history as such');

-- ------------------------------------------------------------------------------------- L2 gate after onboarding
insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
values ('terms', '9.0', current_date - 1, current_date - 1, repeat('a', 64), true),
       ('privacy', '9.0', current_date - 1, current_date - 1, repeat('b', 64), false),
       ('age_eligibility', '9.0', current_date - 1, current_date - 1, repeat('c', 64), false);
set local role authenticated;
select pg_temp.as_member('2');
select throws_ok($$select public.save_my_skills('[{"skill": "writing", "learn": true, "contribute": false}]')$$, '55000', null,
  'after onboarding, the L2 declarations are required to change skills (once policies are published)');
reset role;

select * from finish();
rollback;
