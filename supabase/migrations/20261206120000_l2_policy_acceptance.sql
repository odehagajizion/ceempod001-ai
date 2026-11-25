-- Phase 2 L2: sign-up declarations and policy acceptance records (Legal, Privacy and Community Compliance spec §5;
-- founder decisions of 24 and 25 November 2026).
--
-- Three declarations, kept distinct (never one generic "consent"):
--   age_18_plus              "I confirm that I am 18 years of age or older."            (Age and Eligibility Policy)
--   terms_agreement          "I have read and agree to Ceempod's Terms of Service."     (accepted)
--   privacy_acknowledgement  "I have read Ceempod's Privacy Policy and understand how my personal data is processed."
--                            (acknowledged: recorded separately, NOT consent to every processing activity)
--
-- private.policy_publications  which policy versions are published, with their dates and the SHA-256 of their text.
--                              Written ONLY by reviewed migrations (no API role has any privilege; rows never change).
--                              EMPTY on 25 November 2026: nothing is published, so declarations cannot be made and
--                              sign-up stays closed in the app (fail closed). Publishing a version means a migration
--                              inserting its row, matching lib/legal/policies.ts (a unit test compares them).
-- public.policy_acceptances   one row per declaration a member made: policy, exact version, declaration, kind
--                              (accepted / acknowledged), source (signup / reacceptance), the text's SHA-256, time.
--                              Immutable; members read their own; written only by record_policy_declarations().
--                              A later version never overwrites an earlier record. Leaves only with the account
--                              (R-26, ON DELETE CASCADE).
--
-- What a member must have declared: for each of terms, privacy and age_eligibility, the newest effective version that
-- asked members to act (or the first published one). A clarification without member_action_required does not force
-- anyone to declare again. While the three are not all published, nothing is required here (there is nothing to
-- declare) and the app keeps sign-up closed; the founder's fail-closed rule is applied at registration.
--
-- Enforcement (server side): private.require_onboarded(), which every member action calls, and complete_onboarding()
-- both refuse when the current declarations are missing. The app shows the declarations at sign-up (validated by the
-- server action) and records them after email confirmation, in onboarding's last step or the /legal/accept page.

-- ------------------------------------------------------------------------------------------- publications
create table private.policy_publications (
  policy_id text not null check (policy_id in ('terms', 'privacy', 'age_eligibility', 'data_retention', 'community_safety')),
  version text not null check (version ~ '^[0-9]+\.[0-9]+$'),
  published_on date not null,
  effective_on date not null,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  member_action_required boolean not null,
  primary key (policy_id, version),
  check (effective_on >= published_on)
);
alter table private.policy_publications enable row level security;
revoke all on private.policy_publications from public, anon, authenticated, service_role;

create function private.policy_publications_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'published policy versions never change; publish a new version' using errcode = '42501';
end $$;
revoke all on function private.policy_publications_immutable() from public, anon, authenticated, service_role;
create trigger policy_publications_immutable before update or delete on private.policy_publications
  for each row execute function private.policy_publications_immutable();
create trigger policy_publications_no_truncate before truncate on private.policy_publications
  for each statement execute function private.policy_publications_immutable();

-- The three policies a member declares against, and the declaration each one carries.
create function private.declaration_for(p_policy text) returns text
  language sql immutable parallel safe set search_path = '' as $$
  select case p_policy when 'terms' then 'terms_agreement' when 'privacy' then 'privacy_acknowledgement'
                       when 'age_eligibility' then 'age_18_plus' end
$$;
revoke all on function private.declaration_for(text) from public, anon, authenticated, service_role;

-- The version in force today: the newest published version whose effective date has arrived.
create function private.current_policy_version(p_policy text) returns private.policy_publications
  language sql stable set search_path = '' as $$
  select p.* from private.policy_publications p
  where p.policy_id = p_policy and p.effective_on <= current_date
  order by p.effective_on desc, p.published_on desc limit 1
$$;
revoke all on function private.current_policy_version(text) from public, anon, authenticated, service_role;

-- The version members must have declared against: the newest effective one that asked members to act, or the first.
create function private.required_policy_version(p_policy text) returns private.policy_publications
  language sql stable set search_path = '' as $$
  select p.* from private.policy_publications p
  where p.policy_id = p_policy and p.effective_on <= current_date
    and (p.member_action_required
         or p.effective_on = (select min(q.effective_on) from private.policy_publications q where q.policy_id = p_policy))
  order by p.effective_on desc, p.published_on desc limit 1
$$;
revoke all on function private.required_policy_version(text) from public, anon, authenticated, service_role;

-- True when terms, privacy and age_eligibility all have a version in force: only then can anyone declare.
create function private.declarations_open() returns boolean
  language sql stable set search_path = '' as $$
  select (select count(*) from unnest(array['terms', 'privacy', 'age_eligibility']) as t(policy_id)
          where (private.current_policy_version(t.policy_id)).version is not null) = 3
$$;
revoke all on function private.declarations_open() from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------- acceptances
create table public.policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,  -- leaves with the account (R-26)
  policy_id text not null,
  version text not null,
  declaration text not null check (declaration in ('age_18_plus', 'terms_agreement', 'privacy_acknowledgement')),
  kind text not null check (kind in ('accepted', 'acknowledged', 'declined', 'withdrawn')),
  source text not null check (source in ('signup', 'reacceptance')),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (policy_id, version) references private.policy_publications (policy_id, version),
  check (declaration = private.declaration_for(policy_id)),
  check (kind = case when declaration = 'privacy_acknowledgement' then 'acknowledged' else 'accepted' end),
  unique (member_id, policy_id, version)
);
create index policy_acceptances_member on public.policy_acceptances (member_id, policy_id, recorded_at);
alter table public.policy_acceptances enable row level security;
revoke all on public.policy_acceptances from public, anon, authenticated, service_role;
grant select on public.policy_acceptances to authenticated;
create policy policy_acceptances_read_own on public.policy_acceptances for select to authenticated
  using (member_id = (select auth.uid()));

create function private.policy_acceptances_immutable() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;  -- the account's own deletion only
  raise exception 'policy acceptances are never changed or deleted' using errcode = '42501';
end $$;
revoke all on function private.policy_acceptances_immutable() from public, anon, authenticated, service_role;
create trigger policy_acceptances_immutable before update or delete on public.policy_acceptances
  for each row execute function private.policy_acceptances_immutable();
create trigger policy_acceptances_no_truncate before truncate on public.policy_acceptances
  for each statement execute function private.policy_acceptances_immutable();

-- The member's declaration for one policy covers what is required now.
create function private.declaration_satisfied(p_member uuid, p_policy text) returns boolean
  language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.policy_acceptances a
    join private.policy_publications p on p.policy_id = a.policy_id and p.version = a.version
    where a.member_id = p_member and a.policy_id = p_policy
      and p.effective_on >= (private.required_policy_version(p_policy)).effective_on)
$$;
revoke all on function private.declaration_satisfied(uuid, text) from public, anon, authenticated, service_role;

-- True when nothing is required (declarations not open) or every required declaration is in place.
create function private.declarations_ok(p_member uuid) returns boolean
  language sql stable set search_path = '' as $$
  select not private.declarations_open()
      or (private.declaration_satisfied(p_member, 'terms') and private.declaration_satisfied(p_member, 'privacy')
          and private.declaration_satisfied(p_member, 'age_eligibility'))
$$;
revoke all on function private.declarations_ok(uuid) from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------------------- functions
-- Records the three declarations for the CALLING member, against the versions the member was shown. Refused unless:
-- signed in with a confirmed email; the policies are published (fail closed); all three boxes were ticked; each
-- version shown is the version in force now (a page shown before a new version took effect must be reloaded).
create function public.record_policy_declarations(
  p_age_18_plus boolean,
  p_terms_agreed boolean,
  p_privacy_acknowledged boolean,
  p_terms_version text,
  p_privacy_version text,
  p_age_version text
) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  confirmed timestamptz;
  t text;
  shown text;
  cur private.policy_publications;
  src text;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select u.email_confirmed_at into confirmed from auth.users u where u.id = me;
  if confirmed is null then
    raise exception 'confirm your email address first' using errcode = '42501';
  end if;
  if not private.declarations_open() then
    raise exception 'the required policies are not published: declarations cannot be made yet' using errcode = '55000';
  end if;
  if p_age_18_plus is not true or p_terms_agreed is not true or p_privacy_acknowledged is not true then
    raise exception 'every declaration must be ticked' using errcode = '22023';
  end if;
  foreach t in array array['terms', 'privacy', 'age_eligibility'] loop
    shown := case t when 'terms' then p_terms_version when 'privacy' then p_privacy_version else p_age_version end;
    cur := private.current_policy_version(t);
    if shown is distinct from cur.version then
      raise exception 'a policy changed since the page was shown: reload and read it again' using errcode = '22023';
    end if;
    src := case when exists (select 1 from public.policy_acceptances a where a.member_id = me and a.policy_id = t)
                then 'reacceptance' else 'signup' end;
    insert into public.policy_acceptances (member_id, policy_id, version, declaration, kind, source, content_sha256)
    values (me, t, cur.version, private.declaration_for(t),
            case when t = 'privacy' then 'acknowledged' else 'accepted' end, src, cur.content_sha256)
    on conflict (member_id, policy_id, version) do nothing;
  end loop;
  perform private.record_event(me, 'policy.declared', me, 'member', me, null,
    jsonb_build_object('terms', p_terms_version, 'privacy', p_privacy_version, 'age_eligibility', p_age_version));
end $$;

-- What the CALLING member must declare now, and their own declaration history. Versions only, no text.
create function public.get_my_policy_status() returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'open', private.declarations_open(),
    'pending', (select coalesce(jsonb_agg(t.policy_id order by t.n), '[]'::jsonb)
                from unnest(array['terms', 'privacy', 'age_eligibility']) with ordinality as t(policy_id, n)
                where private.declarations_open() and not private.declaration_satisfied(me, t.policy_id)),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('policy_id', a.policy_id, 'version', a.version,
                                                             'declaration', a.declaration, 'kind', a.kind,
                                                             'source', a.source, 'recorded_at', a.recorded_at)
                                          order by a.recorded_at), '[]'::jsonb)
                from public.policy_acceptances a where a.member_id = me));
end $$;

do $$
declare
  f text;
begin
  foreach f in array array['public.record_policy_declarations(boolean, boolean, boolean, text, text, text)',
                           'public.get_my_policy_status()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------------------------- server-side enforcement
-- Every member action calls this (C3). Added: the current declarations are required once policies are published.
create or replace function private.require_onboarded() returns uuid
  language plpgsql set search_path = '' as $$
declare
  me uuid := auth.uid();
  done timestamptz;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select m.onboarding_completed_at into done from public.members m where m.id = me for update;
  if not found then
    raise exception 'no member record' using errcode = '42501';
  end if;
  if done is null then
    raise exception 'finish onboarding first' using errcode = '55000';
  end if;
  if not private.declarations_ok(me) then
    raise exception 'confirm the current policy declarations first' using errcode = '55000';
  end if;
  return me;
end $$;

-- C2, unchanged except: once policies are published, onboarding cannot finish without the declarations.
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

  update public.members set onboarding_completed_at = completed, time_zone = zone where id = me;
  insert into public.conduct_acceptances (member_id, version, accepted_at)
  values (me, version, completed) returning id into acceptance;
  perform private.record_event(me, 'onboarding.completed', me, 'member', me, null, '{}');
  perform private.record_event(me, 'conduct.accepted', me, 'conduct_acceptance', acceptance, null,
                               jsonb_build_object('version', version));
  return completed;
end $$;
