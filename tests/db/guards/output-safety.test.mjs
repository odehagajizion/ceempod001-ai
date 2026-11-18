// F-5 and N-1 to N-6: the wrapper never displays CLI output.
// `status` is shown only through an allowlist of validated fields. Every other command shows fixed
// messages. Parsing is bounded, consumption is linear, and exit codes are documented.
// A stand-in CLI (a Node script in a temporary folder, driven by a fixed JSON plan) prints
// credential-shaped markers in every format seen in or plausible for Supabase CLI 3.0.0. No Supabase
// command and no Docker is run.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { validateArgs } from '../../../scripts/db/cli-policy.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import {
  DIAGNOSTICS,
  EXIT,
  MAX_JSON_DEPTH,
  MAX_STATUS_BYTES,
  STATUS_FIELDS,
  createBoundedCollector,
  createOutputMonitor,
  jsonDepthExceeds,
  normalizeExit,
  parseBoundedJson,
  safeLocalUrl,
  statusSummary,
} from '../../../scripts/db/output-safety.mjs';
import { cliArgsFor, execute, outputMode, wrapperHelp } from '../../../scripts/db/run-supabase.mjs';

const dirs = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-out-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

// Credential-shaped markers. LEAK matches every one of them.
const M = {
  jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.MARKERsig0123456789abcdef',
  secret: 'sb_secret_MARKERsec0123456789abcdef',
  publishable: 'sb_publishable_MARKERpub0123456789abcdef',
  pass: 'MARKERdbpass',
  short: 'MARKERx',
  hex: '850181e4652dd023b7a98c58ae0d2d34MARKER',
  pem: 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASC/MARKERpem+abc/def+ghi/jkl+mno/pqrs',
};
const LEAK = /MARKER/;
const dbUrl = `postgresql://postgres:${M.pass}@127.0.0.1:54322/postgres`;
const STATUS = {
  API_URL: 'http://127.0.0.1:54321',
  REST_URL: 'http://127.0.0.1:54321/rest/v1',
  GRAPHQL_URL: 'http://127.0.0.1:54321/graphql/v1',
  FUNCTIONS_URL: 'http://127.0.0.1:54321/functions/v1',
  STORAGE_S3_URL: 'http://127.0.0.1:54321/storage/v1/s3',
  MCP_URL: 'http://127.0.0.1:54321/mcp',
  STUDIO_URL: 'http://127.0.0.1:54323',
  MAILPIT_URL: 'http://127.0.0.1:54324',
  DB_URL: dbUrl,
  S3_PROTOCOL_REGION: 'local',
  ANON_KEY: M.jwt,
  SERVICE_ROLE_KEY: M.jwt,
  PUBLISHABLE_KEY: M.publishable,
  SECRET_KEY: M.secret,
  JWT_SECRET: M.short,
  S3_PROTOCOL_ACCESS_KEY_ID: M.hex,
  S3_PROTOCOL_ACCESS_KEY_SECRET: M.hex,
};
const TABLE = [
  '│ Project URL │ http://127.0.0.1:54321 │',
  `│ URL         │ ${dbUrl} │`,
  `│ Publishable │ ${M.publishable} │`,
  `│ Secret      │ ${M.secret} │`,
  `│ Secret Key  │ ${M.hex} │`,
].join('\n');
// Every format the CLI could print a credential in: table, env, JSON (pretty and one line), PEM,
// unlabelled values, key=value in the middle of a line, a long single line, and a final line without a newline.
const ALL_FORMATS = [
  TABLE,
  Object.entries(STATUS)
    .map(([k, v]) => `${k}="${v}"`)
    .join('\r\n'),
  JSON.stringify(STATUS, null, 2),
  JSON.stringify({ url: 'http://127.0.0.1:54321', serviceRoleKey: M.short }),
  `-----BEGIN PRIVATE KEY-----\n${M.pem}\n${M.pem}\n-----END PRIVATE KEY-----`,
  'database password',
  M.short,
  `host=127.0.0.1 port=54322 user=postgres password=${M.pass} dbname=postgres`,
  `${'x'.repeat(70000)} ${M.jwt} ${'y'.repeat(10)}`,
  `progress 10%\rprogress 90%\r${M.secret}`,
].join('\n');

/* ---------------------------------------------------------------- stand-in CLI */

function fakeCli(plan) {
  const d = temp();
  writeFileSync(join(d, 'plan.json'), JSON.stringify(plan));
  writeFileSync(
    join(d, 'cli.mjs'),
    [
      "import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';",
      "const plan = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url), 'utf8'));",
      "const step = plan[process.argv.slice(2).join(' ')] || plan.default;",
      'for (const f of step.files || []) {',
      "  mkdirSync('supabase/migrations', { recursive: true });",
      "  writeFileSync('supabase/migrations/' + f, '-- x');",
      '}',
      'const writes = step.writes || [];',
      'const chunk = step.chunk || 0;',
      'const write = async () => {',
      '  for (const [stream, text] of writes) {',
      '    const s = stream === 1 ? process.stdout : process.stderr;',
      '    if (!chunk) { s.write(text); continue; }',
      '    for (let i = 0; i < text.length; i += chunk) {',
      '      s.write(text.slice(i, i + chunk));',
      '      if (step.delay) await new Promise((r) => setTimeout(r, step.delay));',
      '    }',
      '  }',
      '  if (step.sleep) await new Promise((r) => setTimeout(r, step.sleep));',
      '  if (step.throw) throw new Error(step.throw);',
      '  process.exitCode = step.code || 0;',
      '};',
      'write();',
    ].join('\n'),
  );
  return { dir: d, script: join(d, 'cli.mjs') };
}
const sink = () => {
  let text = '';
  return {
    write: (s) => ((text += s), true),
    get text() {
      return text;
    },
  };
};
async function runFake(args, plan, opts = {}) {
  const cli = fakeCli(plan);
  const out = sink();
  const err = sink();
  const code = await execute({
    bin: process.execPath,
    preArgs: [cli.script],
    args,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    cwd: cli.dir,
    out,
    err,
    heartbeatMs: 0,
    ...opts,
  });
  return { code, out: out.text, err: err.text, dir: cli.dir };
}
// Every line the wrapper may print, as patterns. Anything else is a failure.
const WRAPPER_LINE = [
  /^db:[a-z: ]+: (starting the local stack\. CLI output is not displayed \(it includes local keys\); use npm run db:status for service URLs\.|done\.|still running \(\d+s\)\.|failed \(exit code \d+\)\. CLI output is not displayed \(\d+ bytes on stdout, \d+ on stderr\)\.|hint: .+|created supabase\/migrations\/[0-9]{14}_[a-z0-9_]+\.sql|\d+ other new file\(s\), names not shown\.|the CLI reported success but no new file was found\.|the CLI could not be started \((?:[A-Z_]+|error)\)\.)$/,
  /^db:status: (local stack services:|\d+ other field\(s\) not shown \(keys, secrets and unrecognised fields are never displayed\)\.|status withheld: .+\. Its content is not shown\.)$/,
  /^ {2}[A-Za-z0-9() ]+: (https?|postgres(ql)?):\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+[A-Za-z0-9/._~-]*( \(credentials not shown\))?$/,
  /^ {2}[A-Za-z0-9() ]+: (\[withheld: unexpected value\]|[a-z0-9-]{1,32})$/,
];
const HINTS = new Set(DIAGNOSTICS.map((d) => d.message));
function onlyWrapperLines(text) {
  for (const line of text.split('\n').filter((l) => l !== '')) {
    const ok = WRAPPER_LINE.some((re) => re.test(line));
    expect(ok, `unexpected output line: ${line.slice(0, 80)}`).toBe(true);
    if (line.includes(': hint: ')) expect(HINTS.has(line.split(': hint: ')[1])).toBe(true);
  }
}

/* ---------------------------------------------------------------- N-1: status allowlist */

describe('N-1: status is displayed only through an allowlist', () => {
  test('a full status response shows the allowlisted service fields only', () => {
    const r = statusSummary(JSON.stringify(STATUS));
    const text = r.lines.join('\n');
    expect(r.ok).toBe(true);
    expect(text).not.toMatch(LEAK);
    expect(text).toContain('API: http://127.0.0.1:54321');
    expect(text).toContain(
      'Database: postgresql://127.0.0.1:54322/postgres (credentials not shown)',
    );
    expect(text).toContain('Storage region: local');
    expect(text).toContain('7 other field(s) not shown');
    for (const k of ['ANON_KEY', 'SERVICE_ROLE_KEY', 'SECRET_KEY', 'JWT_SECRET', 'PUBLISHABLE'])
      expect(text).not.toContain(k);
  });
  test('unexpected fields are discarded and never named: DB_PASS, PG_PW, AUTH, unknown nested objects', () => {
    const r = statusSummary(
      JSON.stringify({
        API_URL: 'http://127.0.0.1:54321',
        DB_PASS: M.short,
        PG_PW: M.short,
        AUTH: M.short,
        password: M.short,
        token: 'local',
        extra: { deep: { inner: M.jwt } },
        api: { url: 'http://127.0.0.1:54321', key: M.short },
        [M.short]: 'name-is-a-secret',
      }),
    );
    const text = r.lines.join('\n');
    expect(r.ok).toBe(true);
    expect(text).not.toMatch(LEAK);
    for (const name of ['DB_PASS', 'PG_PW', 'AUTH', 'password', 'token', 'extra', 'deep', 'api'])
      expect(text).not.toContain(name);
    expect(text).toContain('8 other field(s) not shown');
  });
  test('a response with no allowlisted field is withheld as unexpected', () => {
    for (const body of [{ DB_PASS: M.short }, { apiUrl: 'http://127.0.0.1:54321' }, {}]) {
      const r = statusSummary(JSON.stringify(body));
      expect(r).toMatchObject({ ok: false, error: 'no-known-fields' });
      expect(r.lines.join('\n')).not.toMatch(LEAK);
    }
  });
  test('allowlisted fields inherited through __proto__ or constructor are not used', () => {
    const r = statusSummary(
      '{"__proto__":{"API_URL":"http://127.0.0.1:54321"},"constructor":{"x":1}}',
    );
    expect(r).toMatchObject({ ok: false, error: 'no-known-fields' });
  });
  test('the allowlist contains only URL fields and the region, never a credential name', () => {
    for (const name of Object.keys(STATUS_FIELDS))
      expect(name).toMatch(/^([A-Z0-9]+_)*URL$|^S3_PROTOCOL_REGION$/);
  });
});

describe('N-1: displayed values are validated and rebuilt', () => {
  const H = { schemes: ['http', 'https'] };
  const withheld = {
    'credentials in a service URL': `http://u:${M.pass}@127.0.0.1:54321`,
    'user only': 'http://u@127.0.0.1:54321',
    'query string': `http://127.0.0.1:54321/rest/v1?apikey=${M.secret}`,
    'empty query': 'http://127.0.0.1:54321/?',
    fragment: `http://127.0.0.1:54321/#${M.short}`,
    backslash: 'http://127.0.0.1:54321\\@evil',
    'non-local host': 'http://evil.example:54321',
    'encoded host': 'http://%31%32%37.0.0.1:54321',
    'missing port': 'http://127.0.0.1/',
    'dot segment': 'http://127.0.0.1:54321/a/../b',
    'encoded path': `http://127.0.0.1:54321/${M.short}%2F`,
    'space inside': 'http://127.0.0.1:54321/a b',
    'non-ASCII': 'http://127.0.0.1:54321/é',
    'unexpected scheme': 'ftp://127.0.0.1:54321',
    'too long': `http://127.0.0.1:54321/${'a'.repeat(3000)}`,
  };
  for (const [name, v] of Object.entries(withheld))
    test(`service URL withheld: ${name}`, () => expect(safeLocalUrl(v, H)).toBeNull());

  test('service URLs are rebuilt from checked parts', () => {
    expect(safeLocalUrl('http://127.0.0.1:54321/', H)).toBe('http://127.0.0.1:54321');
    expect(safeLocalUrl('https://localhost:54321/rest/v1', H)).toBe(
      'https://localhost:54321/rest/v1',
    );
    expect(safeLocalUrl('http://[::1]:54323', H)).toBe('http://[::1]:54323');
  });
  test('the database URL never shows credentials, and anything unexpected withholds it', () => {
    const show = STATUS_FIELDS.DB_URL.show;
    expect(show(dbUrl)).toBe('postgresql://127.0.0.1:54322/postgres (credentials not shown)');
    for (const v of [
      `${dbUrl}?sslmode=disable`,
      `${dbUrl}#x`,
      `postgresql://postgres:${M.pass}@evil.example:54322/postgres`,
      `postgresql://postgres:${M.pass}@127.0.0.1:54322/postgres/x`,
      `postgres:${M.pass}@127.0.0.1:54322/postgres`,
      `mysql://postgres:${M.pass}@127.0.0.1:54322/postgres`,
    ])
      expect(show(v), v.replace(M.pass, '***')).toBeNull();
  });
  test('non-string values of allowlisted fields are withheld', () => {
    const r = statusSummary(
      JSON.stringify({
        API_URL: { nested: M.jwt },
        DB_URL: [M.pass],
        STUDIO_URL: 54323,
        S3_PROTOCOL_REGION: M.short,
      }),
    );
    const text = r.lines.join('\n');
    expect(r.ok).toBe(true);
    expect(text).not.toMatch(LEAK);
    expect(text.match(/\[withheld: unexpected value\]/g)).toHaveLength(4);
  });
});

/* ---------------------------------------------------------------- N-3: bounded parsing */

describe('N-3: malformed, oversized and deeply nested responses', () => {
  const nested = (n, inner = `"${M.short}"`) => '{"a":'.repeat(n) + inner + '}'.repeat(n);
  test(`nesting deeper than ${MAX_JSON_DEPTH} is refused before parsing; at the limit it parses`, () => {
    expect(parseBoundedJson(nested(MAX_JSON_DEPTH))).toMatchObject({ ok: true });
    expect(parseBoundedJson(nested(MAX_JSON_DEPTH + 1))).toEqual({ ok: false, error: 'too-deep' });
  });
  test('10,000 and 100,000 levels of nesting are refused quickly without throwing', () => {
    for (const n of [10000, 100000]) {
      const t = Date.now();
      const r = statusSummary('['.repeat(n) + `"${M.short}"` + ']'.repeat(n));
      expect(r).toMatchObject({ ok: false, error: 'too-deep' });
      expect(r.lines.join('\n')).not.toMatch(LEAK);
      expect(Date.now() - t).toBeLessThan(2000);
    }
    expect(jsonDepthExceeds('['.repeat(100000), MAX_JSON_DEPTH)).toBe(true);
  });
  test('brackets inside strings do not count as nesting', () => {
    expect(
      jsonDepthExceeds(JSON.stringify({ API_URL: '{{{{{{{{{{[[[[[[[[[[', q: 'a\\"{{{{{{{{{{' }), 2),
    ).toBe(false);
  });
  test(`responses over ${MAX_STATUS_BYTES} bytes are refused`, () => {
    const big = JSON.stringify({
      API_URL: 'http://127.0.0.1:54321',
      pad: 'a'.repeat(MAX_STATUS_BYTES),
    });
    expect(statusSummary(big)).toMatchObject({ ok: false, error: 'too-large' });
  });
  const malformed = {
    truncated: `{"SERVICE_ROLE_KEY":"${M.jwt}"`,
    'trailing text': `${JSON.stringify(STATUS)}\nwarning ${M.jwt}`,
    'two documents': `{"API_URL":"http://127.0.0.1:54321"}{"SECRET_KEY":"${M.secret}"}`,
    'leading banner': `Status of ${M.secret}\n${JSON.stringify(STATUS)}`,
    'pretty table': TABLE,
    'env format': `SERVICE_ROLE_KEY="${M.jwt}"`,
    'top-level array': JSON.stringify([STATUS]),
    'top-level string': JSON.stringify(M.jwt),
    'top-level number': '42',
    null: 'null',
    empty: '',
    whitespace: '   \n ',
    'single quotes': `{'API_URL':'${M.short}'}`,
    'NUL bytes': `\u0000{"API_URL":"${M.short}"}`,
  };
  for (const [name, raw] of Object.entries(malformed))
    test(`malformed response withheld without echo: ${name}`, () => {
      const r = statusSummary(raw);
      expect(r.ok).toBe(false);
      expect(r.lines).toHaveLength(1);
      expect(r.lines[0]).toMatch(/^db:status: status withheld: .+\. Its content is not shown\.$/);
      expect(r.lines[0]).not.toMatch(LEAK);
    });
});

/* ---------------------------------------------------------------- N-4: linear consumption */

describe('N-4: output is consumed in linear time and constant display', () => {
  const time = (fn) => {
    const t = process.hrtime.bigint();
    fn();
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  test('a 16 MiB single line, in one chunk or many, is consumed quickly', () => {
    const line = 'x'.repeat(16 * 1024 * 1024);
    const one = time(() => createOutputMonitor().push(line));
    const chunked = time(() => {
      const m = createOutputMonitor();
      for (let i = 0; i < line.length; i += 512) m.push(line.slice(i, i + 512));
    });
    expect(one).toBeLessThan(3000);
    expect(chunked).toBeLessThan(5000);
  });
  test('cost grows about linearly: 16x the input costs well under 64x the time', () => {
    const run = (mib) =>
      time(() => {
        const m = createOutputMonitor();
        const c = 'ab\ncd'.repeat(13107); // 64 KiB chunks with newlines
        for (let i = 0; i < mib * 16; i++) m.push(c);
      });
    run(1); // warm-up
    const small = Math.max(run(2), 1);
    const large = run(32);
    expect(large / small).toBeLessThan(64);
  });
  test('diagnostics split across chunks are still recognised; byte counts are exact', () => {
    const m = createOutputMonitor();
    m.push('error: Cannot connect to the Do');
    m.push('cker daemon at npipe');
    expect(m.hints()).toEqual(['Docker does not appear to be running.']);
    expect(m.bytes).toBe(51);
  });
  test('the status collector stores up to its limit, then counts and reports overflow', () => {
    const c = createBoundedCollector(10);
    c.push('12345');
    c.push('67890');
    expect([c.overflow, c.text()]).toEqual([false, '1234567890']);
    c.push('x');
    expect([c.overflow, c.bytes]).toEqual([true, 11]);
  });
});

/* ---------------------------------------------------------------- N-5: exit codes */

describe('N-5: documented exit codes', { timeout: 60000 }, () => {
  test('normalizeExit maps every child outcome to a documented code', () => {
    expect(normalizeExit({ code: 0 })).toBe(0);
    expect(normalizeExit({ code: 3 })).toBe(3);
    expect(normalizeExit({ code: 255 })).toBe(255);
    expect(normalizeExit({ code: -4058 })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: 256 })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: null, signal: 'SIGTERM' })).toBe(143);
    expect(normalizeExit({ code: null, signal: 'SIGKILL' })).toBe(137);
    expect(normalizeExit({ code: null, signal: 'SIGUNKNOWN' })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: null, signal: null })).toBe(EXIT.LAUNCH_FAILED);
    expect(normalizeExit({ code: 0, launchError: true })).toBe(EXIT.LAUNCH_FAILED);
    expect(EXIT).toEqual({ OK: 0, REFUSED: 1, OUTPUT_WITHHELD: 70, LAUNCH_FAILED: 127 });
  });
  test('a missing binary exits 127 with the error code only, never the path', async () => {
    const d = temp();
    const out = sink();
    const err = sink();
    const code = await execute({
      bin: join(d, 'missing-MARKER.exe'),
      args: ['status'],
      env: { PATH: process.env.PATH },
      cwd: d,
      out,
      err,
      heartbeatMs: 0,
    });
    expect(code).toBe(127);
    expect(err.text).toBe('db:status: the CLI could not be started (ENOENT).\n');
    expect(out.text).toBe('');
  });
  test('a folder in place of the binary exits 127', async () => {
    const d = temp();
    mkdirSync(join(d, 'not-a-binary'));
    const err = sink();
    const code = await execute({
      bin: join(d, 'not-a-binary'),
      args: ['start'],
      env: {},
      cwd: d,
      out: sink(),
      err,
      heartbeatMs: 0,
    });
    expect(code).toBe(127);
    expect(err.text).not.toMatch(LEAK);
    onlyWrapperLines(err.text);
  });
});

/* ---------------------------------------------------------------- end to end through execute() */

describe('stand-in CLI: nothing the CLI prints is displayed', { timeout: 60000 }, () => {
  test('status success: only the summary; secrets on stderr are not displayed', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [
          [1, JSON.stringify(STATUS, null, 2)],
          [2, ALL_FORMATS],
        ],
        code: 0,
      },
    });
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    expect(r.out).toContain('db:status: local stack services:');
    onlyWrapperLines(r.out + r.err);
  });
  test('status with unexpected fields only: exit 70, nothing shown', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [[1, JSON.stringify({ DB_PASS: M.short, PG_PW: M.short, AUTH: M.short })]],
      },
    });
    expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
    expect(r.out).toBe('');
    expect(r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.err);
  });
  test('status returning the pretty table or every other format: exit 70, nothing shown', async () => {
    for (const text of [TABLE, ALL_FORMATS]) {
      const r = await runFake(['status'], { 'status -o json': { writes: [[1, text]] } });
      expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
      expect(r.out + r.err).not.toMatch(LEAK);
      onlyWrapperLines(r.out + r.err);
    }
  });
  test('status over the size limit, in small chunks: exit 70 with the size reason', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [
          [1, JSON.stringify({ API_URL: 'http://127.0.0.1:54321', pad: M.short.repeat(60000) })],
        ],
        chunk: 4096,
      },
    });
    expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
    expect(r.err).toContain('exceeded');
    expect(r.out + r.err).not.toMatch(LEAK);
  });
  test('status with 100,000 levels of nesting: exit 70, no crash', async () => {
    const r = await runFake(['status'], {
      'status -o json': { writes: [[1, '['.repeat(100000) + `"${M.short}"` + ']'.repeat(100000)]] },
    });
    expect(r.code).toBe(EXIT.OUTPUT_WITHHELD);
    expect(r.err).toContain('nested deeper');
    expect(r.out + r.err).not.toMatch(LEAK);
  });
  test('status failing because Docker is missing: CLI exit code kept, fixed hint, no CLI text', async () => {
    const r = await runFake(['status'], {
      'status -o json': {
        writes: [
          [
            2,
            `failed to inspect container health: docker: command not found (podman also not found)\n${dbUrl}\n${M.jwt}\n`,
          ],
        ],
        code: 1,
      },
    });
    expect(r.code).toBe(1);
    expect(r.err).toContain('hint: Docker does not appear to be installed');
    expect(r.err).not.toContain('podman');
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('start printing credentials in every format on both streams shows fixed messages only', async () => {
    const r = await runFake(['start'], {
      start: {
        writes: [
          [1, ALL_FORMATS],
          [2, ALL_FORMATS],
        ],
        code: 0,
      },
    });
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    expect(r.err).toContain('db:start: starting the local stack.');
    expect(r.out).toBe('db:start: done.\n');
    onlyWrapperLines(r.out + r.err);
  });
  test('start with output split into 7-byte chunks: same result', async () => {
    const r = await runFake(['start'], {
      start: {
        writes: [
          [1, ALL_FORMATS.slice(0, 4000)],
          [2, TABLE],
        ],
        chunk: 7,
      },
    });
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('start failing with an uncaught exception that contains credentials', async () => {
    const r = await runFake(['start'], {
      start: { writes: [[1, TABLE]], throw: `boom ${M.jwt} ${dbUrl}` },
    });
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/db:start: failed \(exit code 1\)/);
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('stop and db lint show only "done" or "failed", whatever the CLI prints', async () => {
    const s = await runFake(['stop'], { stop: { writes: [[1, ALL_FORMATS]] } });
    expect(s).toMatchObject({ code: 0, out: 'db:stop: done.\n' });
    const l = await runFake(['db', 'lint'], {
      'db lint': {
        writes: [
          [1, ALL_FORMATS],
          [2, ALL_FORMATS],
        ],
        code: 2,
      },
    });
    expect(l.code).toBe(2);
    expect(l.out + l.err).not.toMatch(LEAK);
    onlyWrapperLines(l.out + l.err);
  });
  test('migration new reports created files by name only when the name is expected', async () => {
    const r = await runFake(['migration', 'new', 'baseline'], {
      'migration new baseline': {
        files: ['20260101000000_baseline.sql', `${M.short} weird.sql`],
        writes: [[1, `Created new migration at ${M.jwt}\n`]],
      },
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain(
      'db:migration:new: created supabase/migrations/20260101000000_baseline.sql',
    );
    expect(r.out).toContain('1 other new file(s), names not shown.');
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('the heartbeat is a fixed message', async () => {
    const r = await runFake(
      ['start'],
      { start: { writes: [[2, M.jwt]], sleep: 400 } },
      { heartbeatMs: 100 },
    );
    expect(r.err).toMatch(/db:start: still running \(\d+s\)\./);
    expect(r.out + r.err).not.toMatch(LEAK);
    onlyWrapperLines(r.out + r.err);
  });
  test('8 MiB on one line, in 64 KiB chunks, completes promptly with nothing displayed', async () => {
    const t = Date.now();
    const r = await runFake(['start'], {
      start: { writes: [[1, `${'z'.repeat(8 * 1024 * 1024)}${M.jwt}`]], chunk: 65536 },
    });
    const ms = Date.now() - t;
    expect(r.code).toBe(0);
    expect(r.out + r.err).not.toMatch(LEAK);
    expect(ms).toBeLessThan(20000);
  });
});

/* ---------------------------------------------------------------- policy and real wrapper */

describe('wrapper surface', { timeout: 60000 }, () => {
  test('status runs as JSON; output modes are fixed per command', () => {
    expect(cliArgsFor(['status'])).toEqual(['status', '-o', 'json']);
    expect(cliArgsFor(['start'])).toEqual(['start']);
    expect(outputMode(['status'])).toBe('status');
    expect(outputMode(['migration', 'new', 'x'])).toBe('migration');
    // B1 completion: lint and test results have their own allowlisted displays (lintSummary, tapSummary).
    expect(outputMode(['db', 'lint'])).toBe('lint');
    expect(outputMode(['test', 'db'])).toBe('tap');
    for (const a of [['start'], ['stop']]) expect(outputMode(a)).toBe('withheld');
  });
  test('status output flags stay refused by the policy', () => {
    for (const args of [
      ['status', '-o', 'env'],
      ['status', '-o', 'json'],
      ['status', '--override-name=api.url=X'],
    ])
      expect(validateArgs(args).ok).toBe(false);
  });
  test('the real wrapper prints the verified version and its own help, not CLI output', () => {
    const run = (a) =>
      spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), a], {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
      });
    const v = run('--version');
    expect([v.status, v.stdout, v.stderr]).toEqual([0, '3.0.0\n', '']);
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toBe(wrapperHelp() + '\n');
  });
});
