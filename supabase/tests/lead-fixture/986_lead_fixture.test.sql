-- CI-only TEST fixture for the R-26b browser checks. It COMMITS, in the disposable local stack only: a throwaway Founder
-- (not a seeded account) leads "Lead test Pod" with halima.reviewer and outsider, and has a direct conversation with
-- outsider; then the throwaway account is DELETED, so the Pod has no Founder and the conversation's other side has left.
-- A Guild proposal asks halima.reviewer to be interim lead (as if a Guild lead had sent it). Never run against a real
-- database: the CLI wrapper runs `test db` only against a verified local engine.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

create temp table fx as
select 'a7000000-0000-4000-8000-0000000000f1'::uuid as founder,
       (select id from auth.users where email = 'halima.reviewer@example.test') as halima,
       (select id from auth.users where email = 'outsider@example.test') as outsider,
       gen_random_uuid() as pod, gen_random_uuid() as conv;

insert into auth.users (id, email, aud, role, email_confirmed_at) select founder, 'leaving.founder@review.test', 'authenticated', 'authenticated', now() from fx;
update public.members set onboarding_completed_at = now() where id = (select founder from fx);
insert into private.pods (id, founder_id, name, purpose, focus_skills, seats, weekly_time, rhythm)
select pod, founder, 'Lead test Pod', 'A Pod whose Founder left, for the interim lead browser checks.', array['writing'], 5, '3-6', 'weekly' from fx;
insert into private.pod_members (pod_id, member_id, role, label)
select pod, founder, 'founder', 'builder' from fx
union all select pod, halima, 'member', 'builder' from fx
union all select pod, outsider, 'member', 'learner' from fx;
insert into private.conversations (id, kind, member_a, member_b, created_by, next_seq, last_message_at)
select conv, 'direct', least(founder, outsider), greatest(founder, outsider), founder, 3, now() from fx;
insert into private.messages (conversation_id, seq, sender_id, body)
select conv, 1, founder, 'Hello from the departing Founder' from fx
union all select conv, 2, outsider, 'Thanks, see you in the Pod' from fx;

delete from auth.users where id = (select founder from fx);  -- the Founder leaves Ceempod (R-26)
insert into private.pod_lead_proposals (pod_id, member_id, note) select pod, halima, 'Would you look after the Pod for now?' from fx;

select is(private.pod_leader((select pod from fx)), null, 'fixture: the Pod has no Founder and no interim lead');
select ok((select departed_at is not null from private.conversations where id = (select conv from fx)), 'fixture: the conversation''s other side has left');
select is((select count(*)::int from private.messages where conversation_id = (select conv from fx)), 1, 'fixture: only outsider''s own message is kept');
select * from finish();
commit;
