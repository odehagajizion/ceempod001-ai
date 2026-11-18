-- Phase 2 B4: minimal daily activity signals, sign-in only (readiness plan §6.2, §9.3 B4; GAP-24 undecided,
-- so no other kind of activity is recorded: no workspace visits, page views, presence or learning progress).
--
-- What is stored: one row per member, kind and UTC day, with the time of that day's FIRST sign-in. Repeated
-- sign-ins on the same day add nothing (no count, no last-seen time), and rows never change. No IP address,
-- user agent, device, location or session id is copied.
--
-- How it is recorded (trusted, server-side, unforgeable): a trigger on auth.sessions. The Auth service creates
-- a session row exactly when a sign-in succeeds (password, email link, code exchange); a token refresh does
-- not. No application code and no API path writes a signal, so no client can forge one. If recording fails
-- for any reason, the sign-in still succeeds (the error is swallowed with a warning, never raised).
--
-- Who can read it: nobody through the API (the table is in `private`; no privilege for anon, authenticated or
-- service_role). Later Guild analytics (H2) will read it only through functions that apply the cohort
-- suppression rule; none is built here.

create table private.activity_signals (
  member_id uuid not null references public.members (id) on delete cascade,  -- account deletion: GAP-10
  kind text not null check (kind = 'sign_in'),
  day date not null,
  first_at timestamptz not null,
  primary key (member_id, kind, day),
  check (day = (first_at at time zone 'UTC')::date)
);
alter table private.activity_signals enable row level security;
create index activity_signals_day_kind on private.activity_signals (day, kind);
revoke all on private.activity_signals from public, anon, authenticated, service_role;

-- Rows never change; they leave only with the member's account (ON DELETE CASCADE, GAP-10).
create function private.activity_signals_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- cascade from the member's deletion
  raise exception 'activity signals are never changed or deleted' using errcode = '42501';
end $$;
revoke all on function private.activity_signals_immutable() from public, anon, authenticated, service_role;
create trigger activity_signals_immutable before update or delete on private.activity_signals
  for each row execute function private.activity_signals_immutable();

-- Runs inside the Auth service's own insert of a session. SECURITY DEFINER (owner postgres) so the Auth role
-- needs no privilege on `private`. Reads only user_id and created_at from the new session.
create function private.record_sign_in_signal() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into private.activity_signals (member_id, kind, day, first_at)
    values (new.user_id, 'sign_in', (coalesce(new.created_at, now()) at time zone 'UTC')::date,
            coalesce(new.created_at, now()))
    on conflict (member_id, kind, day) do nothing;
  exception when others then
    -- Never block a sign-in because of a signal (for example an account with no member row yet).
    raise warning 'activity signal not recorded (%)', sqlstate;
  end;
  return null;
end $$;
revoke all on function private.record_sign_in_signal() from public, anon, authenticated, service_role;
create trigger on_auth_session_created after insert on auth.sessions
  for each row execute function private.record_sign_in_signal();
