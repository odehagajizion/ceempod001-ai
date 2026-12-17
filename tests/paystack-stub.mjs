// A local STAND-IN for Paystack, for tests only (P1). It is NOT Paystack: it answers the two calls the app makes
// (initialize and verify) in the documented shape, and serves a pretend payment page. 127.0.0.1 only, in memory.
// What it cannot show: Paystack's real behaviour, cards, timing or settlement. That needs a Paystack test account.
import { createServer } from 'node:http';

export async function startPaystackStub({ secretKey }) {
  const transactions = new Map(); // reference -> { amount, currency, email, callback, status, id, sent }
  let down = false;
  let checkout = null; // another address to answer with
  let alter = (d) => d; // changes what verify answers
  let nextId = 5000;
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const reference = u.pathname.split('/').pop();
    const t = transactions.get(reference);
    const back = () => {
      res.writeHead(302, { location: `${t.callback}?trxref=${reference}&reference=${reference}` });
      res.end();
    };
    // The pretend payment page.
    if (t && u.pathname.startsWith('/pay/')) {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(
        `<h1>Pretend Paystack</h1><a id="pay" href="/do/pay/${reference}">Pay</a> <a id="cancel" href="/do/cancel/${reference}">Cancel</a>`,
      );
    }
    if (t && u.pathname.startsWith('/do/pay/')) {
      Object.assign(t, { status: 'success', id: (nextId += 1) });
      return back();
    }
    if (t && u.pathname.startsWith('/do/cancel/')) return back();
    // The API.
    if (down) return json(503, { status: false, message: 'PROVIDER-TEXT' });
    if (req.headers.authorization !== `Bearer ${secretKey}`) return json(401, { status: false, message: 'Invalid key' });
    if (u.pathname === '/transaction/initialize' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const b = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (transactions.has(b.reference)) return json(400, { status: false, message: 'Duplicate Transaction Reference' });
      transactions.set(b.reference, {
        amount: b.amount,
        currency: b.currency,
        email: b.email,
        callback: b.callback_url,
        status: 'abandoned',
        sent: Object.keys(b).sort(),
      });
      const url = checkout ?? `http://127.0.0.1:${server.address().port}/pay/${b.reference}`;
      return json(200, { status: true, message: 'ok', data: { authorization_url: url, access_code: 'x', reference: b.reference } });
    }
    if (u.pathname.startsWith('/transaction/verify/')) {
      if (!t) return json(400, { status: false, message: 'Transaction reference not found.' });
      const data = {
        id: t.id ?? 1,
        domain: 'test',
        status: t.status,
        reference,
        amount: t.amount,
        currency: t.currency,
        paid_at: t.status === 'success' ? new Date().toISOString() : null,
      };
      return json(200, { status: true, message: 'Verification successful', data: alter(data) });
    }
    return json(404, { status: false });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    transactions,
    setDown(on) { down = on; },
    setCheckout(url) { checkout = url; },
    setAlter(fn) { alter = fn ?? ((d) => d); },
    /** Someone pays without ever coming back to Ceempod. */
    payElsewhere(reference) {
      Object.assign(transactions.get(reference), { status: 'success', id: (nextId += 1) });
    },
    stop: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }),
  };
}
