-- P1 step 2: close two access gaps (docs/phase2/P1_ACCESS_GAPS.md; brief approved 17 December 2026). Three functions are
-- replaced with the same signature; no table, column, row or privilege changes.
--
--   * submit_venture and resubmit_venture checked only that someone was signed in. They now use
--     private.require_onboarded(), like every other member action: onboarding finished (so the joining fee, when it is
--     on), the account not closing, and the current declarations made. An applicant can still read their applications.
--   * complete_onboarding treated "no policies published" as "nothing to declare", so someone who made an account
--     directly with the Auth service could finish onboarding without the age, Terms and Privacy declarations. It now
--     refuses until the three policies are published AND declared.
--
-- private.declarations_ok() and require_onboarded() keep their meaning for members who already finished onboarding.

create or replace function public.submit_venture(p_proposal jsonb) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  new_id uuid;
begin
  if exists (select 1 from private.venture_applications
             where applicant_id = me and status in ('submitted', 'in_review', 'changes_requested')) then
    raise exception 'you already have an open application' using errcode = '55000';
  end if;
  perform private.venture_daily_limit(me);
  insert into private.venture_applications (applicant_id) values (me) returning id into new_id;
  perform private.insert_venture_version(new_id, 1, p_proposal);
  insert into private.venture_events (application_id, status) values (new_id, 'submitted');
  perform private.record_event(me, 'venture.submitted', me, 'venture_application', new_id, null, '{}');
  return new_id;
end $$;

create or replace function public.resubmit_venture(p_application uuid, p_proposal jsonb) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.require_onboarded();
  a private.venture_applications;
  next_version int;
begin
  select * into a from private.venture_applications where id = p_application for update;
  if not found or a.applicant_id <> me then
    raise exception 'no such application' using errcode = 'P0002';
  end if;
  if a.status <> 'changes_requested' then
    raise exception 'only an application with changes requested can be resubmitted' using errcode = '55000';
  end if;
  perform private.venture_daily_limit(me);
  select coalesce(max(version), 0) + 1 into next_version from private.venture_versions where application_id = a.id;
  perform private.insert_venture_version(a.id, next_version, p_proposal);
  update private.venture_applications set status = 'submitted', updated_at = now() where id = a.id;
  insert into private.venture_events (application_id, status) values (a.id, 'submitted');
  perform private.record_event(me, 'venture.resubmitted', me, 'venture_application', a.id, null, '{}');
end $$;

-- As in 20261217120000, plus the check that the policies are published.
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
  if not private.declarations_open() then
    raise exception 'the required policies are not published: onboarding cannot finish yet' using errcode = '55000';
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
