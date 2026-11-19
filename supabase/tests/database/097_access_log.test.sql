-- C4: the member's access log (20261124120000; C4 spec v1 §5). One transaction, rolled back; it changes nothing.
-- Events are written as the owner through private.record_event (the only insert path), including one carrying
-- an extra metadata key that must never reach a member, and one action the view does not know.
begin;
create extension if not exists pgtap with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;
grant execute on all functions in schema extensions to anon, authenticated, service_role;
select plan(20);

-- A (…0001) is the subject. C (…0003) acts as a Guild reviewer; D (…0004) as a Guild lead (roles snapshotted).
insert into public.role_assignments (id, member_id, role, granted_at) values
  ('c4000000-0000-4000-8000-0000000000a3', 'b1000000-0000-4000-8000-000000000003', 'guild_reviewer', now()),
  ('c4000000-0000-4000-8000-0000000000a4', 'b1000000-0000-4000-8000-000000000004', 'guild_lead', now());
create temp table ev (label text primary key, id uuid not null);
grant select on ev to authenticated;
insert into ev select 'granted', private.record_event('b1000000-0000-4000-8000-000000000004', 'role.granted',
  'b1000000-0000-4000-8000-000000000001', 'role_assignment', gen_random_uuid(), 'Needed for reviews',
  '{"role":"reviewer","grantor_ip":"203.0.113.9"}');
insert into ev select 'viewed', private.record_event('b1000000-0000-4000-8000-000000000003', 'profile.viewed',
  'b1000000-0000-4000-8000-000000000001', 'member', 'b1000000-0000-4000-8000-000000000001', null,
  '{"fields":["name","location"],"viewer_email":"x@example.test"}');
insert into ev select 'visibility', private.record_event('b1000000-0000-4000-8000-000000000001', 'profile.visibility_changed',
  'b1000000-0000-4000-8000-000000000001', 'member', 'b1000000-0000-4000-8000-000000000001', null,
  '{"field":"name","from":"only_me","to":"all_members"}');
insert into ev select 'updated', private.record_event('b1000000-0000-4000-8000-000000000001', 'profile.updated',
  'b1000000-0000-4000-8000-000000000001', 'member', 'b1000000-0000-4000-8000-000000000001', null, '{"fields":["summary"]}');
insert into ev select 'conduct', private.record_event('b1000000-0000-4000-8000-000000000001', 'conduct.accepted',
  'b1000000-0000-4000-8000-000000000001', 'conduct_acceptance', gen_random_uuid(), null, '{"version":"draft-1"}');
insert into ev select 'unknown', private.record_event('b1000000-0000-4000-8000-000000000004', 'future.thing',
  'b1000000-0000-4000-8000-000000000001', 'member', 'b1000000-0000-4000-8000-000000000001', null, '{"secret":"never shown"}');
insert into ev select 'bootstrap', private.record_event(null, 'role.bootstrapped', 'b1000000-0000-4000-8000-000000000001',
  'role_assignment', gen_random_uuid(), 'First lead', '{"role":"guild_lead"}');
insert into ev select 'correction', private.record_event('b1000000-0000-4000-8000-000000000004', 'role.revoked',
  'b1000000-0000-4000-8000-000000000001', 'role_assignment', gen_random_uuid(), 'Granted in error', '{"role":"reviewer"}',
  (select id from ev where label = 'granted'));
-- Another member's event, which A must never see.
insert into ev select 'other', private.record_event('b1000000-0000-4000-8000-000000000002', 'profile.updated',
  'b1000000-0000-4000-8000-000000000002', 'member', 'b1000000-0000-4000-8000-000000000002', null, '{"fields":["summary"]}');

-- ------------------------------------------------------------------------------------------------ shape
select ok((select 'security_barrier=true' = any (reloptions) from pg_class where oid = 'public.access_log_entries'::regclass),
  'shape: the view keeps security_barrier');
select is((select string_agg(column_name::text, ',' order by ordinal_position) from information_schema.columns
           where table_schema = 'public' and table_name = 'access_log_entries'),
  'id,occurred_at,action,actor,reason,target_type,corrects_event_id,details',
  'shape: the B3 columns unchanged, plus details at the end');
select ok(has_table_privilege('authenticated', 'public.access_log_entries', 'SELECT')
          and not has_table_privilege('authenticated', 'public.access_log_entries', 'INSERT, UPDATE, DELETE')
          and not has_table_privilege('anon', 'public.access_log_entries', 'SELECT'),
  'privileges: signed-in members read only; anonymous visitors nothing');

-- ------------------------------------------------------------------------------------------------- as A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.access_log_entries), 8, 'A sees exactly the 8 events about A');
select is((select count(*)::int from public.access_log_entries where id = (select id from ev where label = 'other')), 0,
  'A never sees another member''s event');
select is((select count(*)::int from public.access_log_entries where true or id is not null), 8,
  'a caller''s own predicate cannot widen the view (security_barrier)');

select is((select details from public.access_log_entries where id = (select id from ev where label = 'granted')),
  '{"role": "reviewer"}'::jsonb, 'details: role.granted shows the role only (a planted extra key never appears)');
select is((select actor || '|' || reason from public.access_log_entries where id = (select id from ev where label = 'granted')),
  'guild_lead|Needed for reviews', 'who and why: the grantor by role, with the reason given');
select is((select details from public.access_log_entries where id = (select id from ev where label = 'viewed')),
  '{"fields": ["name", "location"]}'::jsonb, 'details: profile.viewed shows the rows that were visible, nothing else');
select is((select actor from public.access_log_entries where id = (select id from ev where label = 'viewed')),
  'guild_reviewer', 'who: a Guild view names the role, never the person or an id (R-06)');
select is((select details from public.access_log_entries where id = (select id from ev where label = 'visibility')),
  '{"to": "all_members", "from": "only_me", "field": "name"}'::jsonb, 'details: a visibility change shows row, from and to');
select is((select details from public.access_log_entries where id = (select id from ev where label = 'updated')),
  '{"fields": ["summary"]}'::jsonb, 'details: a profile edit shows field names only');
select is((select details from public.access_log_entries where id = (select id from ev where label = 'conduct')),
  '{"version": "draft-1"}'::jsonb, 'details: conduct acceptance shows the version');
select is((select details from public.access_log_entries where id = (select id from ev where label = 'unknown')),
  '{}'::jsonb, 'details: an action the view does not know shows nothing (L-7)');
select is((select actor || '|' || (details ->> 'role') from public.access_log_entries where id = (select id from ev where label = 'bootstrap')),
  'system|guild_lead', 'who: a system action is "system"');
select is((select corrects_event_id from public.access_log_entries where id = (select id from ev where label = 'correction')),
  (select id from ev where label = 'granted'), 'corrections: the entry points at the one it corrects (L-6)');
select ok(not exists (select 1 from public.access_log_entries
                      where details ?| array['grantor_ip', 'viewer_email', 'secret']),
  'details: no planted key appears on any entry');
select ok(not exists (select 1 from public.access_log_entries where actor ~ '[0-9a-f]{8}-'),
  'who: no entry shows an id');

-- ------------------------------------------------------------------------------------------------- as B
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}', true);
select is((select count(*)::int from public.access_log_entries where id in (select id from ev where label <> 'other')), 0,
  'B sees none of A''s entries (C4 acceptance)');
select is((select count(*)::int from public.access_log_entries), 1, 'B sees only their own entry');

select * from finish();
rollback;
