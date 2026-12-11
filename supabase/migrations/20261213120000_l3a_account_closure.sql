-- Phase 2 L3a: closing an account (L3 spec v1, approved 5 December 2026: L3-2 to L3-7, L3-11, L3-12).
--
--   Request    The member asks to close their account (Settings). The app re-checks their password first; the database
--              additionally requires an MFA session (aal2) when the member has a verified authenticator factor.
--   Closing    For 14 days the account is CLOSING: every row they shared becomes private again (the sharing is saved so
--              cancelling restores it), Pod suggestions are turned off, and every member action that goes through
--              private.require_onboarded() (sending, joining, saving, creating...) is refused. They can still sign in,
--              read, download their data, and CANCEL (L3-5).
--   Carry out  After the 14 days a GUILD LEAD (MFA) carries it out from the closure queue: the account is deleted through
--              the R-26 / R-26b path (shared work kept for others, personal data erased). Audited; the request record keeps
--              dates and counts only once the account is gone. The queue shows the 30-day target (L3-6).
--   Free text  No automatic search of other people's text (L3-7): the member may list things they want removed; the Guild
--              lead handles each by hand and records the outcome in a note.

alter table public.members add column closing_at timestamptz;

create table private.closure_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members (id) on delete set null,  -- null once the account is gone
  requested_at timestamptz not null default now(),
  close_after timestamptz not null default now() + interval '14 days',
  status text not null default 'closing' check (status in ('closing', 'cancelled', 'done')),
  removal_note text check (removal_note is null or private.text_ok(removal_note, 1000)),
  saved_visibility jsonb not null default '[]',
  handled_by uuid references public.members (id) on delete set null,
  handled_at timestamptz,
  handling_note text check (handling_note is null or private.text_ok(handling_note, 1000)),
  outcome jsonb,
  check ((status = 'done') = (handled_at is not null))
);
create unique index closure_requests_one_open on private.closure_requests (member_id) where status = 'closing';
alter table private.closure_requests enable row level security;
revoke all on private.closure_requests from public, anon, authenticated, service_role;

-- -------------------------------------------------------------------------------------------- the freeze
-- As L2's definition, plus: a closing account can do nothing that needs this check (L3-5).
create or replace function private.require_onboarded() returns uuid
  language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  done timestamptz;
  closing timestamptz;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at, m.closing_at into done, closing from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if closing is not null then
    raise exception 'your account is closing; cancel the closure to use Ceempod again' using errcode = '55000';
  end if;
  if done is null then
    raise exception 'finish onboarding first' using errcode = '55000';
  end if;
  if not private.declarations_ok(me) then
    raise exception 'confirm the current policy declarations first' using errcode = '55000';
  end if;
  return me;
end $$;

-- Direct messages do not go through require_onboarded: as R-26b's can_send, plus neither side may be closing.
create or replace function private.can_send(c private.conversations, p_me uuid) returns boolean
  language sql stable set search_path = '' as $$
  select private.can_read_conversation(c, p_me)
     and not exists (select 1 from public.members m where m.id = p_me and m.closing_at is not null)
     and case c.kind
       when 'pod' then true
       else c.member_a is not null and c.member_b is not null
            and private.shares_pod(c.member_a, c.member_b) and not private.is_blocked_between(c.member_a, c.member_b)
            and not exists (select 1 from public.members m where m.id in (c.member_a, c.member_b) and m.closing_at is not null)
     end
$$;

-- An MFA session is needed when the member has a verified authenticator factor.
create function private.mfa_ok() returns boolean
  language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
      or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
$$;
revoke all on function private.mfa_ok() from public, anon, authenticated, service_role;

-- What the member is responsible for now (L3-4): shown before they confirm.
create function private.closure_open_items(p_member uuid) returns jsonb
  language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'pods_led_with_members', (select count(*) from private.pods p where p.status = 'open' and private.pod_leader(p.id) = p_member
                               and exists (select 1 from private.pod_members m where m.pod_id = p.id and m.left_at is null and m.member_id <> p_member)),
    'reviews_assigned', (select count(*) from private.review_assignments a where a.reviewer_id = p_member and a.status = 'open'),
    'appeals_assigned', (select count(*) from private.appeals x where x.decider_id = p_member and x.status = 'assigned'))
$$;
revoke all on function private.closure_open_items(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------- member side
-- The CALLING member's closure: an open request (with its date) or none, and their open items.
create function public.get_my_closure() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r private.closure_requests;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into r from private.closure_requests where member_id = me and status = 'closing';
  return jsonb_build_object(
    'closing', found,
    'requested_at', r.requested_at,
    'close_after', r.close_after,
    'open_items', private.closure_open_items(me),
    'mfa_required', exists (select 1 from auth.mfa_factors f where f.user_id = me and f.status = 'verified'));
end $$;

-- The CALLING member asks to close their account (the app re-checked their password just before).
create function public.request_account_closure(p_removal_note text default null) returns timestamptz
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved jsonb;
  r private.closure_requests;
begin
  if me is null or not exists (select 1 from public.members m where m.id = me) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not private.mfa_ok() then
    raise exception 'confirm with your authenticator app first' using errcode = '42501';
  end if;
  if exists (select 1 from private.closure_requests where member_id = me and status = 'closing') then
    raise exception 'your account is already closing' using errcode = '55000';
  end if;
  saved := coalesce((select jsonb_agg(jsonb_build_object('field', v.field, 'audience', v.audience))
                     from public.profile_visibility v where v.member_id = me), '[]');
  insert into private.closure_requests (member_id, removal_note, saved_visibility)
  values (me, nullif(btrim(p_removal_note), ''), saved)
  returning * into r;
  delete from public.profile_visibility where member_id = me;          -- everything private while closing
  if private.matching_consent_on(me) then
    insert into private.matching_consent (member_id, given) values (me, false);
    delete from private.suggestion_snapshots where member_id = me;
    delete from private.suggestion_hides where member_id = me;
  end if;
  update public.members set closing_at = now() where id = me;
  perform private.record_event(me, 'account.closure_requested', me, 'member', me, null, '{}'::jsonb);
  return r.close_after;
end $$;

-- The CALLING member cancels: everything they had shared is shared again (Pod suggestions stay off: they turn it on).
create function public.cancel_account_closure() returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r private.closure_requests;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into r from private.closure_requests where member_id = me and status = 'closing' for update;
  if not found then
    raise exception 'there is no closure to cancel' using errcode = '55000';
  end if;
  update private.closure_requests set status = 'cancelled' where id = r.id;
  insert into public.profile_visibility (member_id, field, audience)
  select me, x ->> 'field', x ->> 'audience' from jsonb_array_elements(r.saved_visibility) x
  on conflict do nothing;
  update public.members set closing_at = null where id = me;
  perform private.record_event(me, 'account.closure_cancelled', me, 'member', me, null, '{}'::jsonb);
end $$;

-- ------------------------------------------------------------------------------------------------ Guild lead
-- The closure queue (L3-5, L3-6): open requests, oldest first, with days to the 30-day target.
create function public.get_closure_queue() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not authz.has_role('guild_lead') then
    raise exception 'Guild leads only' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'request_id', r.id, 'name', private.visible_name(r.member_id, me),
      'requested_at', r.requested_at, 'close_after', r.close_after,
      'due_by', r.requested_at + interval '30 days', 'ready', r.close_after <= now(),
      'removal_note', r.removal_note, 'open_items', private.closure_open_items(r.member_id))
      order by r.requested_at)
    from private.closure_requests r where r.status = 'closing'), '[]'::jsonb);
end $$;

-- A Guild lead carries out a closure after the 14 days: the R-26 deletion path. Returns the outcome counts.
create function public.carry_out_closure(p_request uuid, p_note text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r private.closure_requests;
  counts jsonb;
begin
  if me is null or not authz.has_role('guild_lead') then
    raise exception 'Guild leads only' using errcode = '42501';
  end if;
  select * into r from private.closure_requests where id = p_request for update;
  if not found or r.status <> 'closing' then
    raise exception 'no open closure request' using errcode = 'P0002';
  end if;
  if r.close_after > now() then
    raise exception 'the 14 days have not passed; the member can still cancel' using errcode = '55000';
  end if;
  if r.member_id = me then
    raise exception 'another Guild lead must carry out your own closure' using errcode = '42501';
  end if;
  counts := jsonb_build_object(
    'pods_founded', (select count(*) from private.pods p where p.founder_id = r.member_id),
    'messages', (select count(*) from private.messages m where m.sender_id = r.member_id),
    'removal_note_given', r.removal_note is not null);
  update private.closure_requests
     set status = 'done', handled_by = me, handled_at = now(), handling_note = nullif(btrim(p_note), ''), outcome = counts,
         removal_note = null, saved_visibility = '[]'
   where id = r.id;
  perform private.record_event(me, 'account.closed', r.member_id, 'member', r.member_id, null, counts);
  delete from auth.users where id = r.member_id;   -- cascades through R-26 and R-26b; the request keeps dates and counts
  return counts;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.get_my_closure()', 'public.request_account_closure(text)', 'public.cancel_account_closure()',
                           'public.get_closure_queue()', 'public.carry_out_closure(uuid, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
