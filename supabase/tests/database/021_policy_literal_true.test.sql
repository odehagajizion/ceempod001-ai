-- B1 T8, unit cases and the real catalog check (B1 handoff rev 8 §6.4, T8 specification). One transaction,
-- rolled back. The self-test with probe policies is in 031, so this file's real check never sees probes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- The literal-true checker: lower-case, remove whitespace, map quoted truthy constants to true, remove
-- ::boolean and ::bool, remove every parenthesis, then match a chain of true joined by and/or. Created in
-- pg_temp inside this file's transaction, so no helper is ever committed. 031 uses the same definition.
create function pg_temp.is_literal_true(expr text) returns boolean language sql immutable as $fn$
  select coalesce(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(lower(expr), '\s', '', 'g'),
          '''(t|true|y|yes|on|1)''', 'true', 'g'),
        '::bool(ean)?', '', 'g'),
      '[()]', '', 'g') ~ '^true((and|or)true)*$',
    false)
$fn$;

select ok(pg_temp.is_literal_true('true'), 'T8 unit: true');
select ok(pg_temp.is_literal_true('(true)'), 'T8 unit: (true)');
select ok(pg_temp.is_literal_true('((true))'), 'T8 unit: ((true))');
select ok(pg_temp.is_literal_true('( ( TRUE ) )'), 'T8 unit: ( ( TRUE ) )');
select ok(pg_temp.is_literal_true(E'\n\t true \n'), 'T8 unit: true surrounded by newlines and tabs');
select ok(pg_temp.is_literal_true('''t''::boolean'), 'T8 unit: ''t''::boolean');
select ok(pg_temp.is_literal_true('true AND true'), 'T8 unit: true AND true');
select ok(pg_temp.is_literal_true('(true) OR (true)'), 'T8 unit: (true) OR (true)');
select ok(not pg_temp.is_literal_true('auth.uid() = id'), 'T8 unit negative: auth.uid() = id');
select ok(not pg_temp.is_literal_true('is_active = true'), 'T8 unit negative: is_active = true');
select ok(not pg_temp.is_literal_true('(select auth.uid()) = owner_id'), 'T8 unit negative: (select auth.uid()) = owner_id');
select ok(not pg_temp.is_literal_true(null), 'T8 unit negative: NULL');
select ok(not pg_temp.is_literal_true(''), 'T8 unit negative: the empty string');

-- Real check: no policy on a table in public has a literal-true USING or WITH CHECK. A failure names the
-- table, the policy and the side, and prints no expression text.
select is(
  (select coalesce(string_agg(format('%s.%s %s', c.relname, p.polname, e.side), ', '), '')
   from pg_policy p
   join pg_class c on c.oid = p.polrelid
   join pg_namespace n on n.oid = c.relnamespace
   cross join lateral (values ('USING', pg_get_expr(p.polqual, p.polrelid)),
                              ('WITH CHECK', pg_get_expr(p.polwithcheck, p.polrelid))) e(side, expr)
   where n.nspname = 'public' and pg_temp.is_literal_true(e.expr)),
  '', 'T8: no policy in public has a literal-true USING or WITH CHECK');

select * from finish();
rollback;
