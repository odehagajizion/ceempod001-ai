-- C2: onboarding persistence (20261122120000; C2 spec v1 §5). One transaction, rolled back; it changes nothing.
-- Members A (…0001) and B (…0002) are fixture members with no onboarding yet.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(56);


-- ------------------------------------------------------------------------------- shape and privileges
select ok((select relrowsecurity from pg_class where oid = 'public.onboarding_answers'::regclass), 'shape: RLS is on for onboarding_answers');
select ok((select relrowsecurity from pg_class where oid = 'public.conduct_acceptances'::regclass), 'shape: RLS is on for conduct_acceptances');
select ok(not has_table_privilege('authenticated', 'public.onboarding_answers', 'INSERT, UPDATE, DELETE, TRUNCATE'),
  'privileges: members cannot write onboarding_answers directly (functions only)');
select ok(not has_table_privilege('authenticated', 'public.conduct_acceptances', 'INSERT, UPDATE, DELETE, TRUNCATE'),
  'privileges: members cannot write conduct_acceptances directly');
select ok(not has_table_privilege('anon', 'public.onboarding_answers', 'SELECT')
          and not has_table_privilege('anon', 'public.conduct_acceptances', 'SELECT'),
  'privileges: anonymous visitors cannot read either table');
select ok(not has_function_privilege('anon', 'public.save_onboarding_step(int, jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.complete_onboarding(text, text)', 'EXECUTE'),
  'privileges: anonymous visitors cannot call the onboarding functions');
select ok(not has_function_privilege('service_role', 'public.save_onboarding_step(int, jsonb)', 'EXECUTE')
          and not has_function_privilege('service_role', 'public.complete_onboarding(text, text)', 'EXECUTE'),
  'privileges: service_role cannot call the onboarding functions (they act only for the signed-in member)');
select ok(has_function_privilege('authenticated', 'public.save_onboarding_step(int, jsonb)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.complete_onboarding(text, text)', 'EXECUTE'),
  'privileges: signed-in members can call both functions');

-- ------------------------------------------------------------------------------------ member A: saving
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);

select lives_ok($$select public.save_onboarding_step(1, '{"display_name":" Ada ","country":"NG","city":"Lagos","intro":"Learning by building","intents":["learn_skills","join_pod"]}')$$,
  'step 1: a valid save succeeds');
select is((select display_name from public.profiles where member_id = 'b1000000-0000-4000-8000-000000000001'), 'Ada',
  'step 1: the display name is saved to the profile, trimmed');
select is((select country || '|' || city || '|' || array_to_string(intents, ',') || '|' || last_saved_step
           from public.onboarding_answers where member_id = 'b1000000-0000-4000-8000-000000000001'),
  'NG|Lagos|learn_skills,join_pod|1', 'step 1: answers saved, and the step is recorded for resume');
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada","favourite":"x"}')$$, '22023', null,
  'step 1: an unknown key is refused');
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada","experience":"comfortable"}')$$, '22023', null,
  'step 1: a key from another step is refused');
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada","intents":["mentor_others"]}')$$, '23514', null,
  'step 1: an intent outside the list is refused ("Mentor others" is not offered, C-2)');
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada","country":"ZZ"}')$$, '23514', null,
  'step 1: a country outside ISO 3166 is refused');
select throws_ok(format($$select public.save_onboarding_step(1, '{"display_name":"Ada","city":"%s"}')$$, repeat('x', 61)), '23514', null,
  'step 1: a city over 60 characters is refused');
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada","intro":"line\u0007bell"}')$$, '23514', null,
  'step 1: control characters in free text are refused');
select throws_ok($$select public.save_onboarding_step(1, '{"country":"NG"}')$$, '22023', null,
  'step 1: the display name is required');
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada","city":5}')$$, '22023', null,
  'step 1: a non-text value is refused');
select throws_ok($$select public.save_onboarding_step(9, '{}')$$, '22023', null, 'an unknown step is refused');
select throws_ok($$select public.save_onboarding_step(2, '[]')$$, '22023', null, 'answers that are not an object are refused');

select lives_ok($$select public.save_onboarding_step(2, '{"experience":"some_basics"}')$$, 'step 2: a valid save succeeds');
select throws_ok($$select public.save_onboarding_step(3, '{"skills":["design","design"]}')$$, '23514', null,
  'step 3: duplicate choices are refused');
select lives_ok($$select public.save_onboarding_step(3, '{"skills":["design","data"],"learning":[],"interests":["climate"]}')$$,
  'step 3: a valid save succeeds');
select throws_ok($$select public.save_onboarding_step(4, '{"time_zone":"Etc/Nowhere"}')$$, '22023', null,
  'step 4: an unknown time zone is refused');
select throws_ok($$select public.save_onboarding_step(4, '{"hours":"3_5"}')$$, '22023', null,
  'step 4: the time zone is required');
select lives_ok($$select public.save_onboarding_step(4, '{"time_zone":"America/Sao_Paulo","hours":"5_8","free_times":["weekends"]}')$$,
  'step 4: any IANA zone is accepted (here America/Sao_Paulo, not a West African zone; C-5)');
select is((select time_zone from public.members where id = 'b1000000-0000-4000-8000-000000000001'), 'America/Sao_Paulo',
  'step 4: the time zone is saved to the member');
select lives_ok($$select public.save_onboarding_step(1, '{"display_name":"Ada L."}')$$, 'going back: step 1 saved again');
select is((select last_saved_step::int || '|' || coalesce(country, 'null') from public.onboarding_answers
           where member_id = 'b1000000-0000-4000-8000-000000000001'),
  '4|null', 'going back: resume stays after step 4, and the step''s answers are replaced as sent');
select is((select count(*)::int from public.onboarding_answers), 1, 'RLS: A reads exactly their own row');

-- ---------------------------------------------------------------------------- member B: isolation, completion
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.onboarding_answers), 0, 'RLS: B cannot read A''s answers');
-- P1 step 2 (20261217130000): no way round the age, Terms and Privacy declarations, even by calling the database directly.
select throws_ok($$select public.complete_onboarding('draft-1', 'Africa/Lagos')$$, '55000',
  'the required policies are not published: onboarding cannot finish yet', 'complete: refused while the policies are not published');
reset role;
-- Test versions, rolled back with everything else. The declarations themselves are checked in 170_policy_acceptance.
insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
select p, '1.0', current_date - 2, current_date - 1, repeat('a', 64), true from unnest(array['terms', 'privacy', 'age_eligibility']) p;
set local role authenticated;
select throws_ok($$select public.complete_onboarding('draft-1', 'Africa/Lagos')$$, '22023', 'the sign-up declarations must be made first',
  'complete: refused when they are published but not declared');
select is((select onboarding_completed_at from public.members where id = 'b1000000-0000-4000-8000-000000000002'), null,
  'complete: after both refusals B is still not a member with access');
reset role;
insert into public.policy_acceptances (member_id, policy_id, version, declaration, kind, source, content_sha256)
select m.id, p.policy_id, p.version, private.declaration_for(p.policy_id),
       case when p.policy_id = 'privacy' then 'acknowledged' else 'accepted' end, 'signup', p.content_sha256
from public.members m cross join private.policy_publications p where m.id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
set local role authenticated;
select throws_ok($$select public.complete_onboarding('draft-1', 'Africa/Lagos')$$, '22023', 'a display name is required',
  'complete: refused without a display name');
select lives_ok($$select public.save_onboarding_step(1, '{"display_name":"Bola"}')$$, 'B saves step 1 only');
select throws_ok($$select public.complete_onboarding('draft-0', 'Africa/Lagos')$$, '22023', null,
  'complete: refused with any version but the current conduct code');
select throws_ok($$select public.complete_onboarding('draft-1', null)$$, '22023', null,
  'complete: refused without any time zone (none saved, none given)');
select isnt((select public.complete_onboarding('draft-1', 'Pacific/Auckland')), null,
  'complete: with name, current version and a zone (step 4 skipped, C-3) it succeeds and returns the time');
select is((select time_zone || '|' || (onboarding_completed_at is not null)::text from public.members
           where id = 'b1000000-0000-4000-8000-000000000002'),
  'Pacific/Auckland|true', 'complete: completion time and the given zone are stored');
select is((select string_agg(version, ',') from public.conduct_acceptances), 'draft-1',
  'complete: one acceptance of the current version, readable by B');
select throws_ok($$select public.complete_onboarding('draft-1', 'Africa/Lagos')$$, '55000', null,
  'complete: a second completion is refused');
select throws_ok($$select public.save_onboarding_step(2, '{"experience":"comfortable"}')$$, '55000', null,
  'after completion: steps can no longer be saved here (edits move to the profile, C-12)');
select is((select string_agg(action || ':' || actor, ',' order by action) from public.access_log_entries
           where action in ('onboarding.completed', 'conduct.accepted')),
  'conduct.accepted:you,onboarding.completed:you', 'audit: B sees both events in their access log, done by "you"');
select throws_ok($$update public.conduct_acceptances set version = 'draft-9'$$, '42501', null,
  'immutability: B cannot change an acceptance');

select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.access_log_entries where action in ('onboarding.completed', 'conduct.accepted')), 0,
  'audit: A does not see B''s events');
select is((select count(*)::int from public.conduct_acceptances), 0, 'RLS: A cannot read B''s acceptance');
select isnt((select public.complete_onboarding('draft-1', 'Asia/Tokyo')), null, 'complete: A completes too');
select is((select time_zone from public.members where id = 'b1000000-0000-4000-8000-000000000001'), 'America/Sao_Paulo',
  'complete: a zone already saved is kept (the fallback is used only when there is none)');

-- No session at all.
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$select public.save_onboarding_step(1, '{"display_name":"X"}')$$, '42501', null,
  'no session: saving is refused');

-- ----------------------------------------------------------------------------------- as the owner
reset role;
select is((select string_agg(e.action || ':' || (e.actor_id = e.subject_member_id)::text || ':' || e.metadata::text, ',' order by e.action)
           from audit.events e where e.subject_member_id = 'b1000000-0000-4000-8000-000000000002'),
  'conduct.accepted:true:{"version": "draft-1"},onboarding.completed:true:{}',
  'audit: exactly two events for B, B as actor and subject; metadata holds only the version, no free text');
select is((select count(*)::int from audit.events where target_type = 'conduct_acceptance'
             and target_id = (select id from public.conduct_acceptances where member_id = 'b1000000-0000-4000-8000-000000000002')), 1,
  'audit: the acceptance event points at the acceptance row');
select throws_ok($$update public.conduct_acceptances set version = 'draft-9'$$, '42501', null,
  'immutability: even the owner cannot change an acceptance (trigger)');
select throws_ok($$delete from public.conduct_acceptances$$, '42501', null,
  'immutability: even the owner cannot delete an acceptance directly (only account deletion cascades)');
select throws_ok($$truncate public.conduct_acceptances$$, '42501', null,
  'immutability: acceptances cannot be truncated');

select * from finish();
rollback;
