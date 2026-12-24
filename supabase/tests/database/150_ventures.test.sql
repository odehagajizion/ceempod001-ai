-- E1 + H3: venture proposals and Guild review (20261204120000; spec v1, V-1 to V-10). One transaction, rolled back.
-- A (…0001) and C (…0003) apply; E (…0004) is a plain member; R (…0005) Guild reviewer with a declared link to C;
-- L (…0009) Guild lead. Guild roles are bound to a verified TOTP factor, so they count only at aal2.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(59);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  ('e1000000-0000-4000-8000-0000000000f5', 'b1000000-0000-4000-8000-000000000005', 'e1 r', 'totp', 'verified', now(), now()),
  ('e1000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'e1 l', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values
  ('e1000000-0000-4000-8000-0000000000a5', 'b1000000-0000-4000-8000-000000000005', 'guild_reviewer'),
  ('e1000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values
  ('e1000000-0000-4000-8000-0000000000a5', 'e1000000-0000-4000-8000-0000000000f5'),
  ('e1000000-0000-4000-8000-0000000000a9', 'e1000000-0000-4000-8000-0000000000f9');
insert into public.declared_links (member_id, other_member_id, kind) values
  ('b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000003', 'family');

create function pg_temp.as_member(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    format('{"sub":"b1000000-0000-4000-8000-00000000000%s","role":"authenticated","aal":"%s"}', n, aal), true)
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
-- A, C and the plain member E finished onboarding; B (…0002) has not.
update public.members set onboarding_completed_at = now(), closing_at = null
  where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000004');
update public.members set onboarding_completed_at = null where id = 'b1000000-0000-4000-8000-000000000002';
-- A valid proposal, with one field replaced.
create function pg_temp.p(k text default null, v jsonb default null) returns jsonb language sql as $$
  select jsonb_build_object(
    'name', 'Map for all', 'summary', 'Accessible city maps that work with screen readers.',
    'areas', jsonb_build_array('software'),
    'problem', 'Blind and low-vision people struggle with map apps that assume sight at every step.',
    'approach', 'Start with audio-first routes for one neighbourhood, tested weekly with real users.',
    'stage', 'prototype', 'team', 'pod', 'support', jsonb_build_array('feedback'),
    'links', jsonb_build_array('https://example.com/pitch'))
    || case when k is null then '{}'::jsonb else jsonb_build_object(k, v) end
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------------------------- shape
select ok(not has_table_privilege('authenticated', 'private.venture_applications', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.venture_versions', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.venture_events', 'SELECT, INSERT, UPDATE, DELETE')
          and not has_table_privilege('authenticated', 'private.venture_notes', 'SELECT, INSERT, UPDATE, DELETE'),
  'V-9: no API access to any venture table');
select is((select count(*)::int from unnest(array['public.submit_venture(jsonb)', 'public.resubmit_venture(uuid, jsonb)',
              'public.get_my_ventures()', 'public.get_venture_queue()', 'public.get_venture_application(uuid)',
              'public.start_venture_review(uuid)', 'public.add_venture_note(uuid, text)', 'public.decide_venture(uuid, text, text)']) f
           where has_function_privilege('anon', f::regprocedure, 'EXECUTE')
              or not has_function_privilege('authenticated', f::regprocedure, 'EXECUTE')), 0,
  'privileges: the eight functions are executable by signed-in members only');

-- ---------------------------------------------------------------------------------------------- applicant
set local role authenticated;
select pg_temp.as_member('1');
select throws_ok($q$select public.submit_venture(pg_temp.p('budget', '"1000"'))$q$, '22023', null, 'submit: an unknown field is refused');
select throws_ok($q$select public.submit_venture(pg_temp.p('name', '"Ma"'))$q$, '23514', null, 'submit: a name under 3 characters is refused');
select throws_ok($q$select public.submit_venture(pg_temp.p('support', '["mentoring"]'))$q$, '23514', null,
  'submit: "mentoring" is not a support option (R-05)');
select throws_ok($q$select public.submit_venture(pg_temp.p('links', '["http://example.com"]'))$q$, '22023', null,
  'submit: a link that is not https is refused');
select lives_ok($q$insert into ids select 'a1', public.submit_venture(pg_temp.p())$q$, 'submit: a valid proposal is sent');
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '55000', null, 'V-3: a second open application is refused');
select is(public.get_my_ventures() -> 0 ->> 'status', 'submitted', 'my applications: the new one is submitted');
select throws_ok($q$select public.get_venture_queue()$q$, '42501', null, 'a member without a Guild role cannot see the queue');
select throws_ok($q$select public.get_venture_application(pg_temp.id('a1'))$q$, '42501', null,
  'the applicant cannot open their own application through the Guild function (no notes reach them)');
select throws_ok($q$select public.resubmit_venture(pg_temp.id('a1'), pg_temp.p())$q$, '55000', null,
  'resubmitting is refused unless changes were requested');

select pg_temp.as_member('3');
select lives_ok($q$insert into ids select 'c1', public.submit_venture(pg_temp.p('name', '"Farm ledger"'))$q$,
  'C sends an application too');

select pg_temp.as_member('4', 'aal2');
select throws_ok($q$select public.get_venture_application(pg_temp.id('a1'))$q$, '42501', null,
  'a member without a Guild role cannot open an application, even at aal2');
select throws_ok($q$select public.start_venture_review(pg_temp.id('a1'))$q$, '42501', null,
  'a member without a Guild role cannot start a review');

-- ---------------------------------------------------------------------------------------------- reviewer
select pg_temp.as_member('5');
select throws_ok($q$select public.get_venture_queue()$q$, '42501', null, 'a Guild reviewer at aal1 is refused (step-up needed)');
select pg_temp.as_member('5', 'aal2');
select is((select q ->> 'name' from jsonb_array_elements(public.get_venture_queue()) q where (q ->> 'application_id')::uuid = pg_temp.id('a1')),
  'Map for all', 'queue: an independent application shows its name');
select is((select q ->> 'conflict' from jsonb_array_elements(public.get_venture_queue()) q where (q ->> 'application_id')::uuid = pg_temp.id('c1')),
  'declared_link', 'V-5: an application from someone R declared a link with is marked as a conflict');
select ok((select not (q ? 'name' or q ? 'summary' or q ? 'applicant') from jsonb_array_elements(public.get_venture_queue()) q
           where (q ->> 'application_id')::uuid = pg_temp.id('c1')), 'V-5: and carries no name, summary or applicant');
select throws_ok($q$select public.get_venture_application(pg_temp.id('c1'))$q$, 'P0002', null, 'V-5: R cannot open C''s application');
select is(public.get_venture_application(pg_temp.id('a1')) ->> 'applicant', 'Ada', 'R opens A''s application (display name only)');
select is(public.get_venture_application(pg_temp.id('a1')) ->> 'can_decide', 'false', 'a Guild reviewer cannot decide');
select throws_ok($q$select public.decide_venture(pg_temp.id('a1'), 'accepted', repeat('x', 50))$q$, '42501', null,
  'V-4: only a Guild lead decides');
select lives_ok($q$select public.start_venture_review(pg_temp.id('a1'))$q$, 'R moves A''s application into review');
select throws_ok($q$select public.start_venture_review(pg_temp.id('a1'))$q$, '55000', null, 'review can only start once');
select lives_ok($q$select public.add_venture_note(pg_temp.id('a1'), 'Promising; ask who tested it')$q$, 'R adds a confidential note');
select throws_ok($q$select public.add_venture_note(pg_temp.id('a1'), 'no')$q$, '23514', null, 'a note under 5 characters is refused');
select throws_ok($q$select public.add_venture_note(pg_temp.id('c1'), 'Looks good to me')$q$, 'P0002', null,
  'V-5: R cannot note on C''s application');

-- ---------------------------------------------------------------------------------------------- applicant sees
select pg_temp.as_member('1');
select is(public.get_my_ventures() -> 0 ->> 'status', 'in_review', 'the applicant sees "in review"');
select ok(public.get_my_ventures()::text not like '%Promising%' and not (public.get_my_ventures() -> 0 ? 'notes'),
  'V-7: the applicant never sees the confidential note');
select is((select string_agg(action || ':' || actor, ',' order by action) from public.access_log_entries where action like 'venture.%'),
  'venture.note_added:guild_reviewer,venture.opened:guild_reviewer,venture.opened:guild_reviewer,venture.review_started:guild_reviewer,venture.submitted:you',
  'R-06: every Guild open, the review start and the note are in the applicant''s access log, by role');

-- ---------------------------------------------------------------------------------------------- lead decides
select pg_temp.as_member('9', 'aal2');
select throws_ok($q$select public.decide_venture(pg_temp.id('a1'), 'accepted', 'Too short')$q$, '23514', null,
  'V-6: a decision needs feedback of at least 40 characters');
select throws_ok($q$select public.decide_venture(pg_temp.id('a1'), 'approved', repeat('x', 50))$q$, '22023', null,
  'an unknown outcome is refused');
select lives_ok($q$select public.decide_venture(pg_temp.id('a1'), 'changes_requested',
                  'Clear problem. Please describe who tested the prototype and what they said.')$q$,
  'the lead requests changes, with feedback');

select pg_temp.as_member('1');
select is(public.get_my_ventures() -> 0 -> 'history' -> -1 ->> 'feedback',
  'Clear problem. Please describe who tested the prototype and what they said.', 'the applicant sees the feedback');
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '55000', null, 'changes requested still counts as open');
select lives_ok($q$select public.resubmit_venture(pg_temp.id('a1'), pg_temp.p('summary', '"Accessible maps, tested with five blind users."'))$q$,
  'the applicant resubmits an updated version');
select is(public.get_my_ventures() -> 0 ->> 'status', 'submitted', 'resubmitted: back to submitted');
select is(public.get_my_ventures() -> 0 -> 'proposal' ->> 'version', '2', 'the new version is the one shown');

select pg_temp.as_member('9', 'aal2');
select lives_ok($q$select public.decide_venture(pg_temp.id('a1'), 'accepted',
                  'Accepted. The user testing answers our question; form the Pod next.')$q$, 'the lead accepts');
select throws_ok($q$select public.decide_venture(pg_temp.id('a1'), 'declined', repeat('x', 50))$q$, '55000', null,
  'R-18: an accepted application cannot be decided again (no Undo)');
select throws_ok($q$select public.add_venture_note(pg_temp.id('a1'), 'Late thought')$q$, '55000', null,
  'no notes after a final decision');

select pg_temp.as_member('1');
select is(public.get_my_ventures() -> 0 ->> 'status', 'accepted', 'the applicant sees "accepted"');
-- Both decisions were made in this one transaction (same occurred_at), so compare the set, not the order.
select is((select string_agg(details ->> 'outcome', ',' order by details ->> 'outcome') from public.access_log_entries
           where action = 'venture.decided'),
  'accepted,changes_requested', 'the access log shows each decision''s outcome');
select lives_ok($q$insert into ids select 'a2', public.submit_venture(pg_temp.p('name', '"Second idea"'))$q$,
  'after a final decision, a new application can be sent');

-- ---------------------------------------------------------------------------------------------- as the owner
reset role;
select is((select count(*)::int from private.venture_versions where application_id = pg_temp.id('a1')), 2,
  'V-9: both versions of A''s application are kept');
select throws_ok($q$update private.venture_events set feedback = null$q$, '42501', null, 'history never changes');
select throws_ok($q$update private.venture_applications set status = 'submitted' where id = (select id from ids where label = 'a1')$q$,
  '42501', null, 'a decided application never changes');
select is((select count(*)::int from audit.events where action like 'venture.%'
             and (metadata::text ~* 'promising|tested|prototype|map for all' or metadata - 'outcome' <> '{}'::jsonb)), 0,
  'V-8: no audit event carries proposal, note or feedback text (only the outcome)');

-- Daily limit (V-3): E already sent 3 versions today (a declined application, set up as the owner).
insert into private.venture_applications (id, applicant_id, status, decided_at)
values ('e1000000-0000-4000-8000-0000000000e4', 'b1000000-0000-4000-8000-000000000004', 'declined', now());
insert into private.venture_versions (application_id, version, name, summary, areas, problem, approach, stage, team, support)
select 'e1000000-0000-4000-8000-0000000000e4', v, 'Old idea', 'An earlier idea that was declined today.', array['other'],
       repeat('p', 40), repeat('a', 40), 'idea', 'solo', array['feedback'] from generate_series(1, 3) v;
set local role authenticated;
select pg_temp.as_member('4');
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '54000', null, 'V-3: at most 3 submissions a day');

reset role;
set local role anon;
select throws_ok($q$select public.get_my_ventures()$q$, '42501', null, 'anonymous visitors cannot call the functions');

-- ---------------------------------------------------------------------- P1 step 2: member access (20261217130000)
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '42501', null, 'access: no session, no application');
select pg_temp.as_member('2');
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '55000', 'finish onboarding first',
  'access: someone who has not finished onboarding (so has not paid, when the fee is on) cannot apply');
select throws_ok($q$select public.resubmit_venture(pg_temp.id('c1'), pg_temp.p())$q$, '55000', 'finish onboarding first',
  'access: nor resubmit');
select is(public.get_my_ventures(), '[]'::jsonb, 'access: the refusal left nothing behind');
reset role;
update public.members set onboarding_completed_at = now(), closing_at = now() where id = 'b1000000-0000-4000-8000-000000000002';
set local role authenticated;
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '55000', 'your account is closing; cancel the closure to use Ceempod again',
  'access: a closing account cannot apply');
reset role;
update public.members set closing_at = null where id = 'b1000000-0000-4000-8000-000000000002';
insert into private.policy_publications (policy_id, version, published_on, effective_on, content_sha256, member_action_required)
select p, '1.0', current_date - 2, current_date - 1, repeat('a', 64), true from unnest(array['terms', 'privacy', 'age_eligibility']) p;
set local role authenticated;
select throws_ok($q$select public.submit_venture(pg_temp.p())$q$, '55000', 'confirm the current policy declarations first',
  'access: a member with declarations due confirms them first');
select pg_temp.as_member('3');
select is(jsonb_array_length(public.get_my_ventures()), 1, 'access: someone with declarations due can still read the application they sent');
select pg_temp.as_member('2');
reset role;
insert into public.policy_acceptances (member_id, policy_id, version, declaration, kind, source, content_sha256)
select m.id, p.policy_id, p.version, private.declaration_for(p.policy_id),
       case when p.policy_id = 'privacy' then 'acknowledged' else 'accepted' end, 'signup', p.content_sha256
from public.members m cross join private.policy_publications p where m.id = 'b1000000-0000-4000-8000-000000000002';
set local role authenticated;
select lives_ok($q$select public.submit_venture(pg_temp.p('name', '"First map"'))$q$, 'access: with everything in place the member can apply');
reset role;

select * from finish();
rollback;
