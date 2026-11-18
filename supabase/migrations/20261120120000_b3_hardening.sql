-- Phase 2 B3 post-merge hardening (review of 20 November 2026). Does not edit the merged B3 migration.
--
-- 1. Function privileges, stated explicitly for every API role, including service_role.
--    Evidence: the hosted project's default privileges (read-only inventory of 18 November 2026) give
--    service_role EXECUTE on every function the migration owner creates in `public`. B3 revoked only PUBLIC
--    and anon, so on hosted grant_role and revoke_role would also be executable by service_role. They would
--    refuse it (no auth.uid()), but the privilege is unnecessary: least privilege removes it here. The two
--    `private` functions get no automatic grant, but service_role holds USAGE on `private` (B1), so their
--    intended state is stated here too. Intended matrix (owner postgres keeps EXECUTE throughout):
--      public.grant_role, public.revoke_role         authenticated only (they check the caller themselves)
--      private.bootstrap_guild_lead, record_event    nobody but the owner
--
-- 2. bootstrap_guild_lead is serialised. Two simultaneous attempts could both see "no Guild lead yet" and
--    both succeed. It now takes the same transaction-scoped advisory lock as the last-lead guard before
--    checking, so a second attempt waits, then (read committed: a fresh snapshot per statement) sees the
--    first lead and is refused. Behaviour, validation and audit are otherwise unchanged.

revoke all on function public.grant_role(uuid, text, text) from public, anon, service_role;
revoke all on function public.revoke_role(uuid, text) from public, anon, service_role;
grant execute on function public.grant_role(uuid, text, text) to authenticated;
grant execute on function public.revoke_role(uuid, text) to authenticated;

revoke all on function private.record_event(uuid, text, uuid, text, uuid, text, jsonb, uuid)
  from public, anon, authenticated, service_role;

create or replace function private.bootstrap_guild_lead(p_member uuid, p_reason text) returns uuid
  language plpgsql set search_path = '' as $$
declare
  new_id uuid;
begin
  -- Serialise with any other bootstrap and with lead revocations (private.keep_one_guild_lead).
  perform pg_advisory_xact_lock(hashtext('ceempod.role_assignments.guild_lead'));
  if exists (select 1 from public.role_assignments r where r.role = 'guild_lead' and r.revoked_at is null) then
    raise exception 'a Guild lead already exists: use grant_role' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 500 then
    raise exception 'a reason of 10 to 500 characters is required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.members m where m.id = p_member) then
    raise exception 'no such member' using errcode = '22023';
  end if;
  if not private.has_verified_mfa(p_member) then
    raise exception 'the first Guild lead needs verified MFA first' using errcode = '42501';
  end if;
  insert into public.role_assignments (member_id, role) values (p_member, 'guild_lead') returning id into new_id;
  perform private.record_event(null, 'role.bootstrapped', p_member, 'role_assignment', new_id, btrim(p_reason),
                               jsonb_build_object('role', 'guild_lead'));
  return new_id;
end $$;
revoke all on function private.bootstrap_guild_lead(uuid, text) from public, anon, authenticated, service_role;
