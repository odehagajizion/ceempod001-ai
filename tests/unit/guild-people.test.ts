// Guild people (lib/guild-people.ts) and the new access-log wording (lib/access-log.ts). Pure: no network, no
// database. The grant rules mirror the database (reason length, MFA for Guild roles, no self-grant).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GRANTABLE, REASON_MAX, REASON_MIN, grantableFor, parseFound, parseHolders, validateEmail, validateReason } from '../../lib/guild-people.ts';
import { describe as describeEntry, type LogEntry } from '../../lib/access-log.ts';

const GRANT = readFileSync(join(import.meta.dirname, '..', '..', 'supabase', 'migrations', '20261121120000_mfa_totp_grant_binding.sql'), 'utf8');
const ID = '0b6f8c1e-3c1a-4d7e-9f00-1234567890ab';

test('R-04: the reason rule and the role list match the database', () => {
  assert.ok(GRANT.includes(`char_length(btrim(p_reason)) not between ${REASON_MIN} and ${REASON_MAX}`));
  assert.ok(GRANT.includes(`p_role not in (${['reviewer', 'guild_reviewer', 'guild_safety_reviewer', 'guild_lead'].map((r) => `'${r}'`).join(', ')})`));
  assert.deepEqual(GRANTABLE.map((r) => r.value).sort(), ['guild_lead', 'guild_reviewer', 'guild_safety_reviewer', 'reviewer']);
  assert.ok(validateReason('too short'));
  assert.equal(validateReason('Pilot reviewer, practice review done'), undefined);
  assert.ok(validateReason('x'.repeat(REASON_MAX + 1)));
});

test('P-2: a full email address only', () => {
  assert.equal(validateEmail(' kojo@example.test '), undefined);
  assert.ok(validateEmail('kojo'));
  assert.ok(validateEmail('@example.test'));
});

test('P-2, MFA batch: Guild roles are offered only with a verified authenticator; never to yourself', () => {
  const m = parseFound({ member_id: ID, name: 'Kojo', onboarded: true, mfa_verified: false, roles: ['reviewer'], email: 'x@y' });
  assert.ok(m);
  assert.deepEqual(Object.keys(m).sort(), ['isMe', 'memberId', 'mfaVerified', 'name', 'onboarded', 'roles']);
  const blocked = Object.fromEntries(grantableFor(m).map((o) => [o.value, o.blocked]));
  assert.equal(blocked.reviewer, 'Already held.');
  assert.equal(blocked.guild_safety_reviewer, 'Needs an authenticator app first.');
  assert.ok(grantableFor({ ...m, isMe: true, mfaVerified: true }).every((o) => o.blocked === 'You cannot grant a role to yourself.'));
  assert.equal(parseFound({ member_id: 'x' }), null);
  assert.deepEqual(parseHolders([{ assignment_id: ID, member_id: ID, role: 'guild_lead', factor_bound: true }, { assignment_id: 'x' }]).map((h) => [h.role, h.factorBound]), [['guild_lead', true]]);
});

test('access log: Pod, block, report and lookup entries are described without message or note text', () => {
  const e = (action: string, details: Record<string, unknown> = {}, actor = 'you'): LogEntry =>
    ({ id: ID, at: 't', action, actor, reason: '', correctsId: '', details });
  assert.equal(describeEntry(e('member.looked_up', {}, 'guild_lead')).what, 'Looked up your account to manage roles');
  assert.equal(describeEntry(e('report.closed', { outcome: 'guidance', category: 'harassment' }, 'guild_safety_reviewer')).detail,
    'Outcome: Guidance given to the member (Harassment or bullying)');
  assert.equal(describeEntry(e('pod.join_decided', { outcome: 'accepted' }, 'member')).what, 'Accepted your request to join a Pod');
  for (const a of ['pod.created', 'pod.left', 'member.blocked', 'report.filed', 'report.message_viewed']) assert.equal(describeEntry(e(a)).known, true, a);
  // R-26: the last member of a Pod whose Founder left Ceempod leaves, and the Pod is erased.
  assert.equal(describeEntry(e('pod.erased')).what, 'A Pod you were the last member of was erased');
  assert.equal(describeEntry(e('pod.erased')).known, true);
});
