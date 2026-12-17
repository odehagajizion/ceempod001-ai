// Functional, accessibility, link and overflow checks. Usage: node tests/checks.mjs
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { root, startServer, newPage, pageFor, launch, open, useTestSession, sessionCookie, VIEWPORTS, TARGET } from './lib.mjs';

const results = []; let failures = 0, warnings = 0;
const server = await startServer(3102);
async function section(name, fn) { try { await fn(); } catch (e) { failures++; results.push(['FAIL', name + ' (step could not complete)', String(e.message).split('\n')[0]]); } }
const browser = await launch();
// Batch C1: app routes need a session (a test account in the local auth stand-in, tests/auth-stub.mjs).
await useTestSession(browser, server);
const withSession = { headers: { cookie: sessionCookie() } };
// The page content is <main>. Outside it, the shell's only form is the account menu's Sign out (a real
// action since C1); anything else outside <main> is reported.
const splitPage = (html) => {
  const m = /<main[\s\S]*<\/main>/i.exec(html);
  const main = m ? m[0] : html;
  const rest = m ? html.replace(m[0], '') : '';
  const forms = [...rest.matchAll(/<form[\s\S]*?<\/form>/gi)].map((f) => f[0]);
  const strayForms = forms.filter((f) => !/>Sign out</.test(f)).length + (rest.replace(/<form[\s\S]*?<\/form>/gi, '').match(/<input|type="password"/gi) || []).length;
  return { main, strayForms };
};

const pass = (n, d = '') => results.push(['PASS', n, d]);
const fail = (n, d = '') => { failures++; results.push(['FAIL', n, d]); };
const warn = (n, d = '') => { warnings++; results.push(['WARN', n, d]); };

// ---------- 1. Horizontal overflow, failed requests, broken images
for (const w of [320, 360, 375, 390, 599, 600, 768, 1023, 1024, 1280, 1440, 1920]) {
  const page = await newPage(browser, { width: w, height: 900 });
  const bad = [];
  page.on('requestfailed', (r) => { if (r.url().startsWith(server.url)) bad.push(r.url()); });
  page.on('response', (r) => { if (r.url().startsWith(server.url) && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  page.on('pageerror', (e) => bad.push('JS error: ' + e.message));
  await open(page, server.url);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  const imgs = await page.evaluate(() => [...document.images].filter((i) => !i.complete || !i.naturalWidth).length);
  (sw <= w && !bad.length && !imgs) ? pass(`layout @${w}px`, `scrollWidth ${sw}`) : fail(`layout @${w}px`, `scrollWidth ${sw}, bad requests/errors: ${bad.join(', ') || 'none'}, broken images: ${imgs}`);
  await page.close();
}

// ---------- 2. Structure and accessibility
await section('structure', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop); page.setDefaultTimeout(4000);
  await open(page, server.url);
  const r = await page.evaluate(() => {
    const out = {};
    out.lang = document.documentElement.lang;
    const lp = document.querySelector('.lp').getBoundingClientRect();
    out.flush = lp.left === 0 && lp.top === 0 && Math.round(lp.width) === innerWidth && getComputedStyle(document.body).margin === '0px';
    out.title = document.title;
    out.viewport = !!document.querySelector('meta[name=viewport]');
    out.h1 = document.querySelectorAll('h1').length;
    out.main = document.querySelectorAll('main').length;
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    out.dupIds = ids.filter((v, i) => ids.indexOf(v) !== i);
    const first = document.querySelector('a[href], button');
    out.firstFocusable = first ? (first.textContent.trim() + ' -> ' + first.getAttribute('href')) : null;
    out.skipTarget = !!document.querySelector(document.querySelector('.skip-link')?.getAttribute('href') || '#none');
    const name = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim();
    out.unnamed = [...document.querySelectorAll('a[href],button')].filter((e) => !name(e)).map((e) => e.outerHTML.slice(0, 80));
    out.imgRoleNoLabel = [...document.querySelectorAll('svg[role=img]')].filter((e) => !e.getAttribute('aria-label') && !e.querySelector('title')).length;
    out.detailsNoSummary = [...document.querySelectorAll('details')].filter((d) => !d.querySelector('summary')).length;
    out.imgNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
    const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]);
    out.headingJumps = hs.map((l, i) => (i && l - hs[i - 1] > 1 ? `h${hs[i - 1]}->h${l}` : null)).filter(Boolean);
    const ac = document.querySelector('[aria-controls]');
    out.ariaControlsOk = !ac || !!document.getElementById(ac.getAttribute('aria-controls'));
    return out;
  });
  r.flush ? pass('page is flush with the viewport edges, body margin 0 (F-16)') : fail('page is not flush with viewport (default body margin?) (F-16)');
  r.lang === 'en' ? pass('html lang') : fail('html lang', r.lang);
  r.title ? pass('document title', r.title) : fail('document title');
  r.viewport ? pass('viewport meta') : fail('viewport meta');
  r.h1 === 1 ? pass('exactly one h1') : fail('exactly one h1', String(r.h1));
  r.main === 1 ? pass('exactly one <main> landmark (F-04)') : fail('main landmark', String(r.main));
  r.dupIds.length === 0 ? pass('no duplicate ids (F-03)') : fail('duplicate ids (F-03)', r.dupIds.join(','));
  r.skipTarget ? pass('skip link target exists (F-04)') : fail('skip link target missing');
  /Skip to main/.test(r.firstFocusable || '') ? pass('skip link is first focusable element') : fail('skip link is first focusable', r.firstFocusable);
  r.unnamed.length === 0 ? pass('all links/buttons have an accessible name') : fail('unnamed links/buttons', r.unnamed.join(' | '));
  r.imgRoleNoLabel === 0 ? pass('svg[role=img] all labelled') : fail('svg[role=img] without label', String(r.imgRoleNoLabel));
  r.detailsNoSummary === 0 ? pass('every <details> has a <summary>') : fail('details without summary');
  r.imgNoAlt === 0 ? pass('every <img> has alt (none present)') : fail('img without alt');
  r.headingJumps.length === 0 ? pass('no skipped heading levels') : warn('skipped heading levels', r.headingJumps.join(', '));
  r.ariaControlsOk ? pass('aria-controls target exists') : fail('aria-controls target missing');
  // keyboard: Tab once lands on skip link, Enter moves focus to main
  await page.keyboard.press('Tab');
  const onSkip = await page.evaluate(() => document.activeElement.className);
  await page.keyboard.press('Enter');
  const inMain = await page.evaluate(() => document.activeElement.id);
  (onSkip === 'skip-link' && inMain === 'main') ? pass('skip link works with keyboard') : fail('skip link keyboard', `${onSkip} / ${inMain}`);
  await page.close();
});

// ---------- 3. Internal links
await section('links', async () => {
  // Read the HTML the server actually sends (works for both the legacy page and the Next.js render).
  const html = await (await fetch(server.url)).text();
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
  const anchors = [...new Set(hrefs.filter((h) => h.startsWith('#') && h.length > 1).map((h) => h.slice(1)))];
  const dead = anchors.filter((a) => !ids.has(a)).sort();
  // Only the frozen legacy page still has placeholder anchors; the live page must have none.
  const known = TARGET === 'next' ? [] : JSON.parse(await readFile(join(root, 'tests', 'known-placeholder-links.json'), 'utf8')).anchors.sort();
  const unexpected = dead.filter((a) => !known.includes(a));
  const nowLive = known.filter((a) => ids.has(a));
  unexpected.length ? fail('new dead anchors', unexpected.join(', ')) : pass('no new dead anchors', `${dead.length} known placeholders`);
  if (nowLive.length) warn('placeholder anchors now resolve (remove from known list)', nowLive.join(', '));
  const bareHash = hrefs.filter((h) => h === '#').length;
  bareHash ? warn('bare href="#" links', String(bareHash)) : pass('no bare href="#"');
  const ext = hrefs.filter((h) => /^https?:/.test(h)).filter((h) => !/fonts\.(googleapis|gstatic)\.com/.test(h));
  ext.length ? warn('external links present', ext.join(', ')) : pass('no external links (other than fonts)');
  if (known.length) results.push(['INFO', 'known placeholder links (F-06, not changed in Phase 0)', known.join(', ')]);
  if (TARGET !== 'next') return;
  // Every link to the app, opened on this build: signed in it must load; a visitor sees it or is asked to sign in.
  const paths = [...new Set(ext.filter((h) => h.startsWith('https://app.ceempod.com')).map((h) => new URL(h).pathname))];
  const bad = [];
  for (const p of paths) {
    const visitor = await fetch(server.url + p, { redirect: 'manual' });
    const asked = visitor.status === 307 && new URL(visitor.headers.get('location'), server.url).pathname === '/sign-in';
    if (visitor.status !== 200 && !asked) bad.push(`${p}: visitor HTTP ${visitor.status}`);
    const member = await fetch(server.url + p, withSession);
    const text = await member.text();
    if (member.status !== 200) bad.push(`${p}: member HTTP ${member.status}`);
    if (text.includes('Placeholder: not available yet')) bad.push(`${p}: a placeholder page`);
  }
  paths.length && !bad.length ? pass('every app link opens a real page', paths.join(', ')) : fail('app links', bad.join(' | ') || 'none found');
});

// ---------- 3b. Individual and Organisation positioning: structure kept, honest wording, real destinations
if (TARGET === 'next') await section('positioning', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, server.url);
  const r = await page.evaluate(() => ({
    h1: document.querySelector('h1').textContent,
    order: [...document.querySelectorAll('main > section')].map((e) => e.id || e.className),
    join: [...document.querySelectorAll('#join a.btn')].map((a) => [a.textContent.trim(), a.getAttribute('href')]),
    organisation: document.querySelector('[aria-labelledby="join-organisation"]').textContent,
    stories: document.querySelector('#stories').textContent,
    journey: [...document.querySelectorAll('#journey h4')].map((e) => e.textContent),
    app: [...new Set([...document.querySelectorAll('a[href^="http"]')].map((a) => a.getAttribute('href')))].sort(),
    text: document.querySelector('.lp').textContent,
  }));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  r.h1 === 'Real-world experience. Built together.' ? pass('brand headline kept') : fail('brand headline', r.h1);
  // The order before this change, with the one added section ("join") after the introduction.
  const order = ['hero', 'problem', 'intro', 'join', 'how', 'ecosystem', 'beginner', 'engine', 'evidence', 'members', 'community', 'crosspod', 'paths', 'ai', 'why', 'values', 'start', 'faq'];
  same(r.order, order) ? pass('every section kept, in order; one added') : fail('section order', r.order.join(', '));
  const signUp = 'https://app.ceempod.com/sign-up';
  same(r.join, [['Join as an Individual', `${signUp}?as=individual`], ['Join as an Organisation', `${signUp}?as=organisation`]]) ? pass('each account button opens its own registration form') : fail('account buttons', JSON.stringify(r.join));
  /in development/.test(r.organisation) ? pass('organisation tools are described as in development') : fail('organisation tools are not marked as in development');
  /Coming after our validation stage/.test(r.stories) ? pass('storytelling is described as coming after validation') : fail('storytelling timing is missing');
  same(r.journey, ['Explore', 'Practise', 'Contribute', 'Lead and Create', 'Mentor and Give Back']) ? pass('the five-stage journey') : fail('journey', r.journey.join(', '));
  same(r.app, ['discover', 'help', 'legal', 'legal/community-safety', 'legal/privacy', 'legal/terms', 'sign-in', 'sign-up', 'sign-up?as=individual', 'sign-up?as=organisation', 'ventures/apply'].map((p) => `https://app.ceempod.com/${p}`)) ? pass('app links: known addresses only') : fail('app links', r.app.join(', '));
  const us = r.text.match(/\b(organiz\w+|practicing|artifacts?|judgment|résumé)\b/gi);
  us ? fail('British spelling', us.join(', ')) : pass('British spelling');
  await page.close();
});

// ---------- 3c. Search and sharing
if (TARGET === 'next') await section('search and sharing', async () => {
  const res = await fetch(server.url);
  const html = await res.text();
  const ok = (cond, name, detail) => (cond ? pass(name, detail) : fail(name, detail));
  const tag = (re) => re.exec(html)?.[1] ?? '';
  const canonical = tag(/<link rel="canonical" href="([^"]+)"/);
  ok(/^https:\/\/ceempod\.com\/?$/.test(canonical), 'canonical URL is the public address', canonical);
  ok(!/<meta name="robots" content="noindex/.test(html), 'landing page may be indexed');
  const file = async (path, type) => { const r = await fetch(server.url + path); return { ok: r.status === 200 && (r.headers.get('content-type') ?? '').includes(type), body: Buffer.from(await r.arrayBuffer()) }; };
  const robots = await file('/robots.txt', 'text/plain');
  ok(robots.ok && /Allow: \//.test(robots.body) && /Sitemap: https:\/\/ceempod\.com\/sitemap\.xml/.test(robots.body), 'robots.txt allows crawling and names the sitemap');
  const sitemap = await file('/sitemap.xml', 'xml');
  ok(sitemap.ok && /<loc>https:\/\/ceempod\.com\/<\/loc>/.test(sitemap.body), 'sitemap.xml lists the landing page');
  const og = tag(/<meta property="og:image" content="([^"]+)"/);
  ok(og.startsWith('https://ceempod.com/'), 'share image has a full public address', og);
  const ogFile = og && await file(new URL(og).pathname, 'image/png');
  ok(ogFile && ogFile.ok && ogFile.body.readUInt32BE(16) === 1200 && ogFile.body.readUInt32BE(20) === 630, 'share image loads at 1200x630');
  ok(!!tag(/<meta property="og:image:alt" content="([^"]+)"/) && /name="twitter:card" content="summary_large_image"/.test(html), 'share image has alt text and a large card');
  const icons = [['/favicon.ico', 'image/'], ['/icon.svg', 'image/svg+xml'], ['/apple-icon.png', 'image/png']];
  const badIcons = [];
  for (const [p, type] of icons) if (!html.includes(`href="${p}`) || !(await file(p, type)).ok) badIcons.push(p);
  ok(!badIcons.length, 'favicon and app icons are linked and load', badIcons.join(', '));
  const ld = JSON.parse(tag(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/) || '{}');
  ok(ld['@type'] === 'Organization' && ld.name === 'Ceempod' && (await file(new URL(ld.logo).pathname, 'image/png')).ok, 'Organization structured data parses and its logo loads');
});

// ---------- 4. Navigation menu behaviour (F-05)
await section('menu', async () => {
  const m = await newPage(browser, VIEWPORTS.mobile); m.setDefaultTimeout(4000);
  await open(m, server.url);
  const vis = (s) => m.isVisible(s);
  const exp = () => m.getAttribute('.nav-menu', 'aria-expanded');
  (!(await vis('#site-nav')) && await vis('.nav-menu') && (await exp()) === 'false') ? pass('menu closed by default on mobile') : fail('menu closed by default');
  await m.click('.nav-menu');
  ((await vis('#site-nav')) && (await exp()) === 'true' && (await m.getAttribute('.nav-menu', 'aria-label')) === 'Close menu') ? pass('menu button opens the navigation (F-05)') : fail('menu opens');
  const box = await m.evaluate(() => { const r = document.getElementById('site-nav').getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
  (box[0] >= 0 && box[1] <= box[2]) ? pass('open menu fits the viewport') : fail('open menu overflows', JSON.stringify(box));
  await m.keyboard.press('Escape');
  ((await exp()) === 'false' && !(await vis('#site-nav')) && (await m.evaluate(() => document.activeElement.className.includes('nav-menu')))) ? pass('Escape closes menu and returns focus to button') : fail('Escape closes menu');
  await m.click('.nav-menu'); await m.click('#site-nav a[href="#how"]');
  ((await exp()) === 'false') ? pass('choosing a link closes the menu') : fail('link closes menu');
  await m.click('.nav-menu'); await m.setViewportSize({ width: 1280, height: 800 });
  ((await exp()) === 'false' && await vis('#site-nav') && !(await vis('.nav-menu'))) ? pass('resizing to desktop resets menu; desktop shows inline nav') : fail('resize resets menu');
  await m.close();
});

// ---------- 5. Colour contrast of rendered text (WCAG AA 4.5:1, large text 3:1)
await section('contrast', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, server.url);
  const rep = await page.evaluate(() => {
    const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const bgOf = (el) => { let layers = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) base = over(l, base); return base; };
    const fails = [], seen = new Set(); let checked = 0;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode; const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement;
      if (!el || el.closest('svg, script, style, details:not([open]) > :not(summary)')) continue;
      const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
      const bg = bgOf(el); if (!bg) continue;
      const fg0 = parse(cs.color); const fg = over(fg0, bg);
      const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700; const large = px >= 24 || (px >= 18.66 && bold);
      checked++;
      if (ratio < (large ? 3 : 4.5)) { const key = cs.color + '|' + JSON.stringify(bg) + '|' + el.className; if (seen.has(key)) continue; seen.add(key); fails.push(`${ratio.toFixed(2)}:1 ${el.tagName.toLowerCase()}.${(el.className && el.className.baseVal === undefined ? el.className : '')} "${t.slice(0, 32)}" ${cs.color} on rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`); }
    }
    return { checked, fails };
  });
  const btnFails = rep.fails.filter((f) => / a\.btn|\.btn/.test(f));
  btnFails.length ? fail('button text contrast (F-01)', btnFails.join(' | ')) : pass('button text contrast meets AA (F-01)');
  const other = rep.fails.filter((f) => !btnFails.includes(f));
  other.length ? warn(`other text below AA contrast (${other.length} distinct combinations of ${rep.checked} text nodes; not changed in Phase 0)`, '\n      ' + other.join('\n      ')) : pass(`all ${rep.checked} visible text nodes meet AA`);
  await page.close();
});

// ---------- 6. Automated accessibility audit (axe-core, WCAG 2.0/2.1/2.2 A and AA rules)
const axeRun = async (path, viewport, label) => {
  const page = await pageFor(browser, viewport, path);
  await open(page, server.url + path);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  await page.close();
  const known = JSON.parse(await readFile(join(root, 'tests', 'known-axe-issues.json'), 'utf8')).issues;
  const isKnown = (v) => v.nodes.every((n) => known.some((k) => k.id === v.id && n.target.join(' ') === k.selector));
  const severe = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const bad = severe.filter((v) => !isKnown(v));
  const knownHit = severe.filter(isKnown);
  const minor = r.violations.filter((v) => !severe.includes(v));
  const fmt = (vs) => vs.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} node${v.nodes.length > 1 ? 's' : ''})`).join(', ');
  bad.length ? fail(`axe ${label}: new serious/critical violations`, fmt(bad)) : pass(`axe ${label}: no new serious/critical violations`, `${r.passes.length} rules passed`);
  if (knownHit.length) warn(`axe ${label}: known pre-existing issue (tests/known-axe-issues.json)`, fmt(knownHit));
  if (minor.length) warn(`axe ${label}: minor/moderate violations`, fmt(minor));
};
await section('axe landing desktop', () => axeRun('/', VIEWPORTS.desktop, 'landing @1440'));
await section('axe landing mobile', () => axeRun('/', VIEWPORTS.mobile, 'landing @390'));

// ---------- 7. Placeholder and interface routes (Next.js only): honest states, no fake functionality
if (TARGET === 'next') {
  await section('routes', async () => {
    const src = await readFile(join(root, 'lib', 'routes.ts'), 'utf8');
    const placeholders = [...src.matchAll(/href: '([^']+)'[^}]*status: 'placeholder'/g)].map((m) => m[1]);
    const interfaces = [...src.matchAll(/href: '([^']+)'[^}]*status: 'interface'/g)].map((m) => m[1]);
    // UI-1A moved /home, /sign-in, /sign-up and /onboarding from placeholder to interface (screen built, backend not connected).
    // C1 made sign-in and sign-up live; the other interface routes still have no data source.
    const lives = [...src.matchAll(/href: '([^']+)'[^}]*status: 'live'/g)].map((m) => m[1]);
    // E2a onwards: built batches move routes to live, so the registry check counts every registered route.
    placeholders.length + interfaces.length + lives.length >= 14 && interfaces.length >= 4
      ? pass('route registry lists the planned areas', `${placeholders.length} placeholder, ${interfaces.length} interface, ${lives.length} live routes`)
      : fail('route registry', `placeholder: ${placeholders.join(', ')}; interface: ${interfaces.join(', ')}`);
    const problems = [];
    for (const p of placeholders) {
      const res = await fetch(server.url + p, withSession);
      const html = await res.text();
      if (res.status !== 200) problems.push(`${p}: HTTP ${res.status}`);
      if (!/<h1[^>]*>/.test(html)) problems.push(`${p}: no h1`);
      if (!html.includes('Placeholder: not available yet')) problems.push(`${p}: no placeholder notice`);
      const page = splitPage(html);
      if (/<form|<input|type="password"/i.test(page.main) || page.strayForms) problems.push(`${p}: contains a form or input`);
      if (!/<meta name="robots" content="noindex, nofollow"/.test(html)) problems.push(`${p}: not marked noindex`);
    }
    problems.length ? fail('placeholder routes', problems.join(' | ')) : pass('every placeholder route: 200, h1, visible placeholder notice, no forms/inputs, noindex');
    const iproblems = [];
    for (const p of interfaces) {
      const res = await fetch(server.url + p, withSession);
      const html = await res.text();
      if (res.status !== 200) iproblems.push(`${p}: HTTP ${res.status}`);
      if (!/<h1[^>]*>/.test(html)) iproblems.push(`${p}: no h1`);
      if (!html.includes('data-backend-notice')) iproblems.push(`${p}: no backend-status notice`);
      if (html.includes('Placeholder: not available yet')) iproblems.push(`${p}: still shows the placeholder notice`);
      const page = splitPage(html);
      if (/<form[^>]*action="(?!javascript)/i.test(page.main) || page.strayForms) iproblems.push(`${p}: form posts somewhere`);
      if (!/<meta name="robots" content="noindex, nofollow"/.test(html)) iproblems.push(`${p}: not marked noindex`);
    }
    iproblems.length ? fail('interface routes', iproblems.join(' | ')) : pass('every interface route: 200, h1, visible backend-status notice, no placeholder, no form action, noindex');
    const nf = await fetch(server.url + '/this-route-does-not-exist');
    nf.status === 404 ? pass('unknown route returns 404') : fail('unknown route status', String(nf.status));
    const home = await (await fetch(server.url)).text();
    /href="\/(sign-in|sign-up|onboarding|home|learn|discover|pods|inbox|profile|settings|notices|community|guild|design|dashboard|capability|ventures)(\/[a-z-]+)?"/.test(home)
      ? fail('landing page links to placeholder routes (links must stay as approved in Phase 0)')
      : pass('landing page links unchanged: no links to unfinished routes');
  });
  await section('axe placeholder', () => axeRun('/community', VIEWPORTS.desktop, '/community @1440'));
  await section('axe learn (D1)', () => axeRun('/learn', VIEWPORTS.desktop, '/learn @1440'));
  await section('axe placeholder mobile', () => axeRun('/community', VIEWPORTS.mobile, '/community @390'));
  await section('axe interface', () => axeRun('/home', VIEWPORTS.desktop, '/home @1440'));
  await section('axe interface mobile', () => axeRun('/sign-in', VIEWPORTS.mobile, '/sign-in @390'));
}

await browser.close(); server.stop();
console.log(`Target: ${TARGET} (${server.url})\n`);
for (const [s, n, d] of results) console.log(`${s.padEnd(5)} ${n}${d ? '  ' + d : ''}`);
console.log(`\n${results.filter((r) => r[0] === 'PASS').length} passed, ${failures} failed, ${warnings} warnings`);
process.exit(failures ? 1 : 0);
