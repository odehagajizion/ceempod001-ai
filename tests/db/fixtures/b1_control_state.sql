-- B1-C control fixture (B1 handoff rev 8 §6.4: T9 item 2(d) positive control; run-2 mutation check).
-- NOT a migration. The CI `controls` job copies it into supabase/migrations ONLY inside the runner's
-- workspace, in place of the real migrations, on a disposable stack. In that state:
--   - the schemas exist but none of the D-3 default-privilege changes (3b, 3c) are applied, so T9 (040)
--     MUST fail: that proves T9 can detect the image's own defaults;
--   - one probe is left behind on purpose, so the run-2 cleanup check (900) MUST fail, naming it.
create schema if not exists private;
create schema if not exists audit;
create table public._rls_probe (note text);
