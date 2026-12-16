// R1 registration: the shared rules, the encrypted draft, the settings and the CAPTCHA policy. Pure: no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { turnstileSiteKey } from '../../lib/auth/config.ts';
import { classifyAuthError, isProtectedPath, noticeReason } from '../../lib/auth/policy.ts';
import { DRAFT_SECONDS, openDraft, sealDraft } from '../../lib/auth/registration-draft.ts';
import {
  LIMITS,
  ORGANISATION_CATEGORIES,
  afterRegistration,
  organisationPayload,
  parseCategory,
  readRegistration,
  validateRegistration,
} from '../../lib/registration.ts';
import { buildCsp } from '../../lib/security/csp.ts';

const root = join(import.meta.dirname, '..', '..');
const MIGRATION = readFileSync(join(root, 'supabase', 'migrations', '20261216120000_r1_registration.sql'), 'utf8');
const FORM: Record<string, string> = {
  fullName: '  Ada Example ',
  orgName: 'Example Works',
  orgCategory: 'ngo',
  orgEmail: 'Office@Example.org',
  orgPosition: 'Lead',
  orgWebsite: '',
  orgDescription: 'One.\r\nTwo.',
};
const form = (change: Record<string, string> = {}) => new Map(Object.entries({ ...FORM, ...change }));

test('only two categories exist, and anything else is refused', () => {
  assert.equal(parseCategory('individual'), 'individual');
  for (const bad of ['administrator', 'guild_lead', '', null, undefined, ['individual'], 'Individual'])
    assert.equal(parseCategory(bad), null);
});

test('the limits and kinds match the database', () => {
  const kinds = ORGANISATION_CATEGORIES.map((c) => `'${c.value}'`).join(', ');
  assert.ok(MIGRATION.includes(`category in (${kinds})`));
  assert.ok(MIGRATION.includes(`private.line_ok(full_name, ${LIMITS.fullName})`));
  assert.ok(MIGRATION.includes(`private.line_ok(name, ${LIMITS.name})`));
  assert.ok(MIGRATION.includes(`private.line_ok(contact_position, ${LIMITS.position})`));
  assert.ok(MIGRATION.includes(`char_length(website) <= ${LIMITS.website}`));
  assert.ok(MIGRATION.includes(`private.text_ok(description, ${LIMITS.description})`));
});

test('the migration drops nothing and never reads user metadata', () => {
  const sql = MIGRATION.replace(/--.*$/gm, '');
  assert.doesNotMatch(sql, /\b(drop|truncate)\b|raw_user_meta_data|delete from/i);
  assert.equal((sql.match(/security definer/gi) ?? []).length, 3);
  assert.equal((sql.match(/security definer set search_path = ''/gi) ?? []).length, 3);
});

test('an individual’s organisation fields are dropped', () => {
  const d = readRegistration(form(), 'individual');
  assert.deepEqual([d.fullName, d.orgName, d.orgCategory], ['Ada Example', '', '']);
  assert.equal(organisationPayload(d), null);
  assert.deepEqual(validateRegistration(d), {});
  assert.equal(afterRegistration('individual'), '/onboarding');
});

test('an organisation needs its details; the website is optional', () => {
  const d = readRegistration(form(), 'organisation');
  assert.deepEqual(validateRegistration(d), {});
  assert.deepEqual(organisationPayload(d), {
    name: 'Example Works',
    category: 'ngo',
    official_email: 'office@example.org',
    contact_position: 'Lead',
    website: null,
    description: 'One.\nTwo.',
  });
  const empty = validateRegistration(readRegistration(new Map(), 'organisation'));
  assert.deepEqual(Object.keys(empty).sort(), ['fullName', 'orgCategory', 'orgDescription', 'orgEmail', 'orgName', 'orgPosition']);
  const bad = { orgCategory: 'government', orgWebsite: 'javascript:alert(1)', orgName: 'a\u0000b', orgDescription: 'x'.repeat(601) };
  assert.deepEqual(Object.keys(validateRegistration(readRegistration(form(bad), 'organisation'))).sort(), Object.keys(bad).sort());
});

const SECRET = 'a-test-secret-that-is-long-enough-000';
const draft = { via: 'google', category: 'organisation' } as const;

test('the draft opens only unchanged, in time and with the same secret', () => {
  const now = 1_000_000;
  const sealed = sealDraft(draft, SECRET, now)!;
  assert.deepEqual(openDraft(sealed, SECRET, now), draft);
  assert.equal(openDraft(sealed, SECRET, now + DRAFT_SECONDS * 1000 + 1), null, 'expired');
  assert.equal(openDraft(sealed, SECRET + 'x', now), null, 'another secret');
  const bytes = Buffer.from(sealed, 'base64url');
  for (const i of [0, 13, bytes.length - 1]) {
    const changed = Buffer.from(bytes);
    changed[i]! ^= 1;
    assert.equal(openDraft(changed.toString('base64url'), SECRET, now), null, `byte ${i} changed`);
  }
  for (const junk of [undefined, '', 'x', 'a'.repeat(5000)]) assert.equal(openDraft(junk, SECRET, now), null);
  assert.ok(!bytes.toString('latin1').includes('organisation'), 'not readable');
  assert.notEqual(sealed, sealDraft(draft, SECRET, now), 'different every time');
});

test('no draft without a proper secret, or when it would not fit in a cookie', () => {
  assert.equal(sealDraft(draft, ''), null);
  assert.equal(sealDraft(draft, 'short'), null);
  const details = readRegistration(form({ orgDescription: '😀'.repeat(600), orgName: '😀'.repeat(120) }), 'organisation');
  const big = { via: 'email', email: 'a@example.test', versions: {}, details: { ...details, fullName: '😀'.repeat(120) } } as const;
  const sealed = sealDraft(big, SECRET);
  assert.ok(sealed === null || sealed.length <= 3800);
});

test('settings: Turnstile is off unless its key looks like one; the policy opens only for it', () => {
  assert.equal(turnstileSiteKey(''), null);
  assert.equal(turnstileSiteKey('x; script-src *'), null);
  assert.equal(turnstileSiteKey('0x4AAAAAAAexample'), '0x4AAAAAAAexample');
  const nonce = 'AAAAAAAAAAAAAAAAAAAAAA==';
  assert.doesNotMatch(buildCsp({ nonce }), /cloudflare/);
  const csp = buildCsp({ nonce, captcha: true });
  assert.match(csp, /frame-src https:\/\/challenges\.cloudflare\.com;/);
  assert.equal(csp.match(/cloudflare/g)?.length, 1);
});

test('auth rules: the CAPTCHA answer, the Google notice and the protected area', () => {
  assert.equal(classifyAuthError({ code: 'captcha_failed', status: 400 }), 'captcha');
  assert.equal(noticeReason('google-failed'), 'google-failed');
  assert.ok(isProtectedPath('/register/complete') && isProtectedPath('/register/organisation'));
});
