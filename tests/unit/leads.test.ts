// R-26b (lib/leads.ts, lib/pod.ts, lib/messaging.ts): interim Pod leads and conversations with a member who left.
// Pure: no network, no database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEAD_COPY,
  leadKind,
  leadTitle,
  noticeText,
  parseFounderless,
  parsePodNotices,
  parseProposals,
  roleTitle,
} from '../../lib/leads.ts';
import { parseCard, parseDetail, parseMyPods } from '../../lib/pod.ts';
import { parseConversation, parseInbox } from '../../lib/messaging.ts';

const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';
const ID2 = '1c7f9d2f-4d2b-4e8f-8a11-234567890abc';
const labelName = (v: string) => (v === 'learner' ? 'Learner' : v === 'builder' ? 'Builder' : '');

test('IL-3: an interim lead is never called Founder', () => {
  assert.equal(leadTitle('interim_lead'), 'Interim lead');
  assert.equal(leadTitle('founder'), 'Founder');
  assert.equal(roleTitle('interim_lead', 'learner', labelName), 'Interim lead');
  assert.equal(roleTitle('member', 'learner', labelName), 'Learner');
  assert.equal(leadKind('interim_lead'), 'interim_lead');
  assert.equal(leadKind('none'), 'none');
  assert.equal(parseCard({ pod_id: ID, lead: 'interim_lead' })?.lead, 'interim_lead');
  assert.deepEqual(parseMyPods({ pods: [{ pod_id: ID, role: 'interim_lead' }] }).pods.map((p) => p.role), ['interim_lead']);
  const d = parseDetail({ pod_id: ID, lead: 'none', lead_requested: true, members: [{ name: 'Bea', role: 'interim_lead', is_me: true }] });
  assert.deepEqual([d?.lead, d?.leadRequested, d?.members[0]?.role], ['none', true, 'interim_lead']);
});

test('IL-4: the Guild list is read defensively; member ids only as the database gives them', () => {
  const list = parseFounderless([
    { pod_id: ID, name: 'Garden', members: [{ member_id: ID2, name: '' }, { member_id: 'bad' }], requests: 2, proposal: null },
    { pod_id: 'bad' },
  ]);
  assert.deepEqual(list, [{ podId: ID, name: 'Garden', members: [{ memberId: ID2, name: 'A Ceempod member' }], requests: 2, proposal: null }]);
  assert.deepEqual(parseFounderless({}), []);
});

test('IL-2, IL-5: proposals; IL-8: Pod updates use fixed words and no names', () => {
  assert.deepEqual(parseProposals([{ proposal_id: ID, pod_id: ID2, pod_name: 'Garden', note: 'Please', expires_at: '2026-12-19T10:00:00Z' }, { proposal_id: 'x' }]),
    [{ proposalId: ID, podId: ID2, podName: 'Garden', note: 'Please', expiresAt: '2026-12-19T10:00:00Z' }]);
  const n = parsePodNotices([{ kind: 'lead_accepted', pod_id: ID, pod_name: 'Garden', at: '2026-12-05T10:00:00Z' }, { kind: 'promoted', pod_id: ID }]);
  assert.equal(n.length, 1);
  assert.equal(noticeText(n[0]!), 'Garden has an interim lead. They can accept new members and look after the Pod.');
  assert.match(noticeText({ ...n[0]!, kind: 'lead_stepped_down' }), /no longer has an interim lead/);
  assert.match(LEAD_COPY.proposalHint, /cannot remove anyone/);
  assert.match(LEAD_COPY.proposalHint, /do not become its Founder/);
});

test('DC-2, DC-3: a conversation with a member who left is marked departed', () => {
  assert.deepEqual(parseInbox([{ conversation_id: ID, kind: 'direct', title: 'A former member', departed: true, can_send: false }]).map((r) => [r.title, r.departed, r.canSend]),
    [['A former member', true, false]]);
  const c = parseConversation({ conversation_id: ID, kind: 'direct', title: 'A former member', departed: true, can_send: false, other_member_id: null, messages: [] });
  assert.deepEqual([c?.departed, c?.canSend, c?.otherMemberId], [true, false, '']);
});
