-- R1: registration (20261216120000). One transaction, rolled back: the accounts and the policy versions "published"
-- here are test rows and disappear with the rollback. U1 to U4 are new identities; A (…0001) is a fixture account.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(46);

create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('d1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act_as(who uuid, aal text default 'aal1', extra jsonb default '{}') returns void language sql as $$
  select set_config('request.jwt.claims',
    (jsonb_build_object('sub', who, 'role', 'authenticated', 'aal', aal) || extra)::text, true)
$$;
create function pg_temp.publish(p text, v text) returns void language sql as $$
  insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
  values (p, v, current_date - 1, current_date - 1, encode(extensions.digest(p || v, 'sha256'), 'hex'), true)
$$;
create function pg_temp.organisation(change jsonb default '{}') returns jsonb language sql immutable as $$
  select '{"name": "Example Works", "category": "ngo", "official_email": "Office@Example.org",
           "contact_position": "Programme lead", "website": "https://example.org",
           "description": "We run practical projects."}'::jsonb || change
$$;
-- complete_registration with everything ticked, unless told otherwise.
create function pg_temp.register(category text, organisation jsonb default null, full_name text default 'Ada Example',
                                 age boolean default true, terms boolean default true, version text default '1.0')
  returns text language sql as $$
  select public.complete_registration(category, full_name, age, terms, true, version, '1.0', '1.0', organisation)
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------- members only after confirmation
insert into auth.users (id, email, aud, role, raw_user_meta_data, raw_app_meta_data) values
  (pg_temp.uid(1), 'r1.one@review.test', 'authenticated', 'authenticated',
   '{"role": "guild_lead", "account_category": "organisation", "email_verified": true}', '{}');
select is((select count(*)::int from public.members where id = pg_temp.uid(1)), 0, 'unconfirmed: no member row');
select is((select count(*)::int from public.profiles where member_id = pg_temp.uid(1)), 0, 'unconfirmed: no profile row');
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"name": "x"}' where id = pg_temp.uid(1);
select is((select count(*)::int from public.members where id = pg_temp.uid(1)), 0, 'unconfirmed: changing other fields creates nothing');

select pg_temp.publish('terms', '1.0');
select pg_temp.publish('privacy', '1.0');
select pg_temp.publish('age_eligibility', '1.0');

set local role authenticated;
select pg_temp.act_as(pg_temp.uid(1));
select throws_ok($$select pg_temp.register('individual')$$, '42501', 'confirm your email address first',
  'unconfirmed: registration is refused, even with a session');
select throws_ok($$select public.save_onboarding_step(2, '{"experience": null}')$$, '42501', null, 'unconfirmed: onboarding is refused');
select is((select count(*)::int from public.members), 0, 'unconfirmed: reads nothing');
reset role;

update auth.users set email_confirmed_at = now() where id = pg_temp.uid(1);
select is((select count(*)::int from public.members where id = pg_temp.uid(1)), 1, 'confirmed: one member row');
select is((select count(*)::int from public.profiles where member_id = pg_temp.uid(1)), 1, 'confirmed: one profile row');
update auth.users set email_confirmed_at = null where id = pg_temp.uid(1);
update auth.users set email_confirmed_at = now() where id = pg_temp.uid(1);
select is((select count(*)::int from public.members where id = pg_temp.uid(1)), 1, 'confirmed again: still one member row');
select is((select account_category from public.members where id = pg_temp.uid(1)), null, 'the category in user metadata is ignored');
insert into auth.users (id, email, aud, role, email_confirmed_at)
select pg_temp.uid(n), format('r1.%s@review.test', n), 'authenticated', 'authenticated', now() from generate_series(2, 4) n;
select is((select count(*)::int from public.members where id in (pg_temp.uid(2), pg_temp.uid(3), pg_temp.uid(4))), 3,
  'an identity that arrives confirmed (a provider that vouches for the address) gets its member row at once');

-- ------------------------------------------------------------------------------------------------- individual
set local role authenticated;
select pg_temp.act_as(pg_temp.uid(1));
select throws_ok($$select pg_temp.register('administrator')$$, '22023', null, 'an unknown category is refused');
select throws_ok($$select pg_temp.register(null)$$, '22023', null, 'a missing category is refused');
select throws_ok($$select pg_temp.register('individual', full_name => '  ')$$, '22023', null, 'a full name is required');
select throws_ok($$select pg_temp.register('individual', age => false)$$, '22023', null, 'without the 18+ declaration nothing is activated');
select throws_ok($$select pg_temp.register('individual', terms => null)$$, '22023', null, 'without the Terms nothing is activated');
select throws_ok($$select pg_temp.register('individual', version => '0.9')$$, '22023', null, 'a version not in force is refused');
select throws_ok($$select pg_temp.register('individual', organisation => pg_temp.organisation())$$, '22023', null,
  'an individual cannot slip in an organisation');
select is((select account_category from public.members), null, 'every refusal left the category unset');
select is((select count(*)::int from public.policy_acceptances), 0, '... and recorded no declaration');
select is(pg_temp.register('individual'), 'individual', 'an individual registers');
select is((select account_category || '/' || full_name from public.members), 'individual/Ada Example', 'the category and the private full name are stored');
select is((select display_name from public.profiles), null, 'the full name is never used as the display name');
select is((select count(*)::int from public.policy_acceptances), 3, 'the three declarations are recorded');
select is(pg_temp.register('organisation', pg_temp.organisation()), 'individual', 'a repeated call returns the first category');
select is((select count(*)::int from public.organisation_registrations), 0, '... and changes nothing');
select throws_ok($$update public.members set account_category = 'organisation'$$, '42501', null, 'no one can change their own category');
select is((select authz.has_role('guild_lead') or authz.has_role('reviewer')), false, 'registering gives no role, whatever the metadata says');
reset role;
select throws_ok(format($$update public.members set account_category = 'organisation' where id = %L$$, pg_temp.uid(1)), '42501',
  'the account category is set once', 'not even a database function can change it later');
select is((select count(*)::int from audit.events where action = 'registration.completed' and subject_member_id = pg_temp.uid(1)), 1,
  'registration is audited once');

-- ----------------------------------------------------------------------------------------------- organisation
set local role authenticated;
select pg_temp.act_as(pg_temp.uid(2));
select throws_ok($$select pg_temp.register('organisation')$$, '22023', null, 'an organisation needs its details');
select throws_ok($$select pg_temp.register('organisation', pg_temp.organisation('{"category": "government"}'))$$, '23514', null,
  'an invalid organisation category is refused');
select throws_ok($$select pg_temp.register('organisation', pg_temp.organisation('{"status": "approved"}'))$$, '22023', null,
  'a submitted approval status is refused');
select throws_ok($$select pg_temp.register('organisation', pg_temp.organisation('{"name": null}'))$$, '23502', null, 'a name is required');
select is((select account_category from public.members), null, 'a refused organisation leaves the account unregistered (all or nothing)');
select is(pg_temp.register('organisation', pg_temp.organisation()), 'organisation', 'an organisation registers');
select is((select status || '/' || category || '/' || official_email from public.organisation_registrations), 'pending/ngo/office@example.org',
  'it is pending, with its address in lower case');
select is(pg_temp.register('organisation', pg_temp.organisation()), 'organisation', 'a repeated callback changes nothing');
select is((select count(*)::int from public.organisation_registrations), 1, '... and files no second registration');
select throws_ok($$update public.organisation_registrations set status = 'approved'$$, '42501', null, 'the registrant cannot approve it');
select throws_ok($$select public.create_pod('Pod', 'A purpose long enough to be accepted here.', '{writing}', 4, null, 'weekly', null)$$, '55000', null,
  'a pending organisation cannot start a project');
select pg_temp.act_as(pg_temp.uid(3));
select is((select count(*)::int from public.organisation_registrations), 0, 'another member cannot read it');
reset role;
select throws_ok($$update public.organisation_registrations set status = 'approved'$$, '42501',
  'organisation registrations cannot change: there is no approval process yet', 'nobody can approve it: there is no approval process yet');
select ok(not has_table_privilege('anon', 'public.organisation_registrations', 'SELECT')
          and not has_table_privilege('authenticated', 'public.organisation_registrations', 'INSERT, UPDATE, DELETE')
          and not has_table_privilege('service_role', 'public.organisation_registrations', 'UPDATE')
          and not has_function_privilege('anon', 'public.complete_registration(text, text, boolean, boolean, boolean, text, text, text, jsonb)', 'EXECUTE'),
  'shape: read own rows only; visitors cannot register');
select lives_ok(format('delete from auth.users where id = %L', pg_temp.uid(2)), 'deleting the account works');
select is((select count(*)::int from public.organisation_registrations where member_id = pg_temp.uid(2)), 0, '... and takes its registration with it');

select * from finish();
rollback;
