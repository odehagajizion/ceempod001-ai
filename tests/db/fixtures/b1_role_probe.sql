-- B1-C evidence fixture (B1 handoff rev 8, §6.3 step 1). NOT a migration and never committed as one.
-- The CI evidence job copies it into supabase/migrations ONLY inside the runner's workspace, on a stack
-- started without the real migrations, to record which role runs migrations and which role owns the objects
-- a migration creates. The stack is thrown away with the runner.
create table public._b1_role_probe as
  select current_user::text as migration_user, session_user::text as migration_session;
create table public._b1_probe_table (id int);
create sequence public._b1_probe_seq;
create function public._b1_probe_fn() returns int language sql as 'select 1';
