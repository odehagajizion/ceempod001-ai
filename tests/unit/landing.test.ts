// Landing page integrity: links lead to routes that exist, and features are described as what they are today.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FAQ_ITEMS } from '../../features/marketing/landing/content/faq.ts';
import { FOOTER_NAV, JOIN_URLS, PRIMARY_NAV } from '../../features/marketing/landing/content/navigation.ts';
import { parseCategory } from '../../lib/registration.ts';
import { ROUTES } from '../../lib/routes.ts';
import { ORGANISATION_JSON_LD, SITE } from '../../lib/site.ts';

const DIR = join(import.meta.dirname, '../../features/marketing/landing');
const read = (f: string) => readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const source = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map(read).join('\n');
const routes = new Map(Object.values(ROUTES).map((r) => [r.href as string, r.status as string]));
const navLinks = [...PRIMARY_NAV, ...FOOTER_NAV.flatMap((g) => g.links)];

test('every app link is a registered route that is not a placeholder', () => {
  const paths = [...source.matchAll(/https:\/\/app\.ceempod\.com(\/[a-z/-]*)/g)].map((m) => m[1]);
  assert.ok(paths.length > 15);
  for (const p of paths) assert.ok(['live', 'interface'].includes(routes.get(p) ?? ''), `${p}: ${routes.get(p) ?? 'not a route'}`);
});

test('the join links use the categories registration accepts', () => {
  for (const [category, url] of Object.entries(JOIN_URLS)) {
    const u = new URL(url);
    assert.equal(u.pathname, ROUTES.signUp.href);
    assert.equal(parseCategory(u.searchParams.get('as') ?? undefined), category);
  }
});

test('every in-page link has a target, and the app is the only other site linked', () => {
  const ids = new Set([...source.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const h of [...[...source.matchAll(/(?<!<use )href="([^"]+)"/g)].map((m) => m[1]), ...navLinks.map((l) => l.href)]) {
    if (h.startsWith('#')) assert.ok(ids.has(h.slice(1)), `${h} has no target`);
    else assert.match(h, /^https:\/\/app\.ceempod\.com\//);
  }
});

test('no button leads back to the section it is in', () => {
  for (const f of readdirSync(join(DIR, 'sections')).filter((x) => x.endsWith('.tsx'))) {
    const s = read(`sections/${f}`);
    const id = /<section[^>]*\bid="([^"]+)"/.exec(s)?.[1];
    if (id) assert.ok(!s.includes(`href="#${id}"`), `${f} links to itself`);
  }
});

test('features that are not available are kept, and marked as in development or future', () => {
  for (const [file, mark] of [
    ['pod-engine', /eyebrow">In development ·[\s\S]*not switched on yet/],
    ['community', /eyebrow">In development ·[\s\S]*We are planning/],
    ['cross-pod', /eyebrow">Future vision ·[\s\S]*In future/],
    ['ai', /eyebrow">Future vision ·[\s\S]*no AI features today/],
  ] as const) assert.match(read(`sections/${file}.tsx`), mark, file);
  for (const file of ['pod-engine', 'community', 'paths']) assert.match(read(`sections/${file}.tsx`), /Future concept/, file);
  // Things the app does not have, in sections that describe what it does today.
  for (const file of ['how-it-works', 'ecosystem', 'beginner', 'evidence', 'members', 'why'])
    assert.doesNotMatch(read(`sections/${file}.tsx`), /guided (pathway|learning|activit|task)|learning pathway|recommend|\bAI\b|milestone/i, file);
  assert.match(FAQ_ITEMS.find((f) => /AI/.test(f.question))!.answer, /no AI features today/);
});

test('structured data names the company and the public address', () => {
  assert.equal(SITE.url, 'https://ceempod.com');
  assert.equal(ORGANISATION_JSON_LD['@type'], 'Organization');
  assert.equal(ORGANISATION_JSON_LD.legalName, 'Ceempod Technologies Limited');
});
