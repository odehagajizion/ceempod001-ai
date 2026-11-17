-- Phase 2 B1 seed (B1 handoff rev 8 §6.6): static reference data only, and there is none at B1.
-- Local Auth fixture accounts are NOT created here: inserting into auth.users by SQL depends on the auth
-- schema's shape, which changes between versions. They are created through the local Auth admin API by
-- scripts/db/seed-test-users.mjs after the stack starts or resets.
select 1;
