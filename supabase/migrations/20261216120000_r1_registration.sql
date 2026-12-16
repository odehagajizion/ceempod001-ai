-- R1: registration as an Individual or an Organisation (docs/phase2/R1_REGISTRATION_AUDIT.md). Additive: no table,
-- column or row is dropped.
--
--   1. A member and a profile exist only once the email address is CONFIRMED. Before R1 the sign-up trigger created
--      them at once. Rows that already exist are untouched.
--   2. members.account_category: 'individual' or 'organisation'. Self-declared, set once, and NOT an authorisation
--      role: nothing in the database grants anything because of it. Roles stay in role_assignments.
--      members.full_name: private to the member (members_read_own); never shown as the display name.
--   3. public.organisation_registrations: an application by one member, always 'pending'. It gives no access. There is
--      no approval process yet, so the guard refuses EVERY change to a row, for every role. The batch that brings the
--      approval process replaces the guard, and creates organisations, their members and their scoped roles.
--   4. public.complete_registration(): the only way to set the category or file a registration. The person is
--      auth.uid(), never input. It needs a confirmed email and the three declarations (18+, Terms, Privacy).

-- --------------------------------------------------------------------------------------------- member columns
alter table public.members
  add column account_category text check (account_category in ('individual', 'organisation')),
  add column full_name text check (private.line_ok(full_name, 120));

-- Members who finished onboarding before R1 joined as people. Everyone else chooses when they next continue.
update public.members set account_category = 'individual' where onboarding_completed_at is not null;

-- The category is set once. (Members have no write privilege on this table; this also stops a later function.)
create function private.account_category_once() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if old.account_category is not null and new.account_category is distinct from old.account_category then
    raise exception 'the account category is set once' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.account_category_once() from public, anon, authenticated, service_role;
create trigger members_account_category_once before update of account_category on public.members
  for each row execute function private.account_category_once();

-- ------------------------------------------------------------------------- members only after confirmation
-- Reads auth.users.email_confirmed_at, which only the Auth service writes (a confirmed link, or a provider that
-- vouches for the address). Never user metadata.
create or replace function private.handle_new_auth_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null then
    return new;  -- a pending identity only: no member, no profile
  end if;
  insert into public.members (id) values (new.id) on conflict (id) do nothing;
  insert into public.profiles (member_id) values (new.id) on conflict (member_id) do nothing;
  return new;
end $$;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.handle_new_auth_user();

-- --------------------------------------------------------------------------------- organisation registrations
create table public.organisation_registrations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- an application leaves with its author
  name text not null check (private.line_ok(name, 120)),
  category text not null check (category in ('company', 'startup', 'ngo', 'education', 'other')),
  official_email text not null check (char_length(official_email) <= 254 and official_email = lower(official_email)
                                      and official_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  contact_position text not null check (private.line_ok(contact_position, 80)),
  website text check (website is null or (char_length(website) <= 200 and website ~ '^https?://[^[:space:]/]+\.[^[:space:]]+$')),
  description text not null check (private.text_ok(description, 600)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  submitted_at timestamptz not null default now()
);
create unique index organisation_registrations_one_pending on public.organisation_registrations (member_id)
  where status = 'pending';
alter table public.organisation_registrations enable row level security;
revoke all on public.organisation_registrations from public, anon, authenticated, service_role;
grant select on public.organisation_registrations to authenticated;
create policy organisation_registrations_read_own on public.organisation_registrations for select to authenticated
  using (member_id = (select auth.uid()));

create function private.organisation_registrations_guard() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'an organisation registration starts as pending' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- the account's own deletion only
  raise exception 'organisation registrations cannot change: there is no approval process yet' using errcode = '42501';
end $$;
revoke all on function private.organisation_registrations_guard() from public, anon, authenticated, service_role;
create trigger organisation_registrations_guard before insert or update or delete on public.organisation_registrations
  for each row execute function private.organisation_registrations_guard();

-- --------------------------------------------------------------------------------------- complete registration
-- For the CALLING person, once. A repeated or simultaneous call (a reloaded callback, two tabs) waits for the first,
-- then returns the category already stored and changes nothing.
create function public.complete_registration(
  p_category text,
  p_full_name text,
  p_age_18_plus boolean,
  p_terms_agreed boolean,
  p_privacy_acknowledged boolean,
  p_terms_version text,
  p_privacy_version text,
  p_age_version text,
  p_organisation jsonb default null
) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  existing text;
  closing timestamptz;
  full_name_line text := nullif(btrim(p_full_name), '');
  registration uuid;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = me and u.email_confirmed_at is not null) then
    raise exception 'confirm your email address first' using errcode = '42501';
  end if;
  select m.account_category, m.closing_at into existing, closing from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if existing is not null then
    return existing;
  end if;
  if closing is not null then
    raise exception 'your account is closing' using errcode = '55000';
  end if;
  if p_category is null or p_category not in ('individual', 'organisation') then
    raise exception 'choose an account category' using errcode = '22023';
  end if;
  if full_name_line is null or not private.line_ok(full_name_line, 120) then
    raise exception 'a full name is required' using errcode = '22023';
  end if;
  if (p_category = 'organisation') <> (p_organisation is not null) then
    raise exception 'organisation details belong to an organisation registration' using errcode = '22023';
  end if;

  -- Refuses unless the policies are published and all three are ticked, in the versions in force.
  perform public.record_policy_declarations(p_age_18_plus, p_terms_agreed, p_privacy_acknowledged,
                                            p_terms_version, p_privacy_version, p_age_version);

  update public.members set account_category = p_category, full_name = full_name_line where id = me;
  perform private.record_event(me, 'registration.completed', me, 'member', me, null,
                               jsonb_build_object('category', p_category));

  if p_category = 'organisation' then
    if jsonb_typeof(p_organisation) <> 'object' or exists (
      select 1 from jsonb_object_keys(p_organisation) k
      where k <> all (array['name', 'category', 'official_email', 'contact_position', 'website', 'description'])) then
      raise exception 'unknown organisation details' using errcode = '22023';
    end if;
    insert into public.organisation_registrations
      (member_id, name, category, official_email, contact_position, website, description)
    values (me, private.json_line(p_organisation, 'name'), private.json_line(p_organisation, 'category'),
            lower(private.json_line(p_organisation, 'official_email')), private.json_line(p_organisation, 'contact_position'),
            private.json_line(p_organisation, 'website'), private.json_line(p_organisation, 'description'))
    returning id into registration;
    perform private.record_event(me, 'organisation.registered', me, 'organisation_registration', registration, null, '{}');
  end if;
  return p_category;
end $$;
revoke all on function public.complete_registration(text, text, boolean, boolean, boolean, text, text, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.complete_registration(text, text, boolean, boolean, boolean, text, text, text, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------------------------- onboarding
-- L2's definition, unchanged except: an account that never chose a category is an individual.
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
