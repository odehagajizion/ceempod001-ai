-- B1-C evidence (B1 handoff rev 8, §6.3 steps 1 and 2; §8 steps 5 and 8): print, as TAP diagnostics, the
-- roles, every default-privilege entry, the existing objects and functions in the B1-managed schemas, the
-- extensions and the relevant role memberships. It changes nothing (everything is rolled back) and asserts
-- nothing about the state: it is a record, read from the CI log. Run with `npm run db:test:evidence`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

-- Step 1: the test-runner role and the server.
select diag(format('runner: current_user=%s session_user=%s server_version=%s', current_user, session_user, current_setting('server_version')));
select diag(format('runner: can SET ROLE postgres=%s supabase_admin=%s', pg_has_role(current_user, 'postgres', 'MEMBER'), pg_has_role(current_user, 'supabase_admin', 'MEMBER')));

-- Step 1: the migration role and the object-creating role, from the scratch probe migration (evidence job only).
create function pg_temp.role_probe() returns text language plpgsql as $$
declare r text;
begin
  if to_regclass('public._b1_role_probe') is null then
    return 'absent (no scratch migration in this run)';
  end if;
  execute 'select string_agg(format(''current_user=%s session_user=%s'', migration_user, migration_session), ''; '') from public._b1_role_probe' into r;
  return r;
end $$;
select diag('migration role (scratch migration): ' || pg_temp.role_probe());
select diag(format('object owner: %s.%s kind=%s owner=%s', n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner)))
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relname like '\_b1\_probe%' or c.relname = '_b1_role_probe' order by 1;
select diag(format('object owner: %s.%s() kind=function owner=%s', n.nspname, p.proname, pg_get_userbyid(p.proowner)))
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like '\_b1\_probe%' order by 1;
select diag(format('schema owner: %s owner=%s', nspname, pg_get_userbyid(nspowner)))
from pg_namespace where nspname in ('public', 'private', 'audit', 'extensions') order by 1;

-- Step 1: the extension-installation role.
select diag(format('extension: %s schema=%s owner=%s', e.extname, n.nspname, pg_get_userbyid(e.extowner)))
from pg_extension e join pg_namespace n on n.oid = e.extnamespace order by 1;

-- Step 2: every default-privilege entry, global and schema-specific (PUBLIC is grantee 0).
select diag(format('default acl: owner=%s level=%s type=%s grantee=%s privilege=%s',
  pg_get_userbyid(d.defaclrole),
  case when d.defaclnamespace = 0 then 'global' else 'schema ' || n.nspname end,
  d.defaclobjtype,
  case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
  a.privilege_type))
from pg_default_acl d
left join pg_namespace n on n.oid = d.defaclnamespace
cross join lateral aclexplode(d.defaclacl) a
order by 1;
select diag(format('default acl rows: %s total, %s global', count(*), count(*) filter (where defaclnamespace = 0))) from pg_default_acl;

-- Step 3a inventory: existing functions in the managed schemas.
select diag(format('function: %s.%s(%s) owner=%s extension=%s PUBLIC_execute=%s anon_execute=%s authenticated_execute=%s',
  n.nspname, p.proname, pg_get_function_identity_arguments(p.oid), pg_get_userbyid(p.proowner),
  coalesce((select e.extname from pg_depend dp join pg_extension e on e.oid = dp.refobjid
            where dp.classid = 'pg_proc'::regclass and dp.objid = p.oid and dp.deptype = 'e' limit 1), '-'),
  exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x where x.grantee = 0 and x.privilege_type = 'EXECUTE'),
  has_function_privilege('anon', p.oid, 'EXECUTE'),
  has_function_privilege('authenticated', p.oid, 'EXECUTE')))
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private', 'audit') order by 1;
select diag(format('functions in public/private/audit: %s', count(*)))
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private', 'audit');

-- Existing tables, views and sequences in the managed schemas, with any grant to PUBLIC, anon or authenticated.
select diag(format('relation: %s.%s kind=%s owner=%s rls=%s grants_to_public_anon_authenticated=%s',
  n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner), c.relrowsecurity,
  coalesce((select string_agg(distinct (case when x.grantee = 0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end) || ':' || x.privilege_type, ',')
            from aclexplode(coalesce(c.relacl, acldefault((case when c.relkind = 'S' then 's' else 'r' end)::"char", c.relowner))) x
            where x.grantee = 0 or pg_get_userbyid(x.grantee) in ('anon', 'authenticated')), 'none')))
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'private', 'audit') and c.relkind in ('r', 'p', 'v', 'm', 'S') order by 1;

-- Schema privileges (T4 inputs).
select diag(format('schema acl: %s grantee=%s privilege=%s', n.nspname,
  case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type))
from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
where n.nspname in ('public', 'private', 'audit') order by 1;

-- Role memberships that could carry privileges to anon or authenticated (invisible in an ACL read).
select diag(format('membership: %s is a member of %s', pg_get_userbyid(m.member), pg_get_userbyid(m.roleid)))
from pg_auth_members m
where pg_get_userbyid(m.member) in ('anon', 'authenticated', 'authenticator', 'postgres', 'service_role')
   or pg_get_userbyid(m.roleid) in ('anon', 'authenticated', 'service_role')
order by 1;

select ok(true, 'inventory printed (record only; nothing asserted)');
select * from finish();
rollback;
