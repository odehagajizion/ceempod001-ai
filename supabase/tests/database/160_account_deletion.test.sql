-- R-26: shared work after account deletion (20261205120000). One transaction, rolled back: the Auth users deleted
-- here come back. A (…0001) member with evidence; C (…0003) reviewer; B (…0002) and D (…0004) join a Pod;
-- R (…0005) reviewer; R2 (…0006) appeal decider; F (…0007) Pod Founder; L (…0009) Guild lead (aal2).
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(41);

create temp table ids (label text primary key, id uuid not null);
grant select, insert on ids to authenticated;

update public.members set onboarding_completed_at = now()
 where id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
              'b1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000007');
insert into public.profiles (member_id, display_name) values ('b1000000-0000-4000-8000-000000000007', 'Fola')
on conflict (member_id) do update set display_name = excluded.display_name;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('26000000-0000-4000-8000-0000000000f9', 'b1000000-0000-4000-8000-000000000009', 'r26 test', 'totp', 'verified', now(), now());
insert into public.role_assignments (id, member_id, role) values ('26000000-0000-4000-8000-0000000000a9', 'b1000000-0000-4000-8000-000000000009', 'guild_lead');
insert into private.role_assignment_factors (assignment_id, factor_id) values ('26000000-0000-4000-8000-0000000000a9', '26000000-0000-4000-8000-0000000000f9');
-- Roles granted BY the lead L: deleting L used to fail on this reference.
insert into public.role_assignments (id, member_id, role, granted_by) values
  ('26000000-0000-4000-8000-0000000000a3', 'b1000000-0000-4000-8000-000000000003', 'reviewer', 'b1000000-0000-4000-8000-000000000009'),
  ('26000000-0000-4000-8000-0000000000a5', 'b1000000-0000-4000-8000-000000000005', 'reviewer', 'b1000000-0000-4000-8000-000000000009'),
  ('26000000-0000-4000-8000-0000000000a6', 'b1000000-0000-4000-8000-000000000006', 'reviewer', 'b1000000-0000-4000-8000-000000000009');

create function pg_temp.as_(who text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"b1000000-0000-4000-8000-0000000000%s","role":"authenticated","aal":"%s"}', who, aal), true);
$$;
create function pg_temp.id(l text) returns uuid language sql as $$ select id from ids where label = l $$;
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

-- ------------------------------------------------------------------------------------------- set-up (API)
set local role authenticated;
-- Reviews: e1 open (R has not sent it); e2 and e3 sent "not yet" and appealed; e3's appeal is decided.
select pg_temp.as_('01');
select public.create_goal('Research well', 'research', null);
select pg_temp.submit('e1'); select pg_temp.assign('e1');
select pg_temp.submit('e2'); select pg_temp.assign('e2'); select pg_temp.send('e2', 'not_yet');
select pg_temp.submit('e3'); select pg_temp.assign('e3'); select pg_temp.send('e3', 'not_yet');
select pg_temp.as_('01');
insert into ids select 'ap2', public.file_appeal(pg_temp.id('a_e2'), 'Please look again.');
insert into ids select 'ap3', public.file_appeal(pg_temp.id('a_e3'), 'Please look again.');
select pg_temp.as_('09', 'aal2');
select public.assign_appeal(pg_temp.id('ap2'), 'b1000000-0000-4000-8000-000000000006');
select public.assign_appeal(pg_temp.id('ap3'), 'b1000000-0000-4000-8000-000000000006');
select pg_temp.as_('06');
select public.decide_appeal(pg_temp.id('ap3'), 'not_upheld', 'The review stands.');
-- Pods: F founds P1 (B joins, D asks and waits) and P2 (alone).
select pg_temp.as_('07');
insert into ids select 'p1', public.create_pod('Shared work', 'A Pod that keeps going after its Founder leaves.', array['research'], 4, '3-6', 'weekly');
insert into ids select 'p2', public.create_pod('Solo work', 'A Pod nobody else has joined, so it is erased.', array['research'], 3, '3-6', 'weekly');
select pg_temp.as_('02');
insert into ids select 'rb', public.request_to_join(pg_temp.id('p1'), 'Hello', 'builder');
select pg_temp.as_('07');
select public.decide_request(pg_temp.id('rb'), true);
select pg_temp.as_('04');
insert into ids select 'rd', public.request_to_join(pg_temp.id('p1'), 'Hi', 'learner');
reset role;

-- ------------------------------------------------------------------------------------------------- shape
select is((select string_agg(x, ',' order by x) from (
             select c.conrelid::regclass::text || '.' || a.attname::text || '=' || c.confdeltype::text as x
             from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
             where c.contype = 'f' and c.confrelid = 'public.members'::regclass
               and (c.conrelid::regclass::text, a.attname::text) in (('role_assignments', 'granted_by'), ('role_assignments', 'revoked_by'),
                 ('private.review_assignments', 'reviewer_id'), ('private.review_assignments', 'assigned_by'),
                 ('private.appeals', 'decider_id'), ('private.appeals', 'assigned_by'),
                 ('private.join_requests', 'decided_by'), ('private.pods', 'founder_id'))) s),
  'private.appeals.assigned_by=n,private.appeals.decider_id=n,private.join_requests.decided_by=n,private.pods.founder_id=n,'
  || 'private.review_assignments.assigned_by=n,private.review_assignments.reviewer_id=n,role_assignments.granted_by=n,role_assignments.revoked_by=n',
  'shape: every reference to another member that shared records keep is set to null on deletion (none blocks it)');
select ok(exists (select 1 from pg_trigger where tgname = 'members_prepare_deletion' and tgrelid = 'public.members'::regclass),
  'shape: the account deletion runs its preparation first');
select ok(not has_function_privilege('authenticated', 'private.prepare_member_deletion()', 'EXECUTE')
          and not has_function_privilege('anon', 'private.prepare_member_deletion()', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.prepare_member_deletion()', 'EXECUTE'),
  'shape: the preparation is not callable through the API');

-- ----------------------------------------------------------------------------- the decider R2 is deleted
select lives_ok($$delete from auth.users where id = 'b1000000-0000-4000-8000-000000000006'$$,
  'deleting a member who decided an appeal and is assigned another succeeds');
select is((select status || ' ' || coalesce(decider_id::text, 'none') || ' ' || coalesce(assigned_by::text, 'none')
           from private.appeals where id = pg_temp.id('ap2')), 'filed none none',
  'an appeal assigned to them returns to filed, for a Guild lead to reassign');
select is((select status || ' ' || outcome || ' ' || coalesce(decider_id::text, 'none') from private.appeals where id = pg_temp.id('ap3')),
  'decided not_upheld none', 'an appeal they decided keeps its outcome; only their reference goes');
set local role authenticated;
select pg_temp.as_('09', 'aal2');
select lives_ok(format($$select public.assign_appeal('%s', 'b1000000-0000-4000-8000-000000000003')$$, pg_temp.id('ap2')),
  'the returned appeal can be assigned to another decider');
reset role;

-- ----------------------------------------------------------------------------- the reviewer R is deleted
select lives_ok($$delete from auth.users where id = 'b1000000-0000-4000-8000-000000000005'$$,
  'deleting a reviewer with an open and sent reviews succeeds');
select is((select status from private.review_assignments where id = pg_temp.id('a_e1')), 'declined',
  'their unsent review is declined');
select is((select assigned_at from public.evidence where id = pg_temp.id('e1')), null::timestamptz,
  '... and the evidence is released, back in the queue');
select is((select count(*)::int from private.review_assignments a join private.reviews r on r.assignment_id = a.id
           where a.id in (pg_temp.id('a_e2'), pg_temp.id('a_e3')) and a.reviewer_id is null), 2,
  'reviews they sent stay with the member they were written for, without the reviewer reference');
select is((select count(*)::int from private.appeals where assignment_id in (pg_temp.id('a_e2'), pg_temp.id('a_e3'))), 2,
  '... and so do the appeals about them');
set local role authenticated;
select pg_temp.as_('01');
select ok(jsonb_array_length(public.get_evidence_reviews(pg_temp.id('e2'))) >= 1,
  'the member still reads the review sent to them');
select pg_temp.as_('09', 'aal2');
select lives_ok(format($$select public.assign_review('%s', 'b1000000-0000-4000-8000-000000000003', true)$$, pg_temp.id('e1')),
  'the released evidence can be assigned to another reviewer');
reset role;

-- ---------------------------------------------------------------------------------- the Founder F is deleted
select lives_ok($$delete from auth.users where id = 'b1000000-0000-4000-8000-000000000007'$$,
  'deleting a Pod Founder who decided a request succeeds (it used to fail)');
select is((select count(*)::int from private.pods where id = pg_temp.id('p1')), 1,
  'R-26: the shared Pod is NOT deleted because its Founder deleted their account');
select is((select founder_id from private.pods where id = pg_temp.id('p1')), null::uuid,
  'R-26: ... the Founder reference is removed');
select is((select count(*)::int from private.pod_members where pod_id = pg_temp.id('p1') and role = 'founder'), 0,
  'R-26: ... and nobody is silently made Founder');
select is((select count(*)::int from private.pod_members where pod_id = pg_temp.id('p1') and left_at is null), 1,
  'R-26: the remaining member stays in the Pod');
select is((select status || ' ' || coalesce(decided_by::text, 'none') from private.join_requests where id = pg_temp.id('rb')),
  'accepted none', 'a request they accepted stays accepted; only their reference goes');
select is((select status || ' / ' || decline_reason from private.join_requests where id = pg_temp.id('rd')),
  'declined / The Pod''s Founder left Ceempod.', 'a pending request is declined, with the reason');
select is((select count(*)::int from private.pods where id = pg_temp.id('p2')), 0,
  'R-26: a Pod with nobody else in it is erased with the account');
select is((select count(*)::int from private.pod_members where member_id = 'b1000000-0000-4000-8000-000000000007'), 0,
  'their own memberships are erased');
select is((select metadata from audit.events where action = 'account.deleted' and subject_member_id = 'b1000000-0000-4000-8000-000000000007'),
  '{"pods_kept": 1, "pods_erased": 1}'::jsonb, 'the deletion is audited as a system action, with counts only');
select is((select actor_id from audit.events where action = 'account.deleted' and subject_member_id = 'b1000000-0000-4000-8000-000000000007'),
  null::uuid, '... with no actor');

set local role authenticated;
select pg_temp.as_('02');
select is(public.get_pod(pg_temp.id('p1')) -> 'founder_is_me', 'false'::jsonb, 'get_pod: founder_is_me stays a boolean');
select is(public.get_pod(pg_temp.id('p1')) ->> 'founder', 'The Founder left Ceempod', 'get_pod: nobody is named as Founder');
select is(public.get_pod(pg_temp.id('p1')) -> 'requests', '[]'::jsonb, 'get_pod: no requests are shown to anyone');
select throws_ok(format($$select public.close_pod('%s')$$, pg_temp.id('p1')), 'P0002', null,
  'a member cannot act as Founder of a Pod without one (close)');
select throws_ok(format($$select public.decide_request('%s', true)$$, pg_temp.id('rd')), '42501', null,
  'a member cannot act as Founder of a Pod without one (decide)');
select pg_temp.as_('04');
select ok(not exists (select 1 from jsonb_array_elements(public.list_open_pods(null, null, false)) c
                      where (c ->> 'pod_id')::uuid = pg_temp.id('p1')), 'Discover does not list a Pod without a Founder');
select throws_ok(format($$select public.request_to_join('%s', 'Again', 'learner')$$, pg_temp.id('p1')), 'P0002', null,
  'nobody can ask to join a Pod without a Founder');
select pg_temp.as_('02');
select lives_ok(format($$select public.leave_pod('%s')$$, pg_temp.id('p1')), 'the last remaining member leaves');
reset role;
select is((select count(*)::int from private.pods where id = pg_temp.id('p1')), 0,
  'R-26: once nobody is left, the Pod is erased');
select is((select count(*)::int from audit.events where action = 'pod.erased' and target_id = pg_temp.id('p1')), 1,
  '... and that is audited');

-- --------------------------------------------------------------------------------------- the lead L is deleted
select lives_ok($$delete from auth.users where id = 'b1000000-0000-4000-8000-000000000009'$$,
  'deleting a Guild lead who granted roles and assigned reviews and appeals succeeds (it used to fail)');
select is((select granted_by from public.role_assignments where id = '26000000-0000-4000-8000-0000000000a3'), null::uuid,
  'a role they granted stays granted; only their reference goes');
select is((select count(*)::int from private.review_assignments where assigned_by is not null
           and evidence_id in (pg_temp.id('e1'), pg_temp.id('e2'), pg_temp.id('e3'))), 0,
  'reviews they assigned keep going without their reference');

-- ------------------------------------------------------------------------------------- the guards still hold
select throws_ok($$update public.role_assignments set granted_by = null where id = '26000000-0000-4000-8000-0000000000a3'$$,
  '42501', null, 'outside a deletion, nobody can detach a reference directly (roles)');
select throws_ok(format($$update private.appeals set decider_id = null where id = '%s'$$, pg_temp.id('ap3')),
  '42501', null, 'outside a deletion, nobody can detach a reference directly (appeals)');
-- The allowance itself: only the named references, only to null, and nothing else may change with them.
select ok(private.only_detached('{"a": 1, "b": 2}', '{"a": null, "b": 2}', array['a'])
          and not private.only_detached('{"a": 1, "b": 2}', '{"a": null, "b": 3}', array['a'])
          and not private.only_detached('{"a": 1, "b": 2}', '{"a": 9, "b": 2}', array['a'])
          and not private.only_detached('{"a": 1, "b": 2}', '{"a": 1, "b": null}', array['a']),
  'the deletion allowance never lets anything else change, or a reference change to anything but null');

select * from finish();
rollback;
