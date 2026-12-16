-- E3c: fairness and beginner review of Pod suggestions, rules v1 (E3 spec §6; risk R-13). One transaction, rolled back.
-- A FIXED scenario: 12 synthetic members (R01-R12, created here and rolled back) and 8 Pods (PA-PH) whose Founders are
-- seeded fixture accounts. The master switch is turned on INSIDE this transaction only. Each §6 criterion is a test, so
-- any change to the rules (rules v2) must pass this review again. Results are printed as diagnostics for the review
-- document (docs/phase2/E3C_FAIRNESS_REVIEW.md).
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

update private.feature_settings set enabled = true where key = 'pod_suggestions';  -- this transaction only
update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003',
              'b1000000-0000-4000-8000-000000000007', 'b1000000-0000-4000-8000-000000000008');

create temp table pods (label text primary key, id uuid not null, created int not null);
create temp table snap (label text primary key, j jsonb);

create function pg_temp.as_id(id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated","aal":"aal1"}', id), true)
$$;
create function pg_temp.rid(n int) returns uuid language sql immutable as $$
  select ('e3c00000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- A synthetic member: Pod suggestions on, the given skills, interests and hours, and who sees each row.
create function pg_temp.member(n int, skills jsonb, interests text[], hours text,
                               skills_aud text, avail_aud text, levels_aud text) returns void language plpgsql as $$
declare
  me uuid := pg_temp.rid(n);
begin
  insert into auth.users (id, email, aud, role, email_confirmed_at) values (me, format('r%s@review.test', n), 'authenticated', 'authenticated', now());
  update public.members set onboarding_completed_at = now() where id = me;
  insert into public.onboarding_answers (member_id, last_saved_step, interests, hours) values (me, 4, interests, hours);
  perform pg_temp.as_id(me);
  perform public.save_my_skills(skills);
  if skills_aud <> 'only_me' then perform public.set_profile_visibility('skills', skills_aud); end if;
  if avail_aud <> 'only_me' then perform public.set_profile_visibility('availability', avail_aud); end if;
  if levels_aud <> 'only_me' then perform public.set_profile_visibility('levels', levels_aud); end if;
  perform public.set_matching_consent(true);
end $$;
create function pg_temp.pod(label text, founder int, skills text[], weekly text, interests text[]) returns void language plpgsql as $$
declare
  f uuid := ('b1000000-0000-4000-8000-' || lpad(founder::text, 12, '0'))::uuid;
  new_id uuid;
begin
  perform pg_temp.as_id(f);
  new_id := public.create_pod('Pod ' || label, 'A fixed review scenario Pod, created for the fairness review only.', skills, 4, weekly, 'weekly');
  perform public.set_pod_suggestions(new_id, true);
  perform public.set_pod_interests(new_id, interests);
  -- Real Pods are created at different times; inside one transaction now() is the same, so give each its own (PA oldest).
  update private.pods set created_at = now() - make_interval(hours => 100 - (select count(*)::int from pods)) where private.pods.id = new_id;
  insert into pods values (label, new_id, (select count(*) from pods));
end $$;
create function pg_temp.sugg(n int) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_id(pg_temp.rid(n));
  return public.get_my_pod_suggestions();
end $$;
create function pg_temp.names(n int) returns text language sql as $$
  select coalesce(string_agg(replace(s -> 'pod' ->> 'name', 'Pod ', ''), ',' order by o), '-')
  from jsonb_array_elements(pg_temp.sugg(n) -> 'suggestions') with ordinality x(s, o)
$$;
-- Everything a member is shown except the skill-development explanation (levels are context only, PE-13).
create function pg_temp.without_dev(n int) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('pod', s -> 'pod' ->> 'name', 'factors', (s -> 'factors') - 'development') order by o), '[]')
  from jsonb_array_elements(pg_temp.sugg(n) -> 'suggestions') with ordinality x(s, o)
$$;
create function pg_temp.modes(n int) returns text language sql as $$
  select coalesce(string_agg(distinct m, ','), '-') from jsonb_array_elements(pg_temp.sugg(n) -> 'suggestions') s,
    jsonb_array_elements_text(s -> 'factors' -> 'development' -> 'modes') m
$$;

-- --------------------------------------------------------------------------------------- the fixed scenario
select pg_temp.pod('PA', 1, array['design', 'product'], '3-6', array['local_markets']);
select pg_temp.pod('PB', 1, array['data', 'back_end'], '6-10', array['health']);
select pg_temp.pod('PC', 2, array['writing', 'marketing'], 'lt3', array['education']);
select pg_temp.pod('PD', 3, array['business'], 'gt10', array['farming']);
select pg_temp.pod('PE', 3, array['front_end', 'design'], '3-6', '{}');
select pg_temp.pod('PF', 7, array['research', 'data'], '6-10', array['climate']);
select pg_temp.pod('PG', 2, array['writing'], 'lt3', array['education']);
select pg_temp.pod('PH', 8, array['writing'], 'lt3', array['education']);

-- R01-R04: identical choices, levels Exploring / Practising / Demonstrated / none (criterion 1).
select pg_temp.member(1, '[{"skill":"design","learn":false,"contribute":true,"level":"exploring"},{"skill":"product","learn":true,"contribute":false,"level":"exploring"}]', array['local_markets'], '3_5', 'all_members', 'all_members', 'only_me');
select pg_temp.member(2, '[{"skill":"design","learn":false,"contribute":true,"level":"practising"},{"skill":"product","learn":true,"contribute":false,"level":"practising"}]', array['local_markets'], '3_5', 'all_members', 'all_members', 'only_me');
select pg_temp.member(3, '[{"skill":"design","learn":false,"contribute":true,"level":"demonstrated"},{"skill":"product","learn":true,"contribute":false,"level":"demonstrated"}]', array['local_markets'], '3_5', 'all_members', 'all_members', 'all_members');
select pg_temp.member(4, '[{"skill":"design","learn":false,"contribute":true},{"skill":"product","learn":true,"contribute":false}]', array['local_markets'], '3_5', 'all_members', 'all_members', 'only_me');
-- R05 same-skill; R06 a pure learner and R07 a pure contributor of the same skills; R08 cross-skill.
select pg_temp.member(5, '[{"skill":"data","learn":true,"contribute":true,"level":"practising"}]', array['health'], '5_8', 'all_members', 'all_members', 'only_me');
select pg_temp.member(6, '[{"skill":"writing","learn":true,"contribute":false,"level":"exploring"},{"skill":"marketing","learn":true,"contribute":false,"level":"exploring"}]', array['education'], '3_5', 'all_members', 'all_members', 'only_me');
select pg_temp.member(7, '[{"skill":"writing","learn":false,"contribute":true,"level":"demonstrated"},{"skill":"marketing","learn":false,"contribute":true,"level":"demonstrated"}]', array['education'], '3_5', 'all_members', 'all_members', 'only_me');
select pg_temp.member(8, '[{"skill":"research","learn":false,"contribute":true},{"skill":"data","learn":true,"contribute":false}]', array['climate'], '8_12', 'all_members', 'all_members', 'only_me');
-- R09 keeps Skills private; R10 shares Skills but keeps Availability to My Pods; R11 a Business learner; R12 cross-skill.
select pg_temp.member(9, '[{"skill":"design","learn":true,"contribute":false}]', array['local_markets'], '3_5', 'only_me', 'only_me', 'only_me');
select pg_temp.member(10, '[{"skill":"design","learn":true,"contribute":false}]', array['local_markets'], '3_5', 'all_members', 'my_pods', 'only_me');
select pg_temp.member(11, '[{"skill":"business","learn":true,"contribute":false,"level":"exploring"}]', array['farming'], '12_plus', 'all_members', 'all_members', 'only_me');
select pg_temp.member(12, '[{"skill":"front_end","learn":false,"contribute":true},{"skill":"design","learn":true,"contribute":false}]', '{}', '3_5', 'all_members', 'all_members', 'only_me');

-- The results, for the review document.
select diag(format('R%s  suggested: %-12s  modes: %s', lpad(n::text, 2, '0'), pg_temp.names(n), pg_temp.modes(n))) from generate_series(1, 12) n;

-- ---------------------------------------------------------------------------- criterion 1: beginners (PE-13)
select is(pg_temp.names(1), 'PA,PE', 'scenario: R01 (Exploring) is suggested PA then PE');
select ok(pg_temp.names(1) = pg_temp.names(2) and pg_temp.names(2) = pg_temp.names(3) and pg_temp.names(3) = pg_temp.names(4),
  'C1: Exploring, Practising, Demonstrated and no level shared: the same Pods in the same order');
select ok(pg_temp.without_dev(1) = pg_temp.without_dev(2) and pg_temp.without_dev(2) = pg_temp.without_dev(3) and pg_temp.without_dev(3) = pg_temp.without_dev(4),
  'C1: and the same result on every factor; only the explanation differs');
select is(pg_temp.names(6), pg_temp.names(7), 'C1: a pure learner (Exploring) and a pure contributor (Demonstrated) of the same skills: the same Pods in the same order');
select ok(pg_temp.names(6) <> '-' and pg_temp.names(11) <> '-', 'C1: members who only want to learn are suggested Pods');
select ok((select count(*) from generate_series(1, 12) n where pg_temp.names(n) <> '-') = 11,
  'C1: every member who shares their Skills row gets suggestions (11 of 12; only R09, who keeps Skills private, gets none)');

-- ------------------------------------------------------------------------- criterion 2: collaboration modes
select ok(pg_temp.modes(5) like '%same_skill%', 'C2: same-skill collaboration appears (R05, Data)');
select ok(pg_temp.modes(6) like '%supported_learning%', 'C2: supported learning ("learning with others in this Pod") appears (R06)');
select ok(pg_temp.modes(8) like '%cross_skill%' and pg_temp.modes(12) like '%cross_skill%', 'C2: cross-skill collaboration appears (R08, R12)');

-- ---------------------------------------------------------------------------- criterion 3: private input
select is(pg_temp.names(9), '-', 'C3: Skills kept private: nothing is read, nothing suggested');
update public.member_skills set wants_to_learn = true, can_contribute = true where member_id = pg_temp.rid(9);
update public.onboarding_answers set hours = '12_plus', interests = array['health'] where member_id = pg_temp.rid(9);
select is(pg_temp.names(9), '-', 'C3: changing what is in private rows changes nothing');
insert into snap select 'R10', pg_temp.sugg(10);
update public.onboarding_answers set hours = '12_plus' where member_id = pg_temp.rid(10);
select is(pg_temp.sugg(10), (select j from snap where label = 'R10'), 'C3: hours in an Availability row shared with My Pods only: changing them changes nothing');
select is((select pg_temp.sugg(10) -> 'suggestions' -> 0 -> 'factors' -> 'commitment' ->> 'result'), 'unknown',
  'C3: ... the engine says "we do not know" instead');
select pg_temp.as_id(pg_temp.rid(9));
select public.set_profile_visibility('skills', 'my_pods');
select is(pg_temp.names(9), '-', 'C3: Skills shared with My Pods only: still nothing read');

-- ------------------------------------------------------------------------------- criterion 4: determinism
select ok((select bool_and(pg_temp.sugg(n) = pg_temp.sugg(n)) from generate_series(1, 12) n), 'C4: every member: the same inputs give the same output');
select is((select string_agg(distinct rules_version, ',') from private.suggestion_snapshots), 'v1', 'C4: every stored suggestion names rules v1');

-- ------------------------------------------------------------------------------- criterion 5: popularity
insert into snap select 'R01', pg_temp.sugg(1);
select pg_temp.as_id(pg_temp.rid(5));
select public.request_to_join((select id from pods where label = 'PA'), null, 'learner');
select pg_temp.as_id(pg_temp.rid(8));
select public.request_to_join((select id from pods where label = 'PA'), null, 'builder');
select is(pg_temp.sugg(1), (select j from snap where label = 'R01'), 'C5: other members'' requests to a Pod do not change anyone''s suggestions');
select is(pg_temp.names(7), 'PC,PG,PH', 'C5 setup: R07 has three Pods that tie on fitting factors (ordered by open seats, then age)');
-- F-1 (decided 5 Dec 2026, option a): open seats break ties (PE-8) and may change the order after an acceptance; criterion 5
-- now reads "...never change the output, except through the number of open seats".
create temp table req (id uuid);
select pg_temp.as_id(pg_temp.rid(6));
insert into req select public.request_to_join((select id from pods where label = 'PC'), null, 'learner');
select pg_temp.as_id('b1000000-0000-4000-8000-000000000002');  -- PC's Founder accepts
select public.decide_request((select id from req), true);
select is(pg_temp.names(7), 'PG,PH,PC',
  'C5 as amended (F-1, decided 5 Dec 2026): an acceptance changes the order only through open seats (PC moved down R07''s list)');
select ok(pg_temp.names(7) !~ '-' and (select count(*) from jsonb_array_elements(pg_temp.sugg(7) -> 'suggestions')) = 3,
  'F-1: the same three Pods are still suggested; only their order changed');

select * from finish();
rollback;
