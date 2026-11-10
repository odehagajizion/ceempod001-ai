-- Phase 2 B1: schema conventions and deny-by-default access (readiness plan §5, §9.3 B1).
--
-- Schemas:
--   public   tables reached through the Data API, always with row-level security (RLS) and explicit grants;
--   private  helpers and data that API roles never reach (no USAGE for anon or authenticated);
--   audit    the append-only audit trail (B3), also closed to API roles.
--
-- Deny by default, in two layers:
--   1. Grants: tables, sequences and functions created later by the migration owner (postgres) in public
--      get NO automatic privileges for anon or authenticated. Every table must grant what it needs.
--   2. RLS: every table in these schemas must have row-level security enabled. This is checked by
--      supabase/tests/b1_deny_by_default.test.sql, which fails CI for a table without it.
-- service_role keeps its access (it bypasses RLS and is never used in request paths: readiness plan §5.2).

create schema if not exists private;
create schema if not exists audit;

revoke all on schema private from public, anon, authenticated;
revoke all on schema audit from public, anon, authenticated;
grant usage on schema private to service_role;
grant usage on schema audit to service_role;

-- Layer 1: no automatic grants for objects the migration owner creates in public.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;

-- The same for the closed schemas (defence in depth: anon and authenticated have no USAGE there anyway).
alter default privileges for role postgres in schema private revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from anon, authenticated, public;
alter default privileges for role postgres in schema audit revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema audit revoke execute on functions from anon, authenticated, public;
