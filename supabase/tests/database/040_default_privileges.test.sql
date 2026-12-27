-- B1 T9: default privileges (B1 handoff rev 8 §6.4, T9 specification; §6.3 steps 3a, 3b and 3c).
-- One transaction, rolled back: the probes exist only inside it (run 2 checks they are gone).
--
-- Verified creating role: postgres (CI evidence: migrations run as postgres and it owns what they create).
-- The test-runner role is also postgres, so SET LOCAL ROLE postgres needs no grant or membership change.
-- Accounted for (§6.3 step 2 classification): the owner's own entry, and service_role grants preserved
-- outside B1 scope. Both allow-lists (global, schema-specific) are empty at B1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

create temp table creating_roles (role text) on commit drop;
insert into creating_roles values ('postgres');
create temp table global_allow_list (role text, objtype "char", grantee text, privilege text) on commit drop;        -- empty
create temp table schema_allow_list (role text, schema text, objtype "char", grantee text, privilege text) on commit drop;  -- empty

-- Every default-ACL grant of a creating role, with its level, as rows (PUBLIC is grantee 0).
create temp table default_grants on commit drop as
  select pg_get_userbyid(d.defaclrole) as role,
         case when d.defaclnamespace = 0 then 'global' else n.nspname end as level,
         d.defaclobjtype as objtype,
         case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
         a.privilege_type as privilege
  from pg_default_acl d
  left join pg_namespace n on n.oid = d.defaclnamespace
  cross join lateral aclexplode(d.defaclacl) a
  where pg_get_userbyid(d.defaclrole) in (select role from creating_roles);

-- 1(a) 3b-1: a global function row exists for postgres, and PUBLIC is absent from it.
select ok(exists (select 1 from pg_default_acl where defaclnamespace = 0 and defaclobjtype = 'f'
                  and pg_get_userbyid(defaclrole) = 'postgres'),
  'T9 1(a) global: a global function default row exists for postgres (else PUBLIC keeps the built-in EXECUTE)');
select ok(not exists (select 1 from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a
                      where d.defaclnamespace = 0 and d.defaclobjtype = 'f'
                        and pg_get_userbyid(d.defaclrole) = 'postgres' and a.grantee = 0),
  'T9 1(a) global: the global function default for postgres has no PUBLIC entry');

-- 1(b) 3b, the whole global level, per object type.
select diag(format('T9 1(b) global %s: kept %s:%s (%s)', objtype, grantee, privilege,
  case when grantee = role then 'owner entry' else 'preserved outside B1 scope (service_role)' end))
from default_grants where level = 'global' and (grantee = role or grantee = 'service_role') order by 1;
select diag(format('T9 1(b) global %s: no global row for postgres; the built-in default applies (owner only)', t))
from unnest(array['r', 'S']) t
where not exists (select 1 from pg_default_acl where defaclnamespace = 0 and defaclobjtype = t::"char"
                  and pg_get_userbyid(defaclrole) = 'postgres');
select is(
  (select coalesce(string_agg(format('global %s %s %s:%s', g.role, g.objtype, g.grantee, g.privilege), ', '), '')
   from default_grants g
   where g.level = 'global' and g.objtype = t.objtype::"char" and g.grantee <> g.role and g.grantee <> 'service_role'
     and not exists (select 1 from global_allow_list l where l.role = g.role and l.objtype = g.objtype
                     and l.grantee = g.grantee and l.privilege = g.privilege)),
  '', format('T9 1(b) global %s: every grant is the owner entry, preserved or allow-listed', t.label))
from (values ('r', 'tables'), ('S', 'sequences'), ('f', 'functions')) t(objtype, label);

-- 1(c) 3c, schema-specific level, each (schema, object type) on its own.
select diag(format('T9 1(c) schema %s %s: kept %s:%s (%s)', level, objtype, grantee, privilege,
  case when grantee = role then 'owner entry' else 'preserved outside B1 scope (service_role)' end))
from default_grants where level in ('public', 'private', 'audit') and (grantee = role or grantee = 'service_role') order by 1;
select diag(format('T9 1(c) schema %s %s: no schema-specific row for postgres', s.schema, t.objtype))
from (values ('public'), ('private'), ('audit')) s(schema) cross join (values ('r'), ('S'), ('f')) t(objtype)
where not exists (select 1 from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
                  where n.nspname = s.schema and d.defaclobjtype = t.objtype::"char"
                    and pg_get_userbyid(d.defaclrole) = 'postgres');
select is(
  (select coalesce(string_agg(format('schema %s %s %s %s:%s', g.level, g.role, g.objtype, g.grantee, g.privilege), ', '), '')
   from default_grants g
   where g.level = s.schema and g.objtype = t.objtype::"char" and g.grantee <> g.role and g.grantee <> 'service_role'
     and not exists (select 1 from schema_allow_list l where l.role = g.role and l.schema = g.level
                     and l.objtype = g.objtype and l.grantee = g.grantee and l.privilege = g.privilege)),
  '', format('T9 1(c) schema-specific %s %s: every grant is the owner entry, preserved or allow-listed', s.schema, t.label))
from (values ('public'), ('private'), ('audit')) s(schema)
cross join (values ('r', 'tables'), ('S', 'sequences'), ('f', 'functions')) t(objtype, label);

-- 1(d) 3a: existing non-extension functions are not executable by PUBLIC, anon or authenticated, except
-- the functions on the T6 allow-list (025), and those for authenticated only (B3 role functions; C2 onboarding
-- functions, which act only for the signed-in member).
select is(
  (select coalesce(string_agg(format('%s.%s %s', n.nspname, p.proname, case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end), ', '), '')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where n.nspname in ('public', 'private', 'audit') and a.privilege_type = 'EXECUTE'
     and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
     and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     and not (pg_get_userbyid(a.grantee) = 'authenticated'
              and format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) in
                  ('public.grant_role(p_member uuid, p_role text, p_reason text)', 'public.revoke_role(p_assignment uuid, p_reason text)',
                   'public.save_onboarding_step(p_step integer, p_answers jsonb)',
                   'public.complete_onboarding(p_conduct_version text, p_time_zone text)',
                   'public.complete_registration(p_category text, p_full_name text, p_age_18_plus boolean, p_terms_agreed boolean, p_privacy_acknowledged boolean, p_terms_version text, p_privacy_version text, p_age_version text, p_organisation jsonb)',
                   'public.update_profile(p_changes jsonb)',
                   'public.set_profile_visibility(p_field text, p_audience text)',
                   'public.get_member_profile(p_member uuid, p_preview_as text)',
                   'public.create_goal(p_title text, p_focus_skill text, p_why text)',
                   'public.close_goal(p_goal uuid, p_outcome text)',
                   'public.save_evidence(p_evidence uuid, p_fields jsonb)',
                   'public.submit_evidence(p_evidence uuid)',
                   'public.withdraw_evidence(p_evidence uuid)',
                   'public.delete_evidence_draft(p_evidence uuid)',
                   'public.get_assignment_queue()',
                   'public.get_reviewer_options(p_evidence uuid)',
                   'public.assign_review(p_evidence uuid, p_reviewer uuid, p_confirm_repeat boolean)',
                   'public.get_my_assignments()',
                   'public.get_review_case(p_assignment uuid)',
                   'public.decline_review(p_assignment uuid)',
                   'public.declare_conflict(p_assignment uuid)',
                   'public.ask_for_more_information(p_assignment uuid, p_question text)',
                   'public.send_review(p_assignment uuid, p_ratings text[], p_decision text, p_feedback text)',
                   'public.add_correction(p_assignment uuid, p_body text)',
                   'public.get_evidence_reviews(p_evidence uuid)',
                   'public.reply_to_reviewer(p_assignment uuid, p_reply text)',
                   'public.start_revision(p_evidence uuid)',
                   'public.get_my_levels()',
                   'public.file_appeal(p_assignment uuid, p_reason text)',
                   'public.get_appeal_queue()',
                   'public.assign_appeal(p_appeal uuid, p_decider uuid)',
                   'public.get_my_appeal_cases()',
                   'public.get_appeal_case(p_appeal uuid)',
                   'public.decide_appeal(p_appeal uuid, p_outcome text, p_reasoning text)',
                   'public.create_pod(p_name text, p_purpose text, p_focus_skills text[], p_seats integer, p_weekly_time text, p_rhythm text, p_label text)',
                   'public.list_open_pods(p_skill text, p_weekly_time text, p_open_only boolean)',
                   'public.get_pod(p_pod uuid)',
                   'public.get_my_pods()',
                   'public.request_to_join(p_pod uuid, p_note text, p_label text)',
                   'public.withdraw_request(p_request uuid)',
                   'public.decide_request(p_request uuid, p_accept boolean, p_reason text)',
                   'public.leave_pod(p_pod uuid)',
                   'public.close_pod(p_pod uuid)',
                   'public.get_workspace(p_pod uuid, p_archived boolean)',
                   'public.get_check_ins(p_pod uuid, p_before date)',
                   'public.save_overview(p_pod uuid, p_problem text, p_focus text, p_success text, p_how_we_work text)',
                   'public.add_task(p_pod uuid, p_title text, p_description text, p_assignee uuid, p_due date)',
                   'public.update_task(p_task uuid, p_title text, p_description text, p_assignee uuid, p_due date)',
                   'public.move_task(p_task uuid, p_status text)',
                   'public.assign_task_to_me(p_task uuid)',
                   'public.archive_task(p_task uuid)',
                   'public.delete_task(p_task uuid)',
                   'public.save_check_in(p_pod uuid, p_moved text, p_blocked text, p_next text)',
                   'public.get_inbox()',
                   'public.get_messageable_members()',
                   'public.start_direct(p_member uuid)',
                   'public.get_conversation(p_conversation uuid, p_before bigint)',
                   'public.send_message(p_conversation uuid, p_body text)',
                   'public.mark_read(p_conversation uuid, p_seq bigint)',
                   'public.block_member(p_member uuid)',
                   'public.unblock_member(p_member uuid)',
                   'public.get_my_blocks()',
                   'public.report_message(p_message uuid, p_category text, p_note text)',
                   'public.add_report_note(p_report uuid, p_note text)',
                   'public.get_my_reports()',
                   'public.get_my_notices()',
                   'public.get_report_queue()',
                   'public.get_safety_reviewers(p_report uuid)',
                   'public.assign_report(p_report uuid, p_reviewer uuid)',
                   'public.get_my_safety_cases()',
                   'public.get_assigned_report(p_report uuid)',
                   'public.close_report(p_report uuid, p_outcome text, p_note text)',
                   'public.find_member_for_grant(p_email text)',
                   'public.get_role_holders()',
                   'public.submit_venture(p_proposal jsonb)',
                   'public.resubmit_venture(p_application uuid, p_proposal jsonb)',
                   'public.get_my_ventures()',
                   'public.get_venture_queue()',
                   'public.get_venture_application(p_application uuid)',
                   'public.start_venture_review(p_application uuid)',
                   'public.add_venture_note(p_application uuid, p_note text)',
                   'public.decide_venture(p_application uuid, p_outcome text, p_feedback text)',
                   'public.set_matching_consent(p_on boolean)',
                   'public.get_my_matching_consent()',
                   'public.set_pod_suggestions(p_pod uuid, p_open boolean)',
                   'public.set_pod_interests(p_pod uuid, p_interests text[])',
                   'public.record_policy_declarations(p_age_18_plus boolean, p_terms_agreed boolean, p_privacy_acknowledged boolean, p_terms_version text, p_privacy_version text, p_age_version text)',
                   'public.get_my_policy_status()',
                   'public.save_my_skills(p_skills jsonb)',
                   'public.get_my_skill_history()',
                   'public.get_pod_skill_coverage(p_pod uuid)',
                   'public.get_my_pod_suggestions()',
                   'public.hide_pod_suggestion(p_pod uuid, p_reason text)',
                   'public.request_to_join_from_suggestion(p_pod uuid, p_note text, p_label text)',
                   'public.get_pod_suggested_requests(p_pod uuid)',
                   'public.get_my_suggestion_snapshots()',
                   'public.list_founderless_pods()',
                   'public.request_interim_lead(p_pod uuid)',
                   'public.propose_interim_lead(p_pod uuid, p_member uuid, p_note text)',
                   'public.get_my_lead_proposals()',
                   'public.respond_to_lead_proposal(p_proposal uuid, p_accept boolean)',
                   'public.step_down_as_lead(p_pod uuid)',
                   'public.get_my_pod_notices()',
                   'public.delete_departed_conversation(p_conversation uuid)',
                   'public.get_my_closure()',
                   'public.request_account_closure(p_removal_note text)',
                   'public.cancel_account_closure()',
                   'public.get_closure_queue()',
                   'public.carry_out_closure(p_request uuid, p_note text)',
                   'public.begin_voice_note(p_conversation uuid)',
                   'public.send_voice_note(p_note uuid, p_duration_ms integer, p_waveform smallint[])',
                   'public.take_voice_erasures()',
                   'public.start_direct_call(p_conversation uuid, p_media text)',
                   'public.start_pod_meeting(p_pod uuid, p_media text, p_title text, p_invite uuid[])',
                   'public.schedule_pod_meeting(p_pod uuid, p_title text, p_description text, p_at timestamp with time zone, p_minutes integer, p_media text, p_invite uuid[])',
                   'public.join_meeting(p_meeting uuid)',
                   'public.meeting_beat(p_meeting uuid)',
                   'public.leave_meeting(p_meeting uuid)',
                   'public.respond_to_meeting(p_meeting uuid, p_accept boolean)',
                   'public.end_meeting(p_meeting uuid)',
                   'public.get_room_cleanup()',
                   'public.get_call_updates()',
                   'public.get_conversation_calls(p_conversation uuid)',
                   'public.get_missed_calls()',
                   'public.get_pod_meetings(p_pod uuid)',
                   'public.add_meeting_task(p_meeting uuid, p_title text, p_assignee uuid, p_due date)'))),
  '', 'T9 1(d) 3a: no existing product function in public, private or audit is executable by PUBLIC, anon or authenticated');

-- 1(e) unchangeable entries and remaining privileges: other owners' defaults in the managed schemas.
select diag(format('T9 1(e) recorded, not asserted: owner=%s level=%s type=%s grantee=%s privilege=%s (not a migration creating role)',
  pg_get_userbyid(d.defaclrole), case when d.defaclnamespace = 0 then 'global' else n.nspname end, d.defaclobjtype,
  case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type))
from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace cross join lateral aclexplode(d.defaclacl) a
where pg_get_userbyid(d.defaclrole) not in (select role from creating_roles)
  and (d.defaclnamespace = 0 or n.nspname in ('public', 'private', 'audit'))
  and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
order by 1;

-- 2. Effective result on new objects, created as the verified creating role in each managed schema.
select ok(pg_has_role(current_user, 'postgres', 'USAGE') and pg_has_role(current_user, 'postgres', 'SET'),
  'T9 2: the test session can SET LOCAL ROLE to the creating role postgres without any grant');
select ok(has_schema_privilege('postgres', 'public', 'CREATE') and has_schema_privilege('postgres', 'private', 'CREATE')
          and has_schema_privilege('postgres', 'audit', 'CREATE'),
  'T9 2: postgres already holds CREATE on public, private and audit (nothing is granted to make it so)');
set local role postgres;
create table public._dp_probe_table (id int);
create sequence public._dp_probe_seq;
create function public._dp_probe_fn() returns int language sql as 'select 1';
create table private._dp_probe_table (id int);
create sequence private._dp_probe_seq;
create function private._dp_probe_fn() returns int language sql as 'select 1';
create table audit._dp_probe_table (id int);
create sequence audit._dp_probe_seq;
create function audit._dp_probe_fn() returns int language sql as 'select 1';
reset role;

create temp table probes on commit drop as
  select n.nspname as schema, 'table' as kind, c.oid, c.relowner as owner,
         coalesce(c.relacl, acldefault('r', c.relowner)) as acl
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relname = '_dp_probe_table'
  union all
  select n.nspname, 'sequence', c.oid, c.relowner, coalesce(c.relacl, acldefault('s', c.relowner))
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relname = '_dp_probe_seq'
  union all
  select n.nspname, 'function', p.oid, p.proowner, coalesce(p.proacl, acldefault('f', p.proowner))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname = '_dp_probe_fn';

-- 2(a) ACL read: no PUBLIC, anon or authenticated.
select is(
  (select coalesce(string_agg(format('%s:%s', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type), ', '), '')
   from probes p cross join lateral aclexplode(p.acl) a
   where p.schema = s.schema and p.kind = k.kind and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))),
  '', format('T9 2(a) ACL read: new %s in %s grants nothing to PUBLIC, anon or authenticated', k.kind, s.schema))
from (values ('public'), ('private'), ('audit')) s(schema) cross join (values ('table'), ('sequence'), ('function')) k(kind);

-- 2(b) effective checks for anon and authenticated (object level, independent of schema USAGE).
select is(
  (select coalesce(string_agg(format('%s:%s', r.role, v.priv), ', '), '')
   from probes p
   cross join (values ('anon'), ('authenticated')) r(role)
   join (values ('table', 'SELECT'), ('table', 'INSERT'), ('table', 'UPDATE'), ('table', 'DELETE'), ('table', 'TRUNCATE'),
                ('table', 'REFERENCES'), ('table', 'TRIGGER'), ('sequence', 'USAGE'), ('sequence', 'SELECT'),
                ('sequence', 'UPDATE'), ('function', 'EXECUTE')) v(kind, priv) on v.kind = p.kind
   where p.schema = s.schema and p.kind = k.kind
     and case p.kind when 'table' then has_table_privilege(r.role, p.oid, v.priv)
                     when 'sequence' then has_sequence_privilege(r.role, p.oid, v.priv)
                     else has_function_privilege(r.role, p.oid, v.priv) end),
  '', format('T9 2(b) effective: anon and authenticated hold no privilege on the new %s in %s', k.kind, s.schema))
from (values ('public'), ('private'), ('audit')) s(schema) cross join (values ('table'), ('sequence'), ('function')) k(kind);

-- 2(c) the probes are owned by the creating role.
select is((select pg_get_userbyid(owner)::text from probes p where p.schema = s.schema and p.kind = k.kind), 'postgres',
  format('T9 2(c): the new %s in %s is owned by postgres', k.kind, s.schema))
from (values ('public'), ('private'), ('audit')) s(schema) cross join (values ('table'), ('sequence'), ('function')) k(kind);

-- 2(e) source attribution, printed only if a privilege remains.
select diag(format('T9 2(e) source: %s %s grants %s:%s directly in its ACL', p.kind, p.schema,
  case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, a.privilege_type))
from probes p cross join lateral aclexplode(p.acl) a
where a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon', 'authenticated');
select diag(format('T9 2(e) membership route: %s is a member of %s', pg_get_userbyid(m.member), pg_get_userbyid(m.roleid)))
from pg_auth_members m where pg_get_userbyid(m.member) in ('anon', 'authenticated');

-- 2(f) role-coverage matrix.
select diag(format('T9 2(f) coverage: role=postgres schema=%s type=%s tested', p.schema, p.kind))
from probes p order by p.schema, p.kind;

select * from finish();
rollback;
