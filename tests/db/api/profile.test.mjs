// C3 profile and privacy (spec v1 §5) through the REAL local API and Auth service, with the installed SDK
// (@supabase/supabase-js, publishable key, real password sessions). Fixture accounts: halima.reviewer (05) and
// outsider (10), used by no other API test. Each finishes onboarding here if needed; they are left with their
// profiles private again at the end (committed in this disposable stack).
import { createClient } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../../../scripts/db/seed-test-users.mjs';
import { API, PUBLISHABLE } from './setup.mjs';

const HALIMA = 'halima.reviewer@example.test';
const OUTSIDER = 'outsider@example.test';
const options = { auth: { persistSession: false, autoRefreshToken: false } };

async function signedIn(email) {
  const c = createClient(API, PUBLISHABLE, options);
  const { data, error } = await c.auth.signInWithPassword({
    email,
    password: LOCAL_ONLY_FIXTURE_PASSWORD,
  });
  if (error || !data.session) throw new Error('fixture sign-in failed');
  return { c, id: data.user.id };
}

/** Finishes onboarding through the C2 functions when it is not finished yet. */
async function onboarded(email, name) {
  const s = await signedIn(email);
  const m = await s.c.from('members').select('onboarding_completed_at').single();
  if (!m.data?.onboarding_completed_at) {
    expect(
      (
        await s.c.rpc('save_onboarding_step', {
          p_step: 1,
          p_answers: { display_name: name, country: 'KE', city: 'Nairobi' },
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await s.c.rpc('complete_onboarding', {
          p_conduct_version: 'draft-1',
          p_time_zone: 'Africa/Nairobi',
        })
      ).error,
    ).toBeNull();
  }
  return s;
}

describe('C3 profile and privacy through the real local API', () => {
  let halima;
  let outsider;

  test('P-A1 anonymous: cannot read any profile', async () => {
    const a = createClient(API, PUBLISHABLE, options);
    const r = await a.rpc('get_member_profile', {
      p_member: '00000000-0000-4000-8000-000000000000',
    });
    expect(r.error).not.toBeNull();
    const t = await a.from('profile_visibility').select('*');
    expect(t.data ?? []).toEqual([]);
  });

  test('P-A2 a new profile is private to another member', async () => {
    halima = await onboarded(HALIMA, 'Halima');
    outsider = await onboarded(OUTSIDER, 'Out Sider');
    const r = await outsider.c.rpc('get_member_profile', { p_member: halima.id });
    expect(r.error).toBeNull();
    expect(r.data.visible).toEqual([]);
    expect(r.data.display_label).toBe('A Ceempod member');
    expect(Object.keys(r.data).sort()).toEqual(['display_label', 'member_id', 'visible']);
  });

  test('P-A3 edits are saved and audited; sharing shows exactly the shared rows', async () => {
    const e = await halima.c.rpc('update_profile', {
      p_changes: { summary: 'Reviewing with care.', links: ['https://example.com/halima'] },
    });
    expect(e.error).toBeNull();
    expect(e.data).toEqual(['links', 'summary']);
    expect(
      (await halima.c.rpc('set_profile_visibility', { p_field: 'name', p_audience: 'all_members' }))
        .error,
    ).toBeNull();
    expect(
      (
        await halima.c.rpc('set_profile_visibility', {
          p_field: 'about',
          p_audience: 'all_members',
        })
      ).error,
    ).toBeNull();
    expect(
      (await halima.c.rpc('set_profile_visibility', { p_field: 'location', p_audience: 'my_pods' }))
        .error,
    ).toBeNull();
    const r = await outsider.c.rpc('get_member_profile', { p_member: halima.id });
    expect(r.data.visible).toEqual(['name', 'about']);
    expect(r.data.name).toBe('Halima');
    expect(r.data.about).toBe('Reviewing with care.');
    expect(r.data.location).toBeUndefined();
    const preview = await halima.c.rpc('get_member_profile', {
      p_member: halima.id,
      p_preview_as: 'all_members',
    });
    expect(preview.data.visible).toEqual(r.data.visible);
    const log = await halima.c
      .from('access_log_entries')
      .select('action, actor')
      .in('action', ['profile.updated', 'profile.visibility_changed']);
    expect(log.data.filter((x) => x.action === 'profile.updated')).toEqual([
      { action: 'profile.updated', actor: 'you' },
    ]);
    expect(log.data.filter((x) => x.action === 'profile.visibility_changed').length).toBe(3);
  });

  test('P-A4 nobody else can preview, and direct writes are refused', async () => {
    const p = await outsider.c.rpc('get_member_profile', {
      p_member: halima.id,
      p_preview_as: 'all_members',
    });
    expect(p.error?.code).toBe('42501');
    const ins = await outsider.c
      .from('profile_visibility')
      .insert({ member_id: outsider.id, field: 'name', audience: 'all_members' });
    expect(ins.error).not.toBeNull();
    const upd = await outsider.c
      .from('profiles')
      .update({ summary: 'direct' })
      .eq('member_id', outsider.id);
    expect(upd.error).not.toBeNull();
    const bad = await outsider.c.rpc('update_profile', {
      p_changes: { links: ['http://example.com'] },
    });
    expect(bad.error?.code).toBe('23514');
  });

  test('P-A5 narrowing hides a row at once; everything private again', async () => {
    for (const f of ['name', 'about', 'location'])
      expect(
        (await halima.c.rpc('set_profile_visibility', { p_field: f, p_audience: 'only_me' })).error,
      ).toBeNull();
    const r = await outsider.c.rpc('get_member_profile', { p_member: halima.id });
    expect(r.data.visible).toEqual([]);
    const own = await halima.c.from('profile_visibility').select('field');
    expect(own.data).toEqual([]);
  });

  test('P-A6 access log (C4): own entries only, allowlisted details, keyset paging', async () => {
    const log = await halima.c
      .from('access_log_entries')
      .select('id, occurred_at, action, actor, details')
      .eq('action', 'profile.visibility_changed')
      .order('occurred_at', { ascending: false })
      .order('id', { ascending: false });
    expect(log.error).toBeNull();
    expect(log.data.length).toBeGreaterThanOrEqual(6);
    for (const e of log.data) {
      expect(e.actor).toBe('you');
      expect(Object.keys(e.details).sort()).toEqual(['field', 'from', 'to']);
    }
    const theirs = await outsider.c
      .from('access_log_entries')
      .select('id')
      .in(
        'id',
        log.data.map((e) => e.id),
      );
    expect(theirs.data).toEqual([]);
    // Keyset paging: the page after the first two continues exactly where it stopped.
    const first = log.data.slice(0, 2);
    const last = first[1];
    const next = await halima.c
      .from('access_log_entries')
      .select('id')
      .eq('action', 'profile.visibility_changed')
      .or(
        `occurred_at.lt.${last.occurred_at},and(occurred_at.eq.${last.occurred_at},id.lt.${last.id})`,
      )
      .order('occurred_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(2);
    expect(next.error).toBeNull();
    expect(next.data.map((e) => e.id)).toEqual(log.data.slice(2, 4).map((e) => e.id));
  });
});

// D1 learning goals and evidence (spec v1 §4), with the same two fixtures (this file runs in order).
describe('D1 goals and evidence through the real local API', () => {
  test('L-A1 one active goal; draft, submit, edit, withdraw; isolation; closing frees the slot', async () => {
    const h = await onboarded(HALIMA, 'Halima');
    const o = await onboarded(OUTSIDER, 'Out Sider');
    const goal = await h.c.rpc('create_goal', {
      p_title: 'Review with a rubric',
      p_focus_skill: 'research',
      p_why: null,
    });
    expect(goal.error).toBeNull();
    const second = await h.c.rpc('create_goal', {
      p_title: 'Another',
      p_focus_skill: 'design',
      p_why: null,
    });
    expect(second.error?.code).toBe('23505');

    const draft = await h.c.rpc('save_evidence', {
      p_evidence: null,
      p_fields: { title: 'Rubric notes' },
    });
    expect(draft.error).toBeNull();
    const early = await h.c.rpc('submit_evidence', { p_evidence: draft.data });
    expect(early.error?.code).toBe('23514');
    expect(
      (
        await h.c.rpc('save_evidence', {
          p_evidence: draft.data,
          p_fields: {
            links: ['https://example.com/rubric'],
            summary: 'I tried the rubric on two pieces of work.',
          },
        })
      ).error,
    ).toBeNull();
    expect((await h.c.rpc('submit_evidence', { p_evidence: draft.data })).error).toBeNull();
    const row = await h.c
      .from('evidence')
      .select('status, skill, assigned_at')
      .eq('id', draft.data)
      .single();
    expect(row.data).toEqual({ status: 'completed', skill: 'research', assigned_at: null });

    const theirs = await o.c.from('evidence').select('id').eq('id', draft.data);
    expect(theirs.data).toEqual([]);
    const theirGoals = await o.c.from('learning_goals').select('id').eq('id', goal.data);
    expect(theirGoals.data).toEqual([]);
    const direct = await h.c.from('evidence').update({ title: 'direct' }).eq('id', draft.data);
    expect(direct.error).not.toBeNull();

    expect(
      (
        await h.c.rpc('save_evidence', {
          p_evidence: draft.data,
          p_fields: { title: 'Rubric notes v2' },
        })
      ).error,
    ).toBeNull();
    expect((await h.c.rpc('withdraw_evidence', { p_evidence: draft.data })).error).toBeNull();
    expect((await h.c.rpc('delete_evidence_draft', { p_evidence: draft.data })).error).toBeNull();

    expect(
      (await h.c.rpc('close_goal', { p_goal: goal.data, p_outcome: 'set_aside' })).error,
    ).toBeNull();
    const next = await h.c.rpc('create_goal', {
      p_title: 'Give clearer feedback',
      p_focus_skill: 'writing',
      p_why: null,
    });
    expect(next.error).toBeNull();
    const log = await h.c
      .from('access_log_entries')
      .select('action, details')
      .in('action', ['goal.created', 'goal.closed', 'evidence.edited']);
    expect(
      log.data.some((e) => e.action === 'goal.closed' && e.details.outcome === 'set_aside'),
    ).toBe(true);
    expect(log.data.find((e) => e.action === 'evidence.edited')?.details).toEqual({
      fields: ['title'],
      skill: 'research',
    });
    expect(
      (await h.c.rpc('close_goal', { p_goal: next.data, p_outcome: 'finished' })).error,
    ).toBeNull();
  });
});

// E2a (spec v1 §4): the same two accounts start, join and leave a Pod through the real API. The Pod is closed at
// the end, so nothing is left open in this disposable stack.
describe('E2a Pods through the real local API', () => {
  test('E-A1 create, request, Founder decides, members-only reads, leave, close; no direct access', async () => {
    const h = await onboarded(HALIMA, 'Halima');
    const o = await onboarded(OUTSIDER, 'Out Sider');
    const pod = await h.c.rpc('create_pod', {
      p_name: 'Review practice',
      p_purpose: 'Practise giving clear, kind feedback on evidence.',
      p_focus_skills: ['writing', 'research'],
      p_seats: 3,
      p_weekly_time: 'lt3',
      p_rhythm: 'async',
      p_label: 'builder',
    });
    expect(pod.error).toBeNull();

    const cards = await o.c.rpc('list_open_pods', {
      p_skill: 'writing',
      p_weekly_time: null,
      p_open_only: true,
    });
    expect(cards.error).toBeNull();
    const card = cards.data.find((c) => c.pod_id === pod.data);
    expect(card).toMatchObject({ open_seats: 2, founder: 'A Ceempod member', lead: 'founder' });
    expect(Object.keys(card).sort()).toEqual([
      'focus_skills',
      'founder',
      'interests',
      // R-26b: who leads the Pod ('founder', 'interim_lead' or 'none'); no member data.
      'lead',
      'name',
      'open_seats',
      'pod_id',
      'purpose',
      'rhythm',
      'seats',
      'weekly_time',
    ]);
    expect(card.interests).toEqual([]);

    const hidden = await o.c.rpc('get_pod', { p_pod: pod.data });
    expect(hidden.error?.code).toBe('P0002');
    for (const t of ['pods', 'pod_members', 'join_requests']) {
      const r = await o.c.from(t).select('*');
      expect(r.error).not.toBeNull();
    }

    const req = await o.c.rpc('request_to_join', {
      p_pod: pod.data,
      p_note: 'I review a lot.',
      p_label: 'learner',
    });
    expect(req.error).toBeNull();
    expect(
      (await o.c.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null }))
        .error?.code,
    ).toBe('42501');
    const asFounder = await h.c.rpc('get_pod', { p_pod: pod.data });
    expect(asFounder.data.requests.map((r) => r.note)).toEqual(['I review a lot.']);
    expect(
      (await h.c.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null }))
        .error,
    ).toBeNull();

    const inside = await o.c.rpc('get_pod', { p_pod: pod.data });
    expect(inside.error).toBeNull();
    expect(inside.data.members.map((m) => [m.role, m.label, m.is_me])).toEqual([
      ['founder', 'builder', false],
      ['member', 'learner', true],
    ]);
    expect(inside.data.requests).toEqual([]);
    const log = await o.c
      .from('access_log_entries')
      .select('action, actor, details')
      .eq('action', 'pod.join_decided');
    expect(log.data).toEqual([
      { action: 'pod.join_decided', actor: 'member', details: { outcome: 'accepted' } },
    ]);

    expect((await h.c.rpc('leave_pod', { p_pod: pod.data })).error?.code).toBe('55000');
    expect((await o.c.rpc('leave_pod', { p_pod: pod.data })).error).toBeNull();
    expect((await o.c.rpc('get_pod', { p_pod: pod.data })).error?.code).toBe('P0002');
    expect((await h.c.rpc('close_pod', { p_pod: pod.data })).error).toBeNull();
    const after = await o.c.rpc('list_open_pods', {
      p_skill: null,
      p_weekly_time: null,
      p_open_only: false,
    });
    expect(after.data.some((c) => c.pod_id === pod.data)).toBe(false);
  });
});

// E2b (spec v1 §4): the two accounts share a workspace through the real API; before joining, the second is refused
// everything. The Pod is closed at the end.
describe('E2b Pod workspace through the real local API', () => {
  test('E-A2 tasks and check-ins shared by members; a non-member gets "not found"; no direct access', async () => {
    const h = await onboarded(HALIMA, 'Halima');
    const o = await onboarded(OUTSIDER, 'Out Sider');
    const pod = await h.c.rpc('create_pod', {
      p_name: 'Workspace practice',
      p_purpose: 'Practise planning small tasks together each week.',
      p_focus_skills: ['writing'],
      p_seats: 3,
      p_weekly_time: 'lt3',
      p_rhythm: 'weekly',
      p_label: 'builder',
    });
    expect(pod.error).toBeNull();
    const task = await h.c.rpc('add_task', {
      p_pod: pod.data,
      p_title: 'Write the brief',
      p_description: null,
      p_assignee: null,
      p_due: null,
    });
    expect(task.error).toBeNull();

    // Not a member yet: every workspace call answers "not found"; the tables are not reachable at all.
    expect(
      (await o.c.rpc('get_workspace', { p_pod: pod.data, p_archived: false })).error?.code,
    ).toBe('P0002');
    expect((await o.c.rpc('move_task', { p_task: task.data, p_status: 'done' })).error?.code).toBe(
      'P0002',
    );
    for (const t of ['pod_tasks', 'check_ins', 'pod_overview']) {
      expect((await o.c.from(t).select('*')).error).not.toBeNull();
    }

    const req = await o.c.rpc('request_to_join', {
      p_pod: pod.data,
      p_note: null,
      p_label: 'learner',
    });
    expect(req.error).toBeNull();
    expect(
      (await h.c.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null }))
        .error,
    ).toBeNull();

    // A member moves and takes the task, but cannot edit or delete one they did not add.
    expect((await o.c.rpc('move_task', { p_task: task.data, p_status: 'doing' })).error).toBeNull();
    expect((await o.c.rpc('assign_task_to_me', { p_task: task.data })).error).toBeNull();
    expect((await o.c.rpc('delete_task', { p_task: task.data })).error?.code).toBe('42501');
    const ci = await o.c.rpc('save_check_in', {
      p_pod: pod.data,
      p_moved: 'Read the brief',
      p_blocked: null,
      p_next: 'Draft an outline',
    });
    expect(ci.error).toBeNull();

    const ws = await h.c.rpc('get_workspace', { p_pod: pod.data, p_archived: false });
    expect(ws.error).toBeNull();
    expect(ws.data.tasks.map((t) => [t.status, t.assigned_to_me, t.can_edit])).toEqual([
      ['doing', false, true],
    ]);
    expect(ws.data.check_ins.map((c) => [c.moved, c.next, c.is_me])).toEqual([
      ['Read the brief', 'Draft an outline', false],
    ]);

    // Leaving returns the unfinished task to unassigned; then the workspace is "not found" again.
    expect((await o.c.rpc('leave_pod', { p_pod: pod.data })).error).toBeNull();
    expect(
      (await o.c.rpc('get_workspace', { p_pod: pod.data, p_archived: false })).error?.code,
    ).toBe('P0002');
    const after = await h.c.rpc('get_workspace', { p_pod: pod.data, p_archived: false });
    expect(after.data.tasks[0].assignee_id).toBeNull();
    expect(after.data.check_ins[0].name).toBe('A former member');
    expect((await h.c.rpc('close_pod', { p_pod: pod.data })).error).toBeNull();
  });
});

// Fa (F spec v1 §4): the two accounts message each other through the real API: refused before they share a Pod,
// then a Pod conversation, a direct conversation and a block. The Pod is closed at the end.
describe('Fa messaging through the real local API', () => {
  test('E-A3 Pod and direct messages for members only; block stops direct messages both ways', async () => {
    const h = await onboarded(HALIMA, 'Halima');
    const o = await onboarded(OUTSIDER, 'Out Sider');
    // No shared Pod yet: no direct conversation, and no direct table access.
    expect((await h.c.rpc('start_direct', { p_member: o.id })).error?.code).toBe('42501');
    for (const t of ['messages', 'conversations', 'blocks']) {
      expect((await o.c.from(t).select('*')).error).not.toBeNull();
    }
    const pod = await h.c.rpc('create_pod', {
      p_name: 'Messaging practice',
      p_purpose: 'Practise short, clear messages with each other.',
      p_focus_skills: ['writing'],
      p_seats: 3,
      p_weekly_time: 'lt3',
      p_rhythm: 'async',
      p_label: 'builder',
    });
    expect(pod.error).toBeNull();
    const inbox = await h.c.rpc('get_inbox');
    const podConv = inbox.data.find((c) => c.kind === 'pod' && c.title === 'Messaging practice');
    expect(podConv).toBeTruthy();
    expect(
      (
        await o.c.rpc('get_conversation', {
          p_conversation: podConv.conversation_id,
          p_before: null,
        })
      ).error?.code,
    ).toBe('P0002');

    const req = await o.c.rpc('request_to_join', {
      p_pod: pod.data,
      p_note: null,
      p_label: 'learner',
    });
    expect(
      (await h.c.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null }))
        .error,
    ).toBeNull();
    expect(
      (
        await h.c.rpc('send_message', {
          p_conversation: podConv.conversation_id,
          p_body: 'Welcome!',
        })
      ).error,
    ).toBeNull();
    const seen = await o.c.rpc('get_conversation', {
      p_conversation: podConv.conversation_id,
      p_before: null,
    });
    expect(seen.data.messages.map((m) => [m.body, m.is_me])).toEqual([['Welcome!', false]]);

    const dc = await o.c.rpc('start_direct', { p_member: h.id });
    expect(dc.error).toBeNull();
    expect(
      (await o.c.rpc('send_message', { p_conversation: dc.data, p_body: 'Hi Halima' })).error,
    ).toBeNull();
    expect((await h.c.rpc('block_member', { p_member: o.id })).error).toBeNull();
    expect(
      (await o.c.rpc('send_message', { p_conversation: dc.data, p_body: 'Again' })).error?.code,
    ).toBe('42501');
    expect(
      (await h.c.rpc('send_message', { p_conversation: dc.data, p_body: 'Me too' })).error?.code,
    ).toBe('42501');
    // The Pod conversation is not affected by the block.
    expect(
      (
        await o.c.rpc('send_message', {
          p_conversation: podConv.conversation_id,
          p_body: 'Pod still works',
        })
      ).error,
    ).toBeNull();
    expect((await h.c.rpc('unblock_member', { p_member: o.id })).error).toBeNull();

    expect((await o.c.rpc('leave_pod', { p_pod: pod.data })).error).toBeNull();
    expect((await h.c.rpc('close_pod', { p_pod: pod.data })).error).toBeNull();
  });
});

// Fb (F spec v1 §4): reporting through the real API. A participant reports the other's message once; nobody
// without a Guild safety role can see the queue; nobody reads reports directly. The Pod is closed at the end.
describe('Fb reports through the real local API', () => {
  test('E-A4 report once, never your own; queue and cases refused without the Guild roles; no direct access', async () => {
    const h = await onboarded(HALIMA, 'Halima');
    const o = await onboarded(OUTSIDER, 'Out Sider');
    const pod = await h.c.rpc('create_pod', {
      p_name: 'Report practice API',
      p_purpose: 'Practise how reports work, through the API.',
      p_focus_skills: ['writing'],
      p_seats: 3,
      p_weekly_time: 'lt3',
      p_rhythm: 'async',
      p_label: 'builder',
    });
    expect(pod.error).toBeNull();
    const conv = (await h.c.rpc('get_inbox')).data.find((c) => c.title === 'Report practice API');
    expect(
      (
        await h.c.rpc('send_message', {
          p_conversation: conv.conversation_id,
          p_body: 'A rude remark',
        })
      ).error,
    ).toBeNull();
    const msg = (
      await h.c.rpc('get_conversation', { p_conversation: conv.conversation_id, p_before: null })
    ).data.messages[0];

    // Not a participant yet: the message cannot be reported (not found).
    expect(
      (
        await o.c.rpc('report_message', {
          p_message: msg.message_id,
          p_category: 'conduct',
          p_note: null,
        })
      ).error?.code,
    ).toBe('P0002');
    const req = await o.c.rpc('request_to_join', {
      p_pod: pod.data,
      p_note: null,
      p_label: 'learner',
    });
    expect(
      (await h.c.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null }))
        .error,
    ).toBeNull();
    expect(
      (
        await h.c.rpc('report_message', {
          p_message: msg.message_id,
          p_category: 'conduct',
          p_note: null,
        })
      ).error?.code,
    ).toBe('22023');
    const filed = await o.c.rpc('report_message', {
      p_message: msg.message_id,
      p_category: 'harassment',
      p_note: 'Not the first time.',
    });
    expect(filed.error).toBeNull();
    expect(
      (
        await o.c.rpc('report_message', {
          p_message: msg.message_id,
          p_category: 'conduct',
          p_note: null,
        })
      ).error?.code,
    ).toBe('23505');
    const mine = await o.c.rpc('get_my_reports');
    expect(mine.data.map((r) => [r.category, r.status])).toEqual([['harassment', 'received']]);

    // No Guild role: the queue and the cases are refused; the reported member has no notice while it is open.
    expect((await o.c.rpc('get_report_queue')).error?.code).toBe('42501');
    expect((await h.c.rpc('get_my_safety_cases')).error?.code).toBe('42501');
    expect((await h.c.rpc('get_assigned_report', { p_report: filed.data })).error?.code).toBe(
      '42501',
    );
    expect((await h.c.rpc('get_my_notices')).data).toEqual([]);
    for (const t of ['reports', 'report_notes', 'member_notices']) {
      expect((await o.c.from(t).select('*')).error).not.toBeNull();
    }

    expect((await o.c.rpc('leave_pod', { p_pod: pod.data })).error).toBeNull();
    expect((await h.c.rpc('close_pod', { p_pod: pod.data })).error).toBeNull();
  });
});

// Guild people (spec v1 §4): without the Guild lead role at aal2, nobody can look people up or list role holders.
describe('Guild people through the real local API', () => {
  test('E-A5 lookup and role holders refused for members; no partial matching leaks', async () => {
    const h = await onboarded(HALIMA, 'Halima');
    expect((await h.c.rpc('find_member_for_grant', { p_email: OUTSIDER })).error?.code).toBe(
      '42501',
    );
    expect((await h.c.rpc('find_member_for_grant', { p_email: 'example.test' })).error?.code).toBe(
      '42501',
    );
    expect((await h.c.rpc('get_role_holders')).error?.code).toBe('42501');
    expect((await h.c.from('role_assignments').select('member_id, role')).data ?? []).toEqual([]);
  });
});
