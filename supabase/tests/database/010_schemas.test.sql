-- B1 T7 and T4 (B1 handoff rev 8 §6.4). One transaction, rolled back; it changes nothing.
-- T7: the three schemas exist. Which schemas the API exposes is config.toml (public only), checked by V1.
-- T4: PUBLIC, anon and authenticated have no USAGE or CREATE on private and audit. PUBLIC is judged by the
--     ACL read (grantee 0); anon and authenticated by the ACL read and by effective checks.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

select has_schema('public', 'T7: schema public exists');
select has_schema('private', 'T7: schema private exists');
select has_schema('audit', 'T7: schema audit exists');

select is(
  (select coalesce(string_agg(format('%s:%s', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type), ', '), '')
   from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
   where n.nspname = 'private' and a.privilege_type in ('USAGE', 'CREATE')
     and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))),
  '', 'T4 (ACL read): no USAGE or CREATE on schema private for PUBLIC, anon or authenticated');
select is(
  (select coalesce(string_agg(format('%s:%s', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type), ', '), '')
   from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
   where n.nspname = 'audit' and a.privilege_type in ('USAGE', 'CREATE')
     and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))),
  '', 'T4 (ACL read): no USAGE or CREATE on schema audit for PUBLIC, anon or authenticated');

select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'T4 (effective): anon has no USAGE on private');
select ok(not has_schema_privilege('anon', 'private', 'CREATE'), 'T4 (effective): anon has no CREATE on private');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'T4 (effective): authenticated has no USAGE on private');
select ok(not has_schema_privilege('authenticated', 'private', 'CREATE'), 'T4 (effective): authenticated has no CREATE on private');
select ok(not has_schema_privilege('anon', 'audit', 'USAGE'), 'T4 (effective): anon has no USAGE on audit');
select ok(not has_schema_privilege('anon', 'audit', 'CREATE'), 'T4 (effective): anon has no CREATE on audit');
select ok(not has_schema_privilege('authenticated', 'audit', 'USAGE'), 'T4 (effective): authenticated has no USAGE on audit');
select ok(not has_schema_privilege('authenticated', 'audit', 'CREATE'), 'T4 (effective): authenticated has no CREATE on audit');

select * from finish();
rollback;
