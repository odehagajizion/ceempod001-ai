// P1 joining fee: the shared rules, the signature, the settings and what counts as paid. No network: fetch is replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JOINING_FEE, formatNaira } from '../../lib/payments/format.ts';
import { feeIsDue, parseJoiningFee, parseStarted, signPayment, type JoiningFee } from '../../lib/payments/joining-fee.ts';
import { initialize, paystackConfig, verify } from '../../lib/payments/paystack.ts';
import { buildCsp } from '../../lib/security/csp.ts';
import { PAYMENTS_READY, signUpAnnounced } from '../../lib/legal/sign-up.ts';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const MIGRATION = read('supabase/migrations/20261217120000_p1_joining_fee.sql');
const KEY = 'unit-test-signing-key-0123456789abcdef';
// Built at run time, so no key-shaped text sits in the repository.
const secret = (mode: string) => ['sk', mode, 'a'.repeat(40)].join('_');
const REF = `ceempod-${'0123456789abcdef'.repeat(2)}`;
const FEE: JoiningFee = { required: true, paid: false, amountKobo: 10_000, mode: 'test', open: [] };

test('the fee is NGN 2,000, and sign-up stays closed while the payments switch is off', () => {
  assert.equal(PAYMENTS_READY, false);
  assert.equal(formatNaira(JOINING_FEE.amountKobo), '₦2,000');
  assert.equal(signUpAnnounced(), false);
});

test('the amount shown at sign-up is the last amount any migration sets', () => {
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const setsAmount = /joining_fee_settings (?:\(amount_kobo\) values \(|set [^;]*?amount_kobo = )(\d+)/g;
  const amounts = readdirSync(dir)
    .sort()
    .flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(setsAmount)])
    .map((m) => Number(m[1]));
  assert.equal(amounts.at(-1), JOINING_FEE.amountKobo);
});

test('the migration drops nothing, fixes every search_path and switches nothing on', () => {
  const sql = MIGRATION.replace(/--.*$/gm, '');
  // The word truncate may appear only where the payment records refuse it, and it must appear there.
  const refusals = ["tg_op in ('DELETE', 'TRUNCATE')", 'before truncate on private.joining_payments'];
  for (const phrase of refusals) assert.equal(sql.split(phrase).length, 2, phrase);
  const rest = refusals.reduce((text, phrase) => text.replace(phrase, ''), sql);
  assert.doesNotMatch(rest, /\b(drop|truncate)\b|delete from|enabled = true/i);
  assert.equal((sql.match(/security definer/gi) ?? []).length, 4);
  assert.equal((sql.match(/security definer set search_path = ''/gi) ?? []).length, 4);
});

test('amounts in naira', () => {
  assert.deepEqual([10_000, 1_050_050, 500_000].map(formatNaira), ['₦100', '₦10,500.50', '₦5,000']);
});

test('who has to pay: unreadable or switched off never lets anyone in free once payments are launched', () => {
  assert.equal(feeIsDue(FEE, false), true);
  assert.equal(feeIsDue({ ...FEE, paid: true }, true), false);
  assert.equal(feeIsDue({ ...FEE, required: false }, false), false);
  assert.equal(feeIsDue({ ...FEE, required: false }, true), true);
  assert.equal(feeIsDue(null, false), false);
  assert.equal(feeIsDue(null, true), true);
});

test('database answers are read defensively', () => {
  const raw = { required: true, paid: false, amount_kobo: 10000, currency: 'NGN', mode: 'test', open: [REF, 'x', 1] };
  assert.deepEqual(parseJoiningFee(raw), { ...FEE, open: [REF] });
  for (const bad of [
    null,
    [],
    {},
    { ...raw, paid: 'true' },
    { ...raw, amount_kobo: '10000' },
    { ...raw, currency: 'USD' },
    { ...raw, mode: 'x' },
  ])
    assert.equal(parseJoiningFee(bad), null);
  const started = { reference: REF, amount_kobo: 10000, currency: 'NGN', mode: 'test' };
  assert.deepEqual(parseStarted(started), { reference: REF, amountKobo: 10000, mode: 'test' });
  assert.equal(parseStarted({ ...started, reference: 'other' }), null);
});

test('the signature is the one the database computes (280_joining_fee.test.sql checks the same value)', () => {
  const signature = signPayment(
    { reference: REF, amountKobo: 10000, currency: 'NGN', mode: 'test', providerId: '77', paidAt: 1797500000 },
    'pgtap-only-signing-key-0123456789abcdef',
  );
  assert.ok(read('supabase/tests/database/280_joining_fee.test.sql').includes(`'${signature}'`), signature);
});

test('settings: both keys or nothing; the stand-in address is for this machine and test keys only', () => {
  assert.equal(paystackConfig('', '', ''), null);
  assert.equal(paystackConfig(secret('test'), 'short', ''), null);
  assert.equal(paystackConfig(secret('test').replace('sk', 'pk'), KEY, ''), null, 'a public key is not the secret key');
  const c = paystackConfig(secret('test'), KEY, '');
  assert.deepEqual([c?.mode, c?.apiUrl, c?.checkoutOrigin], ['test', 'https://api.paystack.co', 'https://checkout.paystack.com']);
  assert.equal(paystackConfig(secret('live'), KEY, '')?.mode, 'live');
  assert.equal(paystackConfig(secret('test'), KEY, 'http://127.0.0.1:9')?.apiUrl, 'http://127.0.0.1:9');
  assert.equal(paystackConfig(secret('live'), KEY, 'http://127.0.0.1:9'), null);
  for (const bad of ['https://example.com', 'http://127.0.0.1.example.com', 'nonsense'])
    assert.equal(paystackConfig(secret('test'), KEY, bad), null);
});

const config = paystackConfig(secret('test'), KEY, '')!;
async function answering<T>(status: number, body: unknown, run: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}
const DATA = {
  id: 77,
  domain: 'test',
  status: 'success',
  reference: REF,
  amount: 10000,
  currency: 'NGN',
  paid_at: '2026-12-17T10:00:00.000Z',
};
const state = (status: number, body: unknown) => answering(status, body, async () => (await verify(config, REF)).state);
const said = (change: object) => state(200, { status: true, data: { ...DATA, ...change } });

test('only a success for this very payment counts as paid', async () => {
  assert.deepEqual(await answering(200, { status: true, data: DATA }, () => verify(config, REF)), {
    state: 'paid',
    payment: {
      reference: REF,
      amountKobo: 10000,
      currency: 'NGN',
      mode: 'test',
      providerId: '77',
      paidAt: Date.parse(DATA.paid_at) / 1000,
    },
  });
  for (const status of ['abandoned', 'failed', 'reversed']) assert.equal(await said({ status }), 'unpaid');
  for (const status of ['ongoing', 'pending', 'processing', 'queued']) assert.equal(await said({ status }), 'pending');
  assert.equal(await state(400, { status: false, message: 'Transaction reference not found.' }), 'unpaid');
  for (const change of [
    { reference: 'x' },
    { currency: 'USD' },
    { domain: 'live' },
    { id: '77' },
    { amount: '10000' },
    { paid_at: null },
    { status: 'new' },
  ])
    assert.equal(await said(change), 'unknown', JSON.stringify(change));
  assert.equal(await state(200, { status: false, data: DATA }), 'unknown');
  for (const s of [401, 429, 500, 503]) assert.equal(await state(s, { status: false }), 'unknown', String(s));
  assert.equal(await state(200, '<html>'), 'unknown');
});

test('people are only ever sent to Paystack’s own payment page', async () => {
  const p = {
    reference: REF,
    amountKobo: 10000,
    email: 'a@example.test',
    callbackUrl: 'https://example.org/register/payment/return',
  };
  const start = (url: unknown) =>
    answering(200, { status: true, data: { authorization_url: url } }, () => initialize(config, p));
  assert.equal(await start('https://checkout.paystack.com/abc'), 'https://checkout.paystack.com/abc');
  for (const bad of ['https://checkout.paystack.com.example.org/abc', 'http://checkout.paystack.com/abc', 'javascript:alert(1)', '', null])
    assert.equal(await start(bad), null);
  assert.equal(await answering(400, { status: false }, () => initialize(config, p)), null);
});

test('the security policy names Paystack only for sending the form, and only when payments are set up', () => {
  const nonce = 'abcdefghijklmnopqrstuv==';
  const origin = config.checkoutOrigin;
  assert.ok(buildCsp({ nonce }).includes("form-action 'self';"));
  const csp = buildCsp({ nonce, checkoutOrigin: origin });
  assert.ok(csp.includes(`form-action 'self' ${origin};`));
  assert.equal(csp.split(origin).length, 2, 'named once');
});
