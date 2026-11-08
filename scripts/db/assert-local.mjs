// Local URL guard (Phase 2 B1, handoff rev 3 §5.2 item 1; hardened in Stage 3, finding R-5).
//
// Every URL a database script will use must point at the local Supabase stack defined in
// supabase/config.toml. Two classes:
//   - API-class (http/https): API, Studio, mail catcher, other HTTP services. Never carries credentials.
//   - Database-class (postgres/postgresql): may carry credentials, but only with the canonical local
//     host and the configured database port.
//
// Validation order (fail closed at every step):
//   1. The ORIGINAL string is checked before any parsing: printable ASCII only, no whitespace, no
//      backslash, no fragment.
//   2. A strict grammar extracts scheme, user-info, host, port, path and query from the string as written.
//      Only the exact canonical host spellings `127.0.0.1`, `localhost` and `[::1]` are accepted, and the
//      port must be written canonically (no leading zero) and equal the configured port.
//   3. The WHATWG URL parser (`new URL`) must agree with the strict grammar on every component; any
//      disagreement is refused.
// The guard NEVER prints or logs a URL value: messages name only the variable, class, reason and host:port.
// It protects the prescribed scripts and detects mistakes; it is not a technical block on manual CLI use.
//
// CLI: node scripts/db/assert-local.mjs [--require NAME ...]
//   Checks every environment variable that looks like a Supabase/database URL, plus each --require name
//   (which must be present). Exit 0 if all are local, 1 otherwise.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLocalConfig } from './local-config.mjs';

const SCHEMES = { api: new Set(['http', 'https']), database: new Set(['postgres', 'postgresql']) };
const CANONICAL_HOST_PORT = /^(127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})$/;
const STRICT_URL = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)(\/[^?#]*)?(\?[^#]*)?$/;
// RFC 3986 unreserved / sub-delims / pct-encoded characters, allowed in database user-info only.
const USERINFO = /^[A-Za-z0-9._~!$&'()*+,;=%-]+(:[A-Za-z0-9._~!$&'()*+,;=%-]*)?$/;
const SERVICE_PATH = /^(\/[A-Za-z0-9._~-]+)*\/?$/;
const DB_QUERY_ALLOW = new Map([['sslmode', new Set(['disable'])]]);
const DB_PATH = '/postgres';
const BASE_API_NAME = /^(NEXT_PUBLIC_)?SUPABASE_URL$|(^|_)API_URL$/;

/** Decides the expected class and service from the variable name. */
export function classify(name) {
  const n = name.toUpperCase();
  if (/(^|_)(DB|DATABASE|POSTGRES|PG)(_|$)/.test(n) && /URL|URI|DSN/.test(n))
    return { cls: 'database', service: 'db' };
  if (/STUDIO/.test(n)) return { cls: 'api', service: 'studio' };
  if (/MAIL|SMTP|INBUCKET|MAILPIT/.test(n)) return { cls: 'api', service: 'mail' };
  if (/URL|URI/.test(n)) return { cls: 'api', service: BASE_API_NAME.test(n) ? 'api' : 'any' };
  return null;
}

const fail = (name, cls, reason, hostPort = null) => ({ ok: false, name, cls, reason, hostPort });

/**
 * Strictly parses `value` as written. Returns { ok:false, reason } or
 * { ok:true, scheme, userinfo, host, port, portText, path, query }.
 * Exported for tests of the agreement check.
 */
export function parseStrict(value, cls) {
  if (typeof value !== 'string' || value === '') return { ok: false, reason: 'empty value' };
  if (/[^\x21-\x7e]/.test(value))
    return { ok: false, reason: 'whitespace, control or non-ASCII characters' };
  if (value.includes('\\')) return { ok: false, reason: 'backslash is not allowed' };
  if (value.includes('#')) return { ok: false, reason: 'fragment is not allowed' };
  const m = STRICT_URL.exec(value);
  if (!m) return { ok: false, reason: 'malformed or ambiguous URL' };
  const [, scheme, authority, path = '', query = ''] = m;
  if (!SCHEMES[cls].has(scheme))
    return { ok: false, reason: `scheme not allowed for a ${cls} URL` };

  const ats = authority.split('@').length - 1;
  let userinfo = null;
  let hostPortText = authority;
  if (cls === 'api' && ats > 0)
    return { ok: false, reason: 'credentials are not allowed in an API URL' };
  if (ats > 1) return { ok: false, reason: 'ambiguous authority (more than one "@")' };
  if (ats === 1) {
    [userinfo, hostPortText] = authority.split('@');
    if (!USERINFO.test(userinfo))
      return { ok: false, reason: 'credentials contain characters that are not allowed' };
  }
  const hp = CANONICAL_HOST_PORT.exec(hostPortText);
  if (!hp) return { ok: false, reason: 'host or port is not in canonical local form' };
  const port = Number(hp[2]);
  if (port > 65535) return { ok: false, reason: 'port is out of range' };
  return { ok: true, scheme, userinfo, host: hp[1], port, portText: hp[2], path, query };
}

/** True when the WHATWG parser agrees with the strict parse on every component. */
export function parsersAgree(value, strict) {
  let url;
  try {
    url = new URL(value);
  } catch {
    // Node attaches the raw input to ERR_INVALID_URL; never rethrow or print it.
    return false;
  }
  const [user = '', pass = ''] =
    strict.userinfo === null
      ? []
      : [
          strict.userinfo.split(':')[0],
          strict.userinfo.includes(':')
            ? strict.userinfo.slice(strict.userinfo.indexOf(':') + 1)
            : '',
        ];
  const expectedPath = strict.path === '' && SCHEMES.api.has(strict.scheme) ? '/' : strict.path;
  return (
    url.protocol === `${strict.scheme}:` &&
    url.hostname === strict.host &&
    url.port === strict.portText &&
    url.username === user &&
    url.password === pass &&
    url.pathname === expectedPath &&
    url.search === strict.query &&
    url.hash === ''
  );
}

/**
 * Checks one URL. `expected` is { cls: 'api'|'database', service: 'api'|'db'|'studio'|'mail'|'any' }.
 * Returns { ok, name, cls, reason, hostPort }. Never includes the value.
 */
export function checkUrl(name, value, expected, config) {
  const cls = expected.cls;
  const strict = parseStrict(value, cls);
  if (!strict.ok) return fail(name, cls, strict.reason);
  const hostPort = `${strict.host}:${strict.port}`;

  const allowedPorts =
    expected.service === 'any'
      ? [config.ports.api, config.ports.studio, config.ports.mail]
      : [config.ports[expected.service]];
  if (!allowedPorts.includes(strict.port))
    return fail(name, cls, 'port does not match supabase/config.toml', hostPort);

  if (cls === 'api') {
    if (strict.query !== '')
      return fail(name, cls, 'query string not allowed on a service URL', hostPort);
    if (expected.service === 'api') {
      if (strict.path !== '' && strict.path !== '/')
        return fail(name, cls, 'path not allowed on the base API URL', hostPort);
    } else if (!SERVICE_PATH.test(strict.path) || /(^|\/)\.\.?(\/|$)/.test(strict.path)) {
      return fail(name, cls, 'path is not a plain service path', hostPort);
    }
  } else {
    if (strict.path !== DB_PATH)
      return fail(name, cls, `database path must be exactly ${DB_PATH}`, hostPort);
    if (strict.query !== '') {
      const seen = new Set();
      for (const pair of strict.query.slice(1).split('&')) {
        const [key, val, extra] = pair.split('=');
        const allowed = DB_QUERY_ALLOW.get(key);
        if (extra !== undefined || !allowed || !allowed.has(val ?? ''))
          return fail(name, cls, `query parameter "${key}" is not allowed`, hostPort);
        if (seen.has(key)) return fail(name, cls, `query parameter "${key}" is repeated`, hostPort);
        seen.add(key);
      }
    }
  }

  if (!parsersAgree(value, strict))
    return fail(name, cls, 'URL parsers disagree; refusing ambiguous input', hostPort);
  return { ok: true, name, cls, reason: 'local', hostPort };
}

/** Collects URL-like variables from an env object. */
export function urlVariables(env) {
  return Object.keys(env)
    .filter((k) => {
      if (!/URL|URI|DSN/i.test(k)) return false;
      return /SUPABASE|(^|_)(DB|DATABASE|POSTGRES|PG|STUDIO|MAIL|SMTP|INBUCKET|MAILPIT|API)(_|$)/i.test(
        k,
      );
    })
    .sort();
}

/**
 * Checks every entry: [{ name, value }]. Each entry's class comes from its name, and the scheme must
 * match that class. Returns { ok, results }.
 */
export function checkAll(entries, config = readLocalConfig()) {
  const results = entries.map(({ name, value }) => {
    const expected = classify(name);
    if (!expected) return fail(name, 'unknown', 'variable name is not a recognised URL variable');
    return checkUrl(name, value, expected, config);
  });
  return { ok: results.every((r) => r.ok), results };
}

/** Formats a result for output: never contains the value. */
export function describe(r) {
  return `${r.ok ? 'ok  ' : 'FAIL'} ${r.name} (${r.cls}): ${r.reason}${r.hostPort ? ` [${r.hostPort}]` : ''}`;
}

/** Throws (without the value in the message) unless every given variable is local. */
export function assertLocal(names, env = process.env, config) {
  const entries = names.map((name) => ({ name, value: env[name] }));
  const { ok, results } = checkAll(entries, config ?? readLocalConfig());
  if (!ok)
    throw new Error(
      'assert-local refused: ' +
        results
          .filter((r) => !r.ok)
          .map(describe)
          .join('; '),
    );
  return results;
}

function main() {
  const args = process.argv.slice(2);
  const required = [];
  for (let i = 0; i < args.length; i++)
    if (args[i] === '--require' && args[i + 1]) required.push(args[++i]);
  let config;
  try {
    config = readLocalConfig();
  } catch (e) {
    console.error(`assert-local: ${e.message}. Refusing.`);
    process.exit(1);
  }
  const names = [...new Set([...required, ...urlVariables(process.env)])];
  if (names.length === 0) {
    console.error(
      'assert-local: no URL variables to check. Refusing (nothing proves the target is local).',
    );
    process.exit(1);
  }
  const { ok, results } = checkAll(
    names.map((name) => ({ name, value: process.env[name] })),
    config,
  );
  for (const r of results) (r.ok ? console.log : console.error)(`assert-local: ${describe(r)}`);
  if (!ok) {
    console.error('assert-local: refused. Nothing was run.');
    process.exit(1);
  }
  console.log(`assert-local: all ${results.length} URL(s) are local.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
