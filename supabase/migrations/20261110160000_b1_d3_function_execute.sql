-- Phase 2 B1, decision D-3 (approved 10 November 2026): no automatic access to new functions.
--
-- PostgreSQL gives EXECUTE on every new function to PUBLIC (and so to anon and authenticated) through a
-- GLOBAL default privilege. A schema-scoped default (as in 20261110120000) can only add to the global
-- defaults, never remove them, so its "revoke execute ... from public" had no effect. This revoke has no
-- schema: functions the migration owner (postgres) creates from now on, in any schema, are executable only
-- by roles that are explicitly granted EXECUTE. Supabase's own functions (auth, storage, extensions
-- installed by supabase_admin) are not affected.
alter default privileges for role postgres revoke execute on functions from public;
