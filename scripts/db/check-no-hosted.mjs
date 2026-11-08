// db:guard: fails if hosted-Supabase references, workflow secrets or link state appear in the repository.
// Phase 2 B1, handoff rev 3 §5.2 item 2; hardened in Stage 3 (findings R-2 and R-3).
// This is text matching: it catches mistakes, it cannot stop a determined person, and it is not a
// technical block on manual CLI use.
//
// Discovery (R-2):
//   - In a Git work tree: every tracked file plus every untracked file that is not ignored
//     (`git ls-files --cached --others --exclude-standard`), so new files are included automatically.
//   - Also local environment files, even when Git ignores them: `.env`, `.env.*`, `supabase/.env`,
//     `supabase/.env.*`. For these, only the file name and detection category are reported.
//   - Outside a Git work tree (temporary folders, archives): a filesystem walk with the same exclusions.
// Detection (R-3): patterns from hosted-patterns.mjs, run on each line and again on the line with
// adjacent string literals joined (`'a' + 'b'`). Text is decoded as UTF-8 or UTF-16 (byte-order mark or
// heuristic); other files containing NUL bytes are reported as not scannable (binary).
//
// Usage: node scripts/db/check-no-hosted.mjs [--root <dir>] [--verbose]
// Exit codes: 0 clean; 1 findings, link state, or a text file that could not be read; 2 scanner error.
// Output never includes matched text or file contents.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LINK_STATE_FILE, PATTERNS } from './hosted-patterns.mjs';

/** Explicit exclusions, each with its reason. Printed in every summary. */
export const EXCLUSIONS = [
  {
    test: (p) => p === 'docs' || p.startsWith('docs/'),
    reason: 'docs/: documentation may name forbidden commands',
  },
  {
    test: (p) => !p.includes('/') && p.toLowerCase().endsWith('.md'),
    reason: 'root-level Markdown documentation (README, AGENTS, audit and reports)',
  },
  {
    test: (p) => p.startsWith('legacy/'),
    reason: 'legacy/: frozen Phase 0 static page, no database code',
  },
  {
    test: (p) => p.split('/').some((s) => s === 'node_modules' || s === '.git'),
    reason: 'third-party code and Git internals',
  },
  { test: (p) => p === '.next' || p.startsWith('.next/'), reason: 'build output' },
  {
    test: (p) => p.startsWith('supabase/.temp/') || p.startsWith('supabase/.branches/'),
    reason: 'CLI working state (link state is checked separately)',
  },
];

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|gz)$/i;
const ENV_FILE = /^(supabase\/)?\.env(\..+)?$/;

const excluded = (rel) => EXCLUSIONS.some((e) => e.test(rel));
const isEnvFile = (rel) => ENV_FILE.test(rel);

function gitFiles(root) {
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
  });
  if (top.status !== 0) return null;
  let same = false;
  try {
    same = realpathSync(top.stdout.trim()).toLowerCase() === realpathSync(root).toLowerCase();
  } catch {
    return null;
  }
  if (!same) return null;
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) return null;
  return r.stdout
    .split('\0')
    .filter(Boolean)
    .map((p) => p.split(sep).join('/'));
}

function walk(root, relDir, out) {
  let entries;
  try {
    entries = readdirSync(join(root, relDir), { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (excluded(rel) && !isEnvFile(rel)) continue;
    if (entry.isDirectory()) walk(root, rel, out);
    else if (entry.isFile()) out.push(rel);
  }
}

function localEnvFiles(root) {
  const out = [];
  for (const dir of ['', 'supabase']) {
    let names = [];
    try {
      names = readdirSync(join(root, dir));
    } catch {
      continue;
    }
    for (const n of names) {
      const rel = dir ? `${dir}/${n}` : n;
      if (isEnvFile(rel)) {
        try {
          if (statSync(join(root, rel)).isFile()) out.push(rel);
        } catch {
          /* listed as unreadable later if needed */
        }
      }
    }
  }
  return out;
}

/** Lists the files the scanner covers. Returns { mode, files, envFiles }. */
export function listFiles(root) {
  const fromGit = gitFiles(root);
  const mode = fromGit ? 'git' : 'filesystem';
  let all;
  if (fromGit) all = fromGit;
  else {
    all = [];
    walk(root, '', all);
  }
  const envFiles = [...new Set([...localEnvFiles(root), ...all.filter(isEnvFile)])].sort();
  const files = [
    ...new Set([...all.filter((p) => !excluded(p) && !isEnvFile(p)), ...envFiles]),
  ].sort();
  return { mode, files, envFiles };
}

/** Decodes a buffer as text. Returns { text, encoding } or { binary: true }. */
export function decode(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf)
    return { text: buf.subarray(3).toString('utf8'), encoding: 'utf-8-bom' };
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe)
    return { text: new TextDecoder('utf-16le').decode(buf.subarray(2)), encoding: 'utf-16le' };
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff)
    return { text: new TextDecoder('utf-16be').decode(buf.subarray(2)), encoding: 'utf-16be' };
  if (!buf.includes(0)) return { text: buf.toString('utf8'), encoding: 'utf-8' };
  const sample = buf.subarray(0, 4096);
  const pairs = Math.floor(sample.length / 2);
  if (pairs > 0) {
    let oddNul = 0;
    let evenNul = 0;
    for (let i = 0; i + 1 < sample.length; i += 2) {
      if (sample[i] === 0) evenNul++;
      if (sample[i + 1] === 0) oddNul++;
    }
    if (oddNul / pairs >= 0.9)
      return { text: new TextDecoder('utf-16le').decode(buf), encoding: 'utf-16le-heuristic' };
    if (evenNul / pairs >= 0.9)
      return { text: new TextDecoder('utf-16be').decode(buf), encoding: 'utf-16be-heuristic' };
  }
  return { binary: true };
}

/** Joins adjacent string literals on one line: 'a' + 'b' -> 'ab' (also "…" and `…`). */
export function joinSplitStrings(line) {
  return line.replace(/(['"`])\s*\+\s*(['"`])/g, '');
}

/**
 * Scans `root`. Returns { mode, files, envFiles, findings, skipped, errors, linkState }.
 * findings: [{ file, line (null for env files), pattern, pass: 'raw'|'joined' }]. Never returns matched text.
 */
export function scan(root) {
  const { mode, files, envFiles } = listFiles(root);
  const findings = [];
  const skipped = [];
  const errors = [];
  for (const file of files) {
    if (BINARY_EXT.test(file)) {
      skipped.push({ file, reason: 'binary file type' });
      continue;
    }
    let buf;
    try {
      buf = readFileSync(join(root, file));
    } catch (e) {
      errors.push({ file, code: e && e.code ? e.code : 'READ_ERROR' });
      continue;
    }
    const decoded = decode(buf);
    if (decoded.binary) {
      skipped.push({ file, reason: 'binary content' });
      continue;
    }
    const env = isEnvFile(file);
    const workflow = file.startsWith('.github/workflows/');
    const seen = new Set();
    decoded.text.split(/\r?\n/).forEach((text, i) => {
      const joined = joinSplitStrings(text);
      for (const p of PATTERNS) {
        if (p.workflowOnly && !workflow) continue;
        const raw = p.re.test(text);
        const viaJoin = !raw && joined !== text && p.re.test(joined);
        if (!raw && !viaJoin) continue;
        const key = env ? p.name : `${i}:${p.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push({
          file,
          line: env ? null : i + 1,
          pattern: p.name,
          pass: raw ? 'raw' : 'joined',
        });
      }
    });
  }
  const linkState = existsSync(join(root, ...LINK_STATE_FILE.split('/')));
  return { mode, files, envFiles, findings, skipped, errors, linkState };
}

function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf('--root');
  const custom = i >= 0 && args[i + 1];
  const verbose = args.includes('--verbose');
  const root = resolve(
    custom ? args[i + 1] : join(fileURLToPath(new URL('.', import.meta.url)), '..', '..'),
  );
  let result;
  try {
    result = scan(root);
  } catch (e) {
    console.error(`db:guard: scanner error (${e && e.code ? e.code : 'unknown'}).`);
    process.exit(2);
  }
  const { mode, files, envFiles, findings, skipped, errors, linkState } = result;
  for (const f of findings) {
    const where = f.line === null ? `${f.file} (environment file)` : `${f.file}:${f.line}`;
    console.error(
      `db:guard: ${where}  pattern "${f.pattern}"${f.pass === 'joined' ? ' (after joining split strings)' : ''}`,
    );
  }
  for (const e of errors) console.error(`db:guard: could not read ${e.file} (${e.code})`);
  if (linkState)
    console.error(
      `db:guard: link state file present (${LINK_STATE_FILE}): a hosted project appears to be linked.`,
    );
  console.log(
    `db:guard: discovery: ${mode}; ${files.length} files in scope in ${custom ? root : 'the repository'}, including ${envFiles.length} local environment file(s)${envFiles.length ? `: ${envFiles.join(', ')}` : ''}.`,
  );
  console.log(
    `db:guard: not scannable (binary, listed not scanned): ${skipped.length}${verbose && skipped.length ? ': ' + skipped.map((s) => `${s.file} (${s.reason})`).join(', ') : skipped.length ? ' (use --verbose to list)' : ''}.`,
  );
  console.log('db:guard: excluded: ' + EXCLUSIONS.map((e) => e.reason).join('; ') + '.');
  if (findings.length || linkState || errors.length) {
    console.error(
      `db:guard: FAILED (${findings.length} finding(s)${linkState ? ', link state present' : ''}${errors.length ? `, ${errors.length} unreadable file(s)` : ''}).`,
    );
    process.exit(1);
  }
  console.log('db:guard: no hosted references found.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
