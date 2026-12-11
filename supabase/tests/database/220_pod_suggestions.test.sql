-- E3b: Pod suggestions, rules v1 (20261211120000; E3 spec PE-2 to PE-15). One transaction, rolled back.
-- Founders: A (…0001) of P1, C (…0003) of P2 and P4, G (…0007) of P3. Candidates: B (…0002); E (…0005) and F (…0006)
-- for the beginner check. D (…0004) is still onboarding. The master switch is turned on INSIDE this transaction only.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(42);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;
create temp table snap (label text primary key, j jsonb);
grant select, insert on snap to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000007');
update public.members set onboarding_completed_at = null where id = 'b1000000-0000-4000-8000-000000000004';
delete from public.member_skills where member_id in ('b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000005',
  'b1000000-0000-4000-8000-000000000006');
delete from public.profile_visibility where member_id in ('b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000005',
  'b1000000-0000-4000-8000-000000000006');
insert into public.onboarding_answers (member_id, last_saved_step, interests, hours)
select m, 4, array['local_markets'], '3_5' from unnest(array['b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000005',
  'b1000000-0000-4000-8000-000000000006']::uuid[]) m
on conflict (member_id) do update set interests = excluded.interests, hours = excluded.hours;

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
create function pg_temp.sugg() returns jsonb language sql as $$ select public.get_my_pod_suggestions() $$;
-- The names of the suggested Pods, in order.
create function pg_temp.names() returns text language sql as $$
  select coalesce(string_agg(s -> 'pod' ->> 'name', ',' order by o), '') from jsonb_array_elements(pg_temp.sugg() -> 'suggestions') with ordinality x(s, o)
$$;
create function pg_temp.factor(pod text, f text) returns text language sql as $$
  select s -> 'factors' -> f ->> 'result' from jsonb_array_elements(pg_temp.sugg() -> 'suggestions') s where s -> 'pod' ->> 'name' = pod
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------------------------- shape
select ok(not has_table_privilege('authenticated', 'private.suggestion_snapshots', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.suggestion_hides', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.request_suggestions', 'SELECT, INSERT, UPDATE, DELETE'),
  'shape: no direct access to suggestion records');
select ok(not exists (select 1 from unnest(array['get_my_pod_suggestions()', 'hide_pod_suggestion(uuid, text)',
            'request_to_join_from_suggestion(uuid, text, text)', 'get_pod_suggested_requests(uuid)', 'get_my_suggestion_snapshots()']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE'))
          and not has_function_privilege('authenticated', 'private.suggestion_factors(uuid, uuid)', 'EXECUTE'),
  'shape: the five functions are for signed-in members only; the rule set itself is private');

-- ---------------------------------------------------------------------------------------------- set-up
set local role authenticated;
select pg_temp.as_member('1');
insert into ids select 'P1', public.create_pod('Maps for markets', 'Plan and design a market map app with traders.', array['design', 'product'], 4, '3-6', 'weekly');
select public.set_pod_suggestions(pg_temp.id('P1'), true); select public.set_pod_interests(pg_temp.id('P1'), array['local_markets']);
select pg_temp.as_member('3');
insert into ids select 'P2', public.create_pod('Ledger tools', 'Simple bookkeeping tools for small traders.', array['business', 'data'], 4, '6-10', 'weekly');
select public.set_pod_suggestions(pg_temp.id('P2'), true);
insert into ids select 'P4', public.create_pod('Product sprint', 'A short product discovery sprint for a farm co-op.', array['product'], 5, 'gt10', 'weekly');
select public.set_pod_suggestions(pg_temp.id('P4'), true);
select pg_temp.as_member('7');
insert into ids select 'P3', public.create_pod('Closed to suggestions', 'This Pod is not open to suggested members at all.', array['design'], 4, '3-6', 'weekly');

-- B: skills (learn Product, contribute Design, self-assessed Practising in Design), consent on.
select pg_temp.as_member('2');
select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "level": "practising"}, {"skill": "product", "learn": true, "contribute": false}]');
select public.set_matching_consent(true);

-- ------------------------------------------------------------------------------------------ master switch
select is(pg_temp.sugg() ->> 'blocked', 'not_live', 'PE-14: with the master switch OFF, nothing is suggested');
select is(jsonb_array_length(pg_temp.sugg() -> 'suggestions'), 0, '... an empty list');
reset role;
select is((select count(*)::int from private.suggestion_snapshots), 0, '... and nothing is computed or stored');
update private.feature_settings set enabled = true where key = 'pod_suggestions';  -- this transaction only

-- ------------------------------------------------------------------------------------------- consent, rows
set local role authenticated;
select pg_temp.as_member('5');
select is(pg_temp.sugg() ->> 'blocked', 'no_consent', 'PE-3: no consent, no suggestions');
select pg_temp.as_member('2');
select is(pg_temp.names(), '', 'PE-5: with Skills kept private (Only me), nothing is read, so nothing fits');
select public.set_profile_visibility('skills', 'my_pods');
select is(pg_temp.names(), '', 'PE-5: Skills shared with My Pods only is not read either');
select public.set_profile_visibility('skills', 'all_members');
select is(pg_temp.names(), 'Maps for markets,Product sprint',
  'PE-5, PE-8: with Skills shared with all members: P1 (more factors fit) before P4; P2 (no skill fits) and P3 (not open) are not suggested');
select is(pg_temp.factor('Maps for markets', 'learn') || ',' || pg_temp.factor('Maps for markets', 'contribute') || ',' ||
          pg_temp.factor('Maps for markets', 'complementary') || ',' || pg_temp.factor('Maps for markets', 'interests'),
  'fits,fits,fits,fits', 'rules v1: learning, contribution, complementary (cross-skill) and shared interests all fit P1');
select is(pg_temp.factor('Maps for markets', 'commitment'), 'unknown', 'Availability not shared: commitment is "we do not know"');
select public.set_profile_visibility('availability', 'all_members');
select is(pg_temp.factor('Maps for markets', 'commitment') || ',' || pg_temp.factor('Product sprint', 'commitment'), 'fits,none',
  'commitment bands: 3-5 hours fits a 3-6 hour Pod; is not a fit for more than 10 (shown as no reason, never "Mismatch")');
select is(pg_temp.factor('Product sprint', 'complementary'), 'partly', 'complementary: only one side (learning Product) is partly');
select ok(pg_temp.sugg() -> 'suggestions' -> 0 -> 'factors' -> 'development' -> 'modes' ? 'cross_skill'
          and pg_temp.sugg() -> 'suggestions' -> 0 -> 'factors' -> 'development' -> 'modes' ? 'supported_learning',
  'skill development names the collaboration modes (cross-skill, experience-supported learning)');
select is((select l ->> 'self' || '/' || coalesce(l ->> 'reviewed', '-') from jsonb_array_elements(pg_temp.sugg() -> 'suggestions' -> 0 -> 'factors' -> 'development' -> 'levels') l
           where l ->> 'skill' = 'design'), 'practising/-', 'the self-assessed level is shown; the reviewed level only when Skill levels is shared');
select ok(pg_temp.sugg()::text !~* '(score|rank|strong|good match|possible match|mismatch|b1000000-0000-4000-8000-000000000001)',
  'PE-7, PE-10: no score, rank or overall label; no member ids');
select ok(not (pg_temp.sugg() -> 'suggestions' -> 0 -> 'factors' ? 'fits'), 'the count of fitting factors is never returned or stored');
select is(pg_temp.sugg(), pg_temp.sugg(), 'determinism: the same inputs give the same output');
reset role;
select is((select count(*)::int from private.suggestion_snapshots where member_id = 'b1000000-0000-4000-8000-000000000002'), 2,
  'PE-11: each suggestion shown is stored once a day (rules v1), however often the page is viewed');
select is((select string_agg(distinct rules_version, ',') from private.suggestion_snapshots), 'v1', 'the rules version is recorded');

-- ---------------------------------------------------------------------------------- beginners (PE-13)
set local role authenticated;
select pg_temp.as_member('5');
select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "level": "exploring"}, {"skill": "product", "learn": true, "contribute": false, "level": "exploring"}]');
select public.set_profile_visibility('skills', 'all_members');
select public.set_matching_consent(true);
insert into snap select 'E', pg_temp.sugg();
select pg_temp.as_member('6');
select public.save_my_skills('[{"skill": "design", "learn": false, "contribute": true, "level": "demonstrated"}, {"skill": "product", "learn": true, "contribute": false, "level": "demonstrated"}]');
select public.set_profile_visibility('skills', 'all_members');
select public.set_matching_consent(true);
insert into snap select 'F', pg_temp.sugg();
select is((select string_agg(s -> 'pod' ->> 'name', ',' order by o) from snap, jsonb_array_elements(j -> 'suggestions') with ordinality x(s, o) where label = 'E'),
          (select string_agg(s -> 'pod' ->> 'name', ',' order by o) from snap, jsonb_array_elements(j -> 'suggestions') with ordinality x(s, o) where label = 'F'),
  'PE-13: an Exploring member and a Demonstrated member with the same choices get the same Pods in the same order');
select is((select (j -> 'suggestions' -> 0 -> 'factors') - 'development' from snap where label = 'E'),
          (select (j -> 'suggestions' -> 0 -> 'factors') - 'development' from snap where label = 'F'),
  'PE-13: and the same results on every factor (levels only change the explanation)');

-- ----------------------------------------------------------------------------------- hides and blocks
select pg_temp.as_member('2');
select throws_ok(format($$select public.hide_pod_suggestion('%s', 'boring')$$, pg_temp.id('P4')), '22023', null, '"Not for me" reasons are from the list');
select lives_ok(format($$select public.hide_pod_suggestion('%s', 'time')$$, pg_temp.id('P4')), '"Not for me" hides a Pod');
select is(pg_temp.names(), 'Maps for markets', '... for 90 days');
reset role;
insert into private.blocks (blocker_id, blocked_id) values ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
set local role authenticated;
select pg_temp.as_member('2');
select is(pg_temp.names(), '', 'PE-12: a block between the member and anyone in the Pod (either way) removes the Pod');
reset role;
delete from private.blocks where blocker_id = 'b1000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------------- mutual acceptance (PE-9)
set local role authenticated;
select pg_temp.as_member('2');
select throws_ok(format($$select public.request_to_join_from_suggestion('%s', null, 'learner')$$, pg_temp.id('P2')), 'P0002', null,
  'only a Pod that was suggested can be asked "from a suggestion"');
insert into ids select 'req', public.request_to_join_from_suggestion(pg_temp.id('P1'), 'I map markets.', 'learner');
reset role;
select is(private.is_pod_member(pg_temp.id('P1'), 'b1000000-0000-4000-8000-000000000002'), false, 'PE-9: asking never makes anyone a member');
set local role authenticated;
select pg_temp.as_member('2');
select is(pg_temp.names(), '', 'a Pod with a pending request is no longer suggested');
select pg_temp.as_member('1');
select is(public.get_pod_suggested_requests(pg_temp.id('P1')) -> (pg_temp.id('req')::text) -> 'factors' -> 'learn' ->> 'result', 'fits',
  'PE-9: the Founder sees the request tagged, with the reasons the member saw');
select pg_temp.as_member('2');
select throws_ok(format($$select public.get_pod_suggested_requests('%s')$$, pg_temp.id('P1')), 'P0002', null, 'nobody else sees them');
select pg_temp.as_member('1');
select public.decide_request(pg_temp.id('req'), false);
select pg_temp.as_member('2');
select is(pg_temp.names(), '', 'a Pod that declined the member is not suggested again');
reset role;
select is((select count(*)::int from audit.events where action = 'suggestion.accepted' and subject_member_id = 'b1000000-0000-4000-8000-000000000002'), 1,
  'asking from a suggestion is audited');

-- ------------------------------------------------------------------------------------- limits and setup
insert into private.matching_consent (member_id, given) values ('b1000000-0000-4000-8000-000000000004', true);
set local role authenticated;
select pg_temp.as_member('4');
select is(pg_temp.sugg() ->> 'blocked', 'setup', 'a member still onboarding gets no suggestions');
select pg_temp.as_member('3');
select public.set_matching_consent(true);
select is(pg_temp.sugg() ->> 'blocked', 'limits', 'PE-12, PE-15: a member at the 2-Pod limit gets no suggestions');

-- --------------------------------------------------------------------------------------- withdrawal
select pg_temp.as_member('2');
select public.set_matching_consent(false);
reset role;
select is((select count(*)::int from private.suggestion_snapshots where member_id = 'b1000000-0000-4000-8000-000000000002')
        + (select count(*)::int from private.suggestion_hides where member_id = 'b1000000-0000-4000-8000-000000000002'), 0,
  'PE-3, PE-11: turning suggestions off deletes the member''s stored suggestions and hides');
select is((select count(*)::int from private.request_suggestions where request_id = pg_temp.id('req')), 1,
  'a request already sent keeps its reasons (the Founder''s record)');
set local role authenticated;
select pg_temp.as_member('2');
select is(pg_temp.sugg() ->> 'blocked', 'no_consent', 'and nothing is suggested');
select throws_ok(format($$select public.request_to_join_from_suggestion('%s', null, 'learner')$$, pg_temp.id('P4')), '55000', null,
  'nor can anyone ask from a suggestion');

-- ------------------------------------------------------------------------------- switch off, deletion
select pg_temp.as_member('6');
select ok(jsonb_array_length(public.get_my_suggestion_snapshots()) > 0, 'a member can see their own stored suggestions');
reset role;
update private.feature_settings set enabled = false where key = 'pod_suggestions';
set local role authenticated;
select pg_temp.as_member('6');
select is(pg_temp.sugg() ->> 'blocked', 'not_live', 'switching off again stops everything at once');
reset role;
delete from auth.users where id = 'b1000000-0000-4000-8000-000000000006';
select is((select count(*)::int from private.suggestion_snapshots where member_id = 'b1000000-0000-4000-8000-000000000006'), 0,
  'R-26: stored suggestions leave with the account');

select * from finish();
rollback;
