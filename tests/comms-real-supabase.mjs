// Voice notes, calls and Pod meetings in real browsers, against the DISPOSABLE local Supabase stack and a real LiveKit
// server on this machine, through the real app (production build). Never a hosted project or provider: refuses any
// address that is not 127.0.0.1. Chromium's built-in fake camera and microphone supply real sound and pictures.
//
//   node tests/comms-real-supabase.mjs [voice] [calls] [drops] [pods]      all four when none is named
//
// Run on a fresh stack: the database's own limits (5 calls in 10 minutes) carry over from an earlier run.
//
// Inputs: C1_LOCAL_AUTH_URL and C1_LOCAL_AUTH_KEY (public key only; scripts/db/export-local-env.mjs), and
// COMMS_LIVEKIT_PORT / _KEY / _SECRET of the local LiveKit server. The app reaches LiveKit through a small relay in this
// file, so that a lost connection and a provider that is down can be tested. Each part uses its own fixture accounts,
// Pod and ports, so parts can run at the same time. Results: test-results/comms-real-supabase-<part>.json.
import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
const LK = { port: Number(process.env.COMMS_LIVEKIT_PORT), key: process.env.COMMS_LIVEKIT_KEY ?? '', secret: process.env.COMMS_LIVEKIT_SECRET ?? '' };
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY || !(LK.port > 0) || !LK.key || !LK.secret) {
  console.error('comms-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only), C1_LOCAL_AUTH_KEY and COMMS_LIVEKIT_PORT, _KEY and _SECRET are required.');
  process.exit(2);
}
const ROOT = join(import.meta.dirname, '..');
const SHOTS = process.env.COMMS_SCREENSHOTS ?? '';
const FAKE = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
/** The member has pressed "Block": the browser refuses every request for the microphone or camera. */
const DENY = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream=deny'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rooms = new RoomServiceClient(`http://127.0.0.1:${LK.port}`, LK.key, LK.secret);
const inRoom = async (id) => (await rooms.listParticipants(id).catch(() => [])).map((p) => p.identity);
async function until(what, fn, ms = 20_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for: ${what}`);
    await sleep(250);
  }
}

const PARTS = {
  voice: { port: 3161, relay: 7891, people: ['kojo.member', 'halima.reviewer'], names: ['Kojo', 'Halima'], run: voice },
  calls: { port: 3162, relay: 7892, people: ['amara.member', 'ife.member'], names: ['Amara', 'Ife'], run: calls },
  drops: { port: 3165, relay: 7894, people: ['eze.safety', 'danjuma.safetylead'], names: ['Amara', 'Ife'], run: drops },
  pods: { port: 3163, relay: 7893, people: ['tunde.founder', 'nwosu.guild', 'lead.guild'], names: ['Tunde', 'Nwosu', 'Lola'], run: pods },
};

async function apiAs(email, name) {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email: `${email}@example.test`, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const m = await c.from('members').select('onboarding_completed_at').single();
  if (!m.data?.onboarding_completed_at) {
    await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: name } });
    await c.rpc('complete_onboarding', { p_conduct_version: 'draft-1', p_time_zone: 'Africa/Lagos' });
    const now = await c.from('members').select('onboarding_completed_at').single(); // another part may have done it first
    if (!now.data?.onboarding_completed_at) throw new Error('fixture onboarding failed');
  }
  const n = await c.rpc('update_profile', { p_changes: { display_name: name } });
  const v = await c.rpc('set_profile_visibility', { p_field: 'name', p_audience: 'my_pods' });
  if (n.error || v.error) throw new Error(`fixture name failed: ${n.error?.code ?? v.error?.code}`);
  c.id = s.data.user.id;
  c.jwt = s.data.session.access_token;
  return c;
}
const must = (r) => { if (r.error) throw new Error(`set-up: ${r.error.code}`); return r.data; };

async function runPart(part) {
  const P = PARTS[part];
  const SITE = `http://127.0.0.1:${P.port}`;
  const results = [];
  let output = '';
  const check = async (id, title, fn) => {
    let ok = false;
    let evidence;
    const from = Date.now();
    try {
      const facts = await fn();
      ok = Object.values(facts).every((v) => v !== false) && (facts.axe ?? 'none') === 'none';
      evidence = Object.entries(facts).map(([k, v]) => `${k}: ${v}`).join('; ');
    } catch (e) { evidence = `could not complete: ${String(e?.message).split('\n').slice(0, 14).join(' ').replace(/\s+/g, ' ')}`; }
    results.push({ id, title, status: ok ? 'pass' : 'fail', evidence });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} ${title} (${((Date.now() - from) / 1000).toFixed(1)} s)  ${evidence}`);
  };

  // The relay between the browser and LiveKit's signalling, which can be cut.
  const relay = { up: true, sockets: new Set() };
  relay.server = createServer((a) => {
    if (!relay.up) return a.destroy();
    const b = connect(LK.port, '127.0.0.1');
    for (const [x, y] of [[a, b], [b, a]]) { relay.sockets.add(x); x.pipe(y); x.on('error', () => y.destroy()); x.on('close', () => { relay.sockets.delete(x); y.destroy(); }); }
  });
  relay.cut = () => { relay.up = false; for (const s of relay.sockets) s.destroy(); };
  await new Promise((r) => relay.server.listen(P.relay, '127.0.0.1', r));

  const startApp = (port, on) => {
    const child = spawn(process.execPath, [join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', SUPABASE_URL: AUTH, SUPABASE_PUBLISHABLE_KEY: KEY, SITE_URL: `http://127.0.0.1:${port}`,
        ...(on ? { VOICE_NOTES: 'on', LIVEKIT_URL: `ws://127.0.0.1:${P.relay}`, LIVEKIT_API_KEY: LK.key, LIVEKIT_API_SECRET: LK.secret } : { VOICE_NOTES: '', LIVEKIT_URL: '' }) },
    });
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    return child;
  };
  const app = startApp(P.port, true);
  const browsers = [];
  const api = [];
  let pod = '';
  try {
    for (const [i, p] of P.people.entries()) api.push(await apiAs(p, P.names[i]));
    await apiAs('outsider', 'Outsider'); // a full member, only not of this Pod: membership is what refuses them
    pod = must(await api[0].rpc('create_pod', { p_name: `Comms ${part}`, p_purpose: 'Practise talking and listening together.', p_focus_skills: ['writing'], p_seats: 4, p_weekly_time: 'lt3', p_rhythm: 'async', p_label: 'builder' }));
    for (const c of api.slice(1)) {
      const r = must(await c.rpc('request_to_join', { p_pod: pod, p_note: null, p_label: 'learner' }));
      must(await api[0].rpc('decide_request', { p_request: r, p_accept: true, p_reason: null }));
    }
    const podTalk = must(await api[0].rpc('get_inbox')).find((c) => c.kind === 'pod' && c.title === `Comms ${part}`).conversation_id;
    const direct = must(await api[0].rpc('start_direct', { p_member: api[1].id }));
    await until('the app', () => fetch(SITE + '/').then((r) => r.ok, () => false), 60_000);

    const launch = async (args) => { const b = await chromium.launch({ args }); browsers.push(b); return b; };
    const main = await launch(FAKE);
    const errors = [];
    const person = async (i, { options = {}, browser = main, permissions = ['microphone', 'camera'] } = {}) => {
      const context = await browser.newContext({ ...options, permissions });
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (/Content.Security.Policy|violates/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
      if (i !== null) {
        await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
        await page.fill('#auth-email', `${typeof i === 'string' ? i : P.people[i]}@example.test`);
        await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
        await Promise.all([page.waitForURL((u) => u.pathname === '/home'), page.click('button[type="submit"]')]);
      }
      return page;
    };
    const open = (page, path) => page.goto(SITE + path, { waitUntil: 'load' });
    const ask = (page, path, init) => page.evaluate(async ([p, o]) => {
      const r = await fetch(p, o);
      return { status: r.status, body: await r.json().catch(() => null), cache: r.headers.get('cache-control') };
    }, [path, init]);
    const post = (page, path, body = {}) => ask(page, path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const axe = async (page) => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} ${v.nodes[0]?.target}`).join(', ') || 'none';
    const shot = async (page, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); } };
    await P.run({ check, person, launch, open, ask, post, axe, shot, api, pod, podTalk, direct, relay, SITE, startApp, errors });
    await check(`${part}-errors`, 'No script error and no Content-Security-Policy violation in any page', async () => ({ none: errors.length === 0, first: errors[0] ?? '-' }));
    await check(`${part}-logs`, 'The app’s own output holds no token, no secret and no room or person', async () => ({
      tokens: !/eyJ[A-Za-z0-9_-]{10}/.test(output), secret: !output.includes(LK.secret), ids: !/[0-9a-f]{8}-[0-9a-f]{4}-4/.test(output), characters: output.length,
    }));
  } catch (e) {
    results.push({ id: part, title: 'set-up', status: 'fail', evidence: String(e?.message) });
    console.log(`FAIL  ${part} set-up: ${e?.stack}`);
  } finally {
    for (const b of browsers) await b.close();
    if (pod) {
      for (const c of api.slice(1)) await c.rpc('leave_pod', { p_pod: pod });
      await api[0].rpc('close_pod', { p_pod: pod });
    }
    app.kill();
    relay.cut();
    relay.server.close();
  }
  mkdirSync(join(ROOT, 'test-results'), { recursive: true });
  writeFileSync(join(ROOT, 'test-results', `comms-real-supabase-${part}.json`), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
  const failed = results.filter((r) => r.status === 'fail').length;
  console.log(`\nComms (${part}): ${results.length - failed} passed, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

/* ----------------------------------------------------------------------------------------------- voice notes */

async function voice({ check, person, launch, open, ask, axe, shot, api, podTalk, direct, SITE }) {
  const a = await person(0);
  const b = await person(1);
  const outsider = await person('outsider');
  const visitor = await person(null);
  const talk = `/inbox/${podTalk}`;
  const record = async (page, ms) => {
    await page.getByRole('button', { name: /Record a voice note|Record again/ }).click();
    await page.waitForSelector('[data-recorder="recording"]');
    await page.waitForTimeout(ms);
  };
  const playing = (page, scope) => page.waitForSelector(`${scope} [data-voice="playing"]`);
  let note = '';

  await check('V-1', 'Record: shows time and level; stop; listen, pause, seek and replay before sending', async () => {
    await open(a, talk);
    await record(a, 2600);
    const time = await a.locator('[data-elapsed]').textContent();
    await shot(a, 'voice-recording');
    await a.getByRole('button', { name: 'Stop' }).click();
    await a.waitForSelector('[data-recorder="ready"]');
    const box = a.locator('[data-recorder]');
    await box.getByRole('button', { name: /^Play/ }).click();
    await playing(a, '[data-recorder]');
    await box.getByRole('button', { name: /^Pause/ }).click();
    await a.waitForSelector('[data-recorder] [data-voice="paused"]');
    await box.getByRole('slider').fill('2.2');
    await box.getByRole('button', { name: /^Play/ }).click();
    await a.waitForSelector('[data-recorder] [data-voice="ended"]', { timeout: 4000 });
    await box.getByRole('button', { name: /^Replay/ }).click();
    await playing(a, '[data-recorder]');
    await shot(a, 'voice-preview');
    return { time, 'nothing sent yet': (await a.locator('[data-messages]').count()) === 0, axe: await axe(a) };
  });

  await check('V-2', 'Send: it becomes a message with its length; the other member sees it unread, and plays and seeks it', async () => {
    await a.getByRole('button', { name: 'Send voice note' }).click();
    await a.waitForSelector('[data-messages] [data-voice]');
    const c = (await api[1].rpc('get_conversation', { p_conversation: podTalk })).data;
    note = c.messages[0].voice.note_id;
    const ms = c.messages[0].voice.duration_ms;
    await open(b, '/inbox');
    const unread = /1 unread/.test(await b.locator('[data-conversations]').textContent());
    await open(b, talk);
    const name = await b.locator('[data-messages] [role="group"]').getAttribute('aria-label');
    await b.locator('[data-messages]').getByRole('button', { name: /^Play/ }).click();
    await playing(b, '[data-messages]');
    await b.locator('[data-messages]').getByRole('slider').fill('2');
    await b.waitForSelector('[data-messages] [data-voice="ended"]', { timeout: 5000 });
    await shot(b, 'voice-message');
    return { 'length about 2.6 s': ms > 2000 && ms < 3600, ms, unread, name, bars: c.messages[0].voice.waveform.length };
  });

  await check('V-3', 'Cancel a recording; too short is refused; record again replaces it', async () => {
    await open(a, talk);
    await record(a, 800);
    await a.getByRole('button', { name: 'Cancel' }).click();
    await a.waitForSelector('[data-recorder="idle"]');
    await record(a, 0);
    await a.getByRole('button', { name: 'Stop' }).click();
    const short = await a.getByText('That was too short').waitFor({ timeout: 3000 }).then(() => true);
    await record(a, 900);
    await a.getByRole('button', { name: 'Stop' }).click();
    await record(a, 1500);
    await a.getByRole('button', { name: 'Stop' }).click();
    await a.waitForSelector('[data-recorder="ready"]');
    await a.getByRole('button', { name: 'Discard' }).click();
    return { short, 'back to the start': (await a.locator('[data-recorder="idle"]').count()) === 1, 'still one message': (await a.locator('[data-messages] > li').count()) === 1 };
  });

  await check('V-4', 'A failed upload keeps the recording, says so, and can be tried again', async () => {
    await record(a, 1200);
    await a.getByRole('button', { name: 'Stop' }).click();
    await a.route('**/api/voice?**', (r) => r.abort());
    await a.getByRole('button', { name: 'Send voice note' }).click();
    await a.waitForSelector('[data-recorder="failed"]');
    const says = await a.locator('[data-recorder] [role="alert"]').textContent();
    await a.unroute('**/api/voice?**');
    await a.getByRole('button', { name: 'Try again' }).click();
    await a.waitForFunction(() => document.querySelectorAll('[data-messages] > li').length === 2);
    return { says };
  });

  await check('V-5', 'Sound that cannot be fetched: a clear message, and the page keeps working', async () => {
    await open(b, talk);
    await b.route('**/api/voice/*', (r) => r.fulfill({ status: 404, json: {} }));
    await b.locator('[data-messages]').getByRole('button', { name: /^Play/ }).first().click();
    const says = await b.locator('[data-messages] [role="alert"]').first().textContent();
    await b.unroute('**/api/voice/*');
    await b.locator('[data-messages]').getByRole('button', { name: /^Play/ }).first().click();
    await playing(b, '[data-messages]');
    return { says, 'then plays': true };
  });

  await check('V-6', 'Microphone refused: says how to allow it', async () => {
    const strict = await launch([...DENY]);
    const c = await person(0, { browser: strict, permissions: [] });
    await open(c, talk);
    await c.getByRole('button', { name: 'Record a voice note' }).click();
    const says = await c.locator('[data-recorder] [role="alert"]').textContent();
    await strict.close();
    return { ok: /Allow it in the site settings/.test(says), says };
  });

  await check('V-7', 'Listening: participants only, no link without a session, nothing cached, no public address', async () => {
    const mine = await ask(b, `/api/voice/${note}`);
    const theirs = await ask(outsider, `/api/voice/${note}`);
    await open(visitor, '/');
    const nobody = await ask(visitor, `/api/voice/${note}`);
    const open1 = await fetch(`${AUTH}/storage/v1/object/public/voice-notes/${note}`);
    const open2 = await fetch(`${AUTH}/storage/v1/object/voice-notes/${note}`, { headers: { apikey: KEY } });
    const stranger = await apiAs('outsider', 'Out');
    const read = await stranger.storage.from('voice-notes').download(note);
    const signed = await stranger.storage.from('voice-notes').createSignedUrl(note, 60);
    const listed = await stranger.storage.from('voice-notes').list();
    return { member: mine.status, 'not cached': mine.cache === 'private, no-store', outsider: theirs.status === 404, visitor: nobody.status === 401, 'public address': !open1.ok, 'no session': !open2.ok,
      'outsider at Storage': !!read.error, 'outsider signs a link': !!signed.error, 'outsider lists': (listed.data ?? []).length };
  });

  await check('V-8', 'Sending: outsiders, visitors, other sites, wrong formats, video and oversized files are refused', async () => {
    const audio = [...readFileSync(join(ROOT, 'tests/unit/fixtures/voice/recorder.webm'))];
    const film = [...readFileSync(join(ROOT, 'tests/unit/fixtures/voice/video.webm'))];
    const put = (page, bytes, to = podTalk, size = 0) => page.evaluate(async ([b, t, n]) => (await fetch(`/api/voice?conversation=${t}&waveform=1,2`, { method: 'POST', headers: { 'content-type': 'audio/webm' }, body: n ? new Uint8Array(n) : new Uint8Array(b) })).status, [bytes, to, size]);
    const cookies = (await a.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
    const cross = await fetch(`${SITE}/api/voice?conversation=${podTalk}&waveform=1`, { method: 'POST', headers: { cookie: cookies, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, body: new Uint8Array(audio) });
    const noOrigin = await fetch(`${SITE}/api/voice?conversation=${podTalk}&waveform=1`, { method: 'POST', headers: { cookie: cookies }, body: new Uint8Array(audio) });
    return { 'outsider 404': (await put(outsider, audio)) === 404, 'outsider, direct 404': (await put(outsider, audio, direct)) === 404, 'visitor 401': (await put(visitor, audio)) === 401,
      'another site 403': cross.status === 403, 'no origin 403': noOrigin.status === 403, 'text 415': (await put(a, [...Buffer.from('<script>alert(1)</script>'.repeat(4))])) === 415, 'video 415': (await put(a, film)) === 415,
      'too large 413': (await put(a, [], podTalk, 4_000_001)) === 413, 'a real one 201': (await put(a, audio)) === 201 };
  });

  await check('V-9', 'Around the app, straight at Storage: no file without a note, wrong type, overwrite or delete', async () => {
    const id = must(await api[0].rpc('begin_voice_note', { p_conversation: podTalk }));
    const s = api[0].storage.from('voice-notes');
    const bytes = readFileSync(join(ROOT, 'tests/unit/fixtures/voice/recorder.webm'));
    const html = await s.upload(id, bytes, { contentType: 'text/html' });
    const any = await s.upload('b1000000-0000-4000-8000-000000000000', bytes, { contentType: 'audio/webm' });
    const other = await api[1].storage.from('voice-notes').upload(id, bytes, { contentType: 'audio/webm' });
    const good = await s.upload(id, bytes, { contentType: 'audio/webm' });
    must(await api[0].rpc('send_voice_note', { p_note: id, p_duration_ms: 2000, p_waveform: [5] }));
    const over = await s.upload(id, bytes, { contentType: 'audio/webm', upsert: true });
    await s.remove([id]);
    const still = await api[1].storage.from('voice-notes').download(id);
    return { 'HTML refused': !!html.error, 'no note refused': !!any.error, 'someone else refused': !!other.error, 'own stored': !good.error, 'overwrite refused': !!over.error, 'delete has no effect': !still.error };
  });

  await check('V-10', 'Block: no voice note either way in the direct conversation', async () => {
    must(await api[1].rpc('block_member', { p_member: api[0].id }));
    await open(a, `/inbox/${direct}`);
    const hidden = (await a.locator('[data-recorder]').count()) === 0;
    const audio = [...readFileSync(join(ROOT, 'tests/unit/fixtures/voice/recorder.webm'))];
    const status = await a.evaluate(async ([b, t]) => (await fetch(`/api/voice?conversation=${t}&waveform=1`, { method: 'POST', body: new Uint8Array(b) })).status, [audio, direct]);
    must(await api[1].rpc('unblock_member', { p_member: api[0].id }));
    return { 'no recorder': hidden, 'refused 403': status === 403 };
  });

  await check('V-11', 'Phone (Pixel 7, touch): record, send and play; no sideways scrolling; accessible', async () => {
    const phone = await person(1, { options: devices['Pixel 7'] });
    await open(phone, talk);
    await phone.getByRole('button', { name: 'Record a voice note' }).tap();
    await phone.waitForSelector('[data-recorder="recording"]');
    await phone.waitForTimeout(1500);
    await phone.getByRole('button', { name: 'Stop' }).tap();
    const before = await phone.locator('[data-messages] > li').count();
    await phone.getByRole('button', { name: 'Send voice note' }).tap();
    await phone.waitForFunction((n) => document.querySelectorAll('[data-messages] > li').length === n + 1, before);
    await phone.locator('[data-messages]').getByRole('button', { name: /^Play/ }).last().tap();
    await playing(phone, '[data-messages]');
    await shot(phone, 'voice-phone');
    const wide = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    return { fits: wide <= 0, axe: await axe(phone) };
  });

  await check('V-12', 'A former Pod member can no longer listen or send', async () => {
    must(await api[1].rpc('leave_pod', { p_pod: must(await api[0].rpc('get_conversation', { p_conversation: podTalk })).pod_id }));
    const res = await b.goto(SITE + talk);
    const hear = await ask(b, `/api/voice/${note}`);
    const store = await api[1].storage.from('voice-notes').download(note);
    return { 'conversation 404': res.status() === 404, 'listen 404': hear.status === 404, 'Storage refuses': !!store.error };
  });
}

/* --------------------------------------------------------------------------------------------- one-to-one calls */

/** Real pictures arriving from the other person: the size is known and time moves on. */
const seesVideo = (page) => page.waitForFunction(() => {
  const v = document.querySelector('[data-tile="here"] video');
  return v && v.videoWidth > 0 && v.currentTime > 0.3;
}, null, { timeout: 20_000 }).then(() => true);
/** Real sound arriving: the hidden audio element holds a live track whose level is not zero (the fake microphone beeps). */
const hearsSound = (page) => page.waitForFunction(() => document.querySelector('body > div[hidden] audio')?.srcObject).then(() => page.evaluate(async () => {
  const el = document.querySelector('body > div[hidden] audio');
  const c = new AudioContext();
  const an = c.createAnalyser();
  c.createMediaStreamSource(el.srcObject).connect(an);
  const d = new Uint8Array(an.fftSize);
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 100));
    an.getByteTimeDomainData(d);
    if (d.some((x) => Math.abs(x - 128) > 6)) { await c.close(); return true; }
  }
  await c.close();
  return false;
}));
const live = (page) => page.waitForSelector('[data-call="connected"][data-call-status="live"]', { timeout: 20_000 });
const over = (page) => page.waitForSelector('[data-call]', { state: 'detached', timeout: 25_000 });

async function calls({ check, person, open, post, axe, shot, api, direct }) {
  const a = await person(0);
  const b = await person(1);
  const outsider = await person('outsider');
  const talk = `/inbox/${direct}`;
  const last = async () => must(await api[0].rpc('get_conversation_calls', { p_conversation: direct }))[0];
  const ring = async (kind = 'Audio call') => {
    await open(a, talk);
    await a.getByRole('button', { name: kind }).click();
    await a.waitForSelector('[data-call-status="ringing"][data-call="connected"]');
    await b.waitForSelector('[data-incoming]');
    return last();
  };
  const answer = async (name) => { await b.getByRole('button', { name }).click(); await Promise.all([live(a), live(b)]); };

  await check('C-1', 'Video call: rings on another page, is answered, and pictures and sound go both ways', async () => {
    await open(b, '/learn');
    await ring('Video call');
    const card = await b.locator('[data-incoming]').textContent();
    await shot(b, 'call-incoming');
    await answer('Answer with video');
    const [va, vb] = await Promise.all([seesVideo(a), seesVideo(b)]);
    const [sa, sb] = await Promise.all([hearsSound(a), hearsSound(b)]);
    await shot(a, 'call-video');
    const time = await a.locator('[data-call-time]').textContent();
    return { card: /Amara is calling/.test(card), 'video both ways': va && vb, 'sound both ways': sa && sb, 'time runs': /^\d+:\d\d$/.test(time), axe: await axe(a) };
  });

  await check('C-2', 'Controls: mute and camera off show on the other side; the camera goes back on', async () => {
    await a.getByRole('button', { name: 'Mute' }).click();
    await b.locator('[data-tile="here"]').getByText('Muted:').waitFor({ state: 'attached' });
    await a.getByRole('button', { name: 'Turn camera off' }).click();
    await b.waitForSelector('[data-tile="here"][data-camera="off"]');
    await a.getByRole('button', { name: 'Turn camera on' }).click();
    await b.waitForSelector('[data-tile="here"][data-camera="on"]');
    await a.getByRole('button', { name: 'Unmute' }).click();
    const switcher = await a.getByRole('button', { name: 'Switch camera' }).count();
    if (switcher) { await a.getByRole('button', { name: 'Switch camera' }).click(); await a.waitForTimeout(500); }
    return { mute: true, camera: true, 'switch camera button': switcher, 'still seen after switching': await seesVideo(b) };
  });

  await check('C-3', 'The call carries on as a small bar while moving between pages; text messages still work', async () => {
    await a.getByRole('button', { name: 'Back to Ceempod' }).click();
    await a.getByRole('textbox', { name: /^Message/ }).fill('Sent during the call');
    await a.getByRole('button', { name: 'Send', exact: true }).click();
    await a.waitForFunction(() => document.querySelector('[data-messages]')?.textContent?.includes('Sent during the call'));
    await a.getByRole('link', { name: 'Learn' }).first().click();
    await a.waitForURL('**/learn');
    const still = (await a.locator('[data-call="connected"]').count()) === 1;
    await shot(a, 'call-bar');
    const heard = await hearsSound(b);
    await a.getByRole('button', { name: 'Open the call' }).click();
    return { still, 'other side still hears': heard };
  });

  await check('C-4', 'Tokens: outsider refused; expired, forged and wrong-room tokens refused by the provider', async () => {
    const m = await last();
    const j = await post(outsider, `/api/calls/${m.meeting_id}/join`);
    const beat = await post(outsider, `/api/calls/${m.meeting_id}/beat`);
    const start = await post(outsider, '/api/calls', { conversation: direct, media: 'audio' });
    const own = await post(b, `/api/calls/${m.meeting_id}/join`);
    const claims = JSON.parse(Buffer.from(own.body.token.split('.')[1], 'base64url'));
    const enter = async (jwt) => (await fetch(`http://127.0.0.1:${LK.port}/rtc/validate?access_token=${jwt}`)).status;
    const make = async (secret, ttl) => { const t = new AccessToken(LK.key, secret, { identity: 'x', ttl }); t.addGrant({ roomJoin: true, room: m.meeting_id }); return t.toJwt(); };
    const admin = await fetch(`http://127.0.0.1:${LK.port}/twirp/livekit.RoomService/ListParticipants`, { method: 'POST', headers: { authorization: `Bearer ${own.body.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ room: m.meeting_id }) });
    const tampered = own.body.token.split('.'); tampered[1] = Buffer.from(JSON.stringify({ ...claims, video: { ...claims.video, room: 'another' } })).toString('base64url');
    return { outsider: `${j.status} ${beat.status} ${start.status}`, 'outsider 404': j.status === 404 && beat.status === 404 && start.status === 404, 'own token works': (await enter(own.body.token)) === 200,
      'expired refused': (await enter(await make(LK.secret, -60))) === 401, 'forged refused': (await enter(await make('x'.repeat(40), 60))) === 401, 'changed room refused': (await enter(tampered.join('.'))) === 401,
      'cannot administer': admin.status === 401 || admin.status === 403, 'two minutes': claims.exp * 1000 - Date.now() <= 120_000, 'no name in it': !/Ife|example\.test/.test(JSON.stringify(claims)) };
  });

  await check('C-5', 'Hang up ends it for both; the room is closed; the call is in the conversation', async () => {
    await b.getByRole('button', { name: 'Hang up' }).click();
    await Promise.all([over(a), over(b)]);
    const m = await last();
    const gone = await until('the room to close', async () => (await inRoom(m.meeting_id)).length === 0);
    const again = await post(a, `/api/calls/${m.meeting_id}/join`);
    await open(b, talk);
    const recent = await b.locator('[data-recent-calls]').textContent();
    return { ended: m.status === 'ended', 'room empty': gone, 'rejoin refused 409': again.status === 409, recent: /Video call/.test(recent) };
  });

  await check('C-6', 'Decline: the caller is told; nothing keeps ringing', async () => {
    await ring();
    await b.getByRole('button', { name: 'Decline' }).click();
    await over(a);
    const says = await a.locator('[data-call-over]').textContent();
    return { says, right: /Ife declined the call/.test(says), status: (await last()).status === 'declined', 'card gone': (await b.locator('[data-incoming]').count()) === 0 };
  });

  await check('C-7', 'Caller gives up: a missed call, shown in the Inbox and cleared once seen', async () => {
    await open(b, '/home');
    await ring();
    await a.getByRole('button', { name: 'Hang up' }).click();
    await b.waitForSelector('[data-incoming]', { state: 'detached' });
    await open(b, '/inbox');
    const chip = /Missed call/.test(await b.locator('[data-conversations]').textContent());
    await shot(b, 'inbox-missed-call');
    await open(b, talk);
    const line = /Missed audio call/.test(await b.locator('[data-recent-calls]').textContent());
    await open(b, '/inbox');
    return { chip, line, cleared: !/Missed call/.test(await b.locator('[data-conversations]').textContent()) };
  });

}

/** Calls that go wrong: no answer, reload, lost connection, a second device, a block, refused devices, provider down. */
async function drops({ check, person, launch, open, ask, post, shot, api, podTalk, direct, relay, SITE, startApp }) {
  const a = await person(0);
  const b = await person(1);
  const talk = `/inbox/${direct}`;
  const last = async () => must(await api[0].rpc('get_conversation_calls', { p_conversation: direct }))[0];

  await check('C-8', 'No answer: after 45 seconds the caller is told', async () => {
    // A second conversation-wide limit (5 calls in 10 minutes) applies, so the callee starts this one.
    await open(b, talk);
    await b.getByRole('button', { name: 'Audio call' }).click();
    await a.waitForSelector('[data-incoming]');
    const from = Date.now();
    await b.waitForSelector('[data-call-over]', { timeout: 60_000 });
    const says = await b.locator('[data-call-over]').textContent();
    return { says, right: /Amara did not answer/.test(says), seconds: Math.round((Date.now() - from) / 1000), status: (await last()).status === 'missed' };
  });

  await check('C-9', 'Reload in the middle of a call: “Rejoin here” brings them back', async () => {
    await open(a, talk);
    await b.locator('[data-call-over]').getByRole('button', { name: 'Close' }).click();
    await b.getByRole('button', { name: 'Audio call' }).click();
    await a.getByRole('button', { name: 'Answer' }).click();
    await Promise.all([live(a), live(b)]);
    await a.reload();
    await a.getByRole('button', { name: 'Rejoin here' }).click();
    await live(a);
    await b.waitForSelector('[data-tile="here"]');
    return { back: await hearsSound(a) };
  });

  await check('C-10', 'Connection lost for a moment: says “Reconnecting…”, then carries on by itself', async () => {
    relay.cut();
    await a.waitForSelector('[data-call="reconnecting"]', { timeout: 20_000 });
    const word = await a.locator('[data-call-time]').textContent();
    await shot(a, 'call-reconnecting');
    await sleep(1500);
    relay.up = true;
    await Promise.all([live(a), live(b)]);
    const spare = await b.evaluate(() => [...document.querySelectorAll('body > div[hidden] audio')].filter((e) => !e.srcObject).length);
    return { word, 'nothing left over': spare === 0, 'first hears': await hearsSound(a), 'second hears': await hearsSound(b) };
  });

  await check('C-11', 'Same person on a second device: the first is told, and the call goes on', async () => {
    const a2 = await person(0);
    await a2.getByRole('button', { name: 'Rejoin here' }).click();
    await live(a2);
    await a.waitForSelector('[data-call-over]');
    const says = await a.locator('[data-call-over]').textContent();
    const status = (await last()).status;
    await a2.context().close();
    return { says: /another device/.test(says), 'still live': status === 'live' };
  });

  await check('C-12', 'Block during a call: it ends for both at once; no call is possible until unblocked', async () => {
    await a.reload();
    await a.getByRole('button', { name: 'Rejoin here' }).click();
    await Promise.all([live(a), live(b)]);
    const m = await last();
    await a.getByRole('button', { name: 'Back to Ceempod' }).click();
    await open(a, talk).catch(() => {});
    await a.getByRole('button', { name: /^Block / }).click();
    await a.click('dialog[open] button:has-text("Block")');
    await over(b);
    await a.waitForSelector('[data-cannot-send]');
    const empty = await until('the room to empty', async () => (await inRoom(m.meeting_id)).length === 0);
    const [x, y] = [await post(a, '/api/calls', { conversation: direct, media: 'audio' }), await post(b, '/api/calls', { conversation: direct, media: 'audio' })];
    await open(b, talk);
    const none = (await b.locator('[data-start-call]').count()) === 0;
    must(await api[0].rpc('unblock_member', { p_member: api[1].id }));
    return { 'room empty': empty, 'blocker 403': x.status === 403, 'blocked 403': y.status === 403, 'no buttons': none };
  });

  await check('C-13', 'Microphone and camera refused: joins anyway, says why, and can still listen (limits apply)', async () => {
    // The per-conversation limit is reached here on purpose; the Pod conversation is separate, so use a Pod meeting.
    const strict = await launch([...DENY, '--autoplay-policy=no-user-gesture-required']);
    const c = await person(1, { browser: strict, permissions: [] });
    await open(a, `/inbox/${podTalk}`);
    await a.getByRole('button', { name: 'Start a video meeting' }).click();
    await live(a);
    await open(c, `/inbox/${podTalk}`);
    await c.getByRole('button', { name: 'Join the meeting' }).click();
    await live(c);
    const says = await c.locator('[data-call] [role="alert"]').textContent();
    await shot(c, 'call-no-microphone');
    const sees = await seesVideo(c);
    await c.getByRole('button', { name: 'Leave the meeting' }).click();
    await over(c);
    await until('Ceempod to hear that they left', async () => must(await api[0].rpc('get_conversation_calls', { p_conversation: podTalk }))[0].participants.filter((p) => p.present).length === 1);
    await strict.close();
    return { says: /microphone/.test(says) && /camera/.test(says), 'still sees and hears': sees };
  });

  await check('C-14', 'Provider down: starting fails with a message, and nobody is left ringing or in a meeting', async () => {
    await a.getByRole('button', { name: 'Leave the meeting' }).click();
    await over(a);
    await until('the meeting to end when the last person leaves', async () => must(await api[0].rpc('get_conversation_calls', { p_conversation: podTalk }))[0].status === 'ended');
    relay.cut();
    await open(a, `/inbox/${podTalk}`);
    await a.getByRole('button', { name: 'Start an audio meeting' }).click();
    const says = await a.locator('[data-call-problem]').textContent();
    relay.up = true;
    const left = must(await api[0].rpc('get_call_updates')).length;
    return { says: /not working right now/.test(says), 'open calls': left === 0 };
  });

  await check('C-15', 'Requests from another site, and too many calls, are refused', async () => {
    const cookies = (await a.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
    const cross = await fetch(`${SITE}/api/calls`, { method: 'POST', headers: { cookie: cookies, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' }, body: JSON.stringify({ conversation: direct, media: 'audio' }) });
    let limited = 0;
    for (let i = 0; i < 7 && !limited; i++) {
      const r = await api[0].rpc('start_direct_call', { p_conversation: direct, p_media: 'audio' });
      if (r.error?.code === '54000') limited = i + 1;
      else await api[0].rpc('leave_meeting', { p_meeting: r.data });
    }
    const visitor = await fetch(`${SITE}/api/calls/updates`);
    return { 'another site 403': cross.status === 403, 'limit reached': limited > 0, 'visitor 401': visitor.status === 401 };
  });

  await check('C-16', 'Switched off (no provider settings): nothing is shown and the addresses answer 404', async () => {
    const off = startApp(3164, false);
    try {
      const base = 'http://127.0.0.1:3164';
      await until('the second app', () => fetch(base).then((r) => r.ok, () => false), 30_000);
      await a.goto(`${base}${talk}`, { waitUntil: 'networkidle' });
      const shown = await a.locator('[data-start-call], [data-recorder], [data-conversation-calls]').count();
      const composer = await a.locator('[data-composer]').count();
      const csp = (await fetch(base)).headers.get('content-security-policy');
      const [u, v] = [await ask(a, '/api/calls/updates'), await post(a, '/api/voice?conversation=x')];
      return { 'nothing shown': shown === 0, 'text still works': composer === 1, 'calls 404': u.status === 404, 'voice 404': v.status === 404, 'policy unchanged': /connect-src 'self';/.test(csp) };
    } finally { off.kill(); }
  });
}

/* ------------------------------------------------------------------------------------------------ Pod meetings */

async function pods({ check, person, open, post, axe, shot, api, pod, SITE }) {
  const [a, b] = [await person(0), await person(1)];
  const c = await person(2, { options: devices['Pixel 7'] });
  const outsider = await person('outsider');
  const tab = `/pods/${pod}?tab=meetings`;
  const all = () => api[0].rpc('get_pod_meetings', { p_pod: pod }).then(must);
  let meeting = '';

  await check('P-1', 'Start from the Pod’s Meetings tab; members are told on whatever page they are; three people meet', async () => {
    await Promise.all([open(b, '/home'), open(c, '/learn'), open(a, tab)]);
    const page = await axe(a);
    await shot(a, 'pod-meetings-tab');
    await a.getByRole('button', { name: 'Start a video meeting' }).click();
    await live(a);
    for (const p of [b, c]) { await p.locator('[data-notice="started"]').getByRole('button', { name: 'Join' }).click(); await live(p); }
    await a.waitForFunction(() => document.querySelectorAll('[data-tile="here"]').length === 2);
    await a.waitForFunction(() => [...document.querySelectorAll('[data-tile="here"] video')].filter((v) => v.videoWidth > 0 && v.currentTime > 0.2).length === 2, null, { timeout: 20_000 });
    const names = (await a.locator('[data-tile]').allTextContents()).join(' | ');
    meeting = (await all()).live.meeting_id;
    await shot(a, 'pod-meeting-three');
    return { names, 'axe on the tab': page === 'none', 'in the room': (await inRoom(meeting)).length === 3 };
  });

  await check('P-2', 'Phone: fits the screen, 44 px controls, accessible, also sideways', async () => {
    await seesVideo(c);
    await shot(c, 'pod-meeting-phone');
    const fits = await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-call] button')].every((x) => { const r = x.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    const ax = await axe(c);
    await c.setViewportSize({ width: 839, height: 400 });
    await c.waitForTimeout(300);
    await shot(c, 'pod-meeting-phone-landscape');
    const side = await c.evaluate(() => [...document.querySelectorAll('[data-call] button')].every((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; }));
    await c.setViewportSize({ width: 412, height: 839 });
    return { fits, 'sideways fits': side, axe: ax };
  });

  await check('P-3', 'Outsider: cannot see, join or start; no “End for all” for ordinary members', async () => {
    const res = await outsider.goto(SITE + tab);
    const [j, s] = [await post(outsider, `/api/calls/${meeting}/join`), await post(outsider, '/api/calls', { pod, media: 'video' })];
    const e = await post(b, `/api/calls/${meeting}/end`);
    return { 'page 404': res.status() === 404, outsider: `${j.status} ${s.status}`, 'outsider 404': j.status === 404 && s.status === 404, 'member ends 403': e.status === 403, 'no button': (await b.getByRole('button', { name: 'End for all' }).count()) === 0 };
  });

  await check('P-4', 'Someone drops out without saying goodbye: the others carry on; they can come back', async () => {
    await c.goto('about:blank');
    await a.waitForFunction(() => document.querySelectorAll('[data-tile="here"]').length === 1, null, { timeout: 30_000 });
    await open(c, '/home');
    await c.getByRole('button', { name: 'Rejoin here' }).click();
    await live(c);
    await a.waitForFunction(() => document.querySelectorAll('[data-tile="here"]').length === 2);
    return { back: true };
  });

  await check('P-5', 'Leaving the Pod during a meeting: out of the room at once, even with a token still valid, and no way back', async () => {
    const mine = await post(b, `/api/calls/${meeting}/join`);
    const me = mine.body.meeting.people.find((p) => p.isMe).participantId;
    must(await api[1].rpc('leave_pod', { p_pod: pod })); // straight at the database: the app is not even asked
    await over(b);
    await until('their place to be removed', async () => !(await inRoom(meeting)).includes(me), 20_000);
    const [j, still] = [await post(b, `/api/calls/${meeting}/join`), (await inRoom(meeting)).length];
    const page = await b.goto(SITE + tab);
    return { 'join 404': j.status === 404, 'page 404': page.status() === 404, 'others stay': still === 2 };
  });

  await check('P-6', 'The Founder ends it for everyone: history, who came (no minutes per person), a follow-up task', async () => {
    await a.getByRole('button', { name: 'End for all' }).click();
    await Promise.all([over(a), over(c)]);
    const empty = await until('the room to close', async () => (await inRoom(meeting)).length === 0);
    await open(a, tab);
    const past = await a.locator('[data-past-meetings] > li').first().textContent();
    await a.getByRole('button', { name: /^Add a follow-up task/ }).first().click();
    const form = a.locator('[data-follow-up]');
    await form.getByRole('textbox', { name: /^Task/ }).fill('Write up the decision');
    await form.getByRole('button', { name: 'Add task' }).click();
    await a.waitForFunction(() => document.querySelector('[data-past-meetings]')?.textContent?.includes('Write up the decision'));
    await shot(a, 'pod-history');
    await open(a, `/pods/${pod}?tab=tasks`);
    return { empty, 'who came': /Came: You, .*A former member/.test(past), past: past.slice(0, 160), 'on the Tasks tab': /Write up the decision/.test(await a.textContent('main')) };
  });

  await check('P-7', 'Plan a meeting in the member’s time zone; wrong entries are explained; the invited member answers', async () => {
    await open(a, tab);
    await a.getByRole('button', { name: 'Plan a meeting' }).click();
    const form = a.locator('[data-plan-meeting]');
    await form.getByRole('textbox', { name: /^Title/ }).fill('Weekly review');
    await form.getByLabel(/^Date/).fill('2020-01-01');
    await form.getByLabel(/^Time/).fill('09:30');
    await form.getByRole('button', { name: 'Plan the meeting' }).click();
    const wrong = await form.getByText('Choose a time at least 5 minutes from now.').isVisible().catch(() => false) || await form.getByText('Choose a time at least 5 minutes from now.').waitFor().then(() => true);
    const kept = await form.getByRole('textbox', { name: /^Title/ }).inputValue();
    const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await form.getByLabel(/^Date/).fill(day);
    await shot(a, 'pod-plan-form');
    const ax = await axe(a);
    await form.getByRole('button', { name: 'Plan the meeting' }).click();
    await a.waitForSelector('[data-planned-meetings]');
    const m = (await all()).upcoming[0];
    await open(c, tab);
    await c.getByRole('button', { name: /^I’m coming/ }).tap();
    await c.getByText('(you): Coming').waitFor();
    await shot(c, 'pod-planned-phone');
    return { wrong, 'text kept': kept === 'Weekly review', '09:30 in Lagos': new Date(m.scheduled_for).toISOString() === `${day}T08:30:00.000Z`, answered: true, axe: ax, 'no cancel for others': (await c.getByRole('button', { name: /^Cancel meeting/ }).count()) === 0 };
  });

  await check('P-8', 'Cancel a planned meeting after confirming; it stays in the history as cancelled', async () => {
    await open(a, tab);
    await a.getByRole('button', { name: /^Cancel meeting/ }).click();
    await a.locator('dialog[open]').getByRole('button', { name: 'Cancel the meeting' }).click();
    await a.waitForFunction(() => document.querySelector('[data-past-meetings]')?.textContent?.includes('Cancelled'));
    return { planned: (await all()).upcoming.length === 0 };
  });

  await check('P-9', 'Signing out during a meeting leaves it', async () => {
    await open(c, tab);
    await c.getByRole('button', { name: 'Start an audio meeting' }).tap();
    await live(c);
    const id = (await all()).live.meeting_id;
    await c.getByRole('button', { name: 'Back to Ceempod' }).tap();
    await c.locator('header button').first().tap();
    await c.getByRole('button', { name: /Sign out/ }).tap();
    await until('them to be out of the room', async () => (await inRoom(id)).length === 0, 15_000);
    return { left: true };
  });
}

const wanted = process.argv.slice(2).filter((p) => p in PARTS);
for (const part of wanted.length ? wanted : Object.keys(PARTS)) await runPart(part);
process.exit(process.exitCode ?? 0);
