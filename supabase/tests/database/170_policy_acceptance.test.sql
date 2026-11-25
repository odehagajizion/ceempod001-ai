-- L2: sign-up declarations and policy acceptance (20261206120000). One transaction, rolled back: the policy
-- versions "published" here are test rows and disappear with the rollback. A (…0001) is onboarded; B (…0002) is
-- another member; D (…0004) has not finished onboarding and, for one check, has an unconfirmed email.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(33);

update public.members set onboarding_completed_at = now() where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');
update public.members set onboarding_completed_at = null where id = 'b1000000-0000-4000-8000-000000000004';
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000004', 'Dayo')
on conflict (member_id) do update set display_name = excluded.display_name;

create function pg_temp.as_member(n text) returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"aal1"}', n), true)
$$;
create function pg_temp.publish(p text, v text, eff int, action boolean) returns void language sql as $$
  insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
  values (p, v, current_date + eff - 1, current_date + eff, encode(extensions.digest(p || v, 'sha256'), 'hex'), action)
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ------------------------------------------------------------------------------------------------- shape
select ok(not has_table_privilege('authenticated', 'private.policy_publications', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'private.policy_publications', 'SELECT')
          and not has_table_privilege('service_role', 'private.policy_publications', 'INSERT'),
  'shape: published versions are not readable or writable by any API role');
select ok(has_table_privilege('authenticated', 'public.policy_acceptances', 'SELECT')
          and not has_table_privilege('authenticated', 'public.policy_acceptances', 'INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'public.policy_acceptances', 'SELECT'),
  'shape: members may only read acceptances; nobody writes them directly');
select ok(has_function_privilege('authenticated', 'public.record_policy_declarations(boolean, boolean, boolean, text, text, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.record_policy_declarations(boolean, boolean, boolean, text, text, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.get_my_policy_status()', 'EXECUTE'),
  'shape: only signed-in members call the declaration functions');

-- ------------------------------------------------------------------------------- nothing published: closed
set local role authenticated;
select pg_temp.as_member('1');
select is(public.get_my_policy_status() -> 'open', 'false'::jsonb, 'closed: nothing is published, nothing can be declared');
select throws_ok($$select public.record_policy_declarations(true, true, true, '1.0', '1.0', '1.0')$$, '55000', null,
  'fail closed: declarations are refused while the policies are not published');
select lives_ok($$select public.create_goal('Write clearly', 'writing', null)$$,
  'closed: member actions are not blocked while there is nothing to declare');
reset role;

-- ---------------------------------------------------------------------------- publish terms, privacy, age
select pg_temp.publish('terms', '1.0', -3, true);
select pg_temp.publish('privacy', '1.0', -3, false);
select pg_temp.publish('age_eligibility', '1.0', -3, false);
select is((select private.declarations_open()), true, 'open: terms, privacy and age are all in force');
select throws_ok($$select pg_temp.publish('data_retention', '1.0', 0, false); update private.policy_publications set member_action_required = false where policy_id = 'terms'$$,
  '42501', null, 'published versions never change');

set local role authenticated;
select pg_temp.as_member('1');
select is(public.get_my_policy_status() -> 'pending', '["terms", "privacy", "age_eligibility"]'::jsonb,
  'an existing member has not declared yet: all three are pending');
select throws_ok($$select public.create_goal('Another goal', 'writing', null)$$, '55000', 'confirm the current policy declarations first',
  'server side: member actions are refused until the declarations are made');
select throws_ok($$select public.record_policy_declarations(false, true, true, '1.0', '1.0', '1.0')$$, '22023', null,
  'the age declaration must be ticked');
select throws_ok($$select public.record_policy_declarations(true, false, true, '1.0', '1.0', '1.0')$$, '22023', null,
  'the Terms agreement must be ticked');
select throws_ok($$select public.record_policy_declarations(true, true, null, '1.0', '1.0', '1.0')$$, '22023', null,
  'the Privacy acknowledgement must be ticked');
select throws_ok($$select public.record_policy_declarations(true, true, true, '0.9', '1.0', '1.0')$$, '22023', null,
  'a version other than the one in force is refused (the page must be reloaded)');
select lives_ok($$select public.record_policy_declarations(true, true, true, '1.0', '1.0', '1.0')$$,
  'the three declarations are recorded');
select is((select string_agg(policy_id || '/' || version || '/' || declaration || '/' || kind || '/' || source, ', ' order by policy_id)
           from public.policy_acceptances where member_id = 'b1000000-0000-4000-8000-000000000001'),
  'age_eligibility/1.0/age_18_plus/accepted/signup, privacy/1.0/privacy_acknowledgement/acknowledged/signup, terms/1.0/terms_agreement/accepted/signup',
  'three distinct records: age declaration, Terms agreement, Privacy acknowledgement (never one generic consent)');
select is(public.get_my_policy_status() -> 'pending', '[]'::jsonb, 'nothing is pending afterwards');
select lives_ok($$select public.close_goal((select id from public.learning_goals where status = 'active'), 'finished')$$,
  'member actions work again');
select lives_ok($$select public.record_policy_declarations(true, true, true, '1.0', '1.0', '1.0')$$,
  'declaring again for the same versions changes nothing');
select is((select count(*)::int from public.policy_acceptances where member_id = 'b1000000-0000-4000-8000-000000000001'), 3,
  '... no duplicate records');
select pg_temp.as_member('2');
select is((select count(*)::int from public.policy_acceptances), 0, 'RLS: a member reads only their own records');
select throws_ok($$insert into public.policy_acceptances (member_id, policy_id, version, declaration, kind, source, content_sha256)
                   values ('b1000000-0000-4000-8000-000000000002', 'terms', '1.0', 'terms_agreement', 'accepted', 'signup', repeat('a', 64))$$,
  '42501', null, 'no member can write a record directly');
reset role;

select is((select content_sha256 from public.policy_acceptances where member_id = 'b1000000-0000-4000-8000-000000000001' and policy_id = 'terms'),
  encode(extensions.digest('terms1.0', 'sha256'), 'hex'), 'each record keeps the SHA-256 of the exact text published');
select throws_ok($$update public.policy_acceptances set source = 'reacceptance' where member_id = 'b1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'records never change, even for the database owner');
select throws_ok($$delete from public.policy_acceptances where member_id = 'b1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'records are never deleted (except with the account)');
select is((select count(*)::int from audit.events where action = 'policy.declared' and subject_member_id = 'b1000000-0000-4000-8000-000000000001'), 2,
  'each declaration is audited (versions only)');

-- -------------------------------------------------------------------- a clarification, then a material change
select pg_temp.publish('terms', '1.1', -2, false);
set local role authenticated;
select pg_temp.as_member('1');
select is(public.get_my_policy_status() -> 'pending', '[]'::jsonb,
  'a clarification (no member action required) does not force anyone to declare again');
reset role;
select pg_temp.publish('terms', '1.2', -1, true);
set local role authenticated;
select pg_temp.as_member('1');
select is(public.get_my_policy_status() -> 'pending', '["terms"]'::jsonb,
  'a material change (member action required) asks for the Terms again, and only the Terms');
select throws_ok($$select public.create_goal('Third goal', 'writing', null)$$, '55000', null,
  '... and member actions wait for it');
select lives_ok($$select public.record_policy_declarations(true, true, true, '1.2', '1.0', '1.0')$$,
  'the member agrees to the new Terms');
select is((select string_agg(version || '/' || source, ', ' order by recorded_at) from public.policy_acceptances where policy_id = 'terms'),
  '1.0/signup, 1.2/reacceptance', 'history: the earlier agreement stays; the new one is a re-acceptance');

-- --------------------------------------------------------------------------------- onboarding and email
select pg_temp.as_member('4');
select throws_ok($$select public.complete_onboarding('draft-1', 'Africa/Lagos')$$, '22023', 'the sign-up declarations must be made first',
  'onboarding cannot finish without the declarations once policies are published');
reset role;
update auth.users set email_confirmed_at = null where id = 'b1000000-0000-4000-8000-000000000004';
set local role authenticated;
select pg_temp.as_member('4');
select throws_ok($$select public.record_policy_declarations(true, true, true, '1.2', '1.0', '1.0')$$, '42501', 'confirm your email address first',
  'declarations are recorded only after the email address is confirmed');
reset role;

select * from finish();
rollback;
