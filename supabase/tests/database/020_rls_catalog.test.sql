-- B1 T1 and T2 (B1 handoff rev 8 §6.4). One transaction, rolled back; it changes nothing.
-- T1: every table in public has row-level security.
-- T2: no table, view or sequence in public has a privilege for PUBLIC (grantee 0), anon or authenticated
--     in its ACL, and anon and authenticated have no effective privilege on any of them, except what the
--     allow-list below names. Every entry needs product-owner review and is listed in its batch PR.
--     B2 (approved 18 November 2026): authenticated SELECT on the four identity tables; RLS limits the rows.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create temp table allow_list (relname text, grantee text, privilege text) on commit drop;
insert into allow_list values
  ('members', 'authenticated', 'SELECT'),
  ('profiles', 'authenticated', 'SELECT'),
  ('role_assignments', 'authenticated', 'SELECT'),
  ('declared_links', 'authenticated', 'SELECT'),
  ('access_log_entries', 'authenticated', 'SELECT'),  -- B3: the member's own access log (view)
  ('onboarding_answers', 'authenticated', 'SELECT'),  -- C2: the member's own answers (RLS: own row)
  ('conduct_acceptances', 'authenticated', 'SELECT'), -- C2: the member's own acceptances (RLS: own rows)
  ('profile_visibility', 'authenticated', 'SELECT'),  -- C3: the member's own visibility settings (RLS: own rows)
  ('learning_goals', 'authenticated', 'SELECT'),      -- D1: the member's own goals (RLS: own rows)
  ('evidence', 'authenticated', 'SELECT'),            -- D1: the member's own evidence (RLS: own rows)
  ('policy_acceptances', 'authenticated', 'SELECT'),  -- L2: the member's own declaration records (RLS: own rows)
  ('organisation_registrations', 'authenticated', 'SELECT'), -- R1: the member's own registrations (RLS: own rows)
  ('member_skills', 'authenticated', 'SELECT');       -- C2.1: the member's own self-assessed skills (RLS: own rows)
select diag(format('T2 allow-list: %s %s:%s', relname, grantee, privilege)) from allow_list order by 1;

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '', 'T1: every table in public has row-level security enabled (lists any without)');

select is(
  (select coalesce(string_agg(format('ACL %s %s:%s', c.relname, case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type), ', '), '')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join lateral aclexplode(coalesce(c.relacl, acldefault((case when c.relkind = 'S' then 's' else 'r' end)::"char", c.relowner))) a
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
     and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
     and not exists (select 1 from allow_list l where l.relname = c.relname
                     and l.grantee = case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end
                     and l.privilege = a.privilege_type)),
  '', 'T2 (ACL read): no table, view or sequence in public grants anything to PUBLIC, anon or authenticated');

select is(
  (select coalesce(string_agg(format('effective %s %s:%s', c.relname, r.role, p.priv), ', '), '')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('anon'), ('authenticated')) r(role)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
     and has_table_privilege(r.role, c.oid, p.priv)
     and not exists (select 1 from allow_list l where l.relname = c.relname and l.grantee = r.role
                     and l.privilege = p.priv)),
  '', 'T2 (effective): anon and authenticated hold no table privilege on any table or view in public, beyond the allow-list');

select is(
  (select coalesce(string_agg(format('effective %s %s:%s', c.relname, r.role, p.priv), ', '), '')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('anon'), ('authenticated')) r(role)
   cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) p(priv)
   where n.nspname = 'public' and c.relkind = 'S'
     and has_sequence_privilege(r.role, c.oid, p.priv)),
  '', 'T2 (effective): anon and authenticated hold no privilege on any sequence in public');

-- The allow-list itself is held to what was approved: anon never, PUBLIC never, SELECT only.
select is(
  (select coalesce(string_agg(format('%s %s:%s', relname, grantee, privilege), ', '), '') from allow_list
   where grantee <> 'authenticated' or privilege <> 'SELECT'),
  '', 'T2: the allow-list grants nothing to anon or PUBLIC, and nothing beyond SELECT');

select * from finish();
rollback;
