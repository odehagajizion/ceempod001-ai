-- B4 end to end: after the Vitest API tests have signed fixture accounts in through the real Auth service
-- (password sign-ins, several times each), each of them has exactly the minimal signal for today, recorded
-- by the server-side trigger, and nothing else. Read-only; one transaction, rolled back.
-- Run by `npm run db:test` after `db:test:api` (db:test:post-api). Days are UTC; a run that crosses
-- midnight UTC may hold yesterday's row too, which is allowed below.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select ok((select count(*) from private.activity_signals
           where member_id = 'b1000000-0000-4000-8000-000000000001' and kind = 'sign_in'
             and day >= (now() at time zone 'UTC')::date - 1) between 1 and 2,
  'end to end: amara''s real sign-ins (several) produced one signal per UTC day');
select ok((select count(*) from private.activity_signals
           where member_id = 'b1000000-0000-4000-8000-000000000002' and kind = 'sign_in'
             and day >= (now() at time zone 'UTC')::date - 1) between 1 and 2,
  'end to end: tunde''s real sign-in produced a signal');
select is((select count(*)::int from private.activity_signals s
           where not exists (select 1 from public.members m where m.id = s.member_id)), 0,
  'end to end: every signal belongs to a member');
select is((select count(*)::int from private.activity_signals
           where first_at > now() + interval '1 minute' or day <> (first_at at time zone 'UTC')::date), 0,
  'end to end: each signal''s day matches its UTC sign-in time');

select * from finish();
rollback;
