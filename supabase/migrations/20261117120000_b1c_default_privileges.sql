-- Phase 2 B1-C: default privileges, conformed to the B1 handoff rev 8 §6.3 (decision D-3: 3a, 3b and 3c).
--
-- Verified in CI (local evidence, B1_COMPLETION_REPORT.md): migrations run as postgres, the objects a
-- migration creates are owned by postgres, so <verified_creating_role> = postgres. Extensions are installed
-- by supabase_admin and are outside these statements.
--
-- 3a  Existing functions: the inventory after the B1 migrations found no function in public, private or
--     audit, so there is nothing to revoke. No statement. (T9 1(d) and T6 assert it.)
-- 3b  Global level: 3b-1 is 20261110160000 (revoke EXECUTE on functions from PUBLIC, no IN SCHEMA). 3b-2:
--     the inventory found no other global row for postgres, so nothing more. The global-defaults
--     allow-list is empty.
-- 3c  Schema-specific level, one statement per object type, per schema:
--     3c-1 public: the image gives anon and authenticated schema-specific grants on tables and sequences;
--          20261110120000 removed them. The three statements below are the rev 8 form, which also names
--          PUBLIC, so the record and T9 read the same thing for every object type.
--     3c-2 private, 3c-3 audit: no schema-specific entry from the image (the schemas are created by
--          20261110120000). The statements there are defence in depth and add no grant. Sequences are
--          written here so each object type is stated for each schema.
--     service_role entries are kept: preserved outside B1 scope (B3 completes audit).
--     The schema-specific-defaults allow-list is empty.

-- 3c-1. public
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, public;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, public;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;

-- 3c-2. private (tables and functions in 20261110120000)
alter default privileges for role postgres in schema private revoke all on sequences from anon, authenticated, public;

-- 3c-3. audit (tables and functions in 20261110120000)
alter default privileges for role postgres in schema audit revoke all on sequences from anon, authenticated, public;
