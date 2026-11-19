-- D4: evidence appeals (20261128120000; D4 spec v1 §3). One transaction, rolled back.
-- A (…0001) member; R1 (…0005) original reviewer; R2 (…0006) independent reviewer; R3 (…0007) reviewer with a
-- declared link to A; L (…0009) Guild lead with a verified, bound TOTP factor (aal2); B (…0002) another member.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(34);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now() where id = 'b1000000-0000-4000-8000-000000000001';
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000001', 'Ada')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into public.role_assignments (member_id, role) values
  ('b1000000-0000-4000-8000-000000000005', 'reviewer'), ('b1000000-0000-4000-8000-000000000006', 'reviewer'),
  ('b1000000-0000-4000-8000-000000000007', 'reviewer');
insert into public.declared_links (member_id, other_member_id, kind)
values ('b1000000-0000-4000-8000-000000000007', 'b1000000-0000-4000-8000-000000000001', 'reviewer_conflict');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('d4000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'd4 test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('d4000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('d4000000-0000-4000-8000-0000000000a9', 'd4000000-0000-4000-8000-0000000000f9');

create function pg_temp.as_(who text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"b1000000-0000-4000-8000-0000000000%s","role":"authenticated","aal":"%s"}', who, aal), true);
$$;
create function pg_temp.submit(label text) returns void language plpgsql as $$
begin
  perform pg_temp.as_('01');
  insert into ids select label, public.save_evidence(null, format('{"title":"%s","skill":"research","links":["https://example.com/%s"],"summary":"Done."}', label, label)::jsonb);
  perform public.submit_evidence((select id from ids i where i.label = submit.label));
end $$;
create function pg_temp.assign(label text) returns void language plpgsql as $$
begin
  perform pg_temp.as_('09', 'aal2');
  insert into ids select 'a_' || label, public.assign_review((select id from ids i where i.label = assign.label), 'b1000000-0000-4000-8000-000000000005', true);
end $$;
create function pg_temp.send(label text, decision text) returns void language plpgsql as $$
begin
  perform pg_temp.as_('05');
  perform public.send_review((select id from ids i where i.label = 'a_' || send.label), array['meets','meets','meets','meets'], decision, 'Feedback.');
end $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
select pg_temp.as_('01');
select public.create_goal('Research well', 'research', null);
select pg_temp.submit('e1'); select pg_temp.assign('e1'); select pg_temp.send('e1', 'not_yet');
select pg_temp.submit('e2'); select pg_temp.assign('e2'); select pg_temp.send('e2', 'meets');
select pg_temp.submit('e3'); select pg_temp.assign('e3');
reset role;
-- e3: a "not yet" review sent 15 days ago (the owner writes it through the same rules; sent reviews cannot be backdated later).
insert into private.reviews (assignment_id, rating_1, rating_2, rating_3, rating_4, decision, feedback, sent_at)
select id, 'meets', 'meets', 'meets', 'not_yet', 'not_yet', 'Old.', now() - interval '15 days' from ids where label = 'a_e3';
update private.review_assignments set status = 'sent' where id = (select id from ids where label = 'a_e3');

-- --------------------------------------------------------------------------------------------- filing
set local role authenticated;
select pg_temp.as_('01');
select throws_ok(format($$select public.file_appeal('%s', 'Please look again.')$$, (select id from ids where label = 'a_e2')), '22023', null,
  'A-1: a "meets" decision cannot be appealed');
select throws_ok(format($$select public.file_appeal('%s', 'Too late?')$$, (select id from ids where label = 'a_e3')), '55000', null,
  'A-2: after 14 days the appeal is refused');
select throws_ok(format($$select public.file_appeal('%s', '  ')$$, (select id from ids where label = 'a_e1')), '23502', null,
  'A-3: a reason is required');
select pg_temp.as_('02');
select throws_ok(format($$select public.file_appeal('%s', 'Not mine')$$, (select id from ids where label = 'a_e1')), '42501', null,
  'another member cannot appeal A''s review');
select pg_temp.as_('01');
insert into ids select 'ap', public.file_appeal((select id from ids where label = 'a_e1'), 'I added consent notes in the guide.');
select ok((select id from ids where label = 'ap') is not null, 'A-1: A appeals the "not yet" within 14 days');
select throws_ok(format($$select public.file_appeal('%s', 'Again')$$, (select id from ids where label = 'a_e1')), '23505', null,
  'A-6: one appeal per review');
select is((select (public.get_evidence_reviews((select id from ids where label = 'e1')) -> 0 -> 'appeal' ->> 'status')), 'filed',
  'the member sees the appeal as filed');

-- ------------------------------------------------------------------------------------ levels while open
select is((select l ->> 'level' from jsonb_array_elements(public.get_my_levels()) l where l ->> 'skill' = 'research'), 'practising',
  'the level from e2 stands while the appeal is open');
reset role;
select throws_ok($$insert into private.skill_level_events (member_id, skill, from_level, to_level, assignment_id, evidence_root)
                   select 'b1000000-0000-4000-8000-000000000001', 'research', 'practising', 'exploring', id, (select id from ids where label = 'e1')
                   from ids where label = 'a_e1'$$, '23514', null,
  'A-8, 8.10-5: a level cannot decrease while an appeal is open (D4 acceptance)');

-- ------------------------------------------------------------------------------------------ assignment
set local role authenticated;
select pg_temp.as_('09', 'aal1');
select throws_ok($$select public.get_appeal_queue()$$, '42501', null, 'A-4: a Guild lead at aal1 is refused');
select pg_temp.as_('09', 'aal2');
select is((select jsonb_array_length(public.get_appeal_queue())), 1, 'the lead sees one appeal waiting');
select is((select string_agg(o ->> 'reviewer_id' || '=' || coalesce(o ->> 'conflict', 'ok'), ',' order by o ->> 'reviewer_id')
           from jsonb_array_elements(public.get_appeal_queue() -> 0 -> 'options') o),
  'b1000000-0000-4000-8000-000000000005=original_reviewer,b1000000-0000-4000-8000-000000000006=ok,b1000000-0000-4000-8000-000000000007=declared_link',
  'A-4: options show who is not independent');
select throws_ok(format($$select public.assign_appeal('%s', 'b1000000-0000-4000-8000-000000000005')$$, (select id from ids where label = 'ap')), 'CEC01', null,
  'A-4: the original reviewer cannot decide (D4 acceptance)');
select throws_ok(format($$select public.assign_appeal('%s', 'b1000000-0000-4000-8000-000000000007')$$, (select id from ids where label = 'ap')), 'CEC01', null,
  'A-4: a reviewer linked to the member cannot decide (D4 acceptance)');
select throws_ok(format($$select public.assign_appeal('%s', 'b1000000-0000-4000-8000-000000000001')$$, (select id from ids where label = 'ap')), '22023', null,
  'A-4: the member cannot decide their own appeal');
select lives_ok(format($$select public.assign_appeal('%s', 'b1000000-0000-4000-8000-000000000006')$$, (select id from ids where label = 'ap')),
  'A-4: an independent reviewer is assigned');

-- --------------------------------------------------------------------------------------------- decision
select pg_temp.as_('05');
select throws_ok(format($$select public.get_appeal_case('%s')$$, (select id from ids where label = 'ap')), '42501', null,
  'the original reviewer cannot open the appeal');
select pg_temp.as_('06');
select is((select public.get_appeal_case((select id from ids where label = 'ap')) ->> 'reason'), 'I added consent notes in the guide.',
  'A-9: the decider sees the member''s reason');
select is((select public.get_appeal_case((select id from ids where label = 'ap')) -> 'review' ->> 'decision'), 'not_yet',
  'A-9: the decider sees the original review');
select throws_ok(format($$select public.decide_appeal('%s', null, 'Reasons')$$, (select id from ids where label = 'ap')), '22023', null,
  'A-5: an outcome is required');
select throws_ok(format($$select public.decide_appeal('%s', 'upheld', ' ')$$, (select id from ids where label = 'ap')), '23514', null,
  'A-5: reasoning is required');
select lives_ok(format($$select public.decide_appeal('%s', 'upheld', 'The guide now covers consent.')$$, (select id from ids where label = 'ap')),
  'A-5: the decider upholds with reasoning');
select throws_ok(format($$select public.decide_appeal('%s', 'not_upheld', 'Changed my mind')$$, (select id from ids where label = 'ap')), '55000', null,
  'A-5: a decision never changes');

-- ------------------------------------------------------------------------------------------ after
select pg_temp.as_('01');
select is((select l ->> 'level' from jsonb_array_elements(public.get_my_levels()) l where l ->> 'skill' = 'research'), 'demonstrated',
  'A-5: upheld raises the level one step');
select is((select public.get_evidence_reviews((select id from ids where label = 'e1')) -> 0 -> 'appeal' ->> 'outcome'), 'upheld',
  'the member sees the outcome');
select ok(not ((select public.get_evidence_reviews((select id from ids where label = 'e1'))::text) ~ 'b1000000-0000-4000-8000-000000000006|decider'),
  'A-9: the member never learns who decided');
select pg_temp.as_('05');
select is((select public.get_review_case((select id from ids where label = 'a_e1')) ->> 'appeal_outcome'), 'upheld',
  'A-9: the original reviewer sees the outcome');
select ok(not ((select public.get_review_case((select id from ids where label = 'a_e1'))::text) ~ 'consent notes'),
  'A-9: and not the member''s reason');

reset role;
select is((select decision from private.reviews where assignment_id = (select id from ids where label = 'a_e1')), 'not_yet',
  'A-7: the original review is unchanged (D4 acceptance)');
select ok((select appeal_id = (select id from ids where label = 'ap') and assignment_id is null
           from private.skill_level_events where to_level = 'demonstrated'), 'the raise references the appeal');
select throws_ok($$update private.appeals set outcome = 'not_upheld'$$, '42501', null, 'a decided appeal cannot be changed, even by the owner');
select throws_ok($$delete from private.appeals$$, '42501', null, 'appeals are never deleted');
select is((select string_agg(action || ':' || coalesce(metadata ->> 'outcome', '-'), ',' order by action) from audit.events where action like 'appeal.%'),
  'appeal.assigned:-,appeal.decided:upheld,appeal.filed:-', 'A-10: each step audited once; outcome only');
set local role authenticated;
select pg_temp.as_('01');
select is((select string_agg(actor || ':' || action, ',' order by action) from public.access_log_entries where action like 'appeal.%'),
  'guild_lead:appeal.assigned,reviewer:appeal.decided,you:appeal.filed', 'A-10: the member sees each step by role');

select * from finish();
rollback;
