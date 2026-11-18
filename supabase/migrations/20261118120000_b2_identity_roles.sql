-- Phase 2 B2: identity and roles (readiness plan §5.3, §6.2, §7, §9.3 B2; build control, 18 November 2026).
--
-- Approved scope and corrections:
--   - members (one per account), a profiles skeleton, role_assignments, declared_links, and has_role();
--   - NO write path for any of these tables from the API in B2. Rows are created only by the sign-up
--     trigger below (members, profiles). Roles are granted and revoked in B3, through audited functions
--     (R-04); until then no real role can exist. Writes to profiles (C2, C3) and declared_links (GAP-06)
--     come with their own batches, after the audit log exists;
--   - Guild roles count only on a session that passed MFA (AAL2) (R-04);
--   - Founder is a Pod relationship, not a role (R-05). The assignable roles are reviewer, guild_reviewer,
--     guild_safety_reviewer and guild_lead.
--
-- Deny by default (B1, D-3): nothing below is granted unless stated. `authenticated` gets SELECT only, on
-- these four tables (the T2 allow-list in supabase/tests/database/020), and RLS limits the rows.
-- `anon` and `service_role` get nothing.

-- ------------------------------------------------------------------------------------------------ authz
-- Helper functions that RLS policies call. A policy runs as the querying user, so the user needs USAGE on
-- the helper's schema and EXECUTE on the helper. `private` must stay closed to API roles (T4), so the
-- helpers live in `authz`: functions only, no tables, not exposed by the API (config.toml exposes `public`
-- only). Each helper is SECURITY DEFINER with an empty search_path, reads only what it needs about the
-- CURRENT user, and returns a boolean.
create schema if not exists authz;
revoke all on schema authz from public, anon, authenticated;
grant usage on schema authz to authenticated;

-- ---------------------------------------------------------------------------------------------- members
-- One row per account (members.id = auth.users.id). Created by the sign-up trigger; read by the member.
-- Deleting the account removes the row (GAP-10, erasure versus audit history, is unresolved and decided
-- before release).
create table public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  time_zone text check (time_zone is null or char_length(time_zone) between 1 and 64),
  locale text check (locale is null or char_length(locale) between 2 and 35),
  onboarding_completed_at timestamptz
);
alter table public.members enable row level security;

-- --------------------------------------------------------------------------------------------- profiles
-- Skeleton only (B2). Private by default: in B2 only the member reads their own profile. Field-level
-- visibility for other viewers is C3 (R-08: audiences Only me / My Pods / All members, default Only me).
create table public.profiles (
  member_id uuid primary key references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  display_name text check (display_name is null or char_length(display_name) between 1 and 50)
);
alter table public.profiles enable row level security;

-- ------------------------------------------------------------------------------------- role_assignments
-- Roles are separate from the account; a member can hold several; each grant is a row. Revoking sets
-- revoked_at once; a row is never deleted or otherwise changed (trigger below). Granting and revoking
-- are B3 functions (audited, R-04).
create table public.role_assignments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  role text not null check (role in ('reviewer', 'guild_reviewer', 'guild_safety_reviewer', 'guild_lead')),
  granted_by uuid references public.members (id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.members (id),
  check (revoked_by is null or revoked_at is not null),
  check (revoked_at is null or revoked_at >= granted_at)
);
alter table public.role_assignments enable row level security;
-- At most one active grant of a role per member.
create unique index role_assignments_one_active on public.role_assignments (member_id, role)
  where revoked_at is null;
create index role_assignments_member on public.role_assignments (member_id);

-- ---------------------------------------------------------------------------------------- declared_links
-- A relationship a member declares with another member, used later by independence checks (reviewer
-- conflicts, appeals). Ended, never deleted. How links are declared, and which kinds exist, is GAP-06
-- (D2): there is no write path in B2, and `kind` is constrained only in form until then.
create table public.declared_links (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  other_member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z_]{0,39}$'),
  declared_at timestamptz not null default now(),
  ended_at timestamptz,
  check (member_id <> other_member_id),
  check (ended_at is null or ended_at >= declared_at)
);
alter table public.declared_links enable row level security;
create index declared_links_member on public.declared_links (member_id);
create index declared_links_other on public.declared_links (other_member_id);
create unique index declared_links_one_active on public.declared_links (member_id, other_member_id, kind)
  where ended_at is null;

-- ------------------------------------------------------------------------- append-only and end-only rows
-- role_assignments: the only change ever allowed is setting revoked_at (and revoked_by) once.
-- declared_links: the only change ever allowed is setting ended_at once. Neither table allows DELETE
-- except through the account's own deletion (ON DELETE CASCADE, GAP-10).
create function private.role_assignments_guard() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;  -- cascade from the member's deletion (GAP-10)
    raise exception 'role assignments are never deleted; revoke instead' using errcode = '42501';
  end if;
  if old.revoked_at is not null then
    raise exception 'a revoked role assignment cannot change' using errcode = '42501';
  end if;
  if new.id is distinct from old.id or new.member_id is distinct from old.member_id
     or new.role is distinct from old.role or new.granted_by is distinct from old.granted_by
     or new.granted_at is distinct from old.granted_at or new.revoked_at is null then
    raise exception 'only revoking (setting revoked_at once) is allowed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger role_assignments_guard before update or delete on public.role_assignments
  for each row execute function private.role_assignments_guard();

create function private.declared_links_guard() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then return old; end if;  -- cascade from a member's deletion (GAP-10)
    raise exception 'declared links are never deleted; end them instead' using errcode = '42501';
  end if;
  if old.ended_at is not null then
    raise exception 'an ended declared link cannot change' using errcode = '42501';
  end if;
  if new.id is distinct from old.id or new.member_id is distinct from old.member_id
     or new.other_member_id is distinct from old.other_member_id or new.kind is distinct from old.kind
     or new.declared_at is distinct from old.declared_at or new.ended_at is null then
    raise exception 'only ending (setting ended_at once) is allowed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger declared_links_guard before update or delete on public.declared_links
  for each row execute function private.declared_links_guard();

-- -------------------------------------------------------------------------------------------- has_role
-- True when the CURRENT user holds the role now (granted, not revoked). Guild roles also need a session
-- that passed MFA (aal2 in the verified token, R-04). A role the caller does not hold is simply false.
create function authz.has_role(wanted text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.role_assignments r
    where r.member_id = (select auth.uid())
      and r.role = wanted
      and r.revoked_at is null
  )
  and (
    wanted not in ('guild_reviewer', 'guild_safety_reviewer', 'guild_lead')
    or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
  )
$$;
revoke all on function authz.has_role(text) from public, anon;
grant execute on function authz.has_role(text) to authenticated;

-- ------------------------------------------------------------------------------- sign-up creates a member
-- Runs inside the Auth service's own insert. SECURITY DEFINER (owner postgres) so the Auth role needs no
-- privilege on public tables; EXECUTE is not needed for a trigger to fire. Not callable through the API.
create function private.handle_new_auth_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members (id) values (new.id) on conflict (id) do nothing;
  insert into public.profiles (member_id) values (new.id) on conflict (member_id) do nothing;
  return new;
end $$;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- Accounts that already exist (local stacks only; there is no hosted Ceempod database yet).
insert into public.members (id) select id from auth.users on conflict (id) do nothing;
insert into public.profiles (member_id) select id from public.members on conflict (member_id) do nothing;

-- ---------------------------------------------------------------------------------------- grants and RLS
-- SELECT only, for signed-in members; RLS decides which rows. No INSERT, UPDATE or DELETE grant to any
-- API role: B2 has no write path (see the header).
grant select on public.members, public.profiles, public.role_assignments, public.declared_links
  to authenticated;

create policy members_read_own on public.members for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_read_own on public.profiles for select to authenticated
  using (member_id = (select auth.uid()));

create policy role_assignments_read_own on public.role_assignments for select to authenticated
  using (member_id = (select auth.uid()));
-- Guild leads (with MFA) read every assignment (readiness plan §6.2: "Guild leads read all").
create policy role_assignments_read_guild_lead on public.role_assignments for select to authenticated
  using ((select authz.has_role('guild_lead')));

create policy declared_links_read_own on public.declared_links for select to authenticated
  using (member_id = (select auth.uid()));
