-- E3a: consent for Pod suggestions (20261206120000; E3 spec v1 PE-3, PE-4, PE-6, PE-14 and §7). One transaction,
-- rolled back: the Auth user deleted here comes back.
-- A (…0001) Founder of Pod p1; B (…0002) joins p1; C (…0003) is outside it; D (…0004) has not finished onboarding;
-- G (…0008) starts and closes Pod p2; H (…0010) gives consent and then deletes the account.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(46);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

-- ------------------------------------------------------------------------------------------- set-up (owner)
update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000008', 'b1000000-0000-4000-8000-000000000010');
update public.members set onboarding_completed_at = null where id = 'b1000000-0000-4000-8000-000000000004';

create function pg_temp.as_(who text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-0000000000%s","role":"authenticated","aal":"aal1"}', who), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------------------------- shape
select ok(not has_table_privilege('authenticated', 'private.matching_consent', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.feature_settings', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'private.matching_consent', 'SELECT')
          and not has_table_privilege('anon', 'private.feature_settings', 'SELECT')
          and not has_table_privilege('service_role', 'private.matching_consent', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'private.feature_settings', 'SELECT, INSERT, UPDATE, DELETE'),
  'shape: no direct reads or writes on consent or feature settings for any API role');
select ok(not exists (select 1 from unnest(array['set_matching_consent(boolean)', 'get_my_matching_consent()',
            'set_pod_suggestions(uuid, boolean)', 'set_pod_interests(uuid, text[])']) f
          where has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('service_role', 'public.' || f, 'EXECUTE')
             or not has_function_privilege('authenticated', 'public.' || f, 'EXECUTE')),
  'shape: the four E3a functions are for signed-in members only');
select ok(not exists (select 1 from unnest(array['private.matching_consent_on(uuid)', 'private.feature_enabled(text)',
            'private.my_founded_pod(uuid)', 'private.matching_consent_rules()', 'private.feature_settings_rules()']) f
          where has_function_privilege('authenticated', f, 'EXECUTE') or has_function_privilege('anon', f, 'EXECUTE')
             or has_function_privilege('service_role', f, 'EXECUTE')),
  'shape: the E3a helpers are not callable through the API');
select is((select string_agg(key || '=' || enabled::text, ',') from private.feature_settings), 'pod_suggestions=false',
  'PE-14: the master switch exists and is off');
select ok(not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
                      and proname ~ '(feature|switch|pod_suggestions_live|enable_suggestions)'),
  'PE-14: no API function can turn suggestions on');

-- ------------------------------------------------------------------------------------- member consent (PE-3)
set local role authenticated;
select pg_temp.as_('01');
select is(public.get_my_matching_consent(), '{"on": false, "changed_at": null, "suggestions_live": false}'::jsonb,
  'PE-3: consent is off by default, never changed, and suggestions are not live');
select pg_temp.as_('04');
select throws_ok($$select public.set_matching_consent(true)$$, '55000', null,
  'PE-3: a member who has not finished onboarding cannot give consent');
select pg_temp.as_('01');
select throws_ok($$select public.set_matching_consent(null)$$, '22023', null, 'PE-3: the choice is on or off');
select is(public.set_matching_consent(true) ->> 'on', 'true', 'PE-3: A turns Pod suggestions on');
select ok((public.get_my_matching_consent() ->> 'changed_at') is not null, 'PE-3: the date of the choice is kept');
select is(public.set_matching_consent(true) ->> 'on', 'true', 'PE-3: saving the same choice again is accepted');
select is(public.set_matching_consent(false) ->> 'on', 'false', 'PE-3: A withdraws; it takes effect at once');
select pg_temp.as_('02');
select is(public.get_my_matching_consent() ->> 'on', 'false', 'PE-3: one member''s consent says nothing about another''s');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$select public.get_my_matching_consent()$$, '42501', null, 'PE-3: signed out, there is no consent to read');
reset role;

select is((select string_agg(given::text, ',' order by at, id) from private.matching_consent
           where member_id = 'b1000000-0000-4000-8000-000000000001'), 'true,false',
  'PE-3: the history has one row per change (the repeated "on" added nothing), and the latest row wins');
select is((select string_agg(action, ',' order by action) from audit.events where action like 'matching.%'),
  'matching.consent_given,matching.consent_withdrawn', 'PE-3: giving and withdrawing are audited, once each');
select throws_ok($$update private.matching_consent set given = true$$, '42501', null, 'PE-3: consent history never changes');
select throws_ok($$delete from private.matching_consent$$, '42501', null, 'PE-3: ... and is never deleted directly');

-- -------------------------------------------------------------------------------- Pod consent and interests
set local role authenticated;
select pg_temp.as_('01');
insert into ids select 'p1', public.create_pod('Maps', 'Build a city map app for screen readers.', array['design', 'research'], 4, '3-6', 'weekly', 'builder');
select pg_temp.as_('02');
insert into ids select 'r1', public.request_to_join(pg_temp.id('p1'), null, 'learner');
select pg_temp.as_('01');
select public.decide_request(pg_temp.id('r1'), true);

select is(public.get_pod(pg_temp.id('p1')) -> 'open_to_suggestions', 'false'::jsonb, 'PE-4: a new Pod is not open to suggestions');
select is(public.get_pod(pg_temp.id('p1')) -> 'interests', '[]'::jsonb, 'PE-6: a new Pod has no interests');
select pg_temp.as_('02');
select is(public.get_pod(pg_temp.id('p1')) -> 'open_to_suggestions', 'null'::jsonb, 'PE-4: only the Founder sees the Pod''s setting');
select throws_ok(format($$select public.set_pod_suggestions('%s', true)$$, pg_temp.id('p1')), '42501', null,
  'PE-4: a member who is not the Founder cannot change it');
select throws_ok(format($$select public.set_pod_interests('%s', array['health'])$$, pg_temp.id('p1')), '42501', null,
  'PE-6: ... nor the Pod''s interests');
select pg_temp.as_('03');
select throws_ok(format($$select public.set_pod_suggestions('%s', true)$$, pg_temp.id('p1')), 'P0002', null,
  'R-20: someone outside the Pod gets "not found"');
select throws_ok($$select public.set_pod_suggestions('00000000-0000-4000-8000-0000000000ff', true)$$, 'P0002', null,
  'R-20: ... the same answer as for no Pod at all');

select pg_temp.as_('01');
select throws_ok(format($$select public.set_pod_suggestions('%s', null)$$, pg_temp.id('p1')), '22023', null, 'PE-4: the choice is on or off');
select lives_ok(format($$select public.set_pod_suggestions('%s', true)$$, pg_temp.id('p1')), 'PE-4: the Founder opens the Pod to suggestions');
select lives_ok(format($$select public.set_pod_suggestions('%s', true)$$, pg_temp.id('p1')), 'PE-4: saving the same choice again is accepted');
select is(public.get_pod(pg_temp.id('p1')) -> 'open_to_suggestions', 'true'::jsonb, 'PE-4: the Founder sees it is open');
select ok(not exists (select 1 from jsonb_array_elements(public.list_open_pods()) c where c ? 'open_to_suggestions'),
  'PE-4: the setting is not on the public Pod card');

select lives_ok(format($$select public.set_pod_interests('%s', array['health', 'farming'])$$, pg_temp.id('p1')),
  'PE-6: the Founder sets two interests');
select is((select c -> 'interests' from jsonb_array_elements(public.list_open_pods()) c where (c ->> 'pod_id')::uuid = pg_temp.id('p1')),
  '["health", "farming"]'::jsonb, 'PE-5, PE-6: the interests are on the public Pod card');
select throws_ok(format($$select public.set_pod_interests('%s', array['health', 'farming', 'climate'])$$, pg_temp.id('p1')), '23514', null,
  'PE-6: at most 2 interests');
select throws_ok(format($$select public.set_pod_interests('%s', array['space'])$$, pg_temp.id('p1')), '23514', null,
  'PE-6: only interests from the list');
select throws_ok(format($$select public.set_pod_interests('%s', array['health', 'health'])$$, pg_temp.id('p1')), '23514', null,
  'PE-6: no repeated interest');
select lives_ok(format($$select public.set_pod_interests('%s', null)$$, pg_temp.id('p1')), 'PE-6: the Founder clears the interests');
select is(public.get_pod(pg_temp.id('p1')) -> 'interests', '[]'::jsonb, 'PE-6: ... and the card shows none');

select pg_temp.as_('08');
insert into ids select 'p2', public.create_pod('Seeds', 'Plan a seed library for the neighbourhood school.', array['writing'], 3, 'lt3', 'async', 'builder');
select public.close_pod(pg_temp.id('p2'));
select throws_ok(format($$select public.set_pod_suggestions('%s', true)$$, pg_temp.id('p2')), 'P0002', null,
  'PE-4: a closed Pod (the Founder has left it) cannot be changed');

-- ---------------------------------------------------------------------------------------------- audit
select pg_temp.as_('01');
select is((select actor || ' ' || details::text from public.access_log_entries where action = 'matching.consent_given'),
  'you {}', 'PE-3: A''s access log shows the consent as their own step, with no details');
select ok((select count(*) from public.access_log_entries where action in ('pod.suggestions_changed', 'pod.interests_changed')) = 3
          and exists (select 1 from public.access_log_entries where action = 'pod.suggestions_changed' and details = '{"open": true}')
          and exists (select 1 from public.access_log_entries where action = 'pod.interests_changed' and details = '{"interests": ["health", "farming"]}')
          and exists (select 1 from public.access_log_entries where action = 'pod.interests_changed' and details = '{"interests": []}'),
  'PE-4, PE-6: each real change is logged once (repeats and refusals are not), with only the new value');
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
reset role;

-- --------------------------------------------------------------------------------------- master switch
update private.feature_settings set enabled = true where key = 'pod_suggestions';
select is((select coalesce(actor_id::text, 'system') || ' ' || metadata::text from audit.events where action = 'feature.switched'),
  'system {"key": "pod_suggestions", "enabled": true}', 'PE-14: a change to the master switch is recorded');
set local role authenticated;
select pg_temp.as_('01');
select is(public.get_my_matching_consent() ->> 'suggestions_live', 'true', 'PE-14: members can see whether suggestions are live');
reset role;
select throws_ok($$delete from private.feature_settings$$, '42501', null, 'PE-14: the master switch is never removed');
select throws_ok($$insert into private.feature_settings (key) values ('anything_else')$$, '23514', null,
  'PE-14: only named settings exist');

-- -------------------------------------------------------------------------------------- account deletion
set local role authenticated;
select pg_temp.as_('10');
select public.set_matching_consent(true);
reset role;
select lives_ok($$delete from auth.users where id = 'b1000000-0000-4000-8000-000000000010'$$,
  'R-26: an account with consent history can be deleted');
select is((select count(*)::int from private.matching_consent where member_id = 'b1000000-0000-4000-8000-000000000010'), 0,
  'R-26: the consent history goes with the account');

select * from finish();
rollback;
