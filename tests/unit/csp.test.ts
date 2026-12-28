// K release readiness: the Content-Security-Policy builder (lib/security/csp.ts). Pure; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCsp, createNonce } from '../../lib/security/csp.ts';

const directives = (csp: string) =>
  new Map(csp.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)] as const));

test('production: nonce and strict-dynamic for scripts; no unsafe-inline or unsafe-eval for scripts', () => {
  const nonce = createNonce();
  const d = directives(buildCsp({ nonce, https: true }));
  assert.deepEqual(d.get('script-src'), ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]);
  assert.deepEqual(d.get('style-src'), ["'self'", `'nonce-${nonce}'`]);
  for (const [name, values] of d)
    if (name !== 'style-src-attr') assert.ok(!values.includes("'unsafe-inline'"), name);
  assert.ok(![...d.values()].flat().includes("'unsafe-eval'"));
});

test('the one documented exception: inline style attributes only', () => {
  const d = directives(buildCsp({ nonce: createNonce() }));
  assert.deepEqual(d.get('style-src-attr'), ["'unsafe-inline'"]);
});

test('lock-down directives: no plugins, frames, base tag or framing; forms post to this site only', () => {
  const d = directives(buildCsp({ nonce: createNonce() }));
  assert.deepEqual(d.get('object-src'), ["'none'"]);
  assert.deepEqual(d.get('frame-src'), ["'none'"]);
  assert.deepEqual(d.get('base-uri'), ["'none'"]);
  assert.deepEqual(d.get('frame-ancestors'), ["'none'"]);
  assert.deepEqual(d.get('form-action'), ["'self'"]);
  assert.deepEqual(
    d.get('connect-src'),
    ["'self'"],
    'the browser talks to this site only (Supabase is server-side)',
  );
  assert.deepEqual(d.get('img-src'), ["'self'", 'data:'], 'data: for the MFA QR code');
  assert.deepEqual(d.get('font-src'), ["'self'"]);
});

test('https adds upgrade-insecure-requests; local http does not', () => {
  assert.ok(buildCsp({ nonce: createNonce(), https: true }).includes('upgrade-insecure-requests'));
  assert.ok(!buildCsp({ nonce: createNonce() }).includes('upgrade-insecure-requests'));
});

test('development only: eval for React dev and the dev-server websocket', () => {
  const d = directives(buildCsp({ nonce: createNonce(), development: true }));
  assert.ok(d.get('script-src')?.includes("'unsafe-eval'"));
  assert.ok(d.get('connect-src')?.includes('ws:'));
});

test('nonces are fresh, long and safe; a malformed nonce is refused', () => {
  const a = createNonce();
  const b = createNonce();
  assert.notEqual(a, b);
  assert.ok(a.length >= 22);
  assert.throws(() => buildCsp({ nonce: "x' 'unsafe-inline" }));
  assert.throws(() => buildCsp({ nonce: 'short' }));
});

test('voice notes play from memory; nothing else may be a media source, and calls add nothing unless configured', () => {
  const d = directives(buildCsp({ nonce: createNonce() }));
  assert.deepEqual(d.get('media-src'), ["'self'", 'blob:']);
  const on = directives(buildCsp({ nonce: createNonce(), calls: ['wss://calls.example.org'] }));
  assert.deepEqual(on.get('connect-src'), ["'self'", 'wss://calls.example.org']);
  for (const [name, values] of d) if (name !== 'connect-src' && name !== 'script-src' && name !== 'style-src') assert.deepEqual(on.get(name), values, name);
});
