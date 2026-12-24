-- P1: the joining fee (20261217120000). One transaction, rolled back. U1 and U2 are new individuals, U3 registers an
-- organisation, U4 has not registered. A (b1…0001) stands for a member who finished onboarding before the fee.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(60);

create function pg_temp.uid(n int) returns uuid language sql immutable as $$
  select ('d2000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act_as(who uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', who, 'role', 'authenticated', 'aal', 'aal1')::text, true)
$$;
create function pg_temp.key() returns text language sql immutable as $$ select 'pgtap-only-signing-key-0123456789abcdef' $$;
-- The app server's signature over exactly these facts.
create function pg_temp.sign(ref text, amount bigint, currency text, mode text, provider text, at bigint, key text default pg_temp.key())
  returns text language sql as $$
  select encode(extensions.hmac(concat_ws('|', 'v1', ref, amount, currency, mode, provider, at), key, 'sha256'), 'hex')
$$;
create function pg_temp.confirm(ref text, provider text, amount bigint default 200000, mode text default 'test') returns text language sql as $$
  select public.confirm_joining_payment(ref, amount, 'NGN', mode, provider, 1797500000,
                                        pg_temp.sign(ref, amount, 'NGN', mode, provider, 1797500000))
$$;
create temp table refs (label text primary key, reference text not null);
grant select, insert on refs to authenticated;
create function pg_temp.ref(l text) returns text language sql as $$ select reference from refs where label = l $$;
-- Starts a payment as the app does: after checking every unfinished one.
create function pg_temp.start() returns text language plpgsql as $$
begin
  return public.start_joining_payment(array(select jsonb_array_elements_text(public.get_my_joining_fee() -> 'open'))) ->> 'reference';
end $$;
create function pg_temp.start_times(n int) returns void language plpgsql as $$
begin
  for i in 1..n loop perform pg_temp.start(); end loop;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, email, aud, role, email_confirmed_at)
select pg_temp.uid(n), format('p1.%s@review.test', n), 'authenticated', 'authenticated', now() from generate_series(1, 4) n;
update public.members set account_category = 'individual' where id in (pg_temp.uid(1), pg_temp.uid(2));
update public.members set account_category = 'organisation' where id = pg_temp.uid(3);
update public.profiles set display_name = 'Payer' where member_id in (pg_temp.uid(1), pg_temp.uid(2), pg_temp.uid(3));
update public.members set onboarding_completed_at = now() where id = 'b1000000-0000-4000-8000-000000000001';
-- Onboarding needs published, declared policies whatever the fee (20261217130000): test versions, rolled back.
insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
select p, '1.0', current_date - 2, current_date - 1, repeat('a', 64), true from unnest(array['terms', 'privacy', 'age_eligibility']) p;
insert into public.policy_acceptances (member_id, policy_id, version, declaration, kind, source, content_sha256)
select m.id, p.policy_id, p.version, private.declaration_for(p.policy_id),
       case when p.policy_id = 'privacy' then 'acknowledged' else 'accepted' end, 'signup', p.content_sha256
from public.members m cross join private.policy_publications p where m.id in (select pg_temp.uid(n) from generate_series(1, 4) n);

-- ------------------------------------------------------------------------------------------- shape, and off
select ok(not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['private.joining_fee_settings', 'private.joining_payments']) t
                      where has_table_privilege(r, t, 'SELECT, INSERT, UPDATE, DELETE')),
  'shape: no API role reads or writes the settings (which hold the signing key) or the payments');
select ok(not exists (select 1 from unnest(array['get_my_joining_fee()', 'start_joining_payment(text[])', 'confirm_joining_payment(text, bigint, text, text, text, bigint, text)']) f
                      where has_function_privilege('anon', 'public.' || f, 'EXECUTE')), 'shape: visitors cannot call the functions');
select is((select enabled::text || ' ' || amount_kobo || ' ' || mode || ' ' || coalesce(signing_key, 'no key') from private.joining_fee_settings),
  'false 200000 test no key', 'as applied: off, NGN 2,000, test mode, no key');
select is((select count(*)::int from information_schema.columns where table_schema = 'private' and table_name = 'joining_payments'
           and column_name ~ 'card|bank|email|name|pan|cvv'), 0, 'shape: no card, bank, name or email is stored');

select is(pg_temp.sign('ceempod-0123456789abcdef0123456789abcdef', 10000, 'NGN', 'test', '77', 1797500000),
  '9da36bc6c51e1435bf1a9a7e436b30e43ea43049edfc2561f35fc274635ed3fd',
  'the database and the app compute the same signature (tests/unit/payments.test.ts checks the same value)');

set local role authenticated;
select pg_temp.act_as(pg_temp.uid(1));
select is(public.get_my_joining_fee() ->> 'required', 'false', 'off: no fee is asked for');
select throws_ok($$select public.start_joining_payment()$$, '55000', 'there is no joining fee to pay', 'off: no payment can start');
select pg_temp.act_as(pg_temp.uid(2));
select lives_ok(format($$select public.complete_onboarding(%L, 'Africa/Lagos')$$, 'draft-1'), 'off: onboarding finishes as before');
select throws_ok($$select pg_temp.confirm('ceempod-00000000000000000000000000000000', '1')$$, '42501', 'this payment is not confirmed',
  'without a signing key nothing can be confirmed');
reset role;
select throws_ok($$update private.joining_fee_settings set enabled = true$$, '23514', null, 'the fee cannot be switched on without a signing key');
select lives_ok(format('update private.joining_fee_settings set enabled = true, signing_key = %L', pg_temp.key()), 'an operator switches it on');
select is((select metadata::text from audit.events where action = 'joining_fee.settings_changed'),
  '{"mode": "test", "enabled": true, "amount_kobo": 200000, "key_changed": true}', 'the change is recorded, without the key');

-- -------------------------------------------------------------------------------------------- an individual
set local role authenticated;
select pg_temp.act_as(null);
select throws_ok($$select public.get_my_joining_fee()$$, '42501', null, 'signed out: refused');
select throws_ok($$select public.start_joining_payment()$$, '42501', null, 'signed out: cannot start');
select pg_temp.act_as(pg_temp.uid(4));
select throws_ok($$select public.start_joining_payment()$$, '55000', 'finish registering first', 'registration comes first');
select pg_temp.act_as('b1000000-0000-4000-8000-000000000001');
select throws_ok($$select public.start_joining_payment()$$, '55000', 'there is nothing to pay', 'a member from before the fee never pays');

select pg_temp.act_as(pg_temp.uid(1));
select is(public.get_my_joining_fee(), '{"required": true, "paid": false, "amount_kobo": 200000, "currency": "NGN", "mode": "test", "open": []}'::jsonb,
  'on: the fee is asked for');
select throws_ok(format($$select public.complete_onboarding(%L, 'Africa/Lagos')$$, 'draft-1'), '55000', 'pay the joining fee first',
  'unpaid: onboarding cannot finish');
select lives_ok($$insert into refs select 'a', public.start_joining_payment() ->> 'reference'$$, 'a payment starts');
select throws_ok($$select public.start_joining_payment()$$, '55006', 'another payment has already been started',
  'one unfinished payment: a request that does not know about it is refused');
select throws_ok($$select public.start_joining_payment(null)$$, '55006', null, 'saying nothing about it is refused too');
select throws_ok($$select public.start_joining_payment(array['ceempod-00000000000000000000000000000000'])$$, '55006', null,
  'so is naming some other payment');
select is(jsonb_array_length(public.get_my_joining_fee() -> 'open'), 1, 'after every refusal there is still one');
select lives_ok($$insert into refs select 'b', pg_temp.start()$$, 'once the first was checked, a second attempt gets its own reference');
select isnt(pg_temp.ref('a'), pg_temp.ref('b'), 'the references differ');
select is(public.get_my_joining_fee() -> 'open', jsonb_build_array(pg_temp.ref('b'), pg_temp.ref('a')),
  'both are listed, to be checked with Paystack');
reset role;
select is((select string_agg(status, ',' order by status) from private.joining_payments where member_id = pg_temp.uid(1)), 'replaced,started',
  'only the newest is unfinished');
select throws_ok(format($$insert into private.joining_payments (reference, member_id, amount_kobo, currency, mode)
  values ('ceempod-11111111111111111111111111111111', %L, 200000, 'NGN', 'test')$$, pg_temp.uid(1)), '23505', null,
  'the table itself refuses a second unfinished payment');
select throws_ok(format($$update private.joining_payments set status = 'started' where reference = %L$$, pg_temp.ref('a')), '42501', null,
  'a replaced payment never becomes the open one again');
set local role authenticated;
select pg_temp.act_as(pg_temp.uid(1));
select is(public.get_my_joining_fee() ->> 'paid', 'false', 'starting a payment is not paying');

select throws_ok(format($$select public.confirm_joining_payment(%L, 200000, 'NGN', 'test', '77', 1797500000, repeat('0', 64))$$, pg_temp.ref('a')),
  '42501', 'this payment is not confirmed', 'a made-up signature is refused');
select throws_ok(format($$select public.confirm_joining_payment(%L, 200000, 'NGN', 'test', '77', 1797500000, null)$$, pg_temp.ref('a')),
  '42501', null, 'no signature is refused');
select throws_ok(format($$select public.confirm_joining_payment(%1$L, 200000, 'NGN', 'test', '77', 1797500000, pg_temp.sign(%1$L, 200000, 'NGN', 'test', '77', 1797500000, 'some-other-key'))$$, pg_temp.ref('a')),
  '42501', null, 'a signature made with another key is refused');
select throws_ok(format($$select public.confirm_joining_payment(%1$L, 200000, 'NGN', 'test', '78', 1797500000, pg_temp.sign(%1$L, 200000, 'NGN', 'test', '77', 1797500000))$$, pg_temp.ref('a')),
  '42501', null, 'a signature does not carry over to changed facts');
select throws_ok(format($$select public.confirm_joining_payment(%1$L, 200000, 'NGN', null, '77', 1797500000, pg_temp.sign(%1$L, 200000, 'NGN', null, '77', 1797500000))$$, pg_temp.ref('a')),
  '42501', null, 'a missing fact is refused even when signed');
select throws_ok(format($$select pg_temp.confirm(%L, '77', 5000)$$, pg_temp.ref('a')), '22023', null, 'a different amount is refused, even signed');
select throws_ok(format($$select pg_temp.confirm(%L, '77', 200000, 'live')$$, pg_temp.ref('a')), '22023', null, 'a different mode is refused, even signed');
select throws_ok($$select pg_temp.confirm('ceempod-00000000000000000000000000000000', '77')$$, 'P0002', null, 'an unknown reference is refused');
select is(public.get_my_joining_fee() ->> 'paid', 'false', 'after every refusal it is still unpaid');

select pg_temp.act_as(pg_temp.uid(3));
select throws_ok(format($$select pg_temp.confirm(%L, '77')$$, pg_temp.ref('a')), 'P0002', null, 'another person cannot use someone else''s payment');
select pg_temp.act_as(pg_temp.uid(1));
select is(pg_temp.confirm(pg_temp.ref('a'), '77'), 'paid', 'a confirmed payment counts, even one that was replaced');
select is(pg_temp.confirm(pg_temp.ref('a'), '77'), 'paid', 'confirming it again changes nothing');
select is(public.get_my_joining_fee() ->> 'paid', 'true', 'the fee is paid');
select is(pg_temp.confirm(pg_temp.ref('b'), '79'), 'duplicate', 'a second successful payment is marked for refund');
select throws_ok($$select public.start_joining_payment()$$, '55000', 'there is nothing to pay', 'nobody can start paying twice');
select lives_ok(format($$select public.complete_onboarding(%L, 'Africa/Lagos')$$, 'draft-1'), 'paid: onboarding finishes');
select is((select string_agg(action, ',' order by action) from public.access_log_entries where action like 'joining_fee.%'),
  'joining_fee.duplicate,joining_fee.paid', 'the member sees their own payments in their access log');

-- ------------------------------------------------------------------------------------ organisation, attempts
select pg_temp.act_as(pg_temp.uid(3));
select throws_ok(format($$select public.complete_onboarding(%L, 'Africa/Lagos')$$, 'draft-1'), '55000', 'pay the joining fee first',
  'registering an organisation is not a way round the fee for member access');
select lives_ok($$select pg_temp.start_times(10)$$, 'ten attempts in a day are allowed');
select throws_ok($$select pg_temp.start()$$, '54000', null, 'an eleventh is not');
reset role;

-- --------------------------------------------------------------------------------------- records, test to live
select throws_ok($$delete from private.joining_payments$$, '42501', null, 'payment records are never deleted');
select throws_ok($$truncate private.joining_payments$$, '42501', null, 'nor emptied all at once');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('private.joining_fee_settings'::regclass, 'private.joining_payments'::regclass)),
  'shape: row level security is on for both tables');
select throws_ok($$update private.joining_payments set amount_kobo = 1 where status = 'paid'$$, '42501', null, 'a paid record never changes');
select throws_ok($$delete from private.joining_fee_settings$$, '42501', null, 'the settings are never removed');
select lives_ok($$update private.joining_fee_settings set mode = 'live'$$, 'an operator moves to live mode');
select is(private.joining_fee_ok(pg_temp.uid(1)), false, 'a test payment does not count once the fee is live');
select lives_ok(format('delete from auth.users where id = %L', pg_temp.uid(1)), 'deleting the account works');
select is((select string_agg(status || ':' || coalesce(member_id::text, 'nobody'), ',' order by status) from private.joining_payments where provider_id in ('77', '79')),
  'duplicate:nobody,paid:nobody', 'the accounting records stay, without the person');
select is((select count(*)::int from private.joining_payments where member_id = pg_temp.uid(3)), 10, 'other people''s records are untouched');

select * from finish();
rollback;
