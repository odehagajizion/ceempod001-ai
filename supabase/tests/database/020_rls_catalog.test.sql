-- B1 T1 and T2 (B1 handoff rev 8 §6.4). One transaction, rolled back; it changes nothing.
-- T1: every table in public has row-level security.
-- T2: no table, view or sequence in public has a privilege for PUBLIC (grantee 0), anon or authenticated
--     in its ACL, and anon and authenticated have no effective privilege on any of them. The allow-list is
--     empty at B1 (it is the empty `allow_list` below; an entry needs product-owner review).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

create temp table allow_list (relname text, grantee text, privilege text) on commit drop;  -- empty at B1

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
     and has_table_privilege(r.role, c.oid, p.priv)),
  '', 'T2 (effective): anon and authenticated hold no table privilege on any table or view in public');

select is(
  (select coalesce(string_agg(format('effective %s %s:%s', c.relname, r.role, p.priv), ', '), '')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('anon'), ('authenticated')) r(role)
   cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) p(priv)
   where n.nspname = 'public' and c.relkind = 'S'
     and has_sequence_privilege(r.role, c.oid, p.priv)),
  '', 'T2 (effective): anon and authenticated hold no privilege on any sequence in public');

select * from finish();
rollback;
