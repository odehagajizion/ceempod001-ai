// Hosted-Supabase reference patterns for check-no-hosted.mjs (Phase 2 B1, handoff rev 3 §5.2).
//
// IMPORTANT: no pattern below appears as a literal string. Each one is assembled at run time from
// fragments, so this file, the scanner and the tests contain nothing the scanner would flag, and they are
// scanned like every other file. Keep it that way: never write a complete forbidden string in code.

const S = ['supa', 'base'].join(''); // product name, lower case
const SU = S.toUpperCase();
const ws = '\\s+';
const dot = '\\.';
const SEC = ['secr', 'ets'].join(''); // the GitHub secrets context
const GT = ['GITHUB', 'TOKEN'].join('_');

/** @type {{ name: string, re: RegExp, workflowOnly?: boolean }[]} */
export const PATTERNS = [
  { name: 'cli-link-command', re: new RegExp(`\\b${S}${ws}${['li', 'nk'].join('')}\\b`, 'i') },
  { name: 'cli-login-command', re: new RegExp(`\\b${S}${ws}${['log', 'in'].join('')}\\b`, 'i') },
  {
    name: 'cli-db-push-command',
    re: new RegExp(`\\b${['d', 'b'].join('')}${ws}${['pu', 'sh'].join('')}\\b`, 'i'),
  },
  { name: 'cli-linked-flag', re: new RegExp(`(^|\\s)-${'-'}${['lin', 'ked'].join('')}\\b`) },
  { name: 'cli-db-url-flag', re: new RegExp(`(^|\\s)-${'-'}${['db', '-url'].join('')}\\b`) },
  // Supabase CLI 3.0.0 targets hosted databases with this flag (verified in `--help`, Phase 2 B1).
  { name: 'cli-remote-flag', re: new RegExp(`(^|[\\s"'\`])-${'-'}${['rem', 'ote'].join('')}\\b`) },
  { name: 'hosted-domain', re: new RegExp(`\\b${S}${dot}${['c', 'o'].join('')}\\b`, 'i') },
  {
    name: 'hosted-dashboard',
    re: new RegExp(`\\b${S}${dot}${['co', 'm'].join('')}\\/${['dash', 'board'].join('')}`, 'i'),
  },
  { name: 'access-token-variable', re: new RegExp([SU, 'ACCESS', 'TOKEN'].join('_')) },
  { name: 'db-password-variable', re: new RegExp([SU, 'DB', 'PASSWORD'].join('_')) },
  {
    // A project reference in context only: a 20-character lowercase id given to a project-ref flag or a
    // project_id-style key. Bare 20-letter strings are not flagged (hashes, identifiers).
    name: 'project-reference',
    re: new RegExp(
      `(${['project', '-ref'].join('')}[=\\s]+|${['project', '_id'].join('')}\\s*=\\s*["'])[a-z]{20}\\b`,
      'i',
    ),
  },
  { name: 'secret-named-for-supabase', re: new RegExp(`${['secr', 'ets'].join('')}${dot}${SU}`) },
  // Stage 3 (R-3): bracket notation, e.g. a secrets expression with ['NAME'] instead of .NAME.
  {
    name: 'secret-named-for-supabase',
    re: new RegExp(`${['secr', 'ets'].join('')}\\s*\\[\\s*["']${SU}`),
  },
  {
    name: 'workflow-secret-bracket-other-than-github-token',
    re: new RegExp(
      `\\$\\{\\{\\s*${['secr', 'ets'].join('')}\\s*\\[(?!\\s*["']${['GITHUB', 'TOKEN'].join('_')}["']\\s*\\])`,
    ),
    workflowOnly: true,
  },
  // Stage 3 (R-3), widened for finding F-3: reusable workflows that inherit every repository secret.
  // Quoted or unquoted key and value, block or flow mapping ({ secrets: inherit }), optional comment.
  {
    name: 'workflow-inherited-secrets',
    re: new RegExp(
      `(^|[\\s{,])(["']?)${SEC}\\2\\s*:\\s*(["']?)${['inh', 'erit'].join('')}\\3(?=\\s*(#|,|\\}|$))`,
      'i',
    ),
    workflowOnly: true,
  },
  {
    // In workflows, any secrets expression other than the built-in GITHUB_TOKEN.
    name: 'workflow-secret-other-than-github-token',
    re: new RegExp(
      `\\$\\{\\{\\s*${['secr', 'ets'].join('')}${dot}(?!${['GITHUB', 'TOKEN'].join('_')}\\b)`,
    ),
    workflowOnly: true,
  },
  {
    // Finding F-3: any use of the secrets context inside a GitHub expression, wherever it appears in the
    // expression (toJSON(secrets), format('{0}', secrets.X), a && secrets.X, secrets[...]), in if: conditions
    // (which may omit the expression braces), and any secrets.X / secrets[...] property access on the line.
    // Only the built-in GITHUB_TOKEN is allowed. Text inside single-quoted expression strings is ignored.
    name: 'workflow-secrets-context-reference',
    re: { test: secretsContextReference },
    workflowOnly: true,
  },
];

/** The file the CLI writes when a project is linked. Its existence fails the scan. */
export const LINK_STATE_FILE = [S, '.temp', ['project', '-ref'].join('')].join('/');

// ---------------------------------------------------------------------------------- F-3 matcher

// GitHub context names are case-insensitive, so every match here is too.
// The secrets context as a word: not a property of something else (github.secrets), not part of a name.
const SECRETS_WORD = new RegExp(`(?<![\\w.-])${SEC}(?![\\w-])`, 'i');
// Property access on the secrets context, anywhere on the line (covers multi-line expressions).
const SECRETS_ACCESS = new RegExp(`(?<![\\w.-])${SEC}\\s*[.[]`, 'i');
// The one allowed reference, in dot or bracket form; removed before the checks above.
const ALLOWED_TOKEN = new RegExp(
  `(?<![\\w.-])${SEC}\\s*(?:\\.\\s*${GT}(?![\\w-])|\\[\\s*(['"])${GT}\\1\\s*\\])`,
  'gi',
);
// GitHub expression string literals use single quotes; '' is an escaped quote.
const EXPRESSION_STRING = /'(?:[^']|'')*'/g;
const IF_CONDITION = /^\s*(?:-\s*)?if\s*:\s*(.*)$/;

/** The expression texts on one line: every ${{ ... }} (an unclosed one runs to the end of the line) and an if: value. */
export function workflowExpressions(line) {
  const out = [];
  let i = 0;
  while ((i = line.indexOf('${{', i)) !== -1) {
    const end = line.indexOf('}}', i + 3);
    out.push(end === -1 ? line.slice(i + 3) : line.slice(i + 3, end));
    if (end === -1) break;
    i = end + 2;
  }
  const cond = IF_CONDITION.exec(line);
  if (cond) out.push(cond[1]);
  return out;
}

function secretsContextReference(line) {
  const withoutToken = (text) => text.replace(ALLOWED_TOKEN, ' ');
  if (
    workflowExpressions(line).some((e) =>
      SECRETS_WORD.test(withoutToken(e).replace(EXPRESSION_STRING, "''")),
    )
  )
    return true;
  return SECRETS_ACCESS.test(withoutToken(line));
}
