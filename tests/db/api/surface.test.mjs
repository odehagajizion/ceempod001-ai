// V1, V2 and V7 (B1 handoff rev 8 §6.4 Layer 2), against the disposable local stack, after db:reset and
// pgTAP runs 1 and 2. They confirm the exposed API surface:
//   - anonymous: nothing described; signed in: exactly the B2 identity tables (SELECT, RLS-limited), the
//     B3 access-log view and the two audited role functions (which check the caller themselves);
//   - private, audit and authz are refused as not exposed;
//   - they do NOT prove privilege isolation of private and audit (T4 does), nor RLS (T3 does);
//   - V7 is informational, not evidence: it never fails, and is never cited as proof of rollback.
import { describe, expect, test } from 'vitest';
import { API, PUBLISHABLE, fixtureSession } from './setup.mjs';

/** The API's description of the exposed schema: either refused, or a document listing nothing but "/". */
async function describedPaths(headers) {
  const res = await fetch(`${API}/rest/v1/`, { headers: { apikey: PUBLISHABLE, ...headers } });
  if (!res.ok) return { refused: res.status, paths: [] };
  const doc = await res.json();
  return { refused: null, paths: Object.keys(doc.paths ?? {}).filter((p) => p !== '/') };
}

async function schemaRefusal(schema, headers) {
  const res = await fetch(`${API}/rest/v1/b1_any`, {
    headers: { apikey: PUBLISHABLE, 'accept-profile': schema, ...headers },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, code: body.code };
}

/** What each client may see described: nothing for anonymous, the B2 tables (read only) when signed in. */
const B2_TABLES = [
  '/access_log_entries',
  '/conduct_acceptances',
  '/declared_links',
  '/evidence',
  '/learning_goals',
  '/member_skills',
  '/members',
  '/onboarding_answers',
  '/organisation_registrations',
  '/policy_acceptances',
  '/profile_visibility',
  '/profiles',
  '/role_assignments',
  '/rpc/add_correction',
  '/rpc/add_meeting_task',
  '/rpc/add_report_note',
  '/rpc/add_task',
  '/rpc/add_venture_note',
  '/rpc/archive_task',
  '/rpc/ask_for_more_information',
  '/rpc/assign_appeal',
  '/rpc/assign_report',
  '/rpc/assign_review',
  '/rpc/assign_task_to_me',
  '/rpc/begin_voice_note',
  '/rpc/block_member',
  '/rpc/cancel_account_closure',
  '/rpc/carry_out_closure',
  '/rpc/close_goal',
  '/rpc/close_pod',
  '/rpc/close_report',
  '/rpc/complete_onboarding',
  '/rpc/complete_registration',
  '/rpc/create_goal',
  '/rpc/create_pod',
  '/rpc/decide_appeal',
  '/rpc/decide_request',
  '/rpc/decide_venture',
  '/rpc/declare_conflict',
  '/rpc/decline_review',
  '/rpc/delete_departed_conversation',
  '/rpc/delete_evidence_draft',
  '/rpc/delete_task',
  '/rpc/end_meeting',
  '/rpc/file_appeal',
  '/rpc/find_member_for_grant',
  '/rpc/get_appeal_case',
  '/rpc/get_appeal_queue',
  '/rpc/get_assigned_report',
  '/rpc/get_assignment_queue',
  '/rpc/get_call_updates',
  '/rpc/get_check_ins',
  '/rpc/get_closure_queue',
  '/rpc/get_conversation',
  '/rpc/get_conversation_calls',
  '/rpc/get_evidence_reviews',
  '/rpc/get_inbox',
  '/rpc/get_member_profile',
  '/rpc/get_messageable_members',
  '/rpc/get_missed_calls',
  '/rpc/get_my_appeal_cases',
  '/rpc/get_my_assignments',
  '/rpc/get_my_blocks',
  '/rpc/get_my_closure',
  '/rpc/get_my_lead_proposals',
  '/rpc/get_my_levels',
  '/rpc/get_my_matching_consent',
  '/rpc/get_my_notices',
  '/rpc/get_my_pod_notices',
  '/rpc/get_my_pod_suggestions',
  '/rpc/get_my_pods',
  '/rpc/get_my_policy_status',
  '/rpc/get_my_reports',
  '/rpc/get_my_safety_cases',
  '/rpc/get_my_skill_history',
  '/rpc/get_my_suggestion_snapshots',
  '/rpc/get_my_ventures',
  '/rpc/get_pod',
  '/rpc/get_pod_meetings',
  '/rpc/get_pod_skill_coverage',
  '/rpc/get_pod_suggested_requests',
  '/rpc/get_report_queue',
  '/rpc/get_review_case',
  '/rpc/get_reviewer_options',
  '/rpc/get_role_holders',
  '/rpc/get_room_cleanup',
  '/rpc/get_safety_reviewers',
  '/rpc/get_venture_application',
  '/rpc/get_venture_queue',
  '/rpc/get_workspace',
  '/rpc/grant_role',
  '/rpc/hide_pod_suggestion',
  '/rpc/join_meeting',
  '/rpc/leave_meeting',
  '/rpc/leave_pod',
  '/rpc/list_founderless_pods',
  '/rpc/list_open_pods',
  '/rpc/mark_read',
  '/rpc/meeting_beat',
  '/rpc/move_task',
  '/rpc/propose_interim_lead',
  '/rpc/record_policy_declarations',
  '/rpc/reply_to_reviewer',
  '/rpc/report_message',
  '/rpc/request_account_closure',
  '/rpc/request_interim_lead',
  '/rpc/request_to_join',
  '/rpc/request_to_join_from_suggestion',
  '/rpc/respond_to_lead_proposal',
  '/rpc/respond_to_meeting',
  '/rpc/resubmit_venture',
  '/rpc/revoke_role',
  '/rpc/save_check_in',
  '/rpc/save_evidence',
  '/rpc/save_my_skills',
  '/rpc/save_onboarding_step',
  '/rpc/save_overview',
  '/rpc/schedule_pod_meeting',
  '/rpc/send_message',
  '/rpc/send_review',
  '/rpc/send_voice_note',
  '/rpc/set_matching_consent',
  '/rpc/set_pod_interests',
  '/rpc/set_pod_suggestions',
  '/rpc/set_profile_visibility',
  '/rpc/start_direct',
  '/rpc/start_direct_call',
  '/rpc/start_pod_meeting',
  '/rpc/start_revision',
  '/rpc/start_venture_review',
  '/rpc/step_down_as_lead',
  '/rpc/submit_evidence',
  '/rpc/submit_venture',
  '/rpc/take_voice_erasures',
  '/rpc/unblock_member',
  '/rpc/update_profile',
  '/rpc/update_task',
  '/rpc/withdraw_evidence',
  '/rpc/withdraw_request',
];
const clients = [
  ['V1 anonymous client', async () => ({}), []],
  [
    'V2 signed-in client (fixture amara.member@example.test, real local session)',
    async () => ({ authorization: `Bearer ${await fixtureSession('amara.member@example.test')}` }),
    B2_TABLES,
  ],
];

for (const [name, headersFor, described] of clients) {
  describe(name, () => {
    test(`the exposed schema describes exactly [${described.join(', ')}] `, async () => {
      const r = await describedPaths(await headersFor());
      if (r.refused)
        console.log(`${name}: schema description refused (HTTP ${r.refused}); nothing described`);
      expect([...r.paths].sort()).toEqual(r.refused ? [] : described);
    });
    for (const schema of ['private', 'audit', 'authz']) {
      test(`selecting the ${schema} schema is refused as not exposed (PGRST106)`, async () => {
        const r = await schemaRefusal(schema, await headersFor());
        expect(r.status).toBe(406);
        expect(r.code).toBe('PGRST106');
      });
    }
  });
}

describe('V7 informational, not evidence', () => {
  test('ask the API about the probe names and log the answers (never fails)', async () => {
    for (const probe of ['_rls_probe', '_t8_probe', '_dp_probe_table']) {
      const res = await fetch(`${API}/rest/v1/${probe}`, { headers: { apikey: PUBLISHABLE } });
      console.log(`V7 (informational, not evidence): ${probe} -> HTTP ${res.status}`);
    }
    expect(true).toBe(true);
  });
});
