-- B1 T5 and T6 (B1 handoff rev 8 §6.4). One transaction, rolled back; it changes nothing.
-- T5: every SECURITY DEFINER function in public, private, audit and authz (B2) has an empty, fixed search_path.
-- T6: no function there (extension-owned ones excluded and listed) is executable by PUBLIC (ACL read,
--     grantee 0, with the acldefault fallback), anon or authenticated (ACL read and effective checks).
--     The allow-list names each function signed-in members may call (B3: the audited role functions,
--     which check the caller themselves). It never names anon or PUBLIC; every entry needs product-owner review.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create temp table allow_list (signature text, grantee text) on commit drop;
insert into allow_list values
  ('public.grant_role(p_member uuid, p_role text, p_reason text)', 'authenticated'),
  ('public.revoke_role(p_assignment uuid, p_reason text)', 'authenticated'),
  -- C2: the member's own onboarding (the functions take the member from auth.uid(), never from input)
  ('public.save_onboarding_step(p_step integer, p_answers jsonb)', 'authenticated'),
  ('public.complete_onboarding(p_conduct_version text, p_time_zone text)', 'authenticated'),
  -- R1: completing the caller's own registration, once (confirmed email and the declarations; gives no role)
  ('public.complete_registration(p_category text, p_full_name text, p_age_18_plus boolean, p_terms_agreed boolean, p_privacy_acknowledged boolean, p_terms_version text, p_privacy_version text, p_age_version text, p_organisation jsonb)', 'authenticated'),
  -- C3: the member's own profile edits and visibility, and reading a profile through the one visibility rule
  ('public.update_profile(p_changes jsonb)', 'authenticated'),
  ('public.set_profile_visibility(p_field text, p_audience text)', 'authenticated'),
  ('public.get_member_profile(p_member uuid, p_preview_as text)', 'authenticated'),
  -- D1: the member's own goals and evidence
  ('public.create_goal(p_title text, p_focus_skill text, p_why text)', 'authenticated'),
  ('public.close_goal(p_goal uuid, p_outcome text)', 'authenticated'),
  ('public.save_evidence(p_evidence uuid, p_fields jsonb)', 'authenticated'),
  ('public.submit_evidence(p_evidence uuid)', 'authenticated'),
  ('public.withdraw_evidence(p_evidence uuid)', 'authenticated'),
  ('public.delete_evidence_draft(p_evidence uuid)', 'authenticated'),
  -- D2: review (each function checks who may act: Guild lead at aal2, the assigned reviewer, or the member)
  ('public.get_assignment_queue()', 'authenticated'),
  ('public.get_reviewer_options(p_evidence uuid)', 'authenticated'),
  ('public.assign_review(p_evidence uuid, p_reviewer uuid, p_confirm_repeat boolean)', 'authenticated'),
  ('public.get_my_assignments()', 'authenticated'),
  ('public.get_review_case(p_assignment uuid)', 'authenticated'),
  ('public.decline_review(p_assignment uuid)', 'authenticated'),
  ('public.declare_conflict(p_assignment uuid)', 'authenticated'),
  ('public.ask_for_more_information(p_assignment uuid, p_question text)', 'authenticated'),
  ('public.send_review(p_assignment uuid, p_ratings text[], p_decision text, p_feedback text)', 'authenticated'),
  ('public.add_correction(p_assignment uuid, p_body text)', 'authenticated'),
  ('public.get_evidence_reviews(p_evidence uuid)', 'authenticated'),
  ('public.reply_to_reviewer(p_assignment uuid, p_reply text)', 'authenticated'),
  ('public.start_revision(p_evidence uuid)', 'authenticated'),
  -- D3: the member's own levels
  ('public.get_my_levels()', 'authenticated'),
  -- D4: appeals (member files; Guild lead at aal2 assigns an independent decider; the decider decides)
  ('public.file_appeal(p_assignment uuid, p_reason text)', 'authenticated'),
  ('public.get_appeal_queue()', 'authenticated'),
  ('public.assign_appeal(p_appeal uuid, p_decider uuid)', 'authenticated'),
  ('public.get_my_appeal_cases()', 'authenticated'),
  ('public.get_appeal_case(p_appeal uuid)', 'authenticated'),
  ('public.decide_appeal(p_appeal uuid, p_outcome text, p_reasoning text)', 'authenticated'),
  -- E2a: Pods and membership (members only; the database checks Founder, seats, limits and membership)
  ('public.create_pod(p_name text, p_purpose text, p_focus_skills text[], p_seats integer, p_weekly_time text, p_rhythm text, p_label text)', 'authenticated'),
  ('public.list_open_pods(p_skill text, p_weekly_time text, p_open_only boolean)', 'authenticated'),
  ('public.get_pod(p_pod uuid)', 'authenticated'),
  ('public.get_my_pods()', 'authenticated'),
  ('public.request_to_join(p_pod uuid, p_note text, p_label text)', 'authenticated'),
  ('public.withdraw_request(p_request uuid)', 'authenticated'),
  ('public.decide_request(p_request uuid, p_accept boolean, p_reason text)', 'authenticated'),
  ('public.leave_pod(p_pod uuid)', 'authenticated'),
  ('public.close_pod(p_pod uuid)', 'authenticated'),
  -- E2b: the Pod workspace (members only; the database checks membership, Founder and creator)
  ('public.get_workspace(p_pod uuid, p_archived boolean)', 'authenticated'),
  ('public.get_check_ins(p_pod uuid, p_before date)', 'authenticated'),
  ('public.save_overview(p_pod uuid, p_problem text, p_focus text, p_success text, p_how_we_work text)', 'authenticated'),
  ('public.add_task(p_pod uuid, p_title text, p_description text, p_assignee uuid, p_due date)', 'authenticated'),
  ('public.update_task(p_task uuid, p_title text, p_description text, p_assignee uuid, p_due date)', 'authenticated'),
  ('public.move_task(p_task uuid, p_status text)', 'authenticated'),
  ('public.assign_task_to_me(p_task uuid)', 'authenticated'),
  ('public.archive_task(p_task uuid)', 'authenticated'),
  ('public.delete_task(p_task uuid)', 'authenticated'),
  ('public.save_check_in(p_pod uuid, p_moved text, p_blocked text, p_next text)', 'authenticated'),
  -- Fa: messaging and block (participants only; the database checks the shared-Pod rule, blocks and limits)
  ('public.get_inbox()', 'authenticated'),
  ('public.get_messageable_members()', 'authenticated'),
  ('public.start_direct(p_member uuid)', 'authenticated'),
  ('public.get_conversation(p_conversation uuid, p_before bigint)', 'authenticated'),
  ('public.send_message(p_conversation uuid, p_body text)', 'authenticated'),
  ('public.mark_read(p_conversation uuid, p_seq bigint)', 'authenticated'),
  ('public.block_member(p_member uuid)', 'authenticated'),
  ('public.unblock_member(p_member uuid)', 'authenticated'),
  ('public.get_my_blocks()', 'authenticated'),
  -- Communication upgrade: voice notes, calls and Pod meetings (the rule for sending a message decides, every time)
  ('public.begin_voice_note(p_conversation uuid)', 'authenticated'),
  ('public.send_voice_note(p_note uuid, p_duration_ms integer, p_waveform smallint[])', 'authenticated'),
  ('public.take_voice_erasures()', 'authenticated'),
  ('public.start_direct_call(p_conversation uuid, p_media text)', 'authenticated'),
  ('public.start_pod_meeting(p_pod uuid, p_media text, p_title text, p_invite uuid[])', 'authenticated'),
  ('public.schedule_pod_meeting(p_pod uuid, p_title text, p_description text, p_at timestamp with time zone, p_minutes integer, p_media text, p_invite uuid[])', 'authenticated'),
  ('public.join_meeting(p_meeting uuid)', 'authenticated'),
  ('public.meeting_beat(p_meeting uuid)', 'authenticated'),
  ('public.leave_meeting(p_meeting uuid)', 'authenticated'),
  ('public.respond_to_meeting(p_meeting uuid, p_accept boolean)', 'authenticated'),
  ('public.end_meeting(p_meeting uuid)', 'authenticated'),
  ('public.get_room_cleanup()', 'authenticated'),
  ('public.get_call_updates()', 'authenticated'),
  ('public.get_conversation_calls(p_conversation uuid)', 'authenticated'),
  ('public.get_missed_calls()', 'authenticated'),
  ('public.get_pod_meetings(p_pod uuid)', 'authenticated'),
  ('public.add_meeting_task(p_meeting uuid, p_title text, p_assignee uuid, p_due date)', 'authenticated'),
  -- Fb: reports (members file; a Guild lead at aal2 assigns; the assigned safety reviewer at aal2 reads one message)
  ('public.report_message(p_message uuid, p_category text, p_note text)', 'authenticated'),
  ('public.add_report_note(p_report uuid, p_note text)', 'authenticated'),
  ('public.get_my_reports()', 'authenticated'),
  ('public.get_my_notices()', 'authenticated'),
  ('public.get_report_queue()', 'authenticated'),
  ('public.get_safety_reviewers(p_report uuid)', 'authenticated'),
  ('public.assign_report(p_report uuid, p_reviewer uuid)', 'authenticated'),
  ('public.get_my_safety_cases()', 'authenticated'),
  ('public.get_assigned_report(p_report uuid)', 'authenticated'),
  ('public.close_report(p_report uuid, p_outcome text, p_note text)', 'authenticated'),
  -- Guild people: a Guild lead at aal2 looks people up (exact email, audited) and lists role holders
  ('public.find_member_for_grant(p_email text)', 'authenticated'),
  ('public.get_role_holders()', 'authenticated'),
  -- E1 + H3: venture proposals and Guild review (the functions check the caller themselves)
  ('public.submit_venture(p_proposal jsonb)', 'authenticated'),
  ('public.resubmit_venture(p_application uuid, p_proposal jsonb)', 'authenticated'),
  ('public.get_my_ventures()', 'authenticated'),
  -- L2: the member's own sign-up declarations (checked by the database: confirmed email, published versions)
  ('public.record_policy_declarations(p_age_18_plus boolean, p_terms_agreed boolean, p_privacy_acknowledged boolean, p_terms_version text, p_privacy_version text, p_age_version text)', 'authenticated'),
  ('public.get_my_policy_status()', 'authenticated'),
  -- C2.1: the member's own skills and their history (self-assessed; never a reviewed level)
  ('public.save_my_skills(p_skills jsonb)', 'authenticated'),
  ('public.get_my_skill_history()', 'authenticated'),
  -- E3: a Pod's skill coverage, for its members only (counts of shared self-assessments; no names)
  ('public.get_pod_skill_coverage(p_pod uuid)', 'authenticated'),
  -- E3b: Pod suggestions, rules v1 (behind the master switch, off)
  ('public.get_my_pod_suggestions()', 'authenticated'),
  ('public.hide_pod_suggestion(p_pod uuid, p_reason text)', 'authenticated'),
  ('public.request_to_join_from_suggestion(p_pod uuid, p_note text, p_label text)', 'authenticated'),
  ('public.get_pod_suggested_requests(p_pod uuid)', 'authenticated'),
  ('public.get_my_suggestion_snapshots()', 'authenticated'),
  -- R-26b: interim Pod leads (A) and conversations after account deletion (B)
  ('public.list_founderless_pods()', 'authenticated'),
  ('public.request_interim_lead(p_pod uuid)', 'authenticated'),
  ('public.propose_interim_lead(p_pod uuid, p_member uuid, p_note text)', 'authenticated'),
  ('public.get_my_lead_proposals()', 'authenticated'),
  ('public.respond_to_lead_proposal(p_proposal uuid, p_accept boolean)', 'authenticated'),
  ('public.step_down_as_lead(p_pod uuid)', 'authenticated'),
  ('public.get_my_pod_notices()', 'authenticated'),
  ('public.delete_departed_conversation(p_conversation uuid)', 'authenticated'),
  -- L3a: closing an account
  ('public.get_my_closure()', 'authenticated'),
  ('public.request_account_closure(p_removal_note text)', 'authenticated'),
  ('public.cancel_account_closure()', 'authenticated'),
  ('public.get_closure_queue()', 'authenticated'),
  ('public.carry_out_closure(p_request uuid, p_note text)', 'authenticated'),
  ('public.get_venture_queue()', 'authenticated'),
  ('public.get_venture_application(p_application uuid)', 'authenticated'),
  ('public.start_venture_review(p_application uuid)', 'authenticated'),
  ('public.add_venture_note(p_application uuid, p_note text)', 'authenticated'),
  ('public.decide_venture(p_application uuid, p_outcome text, p_feedback text)', 'authenticated'),
  -- E3a: consent for Pod suggestions (the member's own choice; the Pod setting and interests are Founder only)
  ('public.set_matching_consent(p_on boolean)', 'authenticated'),
  ('public.get_my_matching_consent()', 'authenticated'),
  ('public.set_pod_suggestions(p_pod uuid, p_open boolean)', 'authenticated'),
  ('public.set_pod_interests(p_pod uuid, p_interests text[])', 'authenticated');
select diag(format('T6 allow-list: %s %s:EXECUTE', signature, grantee)) from allow_list order by 1;

select diag(format('T6: extension-owned function excluded: %s.%s(%s) (extension %s)', n.nspname, p.proname,
  pg_get_function_identity_arguments(p.oid), e.extname))
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
join pg_depend d on d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
join pg_extension e on e.oid = d.refobjid
where n.nspname in ('public', 'private', 'audit') order by 1;

select is(
  (select coalesce(string_agg(format('%s.%s', n.nspname, p.proname), ', '), '')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private', 'audit', 'authz') and p.prosecdef
     and not ('search_path=""' = any (coalesce(p.proconfig, '{}')))),
  '', 'T5: every SECURITY DEFINER function in public, private, audit and authz sets search_path to empty');

create temp table product_functions on commit drop as
  select p.oid, format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) as signature,
         coalesce(p.proacl, acldefault('f', p.proowner)) as acl
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private', 'audit')
    and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e');
select diag(format('T6: product functions checked: %s', count(*))) from product_functions;

select is(
  (select coalesce(string_agg(format('ACL %s PUBLIC:EXECUTE', f.signature), ', '), '')
   from product_functions f cross join lateral aclexplode(f.acl) a
   where a.grantee = 0 and a.privilege_type = 'EXECUTE'
     and not exists (select 1 from allow_list l where l.signature = f.signature and l.grantee = 'PUBLIC')),
  '', 'T6 (ACL read): no function in public, private or audit is executable by PUBLIC');

select is(
  (select coalesce(string_agg(format('ACL %s %s:EXECUTE', f.signature, pg_get_userbyid(a.grantee)), ', '), '')
   from product_functions f cross join lateral aclexplode(f.acl) a
   where a.privilege_type = 'EXECUTE' and pg_get_userbyid(a.grantee) in ('anon', 'authenticated')
     and not exists (select 1 from allow_list l where l.signature = f.signature and l.grantee = pg_get_userbyid(a.grantee))),
  '', 'T6 (ACL read): no function in public, private or audit names anon or authenticated for EXECUTE');

select is(
  (select coalesce(string_agg(format('effective %s %s:EXECUTE', f.signature, r.role), ', '), '')
   from product_functions f cross join (values ('anon'), ('authenticated')) r(role)
   where has_function_privilege(r.role, f.oid, 'EXECUTE')
     and not exists (select 1 from allow_list l where l.signature = f.signature and l.grantee = r.role)),
  '', 'T6 (effective): anon and authenticated cannot execute any function in public, private or audit');

select is((select coalesce(string_agg(signature || ' ' || grantee, ', '), '') from allow_list where grantee <> 'authenticated'),
  '', 'T6: the allow-list never names anon or PUBLIC');

select * from finish();
rollback;
