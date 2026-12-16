// R1 registration journeys in a real browser, against the local auth stand-in with its imitated database
// (tests/auth-stub.mjs). Run `npm run build` first, then `npm run test:registration`.
//
// What this shows: the app's own behaviour (forms, server actions, callback, draft cookie, redirects, CSP). What it
// cannot show: Supabase Auth's OAuth state and identity linking, Google, Cloudflare, or any database rule. Those are
// pgTAP (270_registration.test.sql) and the manual checklist in docs/phase2/R1_REGISTRATION_REPORT.md.
import { fillName, launch, newPage, open, startServer, testPassword, tickDeclarations, VIEWPORTS } from './lib.mjs';

let passed = 0;
const failures = [];
function check(ok, name, detail = '') {
  if (ok) passed += 1;
  else failures.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` :: ${String(detail).slice(0, 300)}`}`);
}
const rand = () => Math.random().toString(36).slice(2, 10);
const at = (page) => new URL(page.url()).pathname;
const status = async (page) => ((await page.textContent('main')) ?? '').replace(/\s+/g, ' ');
const browser = await launch();
const visitor = () => newPage(browser, VIEWPORTS.desktop, { signedIn: false });
async function submit(page, form = 'form') {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST'),
    page.click(`${form} button[type="submit"]`),
  ]);
  await page.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'));
  await page.waitForLoadState('networkidle');
}
/** For a submission that leaves the page. */
const arrives = (page, path) => page.waitForURL((u) => u.pathname === path, { timeout: 10000 }).catch(() => {});
const ORG = { orgName: 'Example Works', fullName: 'Ada Example', orgPosition: 'Programme lead', orgWebsite: 'https://example.org', orgDescription: 'We run practical projects.\nIn two cities.' };
async function fillOrganisation(page) {
  for (const [k, v] of Object.entries(ORG)) await page.fill(`#reg-${k}`, v);
  await page.selectOption('#reg-orgCategory', 'ngo');
}
async function signUp(page, base, as, email, password = testPassword()) {
  await open(page, `${base}/sign-up?as=${as}`);
  if (as === 'organisation') await fillOrganisation(page);
  else await fillName(page);
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', password);
  await tickDeclarations(page);
  await submit(page);
  return password;
}

// ------------------------------------------------------------------------------ email, Google, the last step
const server = await startServer(4371, { stub: { autoConfirm: false, database: true }, env: { GOOGLE_SIGN_IN: 'on' } });
const { stub, url: base } = server;
try {
  {
    const page = await visitor();
    await open(page, base + '/sign-up');
    check((await page.textContent('h1')) === 'Welcome to Ceempod' && (await status(page)).includes('How would you like to join?'), 'entry: Welcome to Ceempod, How would you like to join?');
    const links = await page.$$eval('[data-category-choice] a', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
    check(JSON.stringify(links) === JSON.stringify([['Continue as an Individual', '/sign-up?as=individual'], ['Continue as an Organisation', '/sign-up?as=organisation']]), 'entry: two ways to join', JSON.stringify(links));
    const inside = await page.$$eval('[data-category-choice] section', (cards) => cards.every((c) => c.querySelector('a').getBoundingClientRect().right <= c.getBoundingClientRect().right));
    check(inside, 'entry: each button stays inside its card');
    check(!!(await page.$('main a[href="/sign-in"]')) && !(await page.$('form')), 'entry: a sign-in link, and no form before choosing');
    await open(page, base + '/sign-up?as=administrator');
    check(!!(await page.$('[data-category-choice]')), 'entry: an unknown category in the address shows the choice again');
    await page.close();
  }

  // Individual, by email.
  {
    const page = await visitor();
    const email = `ind-${rand()}@example.test`;
    const password = await signUp(page, base, 'individual', email);
    check((await status(page)).includes('Check your email'), 'individual: asked to confirm the email address');
    check(stub.record(email).member === null, 'individual: nothing is stored in the database before confirmation');
    const cookie = (await page.context().cookies()).find((c) => c.name === 'ceempod-registration');
    check(!!cookie?.httpOnly && cookie.sameSite === 'Lax' && !Buffer.from(cookie.value, 'base64url').toString('latin1').includes('Ada'), 'individual: what was typed waits in an HttpOnly, encrypted cookie');
    for (const p of ['/home', '/onboarding', '/register/complete', '/register/organisation', '/pods']) {
      await open(page, base + p);
      check(at(page) === '/sign-in', `unconfirmed: ${p} asks you to sign in`, page.url());
    }
    const early = await visitor();
    await open(early, base + '/sign-in');
    await early.fill('#auth-email', email);
    await early.fill('#auth-password', password);
    await submit(early);
    check((await status(early)).includes('Confirm your email address first') && at(early) === '/sign-in', 'unconfirmed: signing in is refused');
    await early.close();

    await open(page, stub.mailTo(email));
    check(at(page) === '/onboarding', 'individual: the link completes registration and goes to onboarding', page.url());
    const r = stub.record(email);
    check(r.member?.account_category === 'individual' && r.member.full_name === 'Ada Example' && r.member.declared && r.organisations.length === 0, 'individual: category, name and declarations are stored once confirmed');
    check(!(await page.context().cookies()).some((c) => c.name === 'ceempod-registration'), 'individual: the draft cookie is removed');
    await open(page, base + '/register/complete?as=organisation');
    check(at(page) !== '/register/complete' && stub.record(email).member.account_category === 'individual', 'individual: the last step cannot be opened again to change category');
    await page.close();
  }

  // Organisation, by email.
  {
    const page = await visitor();
    await open(page, base + '/sign-up?as=organisation');
    await page.click('form button[type="submit"]');
    const invalid = await page.$$eval('[aria-invalid="true"]', (els) => els.map((e) => e.id));
    check(['reg-orgName', 'reg-orgCategory', 'reg-fullName', 'reg-orgPosition', 'reg-orgDescription', 'auth-email', 'auth-password'].every((x) => invalid.includes(x)) && !invalid.includes('reg-orgWebsite'), 'organisation: every required field is flagged; the website is optional', invalid.join());
    check((await page.evaluate(() => document.activeElement?.id)) === 'reg-orgName', 'organisation: focus moves to the first problem');
    const kinds = await page.$$eval('#reg-orgCategory option', (os) => os.map((o) => o.textContent.trim()).slice(1));
    check(kinds.join('|') === 'Company / Established Business|Startup / Early-stage Venture|NGO / Development Organisation|Educational Institution|Other eligible organisation', 'organisation: the five kinds', kinds.join('|'));
    const email = `org-${rand()}@example.test`;
    await signUp(page, base, 'organisation', email);
    check(stub.record(email).organisations.length === 0, 'organisation: nothing is stored before confirmation');
    await open(page, stub.mailTo(email));
    check(at(page) === '/register/organisation' && (await status(page)).includes('Waiting for review'), 'organisation: after confirming, it is waiting for review', page.url());
    const [org] = stub.record(email).organisations;
    check(org?.status === 'pending' && org.category === 'ngo' && org.official_email === email && org.description === ORG.orgDescription, 'organisation: stored as pending, with the confirmed address as its official email', JSON.stringify(org));
    await page.close();
  }

  // A category that does not exist, posted directly (the browser's own checks skipped).
  {
    const page = await visitor();
    const email = `forged-${rand()}@example.test`;
    await open(page, base + '/sign-up?as=organisation');
    await fillOrganisation(page);
    await page.fill('#auth-email', email);
    await page.fill('#auth-password', testPassword());
    await tickDeclarations(page);
    await page.evaluate(() => {
      const s = document.querySelector('#reg-orgCategory');
      s.add(new Option('x', 'government'));
      s.value = 'government';
      const form = s.form;
      form.addEventListener('submit', (e) => e.stopPropagation(), true);
    });
    await page.click('form button[type="submit"]');
    await page.waitForLoadState('networkidle');
    check(!stub.mailTo(email) && (await status(page)).includes('Choose the kind of organisation'), 'organisation: an invalid kind is refused');
    await page.close();
  }

  // Confirming in another browser: no draft there, so the person signs in and fills in the last step.
  {
    const page = await visitor();
    const email = `moved-${rand()}@example.test`;
    const password = await signUp(page, base, 'individual', email);
    const other = await visitor();
    await open(other, stub.mailTo(email));
    check(at(other) === '/sign-in', 'another browser: the link does not sign anyone in there');
    await other.fill('#auth-email', email);
    await other.fill('#auth-password', password);
    await submit(other);
    await other.waitForURL('**/register/complete');
    check(!!(await other.$('[data-category-choice]')), 'another browser: after signing in, the app waits for the last step');
    await other.click('text=Continue as an Individual');
    await other.waitForSelector('#reg-fullName');
    await submit(other);
    check((await status(other)).includes('Some answers need another look') && stub.record(email).member.account_category === null, 'last step: refused without a name or the declarations');
    await fillName(other);
    await other.check('input[name="declare_terms"]');
    await other.check('input[name="declare_privacy"]');
    await submit(other);
    check((await status(other)).includes('Confirm that you are 18 or older') && stub.record(email).member.account_category === null, 'last step: without the 18+ declaration nothing is activated');
    check((await other.inputValue('#reg-fullName')) === 'Ada Example' && (await other.isChecked('input[name="declare_terms"]')), 'last step: a refused form keeps what was typed');
    await tickDeclarations(other);
    await submit(other);
    await arrives(other, '/onboarding');
    check(at(other) === '/onboarding' && stub.record(email).member.account_category === 'individual', 'last step: completes the registration', other.url());
    await other.close();
    await page.close();
  }

  // A draft typed for one address never completes another person's registration in the same browser.
  {
    const page = await visitor();
    await signUp(page, base, 'organisation', `first-${rand()}@example.test`);
    const second = `second-${rand()}@example.test`;
    const pw = testPassword();
    stub.createUser(second, pw);
    await open(page, base + '/sign-in');
    await page.fill('#auth-email', second);
    await page.fill('#auth-password', pw);
    await submit(page);
    await page.waitForURL('**/register/complete');
    check(!!(await page.$('[data-category-choice]')) && stub.record(second).organisations.length === 0, 'shared browser: another address’s draft is ignored');
    await page.close();
  }

  // Google.
  {
    const page = await visitor();
    const email = `g-${rand()}@example.test`;
    await open(page, base + '/sign-up?as=organisation');
    stub.nextGoogle({ email, name: 'Grace Example', metadata: { role: 'guild_lead', account_category: 'administrator' } });
    const asked = page.waitForRequest((r) => r.url().includes('/auth/v1/authorize'));
    await page.click('[data-google] button');
    const q = new URL((await asked).url()).searchParams;
    await page.waitForURL('**/register/complete');
    check(q.get('code_challenge_method') === 's256' && !!q.get('code_challenge'), 'Google: PKCE is used');
    check(!q.toString().includes('organisation') && new URL(q.get('redirect_to')).origin === base, 'Google: the category is not in the address; the way back is this site', q.get('redirect_to'));
    check((await page.getAttribute('[data-chosen-category]', 'data-chosen-category')) === 'organisation' && (await page.inputValue('#reg-fullName')) === 'Grace Example', 'Google: the chosen category and the name are suggested at the last step');
    check(stub.record(email).member.account_category === null, 'Google: nothing is activated by coming back');
    await open(page, base + '/home');
    check(at(page) === '/register/complete', 'Google: the app stays closed until the last step is done');
    await fillOrganisation(page);
    await page.fill('#reg-orgEmail', 'office@example.org');
    await tickDeclarations(page);
    await submit(page);
    await arrives(page, '/register/organisation');
    const r = stub.record(email);
    check(at(page) === '/register/organisation' && r.organisations[0]?.status === 'pending' && r.organisations[0].official_email === 'office@example.org', 'Google: an organisation is registered as pending', page.url());
    await open(page, base + '/guild');
    check(!(await status(page)).includes('Guild lead') && (await page.$$('a[href^="/guild/"]')).length === 0, 'Google: a role in the provider’s profile data gives nothing');
    await page.close();
  }
  {
    // The same address by email and by Google: one account.
    const page = await visitor();
    const email = `both-${rand()}@example.test`;
    await signUp(page, base, 'individual', email);
    await open(page, stub.mailTo(email));
    const again = await visitor();
    await open(again, base + '/sign-in');
    stub.nextGoogle({ email, name: 'Someone Else' });
    await again.click('[data-google] button');
    await again.waitForURL('**/home');
    const r = stub.record(email);
    check(r.accounts === 1 && r.providers.join() === 'email,google' && r.member.full_name === 'Ada Example', 'Google and email with one address: the same account, unchanged');
    await again.close();
    await page.close();
  }
  for (const [label, answer] of [['cancelled', { error: 'access_denied' }], ['failed', { error: 'server_error' }]]) {
    const page = await visitor();
    await open(page, base + '/sign-in');
    stub.nextGoogle(answer);
    await page.click('[data-google] button');
    await page.waitForURL('**/sign-in?reason=google-failed');
    check((await status(page)).includes('did not finish') && !(await page.content()).includes('TEXT-FROM-THE-PROVIDER'), `Google ${label}: a plain message, never the provider’s text`);
    await page.close();
  }
  {
    const page = await visitor();
    const email = `unv-${rand()}@example.test`;
    await open(page, base + '/sign-up?as=individual');
    stub.nextGoogle({ email, name: 'X', verified: false, metadata: { email_verified: true } });
    await page.click('[data-google] button');
    await page.waitForURL('**/sign-in?reason=google-failed');
    await open(page, base + '/home');
    check(at(page) === '/sign-in', 'Google: an unverified address gets no session, whatever its profile data says');
    const forged = await page.request.get(`${base}/auth/callback?via=google&code=made-up&next=https://evil.example/&category=organisation`, { maxRedirects: 0 });
    check(forged.headers().location === `${base}/sign-in?reason=google-failed`, 'callback: a made-up code is refused and stays on this site', forged.headers().location);
    await page.close();
  }

  // Resend.
  {
    const page = await visitor();
    const email = `re-${rand()}@example.test`;
    await signUp(page, base, 'individual', email);
    const first = stub.mailTo(email);
    await submit(page, '[data-resend]');
    const said = await page.textContent('[data-resend-result]');
    check(stub.mailTo(email) !== first && said.includes('If this address is waiting'), 'resend: a new link, with an answer that gives nothing away', said);
    const newest = stub.mailTo(email);
    await open(page, newest);
    check(at(page) === '/onboarding' && stub.record(email).member?.account_category === 'individual', 'resend: the new link completes the registration', page.url());
    await page.close();

    const limited = await visitor();
    await signUp(limited, base, 'individual', `cap-${rand()}@example.test`);
    const answers = [];
    for (let i = 0; i < 3; i++) {
      await submit(limited, '[data-resend]');
      answers.push((await limited.textContent('[data-resend-result]')).includes('Too many attempts'));
    }
    check(JSON.stringify(answers) === '[false,false,true]', 'resend: three emails an hour for one address, sign-up included', JSON.stringify(answers));
    const known = await visitor();
    const taken = `taken-${rand()}@example.test`;
    stub.createUser(taken, testPassword());
    await signUp(known, base, 'individual', taken);
    await submit(known, '[data-resend]');
    check((await known.textContent('[data-resend-result]')).includes('If this address is waiting'), 'resend: an address that already has an account gets the same answer, and no email');
    check(stub.mailTo(taken) === null, 'resend: nothing is sent to an address that is already confirmed');
    await known.close();
    await limited.close();
  }
} catch (e) {
  check(false, 'the journeys ran to the end', e.stack);
} finally {
  server.stop();
}

// ----------------------------------------------------------------------------------------------- CAPTCHA
// The real Cloudflare script is never loaded: a small stand-in is served at its address, so the page's CSP, the form
// field and the reset are exercised. Whether a token is genuine is Supabase's and Cloudflare's answer, not tested here.
const guarded = await startServer(4372, { stub: { autoConfirm: false, database: true, captcha: true }, env: { TURNSTILE_SITE_KEY: 'test_site_key_0000' } });
try {
  const FAKE = (value) => `window.turnstile={n:0,render(el,o){const i=document.createElement('input');i.type='hidden';i.name='cf-turnstile-response';i.value=${JSON.stringify(value)};el.append(i);window.__site=o.sitekey;return 'w'},reset(){this.n++},remove(){}}`;
  const withCaptcha = async (value) => {
    const page = await visitor();
    await page.route('https://challenges.cloudflare.com/**', (r) => (value === null ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: FAKE(value) })));
    return page;
  };
  {
    const page = await withCaptcha('good-captcha');
    const res = await page.goto(guarded.url + '/sign-up?as=individual', { waitUntil: 'networkidle' });
    const csp = res.headers()['content-security-policy'];
    check(/frame-src https:\/\/challenges\.cloudflare\.com(;|$)/.test(csp) && !/script-src[^;]*cloudflare/.test(csp), 'CAPTCHA: the policy allows only its frame');
    check((await page.evaluate(() => window.__site)) === 'test_site_key_0000', 'CAPTCHA: the widget loads under the policy, with the site key');
    const email = `cap-${rand()}@example.test`;
    await signUp(page, guarded.url, 'individual', email);
    check((await status(page)).includes('Check your email') && !!guarded.stub.mailTo(email), 'CAPTCHA: sign-up with a token goes through');
    await page.close();
  }
  for (const [label, value] of [['a refused token', 'bad'], ['an empty token', '']]) {
    const page = await withCaptcha(value);
    const email = `bad-${rand()}@example.test`;
    await signUp(page, guarded.url, 'individual', email);
    check((await status(page)).includes('not a robot') && !guarded.stub.mailTo(email), `CAPTCHA: sign-up with ${label} is refused`);
    check((await page.evaluate(() => window.turnstile.n)) > 0, `CAPTCHA: it starts again after ${label}`);
    guarded.stub.createUser(`in-${email}`, 'a-password-for-tests-1');
    await open(page, guarded.url + '/sign-in');
    await page.fill('#auth-email', `in-${email}`);
    await page.fill('#auth-password', 'a-password-for-tests-1');
    await submit(page);
    check(at(page) === '/sign-in' && (await status(page)).includes('not a robot'), `CAPTCHA: sign-in with ${label} is refused, even with the right password`);
    await open(page, guarded.url + '/forgot-password');
    await page.fill('#reset-email', `in-${email}`);
    await submit(page);
    check((await status(page)).includes('not a robot') && !guarded.stub.mailTo(`in-${email}`), `CAPTCHA: password reset with ${label} is refused`);
    await page.close();
  }
  {
    const page = await withCaptcha(null);
    await open(page, guarded.url + '/sign-in');
    check((await status(page)).includes('The security check could not load'), 'CAPTCHA: says so when it cannot load');
    check(!(await page.$('[data-google]')), 'Google: not offered unless it is switched on');
    await page.close();
  }
} catch (e) {
  check(false, 'the CAPTCHA checks ran to the end', e.stack);
} finally {
  guarded.stop();
  await browser.close();
}

console.log(`\nRegistration: ${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log('  FAILED ' + f);
process.exit(failures.length ? 1 : 0);
