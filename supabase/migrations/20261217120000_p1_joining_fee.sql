-- P1: the one-off joining fee (founder decisions, 17 December 2026; docs/phase2/P1_JOINING_FEE.md). Additive: no table,
-- column or row is dropped.
--
--   * Individuals pay once, after confirming their email address. Registering an organisation stays free. What the fee
--     opens is MEMBER access (complete_onboarding), whatever the account category, so choosing "organisation" is not a
--     way round it. Members who finished onboarding before the fee was switched on never pay.
--   * OFF when this migration is applied: nothing changes for anyone until an operator switches it on.
--   * The app checks every payment with Paystack itself, then signs the result (HMAC-SHA256) with a key held only by the
--     app's server and private.joining_fee_settings. confirm_joining_payment() refuses anything unsigned, so a member
--     calling it directly cannot say they paid. The app still holds no privileged database key.
--   * No card or bank detail reaches Ceempod. A payment row holds the amount, the times and the references only.

create extension if not exists pgcrypto with schema extensions;
-- "if not exists" also passes when pgcrypto sits in another schema, so check the function itself: a wrong setup stops this
-- migration (and changes nothing) instead of failing at somebody's first payment.
do $$
begin
  if to_regprocedure('extensions.hmac(text, text, text)') is null then
    raise exception 'pgcrypto must be installed in the extensions schema (extensions.hmac is missing)';
  end if;
end $$;

-- ------------------------------------------------------------------------------------------------- settings
create table private.joining_fee_settings (
  only_row boolean primary key default true check (only_row),
  enabled boolean not null default false,
  amount_kobo bigint not null check (amount_kobo between 10000 and 100000000),
  currency text not null default 'NGN' check (currency = 'NGN'),
  mode text not null default 'test' check (mode in ('test', 'live')),  -- of the Paystack key; never mixed
  signing_key text check (signing_key is null or char_length(signing_key) between 32 and 200),
  changed_at timestamptz not null default now(),
  constraint joining_fee_needs_a_key check (not enabled or signing_key is not null)
);
alter table private.joining_fee_settings enable row level security;
revoke all on private.joining_fee_settings from public, anon, authenticated, service_role;
-- NGN 2,000 (founder, 17 December 2026).
insert into private.joining_fee_settings (amount_kobo) values (200000);

-- Never removed; every change is recorded. The signing key itself never reaches the audit trail.
create function private.joining_fee_settings_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'the joining fee settings are never deleted' using errcode = '42501';
  end if;
  new.changed_at := now();
  perform private.record_event(auth.uid(), 'joining_fee.settings_changed', null, 'feature', null, null,
    jsonb_build_object('enabled', new.enabled, 'amount_kobo', new.amount_kobo, 'mode', new.mode,
                       'key_changed', new.signing_key is distinct from old.signing_key));
  return new;
end $$;
revoke all on function private.joining_fee_settings_rules() from public, anon, authenticated, service_role;
create trigger joining_fee_settings_rules before update or delete on private.joining_fee_settings
  for each row execute function private.joining_fee_settings_rules();

-- ------------------------------------------------------------------------------------------------- payments
create table private.joining_payments (
  reference text primary key check (reference ~ '^ceempod-[0-9a-f]{32}$'),
  member_id uuid references public.members (id) on delete set null,  -- the accounting record outlives the account
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null check (currency = 'NGN'),
  mode text not null check (mode in ('test', 'live')),
  -- started: the member's one unfinished payment. replaced: Paystack said it was not paid, so another was started; it
  -- still counts if the money arrives after all. duplicate: paid, but they had already paid: to be refunded in Paystack.
  status text not null default 'started' check (status in ('started', 'replaced', 'paid', 'duplicate')),
  provider_id text unique check (provider_id is null or provider_id ~ '^[0-9]{1,30}$'),
  started_at timestamptz not null default clock_timestamp(),
  paid_at timestamptz,
  constraint joining_payments_paid_is_complete
    check ((status in ('started', 'replaced')) = (provider_id is null) and (provider_id is null) = (paid_at is null))
);
create unique index joining_payments_one_paid on private.joining_payments (member_id, mode) where status = 'paid';
-- Whatever happens at the same time, nobody has two unfinished payments.
create unique index joining_payments_one_started on private.joining_payments (member_id, mode) where status = 'started';
create index joining_payments_by_member on private.joining_payments (member_id, started_at desc);
alter table private.joining_payments enable row level security;
revoke all on private.joining_payments from public, anon, authenticated, service_role;

-- Never deleted. A row only moves forward: started, perhaps replaced, then paid or duplicate. Or it loses its member
-- (account deletion).
create function private.joining_payments_rules() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op in ('DELETE', 'TRUNCATE') then
    raise exception 'payment records are never deleted' using errcode = '42501';
  end if;
  if pg_trigger_depth() > 1 and private.only_detached(to_jsonb(old), to_jsonb(new), array['member_id']) then
    return new;
  end if;
  if old.status = 'started' and new.status = 'replaced' and (to_jsonb(new) - 'status') = (to_jsonb(old) - 'status') then
    return new;
  end if;
  if old.status in ('started', 'replaced') and new.status in ('paid', 'duplicate')
     and (to_jsonb(new) - 'status' - 'provider_id' - 'paid_at') = (to_jsonb(old) - 'status' - 'provider_id' - 'paid_at') then
    return new;
  end if;
  raise exception 'a payment record only changes when it is replaced or paid' using errcode = '42501';
end $$;
revoke all on function private.joining_payments_rules() from public, anon, authenticated, service_role;
create trigger joining_payments_rules before update or delete on private.joining_payments
  for each row execute function private.joining_payments_rules();
create trigger joining_payments_no_truncate before truncate on private.joining_payments
  for each statement execute function private.joining_payments_rules();

-- A payment made in test mode never counts once the fee is live.
create function private.joining_fee_ok(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select coalesce((select not s.enabled or exists (
                     select 1 from private.joining_payments p
                     where p.member_id = p_member and p.status = 'paid' and p.mode = s.mode)
                   from private.joining_fee_settings s), false)
$$;
revoke all on function private.joining_fee_ok(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------------ functions
-- The CALLING member's fee: whether one is asked for, whether it is paid, and their unfinished payments (so the app can
-- ask Paystack about them again before anyone pays twice).
create function public.get_my_joining_fee() returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s private.joining_fee_settings;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into strict s from private.joining_fee_settings;
  return jsonb_build_object(
    'required', s.enabled, 'amount_kobo', s.amount_kobo, 'currency', s.currency, 'mode', s.mode,
    'paid', exists (select 1 from private.joining_payments p where p.member_id = me and p.status = 'paid' and p.mode = s.mode),
    'open', (select coalesce(jsonb_agg(o.reference order by o.started_at desc), '[]'::jsonb)
             from (select p.reference, p.started_at from private.joining_payments p
                   where p.member_id = me and p.status in ('started', 'replaced') and p.mode = s.mode
                   order by p.started_at desc limit 10) o));
end $$;

-- Starts one payment for the CALLING member. The amount comes from the settings, never from the caller.
-- p_checked: the unfinished payments the app has just checked with Paystack and found unpaid. An unfinished payment that
-- is not among them was started meanwhile (a double click, another tab), so this call is refused. The lock on the member
-- makes simultaneous calls take turns; joining_payments_one_started holds even without it.
create function public.start_joining_payment(p_checked text[] default '{}') returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m public.members;
  s private.joining_fee_settings;
  ref text := 'ceempod-' || replace(gen_random_uuid()::text, '-', '');
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into m from public.members where id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  select * into strict s from private.joining_fee_settings;
  if not s.enabled then
    raise exception 'there is no joining fee to pay' using errcode = '55000';
  end if;
  if m.closing_at is not null then
    raise exception 'your account is closing' using errcode = '55000';
  end if;
  if m.onboarding_completed_at is not null or private.joining_fee_ok(me) then
    raise exception 'there is nothing to pay' using errcode = '55000';
  end if;
  if m.account_category is null then
    raise exception 'finish registering first' using errcode = '55000';
  end if;
  if (select count(*) from private.joining_payments p
      where p.member_id = me and p.started_at > now() - interval '1 day') >= 10 then
    raise exception 'at most 10 payment attempts a day' using errcode = '54000';
  end if;
  if exists (select 1 from private.joining_payments p
             where p.member_id = me and p.mode = s.mode and p.status = 'started'
               and p.reference <> all (coalesce(p_checked, '{}'))) then
    raise exception 'another payment has already been started' using errcode = '55006';
  end if;
  update private.joining_payments set status = 'replaced' where member_id = me and mode = s.mode and status = 'started';
  insert into private.joining_payments (reference, member_id, amount_kobo, currency, mode)
  values (ref, me, s.amount_kobo, s.currency, s.mode);
  return jsonb_build_object('reference', ref, 'amount_kobo', s.amount_kobo, 'currency', s.currency, 'mode', s.mode);
end $$;

-- Records that Paystack confirmed one of the CALLING member's payments. Every fact is covered by the signature, and must
-- match what was asked for. Repeating a call changes nothing. Returns 'paid', or 'duplicate' when they had already paid.
create function public.confirm_joining_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text,
  p_mode text,
  p_provider_id text,
  p_paid_at bigint,
  p_signature text
) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s private.joining_fee_settings;
  p private.joining_payments;
  expected text;
  outcome text;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  perform 1 from public.members where id = me for update;  -- two confirmations for one member take turns
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  select * into strict s from private.joining_fee_settings;
  expected := encode(extensions.hmac(concat_ws('|', 'v1', p_reference, p_amount_kobo, p_currency, p_mode, p_provider_id, p_paid_at),
                                     s.signing_key, 'sha256'), 'hex');
  -- concat_ws skips nulls, so a missing fact is refused before the signature is compared.
  if num_nulls(p_reference, p_amount_kobo, p_currency, p_mode, p_provider_id, p_paid_at, p_signature) > 0
     or expected is null or p_signature <> expected then
    raise exception 'this payment is not confirmed' using errcode = '42501';
  end if;
  select * into p from private.joining_payments where reference = p_reference and member_id = me;
  if not found then
    raise exception 'no such payment' using errcode = 'P0002';
  end if;
  if p.amount_kobo <> p_amount_kobo or p.currency <> p_currency or p.mode <> p_mode or p_mode <> s.mode then
    raise exception 'the payment does not match what was asked for' using errcode = '22023';
  end if;
  if p.status in ('paid', 'duplicate') then
    return p.status;
  end if;
  outcome := case when exists (select 1 from private.joining_payments o
                               where o.member_id = me and o.status = 'paid' and o.mode = p.mode) then 'duplicate' else 'paid' end;
  update private.joining_payments
     set status = outcome, provider_id = p_provider_id, paid_at = to_timestamp(p_paid_at) where reference = p.reference;
  perform private.record_event(me, 'joining_fee.' || outcome, me, 'joining_payment', null, null,
                               jsonb_build_object('reference', p.reference, 'mode', p.mode));
  return outcome;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.get_my_joining_fee()', 'public.start_joining_payment(text[])',
                           'public.confirm_joining_payment(text, bigint, text, text, text, bigint, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------- onboarding
-- R1's definition, unchanged except: while the joining fee is on, it must be paid first.
create or replace function public.complete_onboarding(p_conduct_version text, p_time_zone text default null)
  returns timestamptz
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  done timestamptz;
  zone text;
  acceptance uuid;
  version text := private.current_conduct_version();
  completed timestamptz := now();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at, m.time_zone into done, zone from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if done is not null then
    raise exception 'onboarding is already complete' using errcode = '55000';
  end if;
  if p_conduct_version is distinct from version then
    raise exception 'the conduct code must be accepted in its current version' using errcode = '22023';
  end if;
  if not private.declarations_ok(me) then
    raise exception 'the sign-up declarations must be made first' using errcode = '22023';
  end if;
  if not private.joining_fee_ok(me) then
    raise exception 'pay the joining fee first' using errcode = '55000';
  end if;
  if not exists (select 1 from public.profiles p where p.member_id = me and p.display_name is not null) then
    raise exception 'a display name is required' using errcode = '22023';
  end if;
  if zone is null then
    if not private.time_zone_ok(p_time_zone) then
      raise exception 'a known time zone is required' using errcode = '22023';
    end if;
    zone := p_time_zone;
  end if;

  update public.members set onboarding_completed_at = completed, time_zone = zone,
    account_category = coalesce(account_category, 'individual') where id = me;
  insert into public.conduct_acceptances (member_id, version, accepted_at)
  values (me, version, completed) returning id into acceptance;
  perform private.record_event(me, 'onboarding.completed', me, 'member', me, null, '{}');
  perform private.record_event(me, 'conduct.accepted', me, 'conduct_acceptance', acceptance, null,
                               jsonb_build_object('version', version));
  return completed;
end $$;
