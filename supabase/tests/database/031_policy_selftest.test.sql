-- B1 T8 self-test (positive control, B1 handoff rev 8 §6.4): proves the checker in 021 can detect. Inside
-- this file's transaction, rolled back, a probe table gets offending and clean policies; the offender query,
-- scoped to that table, must return exactly the offenders. The helper is the same definition as in 021.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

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

create table public._t8_probe (id uuid, is_active boolean);
alter table public._t8_probe enable row level security;
-- Offenders.
create policy o1 on public._t8_probe for select using (true);
create policy o2 on public._t8_probe for select using ((true));
create policy o3 on public._t8_probe for select using ( ( TRUE ) );
create policy o4 on public._t8_probe for insert with check (true);
create policy o5 on public._t8_probe for all using (auth.uid() is not null) with check (true);
create policy o6 on public._t8_probe for update using (true and true);
create policy o7 on public._t8_probe for select using ('t'::boolean);
-- Clean.
create policy c1 on public._t8_probe for select using (auth.uid() = id);
create policy c2 on public._t8_probe for select using (is_active = true);
create policy c3 on public._t8_probe for all using (auth.uid() = id) with check (auth.uid() = id);

select is((select count(*)::int from pg_policy where polrelid = 'public._t8_probe'::regclass), 10,
  'T8 self-test: the ten probe policies exist');

select set_eq(
  $q$
    select p.polname::text || ' ' || e.side
    from pg_policy p
    cross join lateral (values ('USING', pg_get_expr(p.polqual, p.polrelid)),
                               ('WITH CHECK', pg_get_expr(p.polwithcheck, p.polrelid))) e(side, expr)
    where p.polrelid = 'public._t8_probe'::regclass and pg_temp.is_literal_true(e.expr)
  $q$,
  array['o1 USING', 'o2 USING', 'o3 USING', 'o4 WITH CHECK', 'o5 WITH CHECK', 'o6 USING', 'o7 USING'],
  'T8 self-test: the checker flags exactly the seven offending sides and none of the clean policies');

select * from finish();
rollback;
