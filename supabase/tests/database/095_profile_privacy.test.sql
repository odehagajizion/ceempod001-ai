-- C3: profile and privacy (20261123120000; C3 spec v1 §5). One transaction, rolled back; it changes nothing.
-- A (…0001) and B (…0002) are members with onboarding completed (set up here as the owner). C (…0003) holds
-- guild_reviewer with a verified, bound TOTP factor and views at aal2. D (…0004) has not finished onboarding.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(53);

-- ------------------------------------------------------------------------------------------- set-up
update public.members set onboarding_completed_at = now(), time_zone = 'Africa/Lagos'
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003');
insert into public.profiles (member_id, display_name) values
  ('b1000000-0000-4000-8000-000000000001', 'Ada'), ('b1000000-0000-4000-8000-000000000002', 'Bola'),
  ('b1000000-0000-4000-8000-000000000003', 'Chidi')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into public.onboarding_answers (member_id, last_saved_step, country, city, intro, skills)
values ('b1000000-0000-4000-8000-000000000001', 4, 'NG', 'Lagos', 'Building things', '{design}');
-- C: Guild reviewer, bound to a verified TOTP factor (as the Auth service and grant_role would leave it).
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('c3000000-0000-4000-8000-0000000000f1', 'b1000000-0000-4000-8000-000000000003', 'c3 test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role, granted_at)
values ('c3000000-0000-4000-8000-0000000000a1', 'b1000000-0000-4000-8000-000000000003', 'guild_reviewer', now());
insert into private.role_assignment_factors (assignment_id, factor_id)
values ('c3000000-0000-4000-8000-0000000000a1', 'c3000000-0000-4000-8000-0000000000f1');

-- ------------------------------------------------------------------------------- shape and privileges
select ok((select relrowsecurity from pg_class where oid = 'public.profile_visibility'::regclass), 'shape: RLS is on for profile_visibility');
select ok(not has_table_privilege('authenticated', 'public.profile_visibility', 'INSERT, UPDATE, DELETE, TRUNCATE')
          and not has_column_privilege('authenticated', 'public.profiles', 'summary', 'UPDATE'),
  'privileges: members cannot write visibility or profile columns directly (functions only)');
select ok(not has_function_privilege('anon', 'public.get_member_profile(uuid, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.update_profile(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.set_profile_visibility(text, text)', 'EXECUTE'),
  'privileges: anonymous visitors cannot call any profile function (they see nothing)');
select ok(not has_function_privilege('service_role', 'public.get_member_profile(uuid, text)', 'EXECUTE')
          and not has_function_privilege('service_role', 'public.update_profile(jsonb)', 'EXECUTE'),
  'privileges: service_role cannot call the profile functions (they act for the signed-in member)');
select ok(has_function_privilege('authenticated', 'public.get_member_profile(uuid, text)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.update_profile(jsonb)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.set_profile_visibility(text, text)', 'EXECUTE'),
  'privileges: signed-in members can call the three functions');

-- --------------------------------------------------------------------------- private by default
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'visible'), '[]'::jsonb,
  'default: another member sees no row of a new profile (C3 acceptance)');
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') ->> 'display_label'), 'A Ceempod member',
  'default: a private name shows as "A Ceempod member"');
select ok(not ((select public.get_member_profile('b1000000-0000-4000-8000-000000000001')) ?| array['name', 'headline', 'location', 'skills']),
  'default: no value of any row is returned');
select is((select count(*)::int from public.profile_visibility), 0, 'RLS: B cannot read A''s visibility settings');
select throws_ok($$select public.get_member_profile('b1000000-0000-4000-8000-000000000001', 'all_members')$$, '42501', null,
  'preview: only the member can preview their own profile');

-- ----------------------------------------------------------------------------------- A edits and shares
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'visible'),
  '["name","headline","about","links","location","participation","skills","availability","levels","reviewed_evidence"]'::jsonb,
  'owner: A sees every row of their own profile');
select is((select public.update_profile('{"summary":"I build accessible tools.\nTwo lines.","links":["https://example.com/ada"]}')),
  array['links', 'summary'], 'edit: About (with a line break) and Links saved; the changed fields are returned');
select is((select public.update_profile('{"summary":"I build accessible tools.\nTwo lines."}')), '{}'::text[],
  'edit: saving the same value changes nothing');
select throws_ok($$select public.update_profile('{"links":["http://example.com"]}')$$, '23514', null, 'edit: a non-https link is refused');
select throws_ok($$select public.update_profile('{"links":["https://a.com","https://b.com","https://c.com","https://d.com"]}')$$, '23514', null,
  'edit: more than three links are refused');
select throws_ok($$select public.update_profile('{"links":["javascript:alert(1)"]}')$$, '23514', null, 'edit: other link schemes are refused');
select throws_ok($$select public.update_profile('{"links":["https://a.com","https://a.com"]}')$$, '23514', null, 'edit: duplicate links are refused');
select throws_ok(format($$select public.update_profile('{"summary":"%s"}')$$, repeat('x', 601)), '23514', null, 'edit: About over 600 characters is refused');
select throws_ok($$select public.update_profile('{"summary":"bell\u0007"}')$$, '23514', null, 'edit: control characters in About are refused');
select throws_ok($$select public.update_profile('{"skills":["hacking"]}')$$, '23514', null, 'edit: a skill outside the list is refused');
select throws_ok($$select public.update_profile('{"display_name":"  "}')$$, '22023', null, 'edit: the name cannot be emptied');
select throws_ok($$select public.update_profile('{"time_zone":"Etc/Nowhere"}')$$, '22023', null, 'edit: an unknown time zone is refused');
select throws_ok($$select public.update_profile('{"role":"guild_lead"}')$$, '22023', null, 'edit: an unknown field is refused');
select throws_ok($$select public.update_profile('{}')$$, '22023', null, 'edit: an empty change is refused');
select is((select public.update_profile('{"time_zone":"Pacific/Auckland"}')), array['time_zone'], 'edit: the time zone can be changed (P-11)');

select throws_ok($$select public.set_profile_visibility('salary', 'all_members')$$, '22023', null, 'visibility: an unknown row is refused');
select throws_ok($$select public.set_profile_visibility('name', 'everyone')$$, '22023', null, 'visibility: an unknown audience is refused');
select lives_ok($$select public.set_profile_visibility('name', 'all_members')$$, 'visibility: A shares the name with all members');
select lives_ok($$select public.set_profile_visibility('location', 'all_members')$$, 'visibility: A shares city and country with all members');
select lives_ok($$select public.set_profile_visibility('skills', 'my_pods')$$, 'visibility: A shares skills with My Pods');
select lives_ok($$select public.set_profile_visibility('skills', 'my_pods')$$, 'visibility: setting the same audience again is accepted');
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001', 'all_members') -> 'visible'), '["name","location"]'::jsonb,
  'preview as a signed-in member: exactly the rows shared with All members');
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001', 'my_pods') -> 'visible'), '["name","location","skills"]'::jsonb,
  'preview as a Pod member: the My Pods and All members rows');
-- Every event in this one transaction has the same time, so only membership is checked here, not order.
select ok((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'recent_changes')
          @> '[{"field":"skills","from":"only_me","to":"my_pods"}]'::jsonb,
  'owner: recent changes list the visibility change with from and to (P-14)');

-- ------------------------------------------------------------------------- what others see now
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'visible'), '["name","location"]'::jsonb,
  'B sees exactly what A shared with All members (the same as A''s preview)');
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') ->> 'display_label'), 'Ada', 'B sees the shared name');
select ok(not ((select public.get_member_profile('b1000000-0000-4000-8000-000000000001')) ?| array['skills', 'headline', 'visibility', 'time_zone', 'recent_changes']),
  'B sees no My Pods row (no shared Pod exists), no private row, and none of A''s settings');
select is((select count(*)::int from public.access_log_entries where action = 'profile.viewed'), 0, 'a member''s view is not logged');

-- Guild (R-09): the same rows as All members, and the view is logged.
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}', true);
select ok(authz.has_role('guild_reviewer'), 'guild: C holds guild_reviewer at aal2 with a bound factor');
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'visible'), '["name","location"]'::jsonb,
  'guild: C sees exactly the All members rows, nothing more');

-- A narrows: the row disappears for others at once.
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select string_agg(actor || ':' || action, ',') from public.access_log_entries where action = 'profile.viewed'),
  'guild_reviewer:profile.viewed', 'guild: the view is in A''s access log, as the role, never the person');
select lives_ok($$select public.set_profile_visibility('location', 'only_me')$$, 'visibility: A narrows city and country to Only me');
select is((select count(*)::int from public.profile_visibility where field = 'location'), 0, 'visibility: Only me is the absence of a row');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select public.get_member_profile('b1000000-0000-4000-8000-000000000001') -> 'visible'), '["name"]'::jsonb,
  'after narrowing: B no longer sees city and country');

-- ------------------------------------------------------------------------------------ not onboarded
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$select public.update_profile('{"summary":"x"}')$$, '55000', null, 'P-12: editing waits for a completed onboarding');
select throws_ok($$select public.set_profile_visibility('name', 'all_members')$$, '55000', null, 'P-12: sharing waits for a completed onboarding');
select throws_ok($$insert into public.profile_visibility (member_id, field, audience) values ('b1000000-0000-4000-8000-000000000004', 'name', 'all_members')$$,
  '42501', null, 'privileges: a direct write to profile_visibility is refused');

-- No session at all.
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$select public.get_member_profile('b1000000-0000-4000-8000-000000000001')$$, '42501', null, 'no session: reading a profile is refused');

-- ------------------------------------------------------------------------------------- audit trail
reset role;
select is((select count(*)::int from audit.events where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action = 'profile.updated'), 2,
  'audit: one profile.updated per edit that changed something (About and Links; time zone), none for the no-op');
select is((select metadata from audit.events where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action = 'profile.updated'
           and metadata -> 'fields' ? 'summary'), '{"fields": ["links", "summary"]}'::jsonb,
  'audit: profile.updated names the fields only, never their values');
select is((select string_agg(x, ',' order by x) from (select metadata ->> 'field' || ':' || (metadata ->> 'from') || '>' || (metadata ->> 'to') as x
           from audit.events where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action = 'profile.visibility_changed') q),
  'location:all_members>only_me,location:only_me>all_members,name:only_me>all_members,skills:only_me>my_pods',
  'audit: each visibility change once, with row, from and to (none for the repeated setting)');
select is((select count(*)::int from audit.events where action = 'profile.viewed'), 1, 'audit: exactly one Guild view logged');
select is((select actor_id::text || '|' || array_to_string(actor_roles, ',') from audit.events where action = 'profile.viewed'),
  'b1000000-0000-4000-8000-000000000003|guild_reviewer', 'audit: the Guild view records the actor and their role at the time');

select * from finish();
rollback;
