-- D2: evidence review (20261126120000; D2 spec v1 §3). One transaction, rolled back.
-- Personas: A (…0001) member with completed evidence; R1 (…0005) and R2 (…0006) reviewers; L (…0009) Guild lead
-- with a verified, bound TOTP factor (aal2); X (…0010) a member with no role.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(47);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

-- ------------------------------------------------------------------------------------------- set-up (owner)
update public.members set onboarding_completed_at = now() where id = 'b1000000-0000-4000-8000-000000000001';
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into public.role_assignments (member_id, role) values
  ('b1000000-0000-4000-8000-000000000005', 'reviewer'), ('b1000000-0000-4000-8000-000000000006', 'reviewer');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('d2000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'd2 test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values
  ('d2000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id)
values ('d2000000-0000-4000-8000-0000000000a9', 'd2000000-0000-4000-8000-0000000000f9');

-- A's goal and three completed pieces of evidence (as A, through the D1 functions).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
insert into ids select 'goal', public.create_goal('Run interviews', 'research', null);
insert into ids select 'ev' || n, public.save_evidence(null, format('{"title":"Item %s","links":["https://example.com/%s"],"summary":"Did it."}', n, n)::jsonb)
  from generate_series(1, 4) n;
select public.submit_evidence(id) from ids where label like 'ev%';

-- ---------------------------------------------------------------------------------------- privileges
reset role;
select ok(not has_table_privilege('authenticated', 'private.review_assignments', 'SELECT')
          and not has_table_privilege('authenticated', 'private.reviews', 'SELECT')
          and not has_table_privilege('service_role', 'private.reviews', 'SELECT, INSERT, UPDATE, DELETE'),
  'privileges: review tables are closed to every API role (functions only)');
select ok(not has_function_privilege('anon', 'public.assign_review(uuid, uuid, boolean)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.send_review(uuid, text[], text, text)', 'EXECUTE')
          and not has_function_privilege('service_role', 'public.get_review_case(uuid)', 'EXECUTE'),
  'privileges: anonymous visitors and service_role cannot call the review functions');

-- ------------------------------------------------------------------------------------------- assignment
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000009","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$select public.get_assignment_queue()$$, '42501', null, 'V-2: a Guild lead at aal1 is refused (MFA step-up first)');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000010","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$select public.get_assignment_queue()$$, '42501', null, 'V-2: a member without the role is refused');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000009","role":"authenticated","aal":"aal2"}', true);
select is((select jsonb_array_length(public.get_assignment_queue())), 4, 'queue: four completed, unassigned items');
select ok(not (select public.get_assignment_queue()::text ~* 'item|example.com|did it|b1000000-0000-4000-8000-000000000001'),
  'queue: no member identity and no content');
select throws_ok(format($$select public.assign_review('%s', 'b1000000-0000-4000-8000-000000000010')$$, (select id from ids where label = 'ev1')), '22023', null,
  'assign: refused when the person holds no reviewer role');
select throws_ok(format($$select public.assign_review('%s', 'b1000000-0000-4000-8000-000000000001')$$, (select id from ids where label = 'ev1')), '22023', null,
  'assign: refused for the member themselves (no reviewer role)');
insert into ids select 'a1', public.assign_review((select id from ids where label = 'ev1'), 'b1000000-0000-4000-8000-000000000005');
select ok((select id from ids where label = 'a1') is not null, 'assign: the lead assigns ev1 to R1');
select throws_ok(format($$select public.assign_review('%s', 'b1000000-0000-4000-8000-000000000006')$$, (select id from ids where label = 'ev1')), '22023', null,
  'assign: evidence already assigned cannot be assigned again');
insert into ids select 'a2', public.assign_review((select id from ids where label = 'ev2'), 'b1000000-0000-4000-8000-000000000005');
select throws_ok(format($$select public.assign_review('%s', 'b1000000-0000-4000-8000-000000000005')$$, (select id from ids where label = 'ev3')), 'CEW01', null,
  'AP-06: a third of this member in R1''s last three needs confirmation (warning, not a block)');
insert into ids select 'a3', public.assign_review((select id from ids where label = 'ev3'), 'b1000000-0000-4000-8000-000000000005', true);
select ok((select id from ids where label = 'a3') is not null, 'AP-06: with confirmation the repeat is allowed (D2 acceptance)');

-- The member cannot change assigned evidence; nobody can set assigned_at except the assignment functions.
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select throws_ok(format($$select public.save_evidence('%s', '{"title":"Changed"}')$$, (select id from ids where label = 'ev1')), '42501', null,
  'R-13: assigned evidence cannot be edited by the member');
reset role;
select throws_ok(format($$update public.evidence set assigned_at = null where id = '%s'$$, (select id from ids where label = 'ev1')), '42501', null,
  'only the assignment functions can change assigned_at (not even the owner directly)');

-- ---------------------------------------------------------------------------------------- reviewer R1
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000006","role":"authenticated","aal":"aal1"}', true);
select throws_ok(format($$select public.get_review_case('%s')$$, (select id from ids where label = 'a1')), '42501', null,
  'another reviewer cannot open R1''s case');
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal1"}', true);
select is((select jsonb_array_length(public.get_my_assignments())), 3, 'R1 sees their three assignments');
select is((select public.get_review_case((select id from ids where label = 'a1')) ->> 'member_name'), 'Ada',
  'V-10: the case shows the member''s display name');
select ok(not ((select public.get_review_case((select id from ids where label = 'a1'))) ?| array['member_id', 'country', 'city', 'time_zone', 'email']),
  'V-10: the case holds nothing else about the member');
select throws_ok(format($$select public.send_review('%s', array['meets','meets','meets'], 'meets', 'Good')$$, (select id from ids where label = 'a1')), '22023', null,
  'V-6: three ratings are refused (D2 acceptance)');
select throws_ok(format($$select public.send_review('%s', array['meets','meets','meets','great'], 'meets', 'Good')$$, (select id from ids where label = 'a1')), '23514', null,
  'V-6: an unknown rating is refused');
select throws_ok(format($$select public.send_review('%s', array['meets','meets','meets','meets'], null, 'Good')$$, (select id from ids where label = 'a1')), '23502', null,
  'V-6: no decision is refused (D2 acceptance)');
select throws_ok(format($$select public.send_review('%s', array['meets','meets','meets','meets'], 'meets', '  ')$$, (select id from ids where label = 'a1')), '23502', null,
  'V-6: no feedback is refused');
select lives_ok(format($$select public.send_review('%s', array['meets','strong','meets','not_yet'], 'not_yet', 'Close. Add notes on consent.')$$, (select id from ids where label = 'a1')),
  'V-6: a complete review is sent');
select throws_ok(format($$select public.send_review('%s', array['meets','meets','meets','meets'], 'meets', 'Again')$$, (select id from ids where label = 'a1')), '55000', null,
  'a sent review cannot be sent again');
select lives_ok(format($$select public.add_correction('%s', 'I meant: add a consent line.')$$, (select id from ids where label = 'a1')),
  'V-7: a correction is appended');
-- More information on a2.
select lives_ok(format($$select public.ask_for_more_information('%s', 'Who did you interview?')$$, (select id from ids where label = 'a2')),
  'V-5: the reviewer asks for more information');
select throws_ok(format($$select public.send_review('%s', array['meets','meets','meets','meets'], 'meets', 'Ok')$$, (select id from ids where label = 'a2')), '55000', null,
  'V-5: the decision waits for the member''s reply');
-- R1 declares a conflict on a3.
select lives_ok(format($$select public.declare_conflict('%s')$$, (select id from ids where label = 'a3')), 'V-3: R1 declares a conflict on a3');

-- --------------------------------------------------------------------------------------- immutability
reset role;
select throws_ok(format($$update private.reviews set decision = 'meets' where assignment_id = '%s'$$, (select id from ids where label = 'a1')), '42501', null,
  'V-7: a sent review cannot be changed, even by the owner (D2 acceptance)');
select throws_ok(format($$delete from private.reviews where assignment_id = '%s'$$, (select id from ids where label = 'a1')), '42501', null,
  'V-7: a sent review cannot be deleted');
select throws_ok($$update private.review_corrections set body = 'edited'$$, '42501', null, 'V-7: corrections cannot be changed');
select is((select status from private.review_assignments where id = (select id from ids where label = 'a3')), 'declined', 'declare: the assignment is declined');
select is((select assigned_at from public.evidence where id = (select id from ids where label = 'ev3')), null, 'declare: the evidence goes back to the queue');
select is((select kind from public.declared_links where member_id = 'b1000000-0000-4000-8000-000000000005'
             and other_member_id = 'b1000000-0000-4000-8000-000000000001' and ended_at is null), 'reviewer_conflict',
  'V-3: the conflict is recorded as a declared link');

-- The declared link now blocks R1 for this member.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000009","role":"authenticated","aal":"aal2"}', true);
select throws_ok(format($$select public.assign_review('%s', 'b1000000-0000-4000-8000-000000000005', true)$$, (select id from ids where label = 'ev3')), 'CEC01', null,
  'V-2: a conflicting reviewer is refused, even with confirmation (D2 acceptance)');
select is((select o ->> 'conflict' from jsonb_array_elements(public.get_reviewer_options((select id from ids where label = 'ev3'))) o
           where o ->> 'reviewer_id' = 'b1000000-0000-4000-8000-000000000005'), 'declared_link',
  'reviewer options show the conflict to the lead');

-- ------------------------------------------------------------------------------------------------ member
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select public.get_evidence_reviews((select id from ids where label = 'ev1')) -> 0 -> 'review' ->> 'decision'), 'not_yet',
  'V-9: the member sees the decision');
select ok(not ((select public.get_evidence_reviews((select id from ids where label = 'ev1'))::text) ~ 'b1000000-0000-4000-8000-000000000005|reviewer_id'),
  'V-10: the member never sees who reviewed');
select is((select jsonb_array_length(public.get_evidence_reviews((select id from ids where label = 'ev1')) -> 0 -> 'corrections')), 1,
  'the member sees the correction');
select lives_ok(format($$select public.reply_to_reviewer('%s', 'Two classmates.')$$, (select id from ids where label = 'a2')), 'V-5: the member replies once');
select throws_ok(format($$select public.reply_to_reviewer('%s', 'Again')$$, (select id from ids where label = 'a2')), '55000', null, 'V-5: only one reply');
insert into ids select 'rev', public.start_revision((select id from ids where label = 'ev1'));
select is((select status || '|' || (revision_of = (select id from ids where label = 'ev1'))::text from public.evidence where id = (select id from ids where label = 'rev')),
  'draft|true', 'V-9: "Start a revised version" makes a linked draft');
select throws_ok(format($$select public.start_revision('%s')$$, (select id from ids where label = 'ev4')), '22023', null,
  'V-9: only "not yet" evidence can be revised');

-- X sees nothing.
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000010","role":"authenticated","aal":"aal1"}', true);
select is((select public.get_evidence_reviews((select id from ids where label = 'ev1'))), '[]'::jsonb, 'another member sees none of A''s reviews');

-- ------------------------------------------------------------------------------------------------- audit
reset role;
select is((select string_agg(action || ':' || coalesce(metadata ->> 'decision', metadata ->> 'repeat_warning', '-'), ',' order by action, metadata::text)
           from audit.events where subject_member_id = 'b1000000-0000-4000-8000-000000000001' and action like 'review.%'),
  'review.assigned:false,review.assigned:false,review.assigned:true,review.conflict_declared:-,review.correction_added:-,review.opened:-,review.question_asked:-,review.reply:-,review.sent:not_yet',
  'V-11: every review action audited once, with only the decision or repeat flag as details');
select ok(not exists (select 1 from audit.events where action like 'review.%' and metadata::text ~* 'consent|classmates|interview'),
  'V-11: no feedback, question, reply or correction text in any event');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select string_agg(distinct actor, ',' order by actor) from public.access_log_entries where action like 'review.%'),
  'guild_lead,reviewer,you', 'access log: the member sees review actions by role and their own reply as "you"');

select * from finish();
rollback;
