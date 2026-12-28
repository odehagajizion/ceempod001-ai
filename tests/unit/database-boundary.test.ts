// Database isolation: every connection goes through authConfig() (lib/auth/config.ts). This reads the source as
// code (the TypeScript parser), so comments and documentation links never count.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { ownAddress } from '../../lib/own-site.ts';

const root = join(import.meta.dirname, '..', '..');

/** The only files that may create a database client. */
const CLIENTS = ['lib/supabase/password-check.ts', 'lib/supabase/proxy.ts', 'lib/supabase/server.ts'];

/** Every setting the app reads, and where. A new one needs a line here, so it is always a visible decision. */
const ENV: Record<string, string[]> = {
  'lib/auth/config.ts': [
    'AUTH_CLIENT_IP_HEADER', 'GOOGLE_SIGN_IN', 'NODE_ENV', 'SITE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_URL',
    'TURNSTILE_SITE_KEY', 'VERCEL_ENV',
  ],
  'lib/auth/registration-draft.ts': ['REGISTRATION_SECRET'],
  // Only checks that the address is on this machine; it never connects.
  'lib/legal/test-fixture.ts': ['CEEMPOD_TEST_POLICY_FIXTURE', 'SUPABASE_URL'],
  // Voice notes and calls. The LiveKit secret is read here, on the server, and nowhere else.
  'lib/calls/config.ts': ['LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'LIVEKIT_URL', 'VOICE_NOTES'],
  'proxy.ts': ['NODE_ENV', 'SITE_URL'],
};

/**
 * Files that may make a web request themselves (a database can be reached by a plain web request too). One: it runs in the
 * browser and refuses every address except this site's own /api/ (checked below).
 */
const REQUESTS: string[] = ['lib/own-site.ts'];

/** Files that may use the call provider's libraries, which contact the provider. One in the browser, one on the server. */
const CALL_PROVIDER = ['features/calls/media/livekit.ts', 'lib/calls/livekit.ts'];

const DATABASE_PACKAGE =
  /^(@supabase\/|@vercel\/(postgres|kv|edge-config)|@neondatabase\/|@prisma\/|(pg|postgres|mysql2?|drizzle-orm|kysely|knex|prisma|mongodb|mongoose|redis|ioredis)(\/|$))/;
const HOSTED_TEXT: [string, RegExp][] = [
  ['a Supabase address', /\.supabase\.(co|in|net|red)\b|\bpooler\.supabase\.com\b/i],
  ['a Postgres address', /\bpostgres(ql)?:\/\//i],
  ['a Supabase API path', /\/(rest|auth|storage|realtime|functions|graphql)\/v1\b/],
  ['a Supabase key', /\bsb_(publishable|secret)_[A-Za-z0-9_-]{8,}/],
  ['a token', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];

/** Everything that can reach the app or its build: all code except tests, tooling, the frozen page and output. */
const SKIP = /^(\.[^/]+|node_modules|docs|legacy|public|scripts|supabase|test-results|tests)$/;
function sources(dir = ''): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const path = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) return !dir && SKIP.test(e.name) ? [] : sources(path);
    return /\.[cm]?[jt]sx?$/.test(e.name) && !/^(eslint|vitest)\.config\.|\.d\.ts$/.test(path) ? [path] : [];
  });
}

interface Found { env: string[]; clients: boolean; requests: boolean; provider: boolean; problems: string[] }

export function inspect(path: string, code: string): Found {
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);
  const env = new Set<string>();
  const problems: string[] = [];
  let clients = false;
  let requests = false;
  let provider = false;
  const module = (name: string, typeOnly: boolean) => {
    if (DATABASE_PACKAGE.test(name) && !typeOnly) clients = true;
    if (/^(node:)?(https?|http2|tls|dgram)$|^(undici|axios|ws|got|node-fetch)(\/|$)/.test(name)) requests = true;
    if (/^(livekit-|@livekit\/)/.test(name)) provider = true;
  };
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier))
      module(n.moduleSpecifier.text, n.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword);
    if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier))
      module(n.moduleSpecifier.text, n.isTypeOnly);
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(file);
      const first = n.arguments[0];
      if (n.expression.kind === ts.SyntaxKind.ImportKeyword || callee === 'require') {
        if (first && ts.isStringLiteralLike(first)) module(first.text, false);
        else problems.push('loads a module whose name is worked out at run time');
      }
      if (/^((globalThis|window|self)\.)?fetch$/.test(callee)) requests = true;
      if (/^create(Server|Browser)?Client$/.test(callee)) {
        const args = n.arguments.slice(0, 2).map((a) => a.getText(file)).join(', ');
        if (args !== 'config.url, config.key' || !/const config = authConfig\(\);/.test(code))
          problems.push('creates a client without the checked settings from authConfig()');
      }
    }
    if (ts.isNewExpression(n) && /^(WebSocket|XMLHttpRequest|EventSource)$/.test(n.expression.getText(file))) requests = true;
    // process.env must be followed by one fixed name; used any other way it could hide a read.
    if (ts.isPropertyAccessExpression(n) && n.name.text === 'env' && /^(globalThis\.)?process$|^import\.meta$/.test(n.expression.getText(file))) {
      const p = n.parent;
      if (ts.isPropertyAccessExpression(p) && p.expression === n) env.add(p.name.text);
      else if (ts.isElementAccessExpression(p) && ts.isStringLiteralLike(p.argumentExpression)) env.add(p.argumentExpression.text);
      else problems.push('uses process.env as a whole');
    }
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n))
      for (const [what, pattern] of HOSTED_TEXT) if (pattern.test(n.text)) problems.push(`contains ${what}`);
    ts.forEachChild(n, visit);
  };
  visit(file);
  return { env: [...env].sort(), clients, requests, provider, problems };
}

test('database boundary: one set of settings, three client files, no hard-coded database', () => {
  const clients: string[] = [];
  const requests: string[] = [];
  const provider: string[] = [];
  const env: Record<string, string[]> = {};
  const problems: string[] = [];
  const files = sources();
  assert.ok(files.includes('next.config.ts') && files.some((f) => f.startsWith('components/')), 'the scan sees the app');
  for (const path of files) {
    const found = inspect(path, readFileSync(join(root, path), 'utf8'));
    if (found.clients) clients.push(path);
    if (found.requests) requests.push(path);
    if (found.provider) provider.push(path);
    if (found.env.length) env[path] = found.env;
    problems.push(...found.problems.map((p) => `${path} ${p}`));
  }
  assert.deepEqual(problems, []);
  assert.deepEqual(clients.sort(), CLIENTS);
  assert.deepEqual(requests.sort(), REQUESTS);
  assert.deepEqual(provider.sort(), CALL_PROVIDER);
  assert.deepEqual(env, ENV);
});

test('database boundary: the check catches each way round it, and leaves ordinary code alone', () => {
  const HOST = ['supabase', 'co'].join('.'); // assembled, so db:guard does not flag this file
  const caught = (code: string) => {
    const r = inspect('components/x.tsx', code);
    return r.clients || r.requests || r.env.length > 0 || r.problems.length > 0;
  };
  for (const code of [
    `import { createClient } from '@supabase/supabase-js';`,
    `import * as s from "@supabase/ssr";`,
    `export { createClient } from '@supabase/supabase-js';`,
    `const s = await import('@supabase/supabase-js');`,
    `const s = require('pg');`,
    `const s = await import(name);`,
    `const u = process.env.SUPABASE_URL;`,
    `const u = process.env['PILOT_HOST'];`,
    `const { SUPABASE_URL } = process.env;`,
    `const u = 'https://abcdefghijklmnopqrst.${HOST}';`,
    'const u = `https://${ref}.' + HOST + '`;',
    'const u = `${base}/rest/v1/profiles`;',
    `const k = 'sb_publishable_abcdefgh12345678';`,
    `const d = 'postgresql://db.example.org/postgres';`,
    `const r = await fetch('https://db.example.org/x');`,
    `import { request } from 'node:https';`,
    `const config = { url: 'https://db.example.org', key }; createClient(config.url, config.key);`,
  ])
    assert.ok(caught(code), `should be caught: ${code}`);
  for (const code of [
    `// see https://abcdefghijklmnopqrst.${HOST} and process.env.SUPABASE_URL`,
    `import type { SupabaseClient } from '@supabase/supabase-js';`,
    `import { createAuthClient } from '@/lib/supabase/server';`,
    `import type { Database } from '@/lib/supabase/database.types';`,
    `const t = 'Supabase stores your account. SUPABASE_URL is a setting.';`,
    `const t = <p>Read https://supabase.com/docs</p>;`,
    `import { isIP } from 'node:net';`,
    `const ok = key.startsWith('sb_secret_');`,
    `const env = 'production'; const x = { env }; x.env;`,
  ])
    assert.ok(!caught(code), `should be allowed: ${code}`);
});

test('database boundary: the one file that makes requests can reach only this site’s own /api/ addresses', () => {
  for (const ok of ['/api/calls/updates', '/api/voice?conversation=b1000000-0000-4000-8000-000000000001&waveform=0,50,100']) assert.equal(ownAddress(ok), ok);
  for (const bad of ['https://db.example.org/x', '//db.example.org/api/', '/api//db.example.org', '/api/../inbox', '/inbox', 'api/calls', '/api/x#y',
    '/api/x@db.example.org', '/api/\\db.example.org', 'http:/api/x', 'javascript:alert(1)', '', '/api/x?u=https://db.example.org'])
    assert.throws(() => ownAddress(bad), TypeError, bad);
  // Every request in that file goes through the check.
  const code = readFileSync(join(root, 'lib/own-site.ts'), 'utf8');
  assert.equal(code.match(/\bfetch\(/g)?.length, 1);
  assert.match(code, /fetch\(ownAddress\(path\)/);
  assert.equal(code.match(/\.open\(/g)?.length, 1);
  assert.match(code, /\.open\('POST', ownAddress\(path\)\)/);
});
