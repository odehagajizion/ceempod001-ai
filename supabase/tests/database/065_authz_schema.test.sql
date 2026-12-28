-- B2: the `authz` schema stays narrow. It exists only so RLS policies can call role helpers as the
-- querying user (a policy needs USAGE on the helper's schema, and `private` must stay closed, T4).
-- Held here: no tables, views or sequences; signed-in users may use it but not create in it; anonymous
-- visitors and PUBLIC get nothing; every function is SECURITY DEFINER with an empty search_path (also T5),
-- and only the allow-listed functions are executable by `authenticated`. The API does not expose it
-- (config.toml exposes `public` only; V1/V2 check the refusal). One transaction, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create temp table allow_list (signature text) on commit drop;
insert into allow_list values ('authz.has_role(wanted text)'),
  -- Communication upgrade: the voice-note file policies on storage.objects (each takes the member from auth.uid())
  ('authz.can_store_voice(p_name text)'), ('authz.can_hear_voice(p_name text)'), ('authz.can_erase_voice(p_name text)');

select has_schema('authz', 'authz exists');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'authz' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')), 0,
  'authz holds no tables, views or sequences');
select ok(has_schema_privilege('authenticated', 'authz', 'USAGE'), 'authenticated may use authz (policies call its helpers)');
select ok(not has_schema_privilege('authenticated', 'authz', 'CREATE'), 'authenticated cannot create in authz');
select ok(not has_schema_privilege('anon', 'authz', 'USAGE') and not has_schema_privilege('anon', 'authz', 'CREATE'),
  'anon has no USAGE or CREATE on authz');
select is(
  (select coalesce(string_agg(a.privilege_type, ','), '')
   from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
   where n.nspname = 'authz' and a.grantee = 0),
  '', 'PUBLIC has nothing on authz (ACL read)');
select is(
  (select coalesce(string_agg(format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_arguments(p.oid)), ', '), '')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'authz'
     and (not p.prosecdef or not ('search_path=""' = any (coalesce(p.proconfig, '{}'))))),
  '', 'every authz function is SECURITY DEFINER with an empty search_path');
select is(
  (select coalesce(string_agg(format('%s.%s(%s) %s', n.nspname, p.proname, pg_get_function_arguments(p.oid), r.who), ', '), '')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   cross join (values ('anon'), ('authenticated')) r(who)
   where n.nspname = 'authz'
     and has_function_privilege(r.who, p.oid, 'EXECUTE')
     and (r.who = 'anon'
          or format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_arguments(p.oid)) not in (select signature from allow_list))),
  '', 'only allow-listed authz functions are executable, by authenticated only (never anon)');

select * from finish();
rollback;
