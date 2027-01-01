// A local STAND-IN for the Supabase Auth HTTP API, for tests only (batch C1).
//
// It is NOT Supabase Auth. It implements just the endpoints @supabase/supabase-js calls for email and
// password accounts, with the same request and response shapes and error codes, so the app's real auth code
// (proxy, server actions, callback route) can be exercised end to end without Docker and without any hosted
// project. It binds to 127.0.0.1 only, keeps everything in memory and forgets it on exit.
//
// What it cannot show: real password hashing, real JWT signing, real email delivery, real rate-limit
// thresholds, the redirect allow-list, or any database behaviour. Those need the local Supabase stack
// (blocked: Docker unavailable). Its `amr` claim imitates Supabase Auth's record of how a session started
// ("recovery" for a reset link); that the real service writes it the same way is not verified here.
//
// Test controls (not part of the Auth API): GET /__stub/mail?to=<email> returns the last link "sent" to that
// address; POST /__stub/revoke?email=<email> ends every session for that account; GET /__stub/log lists
// the requests received (method and path only).
// An address starting with "limited" always gets HTTP 429, to exercise the rate-limit message.
// rateLimitRefresh(email, true) makes token refreshes for that account get HTTP 429 (over_request_rate_limit),
// as Supabase Auth answers when its per-IP refresh limit is reached; the refresh token is left untouched.
//
// R1 additions, all off unless asked for:
//   captcha: true    sign-up, password sign-in, reset and resend need the token 'good-captcha' (single use is not
//                    imitated), else HTTP 400 captcha_failed, as Supabase Auth answers.
//   database: true   the few data calls registration makes: the caller's own `members` and
//                    `organisation_registrations` rows, get_my_policy_status and complete_registration. It imitates the
//                    answers only. The real rules are tested by pgTAP (270_registration.test.sql).
//   joiningFee: {...}  P1: imitates the joining fee functions, for `database: true`: { signingKey, amountKobo }.
//                    setJoiningFee(change) alters it. The real rules are pgTAP's (280).
//   /authorize       "Google": nextGoogle() decides who comes back, or what goes wrong.
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const b64u = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const token = () => randomBytes(24).toString('base64url');

export async function startAuthStub({ autoConfirm: autoConfirmAtStart = true, accessTtl = 3600, reuseInterval = 10, captcha = false, database = false, joiningFee = null } = {}) {
  // autoConfirm on: sign-up returns a session at once (email confirmation off). Off (Supabase's default):
  // sign-up sends a confirmation link, and an address that already has an account gets the same answer.
  let autoConfirm = autoConfirmAtStart;
  const refreshLimited = new Set(); // user ids whose token refreshes get HTTP 429
  const holds = new Map(); // email -> { arrived, gate }: the next wrong-password answer is held (test control)
  const emailInterval = new Set(); // addresses inside Supabase's per-account email interval (max_frequency)
  const users = new Map(); // email -> user record
  const access = new Map(); // access token -> { userId, sessionId, exp }
  const refresh = new Map(); // refresh token -> { userId, sessionId, used }
  const sessions = new Map(); // live session id -> { userId, amr }  (amr: how the session was started)
  const flows = new Map(); // one-time email token -> { userId, challenge, method, type, redirectTo }
  const codes = new Map(); // PKCE auth code -> { userId, challenge, method, type }
  const mail = new Map(); // email -> last link
  const log = [];
  let google = null; // what the next "Google" visit answers (test control)
  const members = new Map(); // user id -> { account_category, full_name, declared }
  const organisations = []; // { member_id, ... }
  const payments = new Map(); // reference -> { member_id, amount_kobo, status, provider_id }
  let startsMeanwhile = false;
  let fee = joiningFee && { required: true, mode: 'test', amountKobo: 200000, ...joiningFee };
  const memberOf = (u) => {
    if (!members.has(u.id)) members.set(u.id, { account_category: null, full_name: null, declared: false });
    return members.get(u.id);
  };

  const userJson = (u) => ({
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.confirmed ? u.createdAt : null,
    app_metadata: { provider: u.providers?.[0] ?? 'email', providers: u.providers ?? ['email'] },
    user_metadata: u.metadata ?? {},
    identities: (u.providers ?? ['email']).map((provider) => ({ id: u.id, user_id: u.id, provider, identity_data: { email: u.email } })),
    created_at: u.createdAt,
    updated_at: u.createdAt,
  });
  const byId = (id) => [...users.values()].find((u) => u.id === id);

  // Like Supabase Auth, the token's `amr` claim records how the session was started (password, otp,
  // recovery) and when; a refreshed token keeps the original record.
  function issue(u, { sessionId = randomUUID(), method } = {}) {
    const now = Math.floor(Date.now() / 1000);
    if (!sessions.has(sessionId)) sessions.set(sessionId, { userId: u.id, amr: [{ method, timestamp: now }] });
    const { amr } = sessions.get(sessionId);
    const exp = now + (u.accessTtl ?? accessTtl);
    const payload = { sub: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, session_id: sessionId, amr, iat: now, exp };
    const at = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.${token()}`;
    const rt = token();
    access.set(at, { userId: u.id, sessionId, exp });
    refresh.set(rt, { userId: u.id, sessionId, usedAt: 0 });
    return { access_token: at, token_type: 'bearer', expires_in: exp - now, expires_at: exp, refresh_token: rt, user: userJson(u) };
  }

  function bearer(req) {
    const t = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
    const a = t && access.get(t);
    if (!a) return { error: [403, 'bad_jwt', 'invalid JWT'] };
    if (!sessions.has(a.sessionId)) return { error: [403, 'session_not_found', 'Session not found'] };
    if (a.exp < Date.now() / 1000) return { error: [403, 'bad_jwt', 'token is expired'] };
    return { user: byId(a.userId), sessionId: a.sessionId };
  }

  const pkceOk = (verifier, challenge, method) =>
    method === 's256' || method === 'S256'
      ? createHash('sha256').update(verifier).digest('base64url') === challenge
      : verifier === challenge;

  // "Sends" an email link: kept for the test to read (GET /__stub/mail or mailTo). Real Supabase Auth only
  // redirects to addresses on its allow-list; this stand-in follows any redirect_to, so the app's own
  // choice of address is what the tests check.
  function sendLink(req, user, type, b, redirectTo) {
    const t = token();
    flows.set(t, { userId: user.id, challenge: b.code_challenge, method: b.code_challenge_method, type, redirectTo });
    mail.set(user.email, `http://${req.headers.host}/auth/v1/verify?token=${t}&type=${type}&redirect_to=${encodeURIComponent(redirectTo)}`);
  }

  async function body(req) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
  }

  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const grant = u.searchParams.get('grant_type');
    log.push(`${req.method} ${u.pathname}${grant ? `?grant_type=${grant}` : ''}`);
    const send = (status, json, extra = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01', ...extra });
      res.end(json === undefined ? '' : JSON.stringify(json));
    };
    const fail = (status, code, msg) => send(status, { code, error_code: code, msg });
    const p = u.pathname;
    const b = req.method === 'POST' || req.method === 'PUT' ? await body(req) : {};
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    if (
      captcha &&
      (['/auth/v1/signup', '/auth/v1/recover', '/auth/v1/resend'].includes(p) || (p === '/auth/v1/token' && grant === 'password')) &&
      b.gotrue_meta_security?.captcha_token !== 'good-captcha'
    )
      return fail(400, 'captcha_failed', 'captcha protection: request disallowed');
    if (email.startsWith('limited')) return fail(429, 'over_request_rate_limit', 'Request rate limit reached');
    // Like Supabase Auth's max_frequency: an email to an EXISTING account within the interval is refused with
    // 429 over_email_send_rate_limit (an unknown address never gets this answer).
    if ((p === '/auth/v1/signup' || p === '/auth/v1/recover') && emailInterval.has(email) && users.has(email))
      return fail(429, 'over_email_send_rate_limit', 'For security purposes, you can only request this after 60 seconds.');

    // ---- test controls
    if (p === '/__stub/mail') return send(200, mail.get((u.searchParams.get('to') || '').toLowerCase()) ?? null);
    if (p === '/__stub/log') return send(200, log);
    if (p === '/__stub/revoke' && req.method === 'POST') {
      const target = users.get((u.searchParams.get('email') || '').toLowerCase());
      for (const [, r] of refresh) if (target && r.userId === target.id) sessions.delete(r.sessionId);
      return send(200, { ok: !!target });
    }

    // ---- data calls registration makes (database: true)
    if (database && p.startsWith('/rest/v1/')) {
      const a = bearer(req);
      if (a.error) return fail(...a.error);
      const me = a.user;
      const own = (column) => u.searchParams.get(column) === `eq.${me.id}`;
      const row = (r) => ((req.headers.accept || '').includes('vnd.pgrst.object') ? (r ? send(200, r) : send(406, { code: 'PGRST116', message: 'no rows' })) : send(200, r ? [r] : []));
      if (p === '/rest/v1/members' && own('id')) {
        if (!me.confirmed) return row(null);
        return row({ account_category: memberOf(me).account_category, onboarding_completed_at: null, closing_at: null, time_zone: null });
      }
      if (p === '/rest/v1/organisation_registrations' && own('member_id')) return row(organisations.find((o) => o.member_id === me.id));
      if (p === '/rest/v1/role_assignments') return send(200, []);
      if (p === '/rest/v1/rpc/get_my_policy_status') return send(200, { open: true, pending: memberOf(me).declared ? [] : ['terms', 'privacy', 'age_eligibility'], history: [] });
      if (fee && p.startsWith('/rest/v1/rpc/') && p.includes('joining')) {
        const mine = [...payments].filter(([, x]) => x.member_id === me.id);
        const paid = mine.some(([, x]) => x.status === 'paid');
        const asked = { amount_kobo: fee.amountKobo, currency: 'NGN', mode: fee.mode };
        if (p.endsWith('/get_my_joining_fee')) {
          const open = mine.filter(([, x]) => ['started', 'replaced'].includes(x.status)).map(([r]) => r).reverse();
          return send(200, { required: fee.required, paid, ...asked, open });
        }
        if (p.endsWith('/start_joining_payment')) {
          if (!fee.required || paid) return send(400, { code: '55000', message: 'there is nothing to pay' });
          const add = () => {
            const reference = `ceempod-${randomBytes(16).toString('hex')}`;
            payments.set(reference, { member_id: me.id, amount_kobo: fee.amountKobo, status: 'started' });
            return reference;
          };
          if (startsMeanwhile) add();
          startsMeanwhile = false;
          const unfinished = [...payments].filter(([, x]) => x.member_id === me.id && x.status === 'started');
          if (unfinished.some(([r]) => !(b.p_checked ?? []).includes(r)))
            return send(500, { code: '55006', message: 'another payment has already been started' });
          for (const [, x] of unfinished) x.status = 'replaced';
          const reference = add();
          return send(200, { reference, ...asked });
        }
        const facts = ['v1', b.p_reference, b.p_amount_kobo, b.p_currency, b.p_mode, b.p_provider_id, b.p_paid_at].join('|');
        if (b.p_signature !== createHmac('sha256', fee.signingKey).update(facts).digest('hex'))
          return send(403, { code: '42501', message: 'this payment is not confirmed' });
        const x = payments.get(b.p_reference);
        if (x?.member_id !== me.id) return send(404, { code: 'P0002', message: 'no such payment' });
        if (x.amount_kobo !== b.p_amount_kobo || b.p_mode !== fee.mode)
          return send(400, { code: '22023', message: 'the payment does not match what was asked for' });
        if (['started', 'replaced'].includes(x.status)) Object.assign(x, { status: paid ? 'duplicate' : 'paid', provider_id: b.p_provider_id });
        return send(200, x.status);
      }
      if (p === '/rest/v1/rpc/complete_registration') {
        const m = memberOf(me);
        if (m.account_category) return send(200, m.account_category);
        if (!me.confirmed) return send(403, { code: '42501', message: 'confirm your email address first' });
        if (!(b.p_age_18_plus && b.p_terms_agreed && b.p_privacy_acknowledged)) return send(400, { code: '22023', message: 'every declaration must be ticked' });
        if (b.p_terms_version !== '0.1') return send(400, { code: '22023', message: 'a policy changed since the page was shown' });
        Object.assign(m, { account_category: b.p_category, full_name: b.p_full_name, declared: true });
        if (b.p_category === 'organisation')
          organisations.push({ member_id: me.id, ...b.p_organisation, status: 'pending', submitted_at: new Date().toISOString() });
        return send(200, b.p_category);
      }
    }

    // ---- "Google" (GET /authorize): the browser comes here, then goes back to redirect_to with a code or an error.
    if (p === '/auth/v1/authorize' && req.method === 'GET') {
      const to = new URL(u.searchParams.get('redirect_to'));
      const g = google;
      google = null;
      if (u.searchParams.get('provider') !== 'google' || !g || g.error) {
        to.searchParams.set('error', g?.error ?? 'server_error');
        to.searchParams.set('error_description', 'TEXT-FROM-THE-PROVIDER');
      } else {
        // Like Supabase Auth: one user per address; an existing account gets the identity, an unconfirmed one is
        // confirmed by a provider that vouches for the address.
        let user = users.get(g.email);
        if (!user) {
          user = { id: randomUUID(), email: g.email, password: null, confirmed: false, createdAt: new Date().toISOString(), providers: [] };
          users.set(g.email, user);
        }
        user.providers = [...new Set([...(user.providers ?? ['email']), 'google'])];
        user.metadata = { full_name: g.name, ...g.metadata };
        if (g.verified !== false) user.confirmed = true;
        const code = token();
        codes.set(code, { userId: user.id, challenge: u.searchParams.get('code_challenge'), method: u.searchParams.get('code_challenge_method'), type: 'oauth' });
        to.searchParams.set('code', code);
      }
      res.writeHead(302, { location: to.toString() });
      return res.end();
    }

    // ---- Auth API
    if (p === '/auth/v1/resend' && req.method === 'POST') {
      const user = users.get(email);
      if (user && emailInterval.has(email)) return fail(429, 'over_email_send_rate_limit', 'For security purposes, you can only request this after 60 seconds.');
      if (user && !user.confirmed) sendLink(req, user, 'signup', b, u.searchParams.get('redirect_to') || '');
      return send(200, {});
    }
    if (p === '/auth/v1/signup' && req.method === 'POST') {
      if (!email || typeof b.password !== 'string') return fail(400, 'validation_failed', 'missing');
      if (b.password.length < 6) return send(422, { code: 'weak_password', msg: 'weak', weak_password: { reasons: ['length'] } });
      if (users.has(email)) {
        if (autoConfirm) return fail(422, 'user_already_exists', 'User already registered');
        // Email confirmation on: Supabase Auth answers with an obfuscated user and sends nothing.
        return send(200, { ...userJson({ ...users.get(email), id: randomUUID(), confirmed: false }), identities: [] });
      }
      const user = { id: randomUUID(), email, password: b.password, confirmed: autoConfirm, createdAt: new Date().toISOString() };
      users.set(email, user);
      if (autoConfirm) return send(200, issue(user, { method: 'password' }));
      sendLink(req, user, 'signup', b, u.searchParams.get('redirect_to') || '');
      return send(200, userJson(user));
    }
    if (p === '/auth/v1/token' && req.method === 'POST') {
      const grant = u.searchParams.get('grant_type');
      if (grant === 'password') {
        const user = users.get(email);
        if (!user || user.password !== b.password) {
          // A held answer (holdNextWrongPassword): tell the test it has arrived, then wait to be let go.
          const hold = holds.get(email);
          if (hold) {
            holds.delete(email);
            hold.arrived();
            await hold.gate;
          }
          return fail(400, 'invalid_credentials', 'Invalid login credentials');
        }
        if (!user.confirmed) return fail(400, 'email_not_confirmed', 'Email not confirmed');
        return send(200, issue(user, { method: 'password' }));
      }
      if (grant === 'refresh_token') {
        const r = refresh.get(b.refresh_token);
        // Rate limited: refused before the token is looked at, so it is neither used nor revoked.
        if (r && refreshLimited.has(r.userId)) return fail(429, 'over_request_rate_limit', 'Request rate limit reached');
        // Like refresh_token_reuse_interval in supabase/config.toml: a used token still works for a few seconds,
        // so parallel requests that refresh at the same moment do not sign the person out.
        const stale = r && r.usedAt && Date.now() - r.usedAt > reuseInterval * 1000;
        if (!r || stale || !sessions.has(r.sessionId)) return fail(400, 'refresh_token_not_found', 'Invalid Refresh Token');
        r.usedAt ||= Date.now();
        return send(200, issue(byId(r.userId), { sessionId: r.sessionId }));
      }
      if (grant === 'pkce') {
        const c = codes.get(b.auth_code);
        codes.delete(b.auth_code);
        if (!c || !pkceOk(String(b.code_verifier || ''), c.challenge, c.method)) return fail(400, 'bad_code_verifier', 'invalid flow');
        return send(200, issue(byId(c.userId), { method: c.type === 'recovery' ? 'recovery' : 'otp' }));
      }
      return fail(400, 'unsupported_grant_type', 'unsupported');
    }
    if (p === '/auth/v1/user' && req.method === 'GET') {
      const a = bearer(req);
      return a.error ? fail(...a.error) : send(200, userJson(a.user));
    }
    if (p === '/auth/v1/user' && req.method === 'PUT') {
      const a = bearer(req);
      if (a.error) return fail(...a.error);
      if (typeof b.password === 'string') {
        if (b.password === a.user.password) return fail(422, 'same_password', 'same password');
        if (b.password.length < 6) return send(422, { code: 'weak_password', msg: 'weak', weak_password: { reasons: ['length'] } });
        a.user.password = b.password;
      }
      return send(200, userJson(a.user));
    }
    if (p === '/auth/v1/logout' && req.method === 'POST') {
      const a = bearer(req);
      if (!a.error) {
        const scope = u.searchParams.get('scope') || 'global';
        for (const [id, sess] of sessions) {
          if (sess.userId !== a.user.id) continue;
          if (scope === 'local' ? id === a.sessionId : scope === 'others' ? id !== a.sessionId : true) sessions.delete(id);
        }
      }
      return send(204);
    }
    if (p === '/auth/v1/recover' && req.method === 'POST') {
      const user = users.get(email);
      if (user) sendLink(req, user, 'recovery', b, u.searchParams.get('redirect_to') || '');
      return send(200, {});
    }
    if (p === '/auth/v1/verify' && req.method === 'GET') {
      const f = flows.get(u.searchParams.get('token') || '');
      const to = new URL(u.searchParams.get('redirect_to') || 'http://127.0.0.1/');
      if (!f) {
        to.searchParams.set('error', 'access_denied');
        to.searchParams.set('error_code', 'otp_expired');
      } else {
        flows.delete(u.searchParams.get('token'));
        if (f.type === 'signup') byId(f.userId).confirmed = true;
        const code = token();
        codes.set(code, { userId: f.userId, challenge: f.challenge, method: f.method, type: f.type });
        to.searchParams.set('code', code);
      }
      res.writeHead(303, { location: to.toString() });
      return res.end();
    }
    return fail(404, 'not_found', 'not found');
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    /** Creates a confirmed account directly (no request through the app). */
    createUser(email, password, { accessTtl: ttl } = {}) {
      users.set(email.toLowerCase(), { id: randomUUID(), email: email.toLowerCase(), password, confirmed: true, createdAt: new Date().toISOString(), accessTtl: ttl });
    },
    /** Who comes back from the next "Google" visit: { email, name, verified, metadata }, or { error }. */
    nextGoogle(answer) { google = answer; },
    /** What the imitated database holds for an address, and how many accounts the address has. */
    record(email) {
      const all = [...users.values()].filter((x) => x.email === email.toLowerCase());
      const u = all[0];
      return { accounts: all.length, providers: u?.providers ?? ['email'], member: u ? members.get(u.id) ?? null : null, organisations: organisations.filter((o) => o.member_id === u?.id) };
    },
    /** P1: changes the imitated fee settings ({ required, mode, amountKobo, signingKey }). */
    setJoiningFee(change) { fee = { ...fee, ...change }; },
    /** P1: another request starts a payment just before the next one does (a double click, two tabs). */
    startPaymentMeanwhile() { startsMeanwhile = true; },
    /** P1: an account's payments, oldest first: [reference, { amount_kobo, status, provider_id }]. */
    payments(email) {
      const target = users.get(email.toLowerCase());
      return [...payments].filter(([, x]) => target && x.member_id === target.id);
    },
    mailTo: (email) => mail.get(email.toLowerCase()) ?? null,
    /** Switches email confirmation off (true) or on (false) for the sign-ups that follow. */
    setAutoConfirm(value) { autoConfirm = value; },
    /** Makes token refreshes for this account answer HTTP 429 (true) or work normally again (false). */
    /**
     * Holds the answer to the next wrong-password sign-in for this address. `arrived` resolves when that
     * request reaches the stand-in; it then waits until `release()` is called, and answers invalid_credentials.
     * Lets a test finish other requests while one failure is still in flight, without relying on timing.
     */
    /** Puts an existing address inside the per-account email interval (true) or takes it out (false). */
    emailIntervalFor(email, on) {
      if (on) emailInterval.add(email.toLowerCase());
      else emailInterval.delete(email.toLowerCase());
    },
    holdNextWrongPassword(email) {
      let arrived;
      let release;
      const arrival = new Promise((resolve) => { arrived = resolve; });
      const gate = new Promise((resolve) => { release = resolve; });
      holds.set(email.toLowerCase(), { arrived, gate });
      return { arrived: arrival, release };
    },
    rateLimitRefresh(email, on) {
      const target = users.get(email.toLowerCase());
      if (!target) throw new Error(`no stand-in account ${email}`);
      if (on) refreshLimited.add(target.id);
      else refreshLimited.delete(target.id);
    },
    /** The live sessions of an account. */
    sessionCount(email) {
      const target = users.get(email.toLowerCase());
      return [...sessions.values()].filter((sess) => target && sess.userId === target.id).length;
    },
    revoke(email) {
      const target = users.get(email.toLowerCase());
      for (const [, r] of refresh) if (target && r.userId === target.id) sessions.delete(r.sessionId);
    },
    requests: () => [...log],
    stop: () => new Promise((r) => server.close(r)),
  };
}
