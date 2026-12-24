// P1 joining fee journeys in a real browser, against local stand-ins for Supabase (tests/auth-stub.mjs) and Paystack
// (tests/paystack-stub.mjs). Run `npm run build` first, then `npm run test:payments`.
// It shows the app's behaviour. The database's rules are pgTAP's (280_joining_fee.test.sql); real Paystack has to be
// checked by hand with a Paystack test key (docs/phase2/P1_JOINING_FEE.md).
import AxeBuilder from '@axe-core/playwright';
import { randomBytes } from 'node:crypto';
import { fillName, launch, newPage, open, startServer, testPassword, tickDeclarations, VIEWPORTS } from './lib.mjs';
import { startPaystackStub } from './paystack-stub.mjs';

let passed = 0;
const failures = [];
function check(ok, name, detail = '') {
  if (ok) passed += 1;
  else failures.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` :: ${String(detail).slice(0, 300)}`}`);
}
const at = (page) => new URL(page.url()).pathname;
const text = async (page) => ((await page.textContent('main')) ?? '').replace(/\s+/g, ' ');
const arrives = (page, path) => page.waitForURL((u) => u.pathname === path, { timeout: 10000 }).catch(() => {});
const secretKey = `sk_test_${randomBytes(20).toString('hex')}`;
const signingKey = randomBytes(24).toString('hex');
const paystack = await startPaystackStub({ secretKey });
const server = await startServer(4381, {
  stub: { autoConfirm: false, database: true, joiningFee: { signingKey } },
  env: { PAYSTACK_SECRET_KEY: secretKey, PAYMENT_SIGNING_KEY: signingKey, PAYSTACK_API_URL: paystack.url },
});
const { stub, url: base } = server;
const browser = await launch();

async function join(as = 'individual') {
  const page = await newPage(browser, VIEWPORTS.desktop, { signedIn: false });
  const email = `pay-${randomBytes(4).toString('hex')}@example.test`;
  await open(page, `${base}/sign-up?as=${as}`);
  const note = ((await page.textContent('[data-fee-note]')) ?? '').replace(/\s+/g, ' ').trim();
  if (as === 'organisation') {
    const fields = { orgName: 'Example Works', orgPosition: 'Lead', orgDescription: 'Practical projects.' };
    for (const [k, v] of Object.entries(fields)) await page.fill(`#reg-${k}`, v);
    await page.selectOption('#reg-orgCategory', 'ngo');
  }
  await fillName(page);
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', testPassword());
  await tickDeclarations(page);
  await page.click('form button[type="submit"]');
  await page.waitForSelector('main [role="status"]');
  await open(page, stub.mailTo(email));
  return { page, email, note };
}
const pay = (page) => page.click('button:has-text("with Paystack")');
const toCheckout = async (page) => {
  await pay(page);
  await page.waitForSelector('#pay', { timeout: 10000 });
};
const error = (page) =>
  page.waitForSelector('main [role="alert"]', { timeout: 10000 }).then((e) => e.textContent(), () => '');
const states = (email) => stub.payments(email).map(([, x]) => x.status).sort().join();

try {
  // Pays, the ordinary way.
  {
    const { page, email, note } = await join();
    check(note.includes('Joining costs ₦2,000, paid once'), 'sign-up: the fee is shown before the form', note);
    check(at(page) === '/register/payment', 'individual: after confirming the email address, the fee comes next', page.url());
    check(
      (await page.textContent('[data-fee-amount]')) === '₦2,000' && !!(await page.$('[data-test-mode]')),
      'payment page: the amount, and that this is test mode',
    );
    check(!(await page.$('main input:not([type="hidden"])')), 'payment page: nowhere to type card details');
    check(!(await page.$('text=Check my payment')), 'payment page: nothing to check yet');
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    check(violations.length === 0, 'payment page: no accessibility violations', violations.map((v) => v.id).join());
    for (const p of ['/home', '/onboarding', '/pods', '/discover']) {
      await open(page, base + p);
      check(at(page) === '/register/payment', `unpaid: ${p} leads to the payment page`, page.url());
    }
    await open(page, `${base}/register/payment/return?reference=ceempod-${'0'.repeat(32)}&status=success`);
    check(
      at(page) === '/register/payment' && stub.payments(email).length === 0,
      'unpaid: visiting the return address achieves nothing',
      page.url(),
    );
    await toCheckout(page);
    const sent = paystack.transactions.get(stub.payments(email)[0][0]);
    check(
      sent.amount === 200000 && sent.currency === 'NGN' && sent.email === email,
      'Paystack is asked for the amount in the database, for this person',
    );
    check(sent.sent.join() === 'amount,callback_url,currency,email,reference', 'Paystack is sent nothing else', sent.sent.join());
    await page.click('#pay');
    await arrives(page, '/onboarding');
    check(at(page) === '/onboarding' && states(email) === 'paid', 'paid: on to setting up a profile', page.url());
    await open(page, `${base}/register/payment`);
    check(at(page) === '/onboarding', 'paid: the payment page is not shown again', page.url());
    await open(page, `${base}/ventures/apply`);
    check(
      (await text(page)).includes('Finish setting up first') && (await page.locator('main form').count()) === 0,
      'paid but not set up: a venture application waits for setup',
    );
    await page.close();
  }
  // Cancels, then tries again.
  {
    const { page, email } = await join();
    await toCheckout(page);
    await page.click('#cancel');
    await arrives(page, '/register/payment');
    check((await text(page)).includes('That payment was not completed'), 'cancelled: says so, and offers another try');
    await open(page, `${base}/home`);
    check(at(page) === '/register/payment', 'cancelled: still unpaid', page.url());
    await toCheckout(page);
    check(states(email) === 'replaced,started', 'trying again uses a new reference, and the first is no longer the open one', states(email));
    await page.click('#pay');
    await arrives(page, '/onboarding');
    check(at(page) === '/onboarding', 'trying again works', page.url());
    await page.close();
  }
  // Pays, but never comes back from Paystack.
  {
    const { page, email } = await join();
    await toCheckout(page);
    paystack.payElsewhere(stub.payments(email)[0][0]);
    await open(page, `${base}/register/payment`);
    await pay(page);
    await arrives(page, '/onboarding');
    check(
      at(page) === '/onboarding' && stub.payments(email).length === 1,
      'closed the page after paying: "Pay" finds the payment instead of charging again',
      page.url(),
    );
    await page.close();
    const second = await join();
    await toCheckout(second.page);
    paystack.payElsewhere(stub.payments(second.email)[0][0]);
    await open(second.page, `${base}/register/payment`);
    await second.page.click('button:has-text("Check my payment")');
    await arrives(second.page, '/onboarding');
    check(at(second.page) === '/onboarding', 'closed the page after paying: "Check my payment" finds it', second.page.url());
    await second.page.close();
  }
  // Two payment pages open, both paid.
  {
    const { page, email } = await join();
    await toCheckout(page);
    await open(page, `${base}/register/payment`);
    await toCheckout(page);
    for (const [r] of stub.payments(email)) paystack.payElsewhere(r);
    await open(page, `${base}/register/payment/return`);
    check(
      states(email) === 'duplicate,paid' && at(page) === '/onboarding',
      'paid twice: one counts, the other is marked for refund',
      states(email),
    );
    await page.close();
  }
  // Two requests at the same moment: the other one starts its payment first.
  {
    const { page, email } = await join();
    stub.startPaymentMeanwhile();
    await pay(page);
    const message = await error(page);
    check(
      message.includes('already been started') && at(page) === '/register/payment' && states(email) === 'started',
      'two requests at once: only one payment starts, and the other request is told so',
      `${message} ${states(email)}`,
    );
    await toCheckout(page);
    check(states(email) === 'replaced,started', 'two requests at once: trying again later works', states(email));
    await page.close();
  }
  // Answers that must never count as paid.
  {
    const { page, email } = await join();
    await toCheckout(page);
    paystack.payElsewhere(stub.payments(email)[0][0]);
    for (const [name, change] of [
      ['another amount', { amount: 5000 }],
      ['another currency', { currency: 'USD' }],
      ['another payment reference', { reference: `ceempod-${'1'.repeat(32)}` }],
      ['live mode while testing', { domain: 'live' }],
      ['a status Ceempod does not know', { status: 'something-new' }],
    ]) {
      paystack.setAlter((d) => ({ ...d, ...change }));
      await open(page, `${base}/register/payment/return`);
      check(
        at(page) === '/register/payment' && states(email) === 'started' && (await text(page)).includes('do not pay again'),
        `not accepted: ${name}`,
        page.url(),
      );
    }
    paystack.setAlter((d) => ({ ...d, status: 'ongoing' }));
    await open(page, `${base}/register/payment`);
    await pay(page);
    const processing = await error(page);
    check(
      processing.includes('still being processed') && stub.payments(email).length === 1,
      'still processing: no second payment starts',
      processing,
    );
    paystack.setAlter(null);
    paystack.setDown(true);
    await open(page, `${base}/register/payment`);
    await pay(page);
    const message = await error(page);
    check(
      message.includes('could not check an earlier payment') &&
        !(await text(page)).includes('PROVIDER-TEXT') &&
        stub.payments(email).length === 1,
      'Paystack down: no second payment, and its own words are never shown',
      message,
    );
    paystack.setDown(false);
    stub.setJoiningFee({ signingKey: 'a-different-key' });
    await open(page, `${base}/register/payment/return`);
    check(
      at(page) === '/register/payment' && states(email) === 'started',
      'a signature made with another key is refused, and nobody gets in',
      page.url(),
    );
    stub.setJoiningFee({ signingKey });
    await page.close();
  }
  // A payment page somewhere else; and a key that does not match the fee.
  {
    const { page } = await join();
    paystack.setCheckout('https://example.com/pay');
    await pay(page);
    check(
      (await error(page)).includes('not available') && at(page) === '/register/payment',
      'a payment page anywhere but Paystack is refused',
      page.url(),
    );
    paystack.setCheckout(null);
    stub.setJoiningFee({ mode: 'live' });
    await open(page, `${base}/register/payment`);
    check(
      (await text(page)).includes('Payments are not available') && !(await page.$('button:has-text("with Paystack")')),
      'a test key with a live fee: payments are unavailable, and nobody gets in free',
    );
    stub.setJoiningFee({ mode: 'test' });
    await page.close();
  }
  // Organisations.
  {
    const { page, email, note } = await join('organisation');
    check(note === 'Registering an organisation is free.', 'organisation: sign-up says it is free', note);
    check(
      at(page) === '/register/organisation' && stub.payments(email).length === 0,
      'organisation: registers without paying',
      page.url(),
    );
    check(
      (await text(page)).includes('you pay the individual joining fee once'),
      'organisation: told what taking part as a member costs',
    );
    await open(page, `${base}/onboarding`);
    check(at(page) === '/register/payment', 'organisation: not a way round the fee for member access', page.url());
    await open(page, `${base}/ventures/apply`);
    check(
      (await text(page)).includes('Finish setting up first') && (await page.locator('main form').count()) === 0,
      'organisation, unpaid: no venture application form',
    );
    await page.close();
  }
  // The fee switched off, as it is when the migration is applied.
  {
    stub.setJoiningFee({ required: false });
    const { page } = await join();
    check(at(page) === '/onboarding', 'fee off: nothing changes', page.url());
    await page.close();
  }
  const signedOut = await newPage(browser, VIEWPORTS.desktop, { signedIn: false });
  await open(signedOut, `${base}/register/payment/return`);
  check(at(signedOut) === '/sign-in', 'signed out: the return address asks you to sign in', signedOut.url());
  await signedOut.close();
} finally {
  await browser.close();
  server.stop();
  await paystack.stop();
}
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) console.log(failures.map((f) => ` - ${f}`).join('\n'));
process.exit(failures.length ? 1 : 0);
