// R-2 and R-3 (Stage 3): Git-aware discovery, local environment files, encodings, new patterns,
// joined strings and leak protection. All temporary repositories live in the OS temp folder.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { decode, joinSplitStrings, listFiles, scan } from '../../../scripts/db/check-no-hosted.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { envNames, samples } from '../helpers/hosted-samples.mjs';

const dirs = [];
function folder(files = {}, { git = false, tracked = [], gitignore = null } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-scan-'));
  dirs.push(d);
  if (gitignore !== null) files = { ...files, '.gitignore': gitignore };
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), content);
  }
  if (git) {
    const run = (...a) => spawnSync('git', a, { cwd: d, encoding: 'utf8', shell: false });
    expect(run('init', '-q').status).toBe(0);
    if (tracked.length) expect(run('add', '--', ...tracked).status).toBe(0);
  }
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});
const hosted = `// ${samples.hostedApiUrl()}\n`;
const findingFiles = (r) => [...new Set(r.findings.map((f) => f.file))].sort();

describe('R-2: Git-aware discovery', { timeout: 60000 }, () => {
  const files = {
    'proxy.ts': hosted,
    'newdir/x.ts': hosted,
    'build/out.txt': hosted,
    '.env.local': `X=${samples.hostedApiUrl()}\n`,
    'supabase/.env': `${samples.accessTokenVar()}\n`,
    'styles/x.css': `/* ${samples.hostedApiUrl()} */\n`,
    'public/robots.txt': hosted,
    'public/assets/x.svg': `<svg><!-- ${samples.hostedApiUrl()} --></svg>\n`,
    '.github/pull_request_template.md': hosted,
    'docs/x.md': hosted,
    'README.md': hosted,
  };
  const gitignore = 'build/\n.env*\nsupabase/.env\n';

  test('tracked root files, untracked new directories, styles, public text, SVG, .github Markdown and ignored env files are found', () => {
    const root = folder(files, {
      git: true,
      tracked: ['proxy.ts', 'styles/x.css', '.gitignore'],
      gitignore,
    });
    const r = scan(root);
    expect(r.mode).toBe('git');
    expect(findingFiles(r)).toEqual([
      '.env.local',
      '.github/pull_request_template.md',
      'newdir/x.ts',
      'proxy.ts',
      'public/assets/x.svg',
      'public/robots.txt',
      'styles/x.css',
      'supabase/.env',
    ]);
    expect(r.envFiles).toEqual(['.env.local', 'supabase/.env']);
  });
  test('ignored non-environment files, docs/ and root Markdown are not in scope (documented exclusions)', () => {
    const root = folder(files, { git: true, tracked: ['.gitignore'], gitignore });
    const { files: inScope } = listFiles(root);
    expect(inScope).not.toContain('build/out.txt');
    expect(inScope).not.toContain('docs/x.md');
    expect(inScope).not.toContain('README.md');
  });
  test('a newly created file in a new top-level directory is included without configuration', () => {
    const root = folder({ 'a.txt': 'x\n' }, { git: true });
    mkdirSync(join(root, 'brand-new'), { recursive: true });
    writeFileSync(join(root, 'brand-new', 'thing.mjs'), hosted);
    expect(listFiles(root).files).toContain('brand-new/thing.mjs');
    expect(findingFiles(scan(root))).toEqual(['brand-new/thing.mjs']);
  });
  test('filesystem fallback outside Git gives the same coverage', () => {
    const root = folder(files);
    const r = scan(root);
    expect(r.mode).toBe('filesystem');
    expect(findingFiles(r)).toEqual([
      '.env.local',
      '.github/pull_request_template.md',
      'build/out.txt',
      'newdir/x.ts',
      'proxy.ts',
      'public/assets/x.svg',
      'public/robots.txt',
      'styles/x.css',
      'supabase/.env',
    ]);
  });
});

describe('R-2: the real repository', { timeout: 60000 }, () => {
  test('every Git-visible file outside the documented exclusions is in scope, and the scan is clean', () => {
    const r = scan(ROOT);
    expect(r.mode).toBe('git');
    const visible = spawnSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .stdout.split('\0')
      .filter(Boolean);
    const eligible = visible.filter(
      (p) =>
        !p.startsWith('docs/') &&
        !p.startsWith('legacy/') &&
        !(!p.includes('/') && p.toLowerCase().endsWith('.md')),
    );
    const inScope = new Set(r.files);
    expect(eligible.filter((p) => !inScope.has(p))).toEqual([]);
    expect(r.findings).toEqual([]);
    expect(r.errors).toEqual([]);
    expect(r.linkState).toBe(false);
  });
});

describe('R-3: encodings and binary files', { timeout: 60000 }, () => {
  const text = `// ${samples.hostedApiUrl()}\n`;
  const le = Buffer.from(text, 'utf16le');
  const be = Buffer.from(le);
  for (let i = 0; i + 1 < be.length; i += 2) [be[i], be[i + 1]] = [be[i + 1], be[i]];
  test('UTF-16LE with BOM, UTF-16BE with BOM, UTF-16LE without BOM and UTF-8 with BOM are decoded and scanned', () => {
    const root = folder({
      'a.mjs': Buffer.concat([Buffer.from([0xff, 0xfe]), le]),
      'b.mjs': Buffer.concat([Buffer.from([0xfe, 0xff]), be]),
      'c.mjs': le,
      'd.mjs': Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text)]),
    });
    expect(findingFiles(scan(root))).toEqual(['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs']);
    expect(decode(le).encoding).toBe('utf-16le-heuristic');
  });
  test('binary files are listed as not scannable, not silently skipped', () => {
    const root = folder({
      'img.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]),
      'blob.bin': Buffer.from([1, 0, 7, 9, 0, 0, 3, 250, 0, 12, 0, 0]),
    });
    const r = scan(root);
    expect(r.skipped.map((s) => s.file).sort()).toEqual(['blob.bin', 'img.png']);
    expect(r.skipped.find((s) => s.file === 'img.png').reason).toBe('binary file type');
    expect(r.skipped.find((s) => s.file === 'blob.bin').reason).toBe('binary content');
  });
});

describe('R-3: bracket secrets, inherited secrets, joined strings', { timeout: 60000 }, () => {
  const wf = (line) => ({ '.github/workflows/ci.yml': `${line}\n` });
  const patterns = (files) => scan(folder(files)).findings.map((f) => f.pattern);
  test('bracket-notation secrets are flagged in workflows; GITHUB_TOKEN in brackets passes', () => {
    for (const s of [
      samples.bracketSecret(),
      samples.bracketSecretDoubleQuoted(),
      samples.bracketSecretSpaced(),
    ])
      expect(patterns(wf(s)), s.length.toString()).toContain(
        'workflow-secret-bracket-other-than-github-token',
      );
    expect(patterns(wf(samples.bracketGithubToken()))).toEqual([]);
  });
  test('a bracketed secret named for Supabase is flagged in any file', () => {
    expect(patterns({ 'scripts/x.mjs': `// ${samples.bracketSupabaseSecret()}\n` })).toContain(
      'secret-named-for-supabase',
    );
  });
  test('inherited secrets are flagged in workflows only; look-alikes are not', () => {
    expect(patterns(wf(samples.inheritSecrets()))).toContain('workflow-inherited-secrets');
    expect(patterns(wf(samples.inheritedValues()))).toEqual([]);
    expect(patterns({ 'notes/other.yml': `${samples.inheritSecrets()}\n` })).toEqual([]);
  });
  test('strings split by + on one line are joined and flagged (single, double, template quotes)', () => {
    for (const s of [samples.splitSingle(), samples.splitDouble(), samples.splitTemplate()]) {
      const r = scan(folder({ 'scripts/x.mjs': `${s}\n` }));
      expect(r.findings.map((f) => [f.pattern, f.pass])).toEqual([['hosted-domain', 'joined']]);
    }
    expect(joinSplitStrings("'a' + 'b'")).toBe("'ab'");
  });
  test('documented limit: a split across two lines is not detected', () => {
    expect(patterns({ 'scripts/x.mjs': `${samples.splitAcrossLines()}\n` })).toEqual([]);
  });
});

describe('Decision 1: environment files never leak values', { timeout: 60000 }, () => {
  test('report names the file and category only, with no line number and no value', () => {
    const marker = 'LEAKVALUE_ENV_7731';
    const root = folder({
      '.env.local': `A=1\n${envNames.accessToken}=${marker}\nB=${samples.hostedApiUrl()}/${marker}\n`,
      'supabase/.env.production': `X=${samples.hostedApiUrl()}\n`,
    });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root, '--verbose'],
      { encoding: 'utf8' },
    );
    const out = r.stdout + r.stderr;
    expect(r.status).toBe(1);
    expect(out).toContain('.env.local (environment file)');
    expect(out).toContain('supabase/.env.production (environment file)');
    expect(out).toContain('access-token-variable');
    expect(out).toContain('hosted-domain');
    expect(out).not.toContain(marker);
    expect(out).not.toMatch(/\.env\.local:\d/);
    expect(out).not.toContain(samples.hostedApiUrl());
    const findings = scan(root).findings.filter((f) => f.file === '.env.local');
    expect(findings.every((f) => f.line === null)).toBe(true);
    expect(JSON.stringify(scan(root))).not.toContain(marker);
  });
  test('ordinary file findings also never include matched text', () => {
    const marker = 'LEAKVALUE_SRC_4410';
    const root = folder({ 'scripts/leak.mjs': `const t = '${envNames.accessToken}=${marker}';\n` });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root],
      { encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toContain('scripts/leak.mjs:1');
    expect(r.stdout + r.stderr).not.toContain(marker);
  });
});

describe('F-3: GitHub Actions secrets forms', { timeout: 60000 }, () => {
  const SEC = ['secr', 'ets'].join('');
  const GT = ['GITHUB', 'TOKEN'].join('_');
  const INH = ['inh', 'erit'].join('');
  const E = (body) => `\${{ ${body} }}`;
  const found = (line) =>
    scan(folder({ '.github/workflows/ci.yml': `${line}\n` })).findings.map((f) => f.pattern);
  const INHERIT = 'workflow-inherited-secrets';
  const CONTEXT = 'workflow-secrets-context-reference';

  const inheritPositive = {
    unquoted: `    ${SEC}: ${INH}`,
    'double-quoted value': `    ${SEC}: "${INH}"`,
    'single-quoted value': `    ${SEC}: '${INH}'`,
    'quoted key': `    "${SEC}": ${INH}`,
    'trailing comment': `    ${SEC}: ${INH}  # all of them`,
    'flow mapping': `    with: { ${SEC}: ${INH} }`,
    'flow mapping, not last': `    job: { uses: ./x.yml, ${SEC}: ${INH}, with: {} }`,
    'list item': `  - ${SEC}: ${INH}`,
    'upper case': `    ${SEC.toUpperCase()}: ${INH.toUpperCase()}`,
  };
  for (const [name, line] of Object.entries(inheritPositive))
    test(`inherit detected: ${name}`, () => expect(found(line)).toContain(INHERIT));

  const inheritNegative = {
    'longer value': `    ${SEC}: ${INH}ed`,
    'value with suffix': `    ${SEC}: ${INH}-values`,
    'other key ending in the word': `    my_${SEC}: ${INH}`,
    'hyphenated key': `    my-${SEC}: ${INH}`,
    'mismatched quotes': `    ${SEC}: "${INH}'`,
    'explicit secret mapping': `    ${SEC}:`,
  };
  for (const [name, line] of Object.entries(inheritNegative))
    test(`inherit not detected: ${name}`, () => expect(found(line)).not.toContain(INHERIT));

  const contextPositive = {
    'toJSON(secrets)': `  run: echo '${E(`toJSON(${SEC})`)}'`,
    'toJSON with spacing': `  run: echo '${E(`toJSON( ${SEC} )`)}'`,
    'nested in fromJSON': `  x: ${E(`fromJSON(toJSON(${SEC}))`)}`,
    'secrets object alone': `  x: ${E(SEC)}`,
    'after format(...)': `  x: ${E(`format('{0}', ${SEC}.DEPLOY)`)}`,
    'after &&': `  x: ${E(`github.ref && ${SEC}.DEPLOY`)}`,
    'after ||': `  x: ${E(`inputs.token || ${SEC}.DEPLOY`)}`,
    'after a GITHUB_TOKEN reference': `  x: ${E(`${SEC}.${GT} || ${SEC}.DEPLOY`)}`,
    'second expression on the line': `  x: ${E('github.ref')}-${E(`${SEC}.DEPLOY`)}`,
    'bracket with an expression key': `  x: ${E(`${SEC}[format('{0}', inputs.name)]`)}`,
    'upper-case context name': `  x: ${E(`${SEC.toUpperCase()}.DEPLOY`)}`,
    'if: without braces': `    if: ${SEC}.DEPLOY != ''`,
    'if: list item': `  - if: contains(toJSON(${SEC}), 'x')`,
    'continuation line of a multi-line expression': `      ${SEC}.DEPLOY }}`,
    'unclosed expression': `  x: ${'$'}{{ github.ref && ${SEC}.DEPLOY`,
  };
  for (const [name, line] of Object.entries(contextPositive))
    test(`secrets context detected: ${name}`, () => expect(found(line)).toContain(CONTEXT));

  const contextNegative = {
    'GITHUB_TOKEN, dot form': `  x: ${E(`${SEC}.${GT}`)}`,
    'GITHUB_TOKEN, lower case': `  x: ${E(`${SEC}.${GT.toLowerCase()}`)}`,
    'GITHUB_TOKEN, bracket form': `  x: ${E(`${SEC}['${GT}']`)}`,
    'the word inside an expression string': `  x: ${E(`format('${SEC} {0}', github.ref)`)}`,
    'a property named secrets': `  x: ${E(`github.event.inputs.${SEC}`)}`,
    'a longer identifier': `  x: ${E(`env.my_${SEC}_count`)}`,
    'workflow_call secrets definition': `    ${SEC}:`,
    'plain prose without access': `  name: Uses no ${SEC}`,
  };
  for (const [name, line] of Object.entries(contextNegative))
    test(`secrets context not detected: ${name}`, () => expect(found(line)).not.toContain(CONTEXT));

  test('these patterns apply to workflow files only', () => {
    const files = {
      'scripts/notes.yml': `${inheritPositive.unquoted}\n${contextPositive['toJSON(secrets)']}\n`,
      '.github/actions/a/action.yml': `${contextPositive['after &&']}\n`,
    };
    const patterns = scan(folder(files)).findings.map((f) => f.pattern);
    expect(patterns).not.toContain(INHERIT);
    expect(patterns).not.toContain(CONTEXT);
  });

  test('scanner output names file, line and pattern only, never the matched text', () => {
    const marker = 'LEAKMARKER_WF_5521';
    const root = folder({
      '.github/workflows/ci.yml': [
        `    ${SEC}: "${INH}"`,
        `  run: echo '${E(`toJSON(${SEC})`)}' ${marker}`,
        `  x: ${E(`github.ref && ${SEC}.${marker}`)}`,
      ].join('\n'),
    });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root, '--verbose'],
      { encoding: 'utf8' },
    );
    const out = r.stdout + r.stderr;
    expect(r.status).toBe(1);
    expect(out).toContain('.github/workflows/ci.yml:1');
    expect(out).toContain(`pattern "${INHERIT}"`);
    expect(out).toContain(`pattern "${CONTEXT}"`);
    expect(out).not.toContain(marker);
    expect(out).not.toContain('toJSON');
    expect(JSON.stringify(scan(root))).not.toContain(marker);
  });
});
