-- CI-only TEST fixture for the Pod suggestion browser checks (E3b). It COMMITS, in the disposable local stack only: the
-- master switch 'pod_suggestions' ON, so the screens can be exercised. Members still see nothing unless they turn
-- "Pod suggestions" on themselves, and Pods are suggested only when their Founder opens them to suggestions.
-- This is NOT the E3c decision. Never run against a real database: the CLI wrapper runs `test db` only against a
-- verified local engine (a GitHub-hosted runner, or Docker Desktop on this machine with the explicit opt-in).
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
update private.feature_settings set enabled = true, updated_at = now() where key = 'pod_suggestions';
select is(private.feature_enabled('pod_suggestions'), true, 'fixture: Pod suggestions are switched on in this disposable stack');
select * from finish();
commit;
