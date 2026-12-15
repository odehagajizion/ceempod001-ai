// Landing page integrity: links lead to routes that exist, and features that are not built are not advertised.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FOOTER_NAV, PRIMARY_NAV } from '../../features/marketing/landing/content/navigation.ts';
import { ROUTES } from '../../lib/routes.ts';
import { ORGANISATION_JSON_LD, SITE } from '../../lib/site.ts';

const DIR = join(import.meta.dirname, '../../features/marketing/landing');
const source = readdirSync(DIR, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
  .join('\n');
const routes = new Map(Object.values(ROUTES).map((r) => [r.href as string, r.status as string]));
const navLinks = [...PRIMARY_NAV, ...FOOTER_NAV.flatMap((g) => g.links)];

test('every app link on the landing page is a registered route that is not a placeholder', () => {
  const paths = [...source.matchAll(/https:\/\/app\.ceempod\.com(\/[a-z/-]*)/g)].map((m) => m[1]);
  assert.ok(paths.length > 15);
  for (const p of paths) assert.ok(['live', 'interface'].includes(routes.get(p) ?? ''), `${p}: ${routes.get(p) ?? 'not a route'}`);
});

test('every in-page link has a target, and the app is the only other site linked', () => {
  const ids = new Set([...source.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const hrefs = [...[...source.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ...navLinks.map((l) => l.href)];
  for (const h of hrefs) {
    if (h.startsWith('#')) assert.ok(ids.has(h.slice(1)), `${h} has no target`);
    else assert.match(h, /^https:\/\/app\.ceempod\.com\//);
  }
});

test('"Bring an Idea" opens the venture application', () => {
  assert.equal(navLinks.find((l) => l.label === 'Bring an Idea')?.href, `https://app.ceempod.com${ROUTES.ventureApply.href}`);
});

test('features that are not built, or are switched off, are not advertised', () => {
  const claims = [
    /pod engine/i, /cross-pod/i, /suggested teammates/i, /recommend/i, /command cent/i, /pod health/i,
    /guided (pathway|learning|activit|task)/i, /learning pathways/i, /\bAI (can|support)/, /cookie policy/i,
    /community guidelines/i, /href: '#community'/,
  ];
  for (const c of claims) assert.doesNotMatch(source, c);
});

test('structured data names the company and the public address', () => {
  assert.equal(SITE.url, 'https://ceempod.com');
  assert.equal(ORGANISATION_JSON_LD['@type'], 'Organization');
  assert.equal(ORGANISATION_JSON_LD.legalName, 'Ceempod Technologies Limited');
});
