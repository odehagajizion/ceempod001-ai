// Output policy for the Supabase CLI wrapper (Phase 2 B1, finding F-5; redesigned for N-1 to N-5).
//
// Why: Supabase CLI 3.0.0 prints credentials for the local stack. Its `status` table shows the secret and
// publishable keys, the S3 access key and secret, and a database URL that includes the password. Its
// env and JSON formats add the anon key, the service-role key and the JWT secret. This was verified from
// strings in the installed 3.0.0 binary. `start` ends with the same status table.
//
// Rule: **raw CLI output is never displayed.** No redaction is used on any display path.
//   - `status`: stdout is captured, size- and depth-checked, parsed as JSON, and only an explicit
//     allowlist of fields is displayed (STATUS_FIELDS). Each displayed value is validated and rebuilt from
//     checked parts. Unknown fields are discarded and never named. Any unexpected input (invalid JSON, a
//     non-object, too large, too deep, no recognised field) produces a fixed message, never the input.
//   - Every other command: stdout and stderr are counted, not displayed. The wrapper prints fixed
//     messages only. A bounded, linear-time scan of stderr may add one of a fixed set of diagnostic hints
//     (DIAGNOSTICS); the matched text itself is never printed.
//   - Process errors: only the error code (for example ENOENT) is printed, never a message, path or
//     argument list.

/* ------------------------------------------------------------------ limits */

/** Largest `status -o json` response accepted. CLI 3.0.0 status is a flat object of about 20 short fields. */
export const MAX_STATUS_BYTES = 256 * 1024;
/** Deepest JSON nesting accepted. The expected structure has depth 1 (one flat object). */
export const MAX_JSON_DEPTH = 8;
/** Longest single field value considered for display. */
const MAX_VALUE_LENGTH = 2048;

/* ------------------------------------------------------------------ bounded JSON parsing (N-3) */

/**
 * Returns the maximum nesting depth of JSON text, stopping as soon as `limit` is exceeded. Linear in the
 * input. It does not validate JSON; JSON.parse does that afterwards on input already known to be shallow.
 */
export function jsonDepthExceeds(text, limit) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (escaped) escaped = false;
      else if (c === 92 /* \ */) escaped = true;
      else if (c === 34 /* " */) inString = false;
      continue;
    }
    if (c === 34) inString = true;
    else if (c === 123 /* { */ || c === 91 /* [ */) {
      depth++;
      if (depth > limit) return true;
    } else if (c === 125 /* } */ || c === 93 /* ] */) depth--;
  }
  return false;
}

/**
 * Parses untrusted JSON with size and depth limits. Returns { ok:true, value } or { ok:false, error }, where
 * error is a fixed code. Parser messages, which can quote the input, are never returned.
 */
export function parseBoundedJson(
  text,
  { maxBytes = MAX_STATUS_BYTES, maxDepth = MAX_JSON_DEPTH } = {},
) {
  if (typeof text !== 'string') return { ok: false, error: 'not-text' };
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return { ok: false, error: 'too-large' };
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, error: 'empty' };
  if (jsonDepthExceeds(trimmed, maxDepth)) return { ok: false, error: 'too-deep' };
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
}

/* ------------------------------------------------------------------ status allowlist (N-1) */

const SAFE_PATH = /^(\/[A-Za-z0-9._~-]+)*\/?$/;
// The whole value as written: scheme, optional user info, a canonical local host spelled exactly, a
// canonical port, an optional path. No query, no fragment, no backslash, printable ASCII only.
const RAW_LOCAL_URL =
  /^([a-z][a-z0-9+.-]*):\/\/(?:([^@/?#\\\s]*)@)?(127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})(\/[\x21-\x7e]*)?$/;

/**
 * Validates a service URL and rebuilds it from checked parts: scheme, a canonical local host, a numeric
 * port and a plain path. Returns the rebuilt string or null. The host and path are checked as written,
 * before any parser can decode or normalise them, and the WHATWG parser must then agree with every part.
 * `allowCredentials` (database URL only) lets a URL with user info through, but the user info is never
 * part of the result.
 */
export function safeLocalUrl(value, { schemes, allowCredentials = false, path = SAFE_PATH } = {}) {
  if (typeof value !== 'string' || value.length > MAX_VALUE_LENGTH) return null;
  if (/[^\x21-\x7e]/.test(value) || /[\\?#]/.test(value)) return null;
  const m = RAW_LOCAL_URL.exec(value);
  if (!m) return null;
  const [, scheme, userinfo, host, port, rawPath = ''] = m;
  if (!schemes.includes(scheme)) return null;
  if (userinfo !== undefined && !allowCredentials) return null;
  if (Number(port) > 65535) return null;
  const p = rawPath === '/' ? '' : rawPath;
  if (!path.test(p) || /(^|\/)\.\.?(\/|$)/.test(p)) return null;
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  const agrees =
    u.protocol === `${scheme}:` &&
    u.hostname === host &&
    u.port === port &&
    u.search === '' &&
    u.hash === '' &&
    (u.pathname === rawPath || (rawPath === '' && (u.pathname === '/' || u.pathname === '')));
  return agrees ? `${scheme}://${host}:${port}${p}` : null;
}

const HTTP = { schemes: ['http', 'https'] };
/**
 * The only status fields ever displayed. Names are the CLI 3.0.0 status variable names found in the
 * binary. Each has a validator that returns the display string or null (withheld).
 */
export const STATUS_FIELDS = Object.freeze({
  API_URL: { label: 'API', show: (v) => safeLocalUrl(v, HTTP) },
  REST_URL: { label: 'REST', show: (v) => safeLocalUrl(v, HTTP) },
  GRAPHQL_URL: { label: 'GraphQL', show: (v) => safeLocalUrl(v, HTTP) },
  FUNCTIONS_URL: { label: 'Edge Functions', show: (v) => safeLocalUrl(v, HTTP) },
  STORAGE_S3_URL: { label: 'Storage (S3)', show: (v) => safeLocalUrl(v, HTTP) },
  MCP_URL: { label: 'MCP', show: (v) => safeLocalUrl(v, HTTP) },
  STUDIO_URL: { label: 'Studio', show: (v) => safeLocalUrl(v, HTTP) },
  MAILPIT_URL: { label: 'Mailpit', show: (v) => safeLocalUrl(v, HTTP) },
  INBUCKET_URL: { label: 'Mail (Inbucket)', show: (v) => safeLocalUrl(v, HTTP) },
  DB_URL: {
    label: 'Database',
    show: (v) => {
      const url = safeLocalUrl(v, {
        schemes: ['postgres', 'postgresql'],
        allowCredentials: true,
        path: /^\/[A-Za-z0-9_]{1,63}$/,
      });
      return url && `${url} (credentials not shown)`;
    },
  },
  S3_PROTOCOL_REGION: {
    label: 'Storage region',
    show: (v) => (typeof v === 'string' && /^[a-z0-9-]{1,32}$/.test(v) ? v : null),
  },
});

const STATUS_ERRORS = {
  'not-text': 'the status response was not text',
  empty: 'the CLI returned no status information',
  'too-large': `the status response exceeded ${MAX_STATUS_BYTES} bytes`,
  'too-deep': `the status response is nested deeper than ${MAX_JSON_DEPTH} levels`,
  'invalid-json': 'the status response is not valid JSON',
  'not-object': 'the status response is not a JSON object',
  'no-known-fields': 'the status response has none of the expected fields',
};

/**
 * Builds the safe `db:status` display from the raw CLI response. Returns { ok, lines }.
 * Never includes the response, its field names (other than allowlisted ones) or parser messages.
 */
/** The fixed failure result for a status error code. */
export function statusFailure(code) {
  return {
    ok: false,
    error: code,
    lines: [`db:status: status withheld: ${STATUS_ERRORS[code]}. Its content is not shown.`],
  };
}

export function statusSummary(raw) {
  const parsed = parseBoundedJson(raw);
  const fail = statusFailure;
  if (!parsed.ok) return fail(parsed.error);
  const data = parsed.value;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('not-object');
  const lines = [];
  let known = 0;
  let withheld = 0;
  for (const [name, field] of Object.entries(STATUS_FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(data, name)) continue;
    known++;
    const shown = field.show(data[name]);
    if (shown === null) withheld++;
    lines.push(`  ${field.label}: ${shown ?? '[withheld: unexpected value]'}`);
  }
  if (known === 0) return fail('no-known-fields');
  const other = Object.keys(data).filter(
    (k) => !Object.prototype.hasOwnProperty.call(STATUS_FIELDS, k),
  ).length;
  return {
    ok: true,
    withheld,
    lines: [
      'db:status: local stack services:',
      ...lines,
      `db:status: ${other} other field(s) not shown (keys, secrets and unrecognised fields are never displayed).`,
    ],
  };
}

/* ------------------------------------------------------------------ diagnostics (linear, no echo) */

/** Fixed hints. Only the message is ever printed, never the matched text. */
export const DIAGNOSTICS = Object.freeze([
  {
    id: 'docker-missing',
    re: /docker: command not found|podman also not found|executable file not found in %PATH%|docker: not found/i,
    message: 'Docker does not appear to be installed (the CLI could not find it).',
  },
  {
    id: 'docker-not-running',
    re: /cannot connect to the docker daemon|docker daemon is not running|error during connect|docker_engine: the system cannot find the file specified/i,
    message: 'Docker does not appear to be running.',
  },
  {
    id: 'stack-not-running',
    re: /is not running|no such container/i,
    message: 'The local Supabase stack does not appear to be running.',
  },
  {
    id: 'port-in-use',
    re: /port is already allocated|address already in use/i,
    message: 'A required local port appears to be in use by another process.',
  },
]);
const WINDOW = 512; // characters kept between chunks so a phrase split across chunks is still found

/**
 * Consumes a child stream without retaining it. Counts bytes and matches DIAGNOSTICS over a sliding window,
 * so work is linear in the output size and memory is constant. Nothing consumed is ever returned.
 */
export function createOutputMonitor() {
  let bytes = 0;
  let tail = '';
  const found = new Set();
  return {
    push(chunk) {
      const s = typeof chunk === 'string' ? chunk : String(chunk);
      bytes += Buffer.byteLength(s, 'utf8');
      if (found.size === DIAGNOSTICS.length) return;
      const text = tail + s;
      for (const d of DIAGNOSTICS) if (!found.has(d.id) && d.re.test(text)) found.add(d.id);
      tail = text.slice(-WINDOW);
    },
    get bytes() {
      return bytes;
    },
    hints() {
      return DIAGNOSTICS.filter((d) => found.has(d.id)).map((d) => d.message);
    },
  };
}

/**
 * Collects one child stream up to `limit` bytes for parsing (status only). Beyond the limit it keeps
 * counting but stops storing, and reports `overflow`; the caller then withholds the response explicitly.
 * Chunks are stored in an array and joined once, so the work is linear.
 */
export function createBoundedCollector(limit = MAX_STATUS_BYTES) {
  const parts = [];
  let stored = 0;
  let total = 0;
  return {
    push(chunk) {
      const s = typeof chunk === 'string' ? chunk : String(chunk);
      const n = Buffer.byteLength(s, 'utf8');
      total += n;
      if (stored + n <= limit) {
        parts.push(s);
        stored += n;
      }
    },
    get overflow() {
      return total > limit;
    },
    get bytes() {
      return total;
    },
    text() {
      return parts.join('');
    },
  };
}

/* ------------------------------------------------------------------ exit codes (N-5) */

/**
 * Documented wrapper exit codes:
 *   0    success
 *   1    refused by the wrapper policy (arguments, environment, link state, CLI version)
 *   1-255 otherwise: the CLI's own exit code, passed through
 *   70   the CLI succeeded but its status output was withheld as unexpected (EX_SOFTWARE)
 *   127  the CLI could not be started (missing binary, permission, any launch error), or ended
 *        without a valid exit code
 *   128+n the CLI was ended by signal n
 */
export const EXIT = Object.freeze({ OK: 0, REFUSED: 1, OUTPUT_WITHHELD: 70, LAUNCH_FAILED: 127 });
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGTERM: 15, SIGBREAK: 21 };

/** Maps a child result to a documented exit code. */
export function normalizeExit({ code, signal, launchError }) {
  if (launchError) return EXIT.LAUNCH_FAILED;
  if (Number.isInteger(code) && code >= 0 && code <= 255) return code;
  if (signal && SIGNALS[signal]) return 128 + SIGNALS[signal];
  return EXIT.LAUNCH_FAILED;
}

/* ------------------------------------------------------------------ B1 completion: test and lint output */

const PRINTABLE = /^[\x20-\x7e]*$/;
const MAX_LINE = 300;

/**
 * Lines of pgTAP / pg_prove output that may be displayed (`db:test`). Only these shapes are shown, each at
 * most 300 printable ASCII characters: TAP results and plans, `#` diagnostics, pg_prove's per-file and
 * summary lines. Anything else (connection banners, container logs, environment dumps) is counted, never
 * shown. Test names and diagnostics come from supabase/tests, which hold no credentials.
 */
const TAP_LINE = [
  /^\s*(not )?ok \d+( - .*)?$/,
  /^\s*\d+\.\.\d+( # .*)?$/,
  /^\s*#.*$/,
  /^[A-Za-z0-9_./-]+\.(sql|pg) \.+ ?.*$/,
  /^All tests successful\.$/,
  /^Files=\d+, Tests=\d+.*$/,
  /^Result: (PASS|FAIL|NOTESTS)$/,
  /^Test Summary Report$/,
  /^-+$/,
  /^\s*Failed tests?:.*$/,
  /^\s*Parse errors?:.*$/,
  /^\s*Non-zero exit status: \d+$/,
  /^[A-Za-z0-9_./-]+\.(sql|pg) +\(Wstat: .*\)$/,
];

/** Returns { lines, shown, hidden } for raw `test db` output. */
export function tapSummary(raw) {
  const lines = [];
  let hidden = 0;
  for (const line of String(raw).split(/\r?\n/)) {
    if (line === '') continue;
    if (line.length <= MAX_LINE && PRINTABLE.test(line) && TAP_LINE.some((re) => re.test(line)))
      lines.push(line);
    else hidden++;
  }
  return { lines, shown: lines.length, hidden };
}

const LINT_LEVEL = /^(error|warning)$/;
const SQL_NAME =
  /^[A-Za-z_][A-Za-z0-9_$]{0,62}(\.[A-Za-z_][A-Za-z0-9_$]{0,62})?(\([A-Za-z0-9_ ,."[\]]{0,200}\))?$/;
const SQLSTATE = /^[0-9A-Z]{5}$/;

/**
 * `db:lint` findings, closing the B1 reviewer decision on lint output: only these fields are shown, each
 * validated: the function name (an SQL identifier, optionally schema-qualified, with its argument types),
 * the level (error or warning), the SQLSTATE code, and the message (printable ASCII, at most 300
 * characters, whitespace collapsed). The input is parsed as JSON with the existing size and depth bounds;
 * anything else is withheld. Returns { ok, lines, findings } where ok is false when the output was not
 * recognised (then nothing from it is shown).
 */
export function lintSummary(raw) {
  const text = String(raw).trim();
  if (text === '' || text === '[]' || text === 'null')
    return { ok: true, lines: ['no findings.'], findings: 0 };
  const parsed = parseBoundedJson(text);
  if (!parsed.ok || !Array.isArray(parsed.value))
    return {
      ok: false,
      lines: ['findings withheld: the lint output format was not recognised.'],
      findings: 0,
    };
  const lines = [];
  let findings = 0;
  let unshown = 0;
  for (const entry of parsed.value) {
    const fn = entry && typeof entry === 'object' ? entry.function : undefined;
    const issues =
      entry && typeof entry === 'object' && Array.isArray(entry.issues) ? entry.issues : [];
    const name = typeof fn === 'string' && SQL_NAME.test(fn) ? fn : '(function name withheld)';
    for (const issue of issues) {
      findings++;
      if (!issue || typeof issue !== 'object') {
        unshown++;
        continue;
      }
      const level =
        typeof issue.level === 'string' && LINT_LEVEL.test(issue.level) ? issue.level : 'finding';
      const code =
        typeof issue.sqlState === 'string' && SQLSTATE.test(issue.sqlState)
          ? ` [${issue.sqlState}]`
          : '';
      const msg =
        typeof issue.message === 'string' ? issue.message.replace(/\s+/g, ' ').trim() : '';
      const shown =
        msg && msg.length <= MAX_LINE && PRINTABLE.test(msg) ? msg : '(message withheld)';
      lines.push(`${level}${code} in ${name}: ${shown}`);
    }
  }
  if (findings === 0) lines.push('no findings.');
  if (unshown) lines.push(`${unshown} finding(s) not shown (unrecognised shape).`);
  return { ok: true, lines, findings };
}
