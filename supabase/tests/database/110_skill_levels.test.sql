-- D3: skill levels (20261127120000; D3 spec v1 §3). One transaction, rolled back.
-- A (…0001) member; R (…0005) reviewer; L (…0009) Guild lead with a verified, bound TOTP factor (aal2); B (…0002).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(24);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into public.role_assignments (member_id, role) values ('b1000000-0000-4000-8000-000000000005', 'reviewer');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('d3000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'd3 test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('d3000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('d3000000-0000-4000-8000-0000000000a9', 'd3000000-0000-4000-8000-0000000000f9');

-- Helpers: submit a piece of evidence as A; assign it to R as L; send R's decision.
create function pg_temp.submit(label text, skill text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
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

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select public.create_goal('Research well', 'research', null);

-- ---------------------------------------------------------------------------------------------- start
select is((select jsonb_array_length(public.get_my_levels())), 10, 'S-1: every catalogue skill is listed (C2.2: ten)');
select is(pg_temp.level_of('research'), 'exploring', 'S-1: every skill starts at Exploring');

-- --------------------------------------------------------------------------------------------- raising
select pg_temp.submit('e1', 'research');
select pg_temp.review('e1', 'not_yet');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is(pg_temp.level_of('research'), 'exploring', 'S-2: "not yet" changes nothing');

-- A revision of e1 that meets raises once.
insert into ids select 'e1r', public.start_revision((select id from ids where label = 'e1'));
select public.submit_evidence((select id from ids where label = 'e1r'));
select pg_temp.review('e1r', 'meets');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is(pg_temp.level_of('research'), 'practising', 'S-2: a "meets" raises Exploring to Practising (D3 acceptance)');
select is((select jsonb_array_length(l -> 'basis') from jsonb_array_elements(public.get_my_levels()) l where l ->> 'skill' = 'research'), 1,
  'S-6: the raise shows its basis');

-- A second revision in the same chain that meets does not raise again (S-3).
insert into ids select 'e1r2', public.start_revision((select id from ids where label = 'e1'));
select public.submit_evidence((select id from ids where label = 'e1r2'));
select pg_temp.review('e1r2', 'meets');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is(pg_temp.level_of('research'), 'practising', 'S-3: the same evidence chain raises only once');

-- New evidence that meets raises Practising to Demonstrated; more never goes past it.
select pg_temp.submit('e2', 'research');
select pg_temp.review('e2', 'meets');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is(pg_temp.level_of('research'), 'demonstrated', 'R-15: one "meets" per step, up to Demonstrated (no second review)');
select pg_temp.submit('e3', 'research');
select pg_temp.review('e3', 'meets');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is(pg_temp.level_of('research'), 'demonstrated', 'Demonstrated is the top');
select is(pg_temp.level_of('design'), 'exploring', 'other skills are untouched');

-- ----------------------------------------------------------------------------------------- the record
reset role;
select is((select count(*)::int from private.skill_level_events where member_id = 'b1000000-0000-4000-8000-000000000001'), 2,
  'S-5: two raises recorded');
select ok((select bool_and(assignment_id is not null and appeal_id is null) from private.skill_level_events), 'S-5: every raise references its review');
select is((select string_agg(from_level || '>' || to_level, ',' order by created_at, private.level_rank(to_level)) from private.skill_level_events),
  'exploring>practising,practising>demonstrated', 'S-5: one step at a time');
select throws_ok($$update private.skill_level_events set to_level = 'practising' where to_level = 'demonstrated'$$, '42501', null,
  'S-4: a level can never be changed or lowered, even by the owner');
select throws_ok($$delete from private.skill_level_events$$, '42501', null, 'S-4: levels cannot be deleted');
select throws_ok($$insert into private.skill_level_events (member_id, skill, from_level, to_level, assignment_id, evidence_root)
                   select 'b1000000-0000-4000-8000-000000000001', 'design', 'exploring', 'demonstrated', id, (select id from ids where label = 'e3')
                   from private.review_assignments limit 1$$, '23514', null, 'S-5: a jump of two levels is refused');
select ok(not has_table_privilege('authenticated', 'private.skill_level_events', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'private.skill_level_events', 'SELECT, INSERT, UPDATE, DELETE'),
  'privileges: no API role can read or write the level record directly');
select is((select string_agg(coalesce(actor_id::text, 'system') || ':' || reason || ':' || (metadata ->> 'to'), ',' order by occurred_at, metadata ->> 'to' desc)
           from audit.events where action = 'skill_level.raised'),
  'system:A review met the standard:practising,system:A review met the standard:demonstrated', 'S-8: each raise audited as a system action, with the reason');

-- --------------------------------------------------------------------------------------- privacy (S-7)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select ok(not ((select public.get_member_profile('b1000000-0000-4000-8000-000000000001')) ?| array['levels', 'reviewed_evidence']),
  'S-7: levels and reviewed evidence are private by default');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select lives_ok($$select public.set_profile_visibility('levels', 'all_members')$$, 'S-7: A shares Skill levels with all members');
select is((select l ->> 'level' from jsonb_array_elements(public.get_member_profile('b1000000-0000-4000-8000-000000000001', 'all_members') -> 'levels') l
           where l ->> 'skill' = 'research'), 'demonstrated', 'S-7: the preview shows the shared levels');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select ok((select public.get_member_profile('b1000000-0000-4000-8000-000000000001')) ? 'levels'
          and not (select public.get_member_profile('b1000000-0000-4000-8000-000000000001')) ? 'reviewed_evidence',
  'S-7: B now sees levels, and still not reviewed evidence');
select is((select jsonb_array_length(public.get_my_levels())), 10, 'B reads only their own levels (all Exploring; C2.2: ten skills)');
select is((select count(*)::int from jsonb_array_elements(public.get_my_levels()) l where l ->> 'level' <> 'exploring'), 0,
  'B''s levels are untouched by A''s reviews');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select details from public.access_log_entries where action = 'skill_level.raised' and details ->> 'to' = 'practising'),
  '{"to": "practising", "from": "exploring", "skill": "research"}'::jsonb, 'access log: the raise shows skill, from and to');

select * from finish();
rollback;
