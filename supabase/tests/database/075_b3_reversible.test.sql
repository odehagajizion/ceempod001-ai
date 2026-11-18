-- B3 migration rollback evidence. Supabase migrations are forward-only (no down files); if B3 ever had to be
-- withdrawn, it would be a new, reviewed migration with exactly these statements. This file runs them inside
-- its own transaction and rolls back, proving that each one succeeds in dependency order, that B3 leaves no
-- object behind once reversed, and that B2 (identity and roles) is intact without it.
-- NOTE: reversing B3 on a real database would delete the audit trail. That is a product-owner decision,
-- never routine; this is evidence of reversibility, not a recommendation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

select lives_ok('drop function public.revoke_role(uuid, text)', 'reverse B3: drop revoke_role');
select lives_ok('drop function public.grant_role(uuid, text, text)', 'reverse B3: drop grant_role');
select lives_ok('drop function private.bootstrap_guild_lead(uuid, text)', 'reverse B3: drop bootstrap_guild_lead');
select lives_ok('drop function private.has_verified_mfa(uuid)', 'reverse B3: drop has_verified_mfa');
select lives_ok('drop trigger role_assignments_keep_one_guild_lead on public.role_assignments', 'reverse B3: drop the last-lead trigger');
select lives_ok('drop function private.keep_one_guild_lead()', 'reverse B3: drop keep_one_guild_lead');
select lives_ok('drop view public.access_log_entries', 'reverse B3: drop the access-log view');
select lives_ok('drop function private.record_event(uuid, text, uuid, text, uuid, text, jsonb, uuid)', 'reverse B3: drop record_event');
select lives_ok('drop table audit.events', 'reverse B3: drop audit.events (and its triggers)');
select lives_ok('drop function private.audit_events_immutable()', 'reverse B3: drop audit_events_immutable');

-- Nothing of B3 remains.
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname, p.proname) in (('public', 'grant_role'), ('public', 'revoke_role'), ('private', 'record_event'),
                  ('private', 'bootstrap_guild_lead'), ('private', 'has_verified_mfa'), ('private', 'keep_one_guild_lead'),
                  ('private', 'audit_events_immutable'))), 0, 'reversed: no B3 function remains');
select ok(to_regclass('audit.events') is null and to_regclass('public.access_log_entries') is null,
  'reversed: no B3 table or view remains');

-- B2 stands on its own.
select has_table('public', 'members', 'B2 intact: members');
select has_table('public', 'profiles', 'B2 intact: profiles');
select has_table('public', 'role_assignments', 'B2 intact: role_assignments');
select has_table('public', 'declared_links', 'B2 intact: declared_links');
select has_function('authz', 'has_role', array['text'], 'B2 intact: authz.has_role');
select is((select count(*)::int from pg_trigger where tgrelid = 'public.role_assignments'::regclass
           and tgname = 'role_assignments_guard' and not tgisinternal), 1,
  'B2 intact: the append-only guard on role_assignments');
select is((select count(*)::int from pg_trigger t join pg_class c on c.oid = t.tgrelid
           where c.relname = 'users' and c.relnamespace = 'auth'::regnamespace and t.tgname = 'on_auth_user_created'), 1,
  'B2 intact: the sign-up trigger');

select * from finish();
rollback;
