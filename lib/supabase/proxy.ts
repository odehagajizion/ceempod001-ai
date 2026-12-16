import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE, AUTH_COOKIE_OPTIONS, authConfig } from '@/lib/auth/config';
import { isAuthOnlyPath, isProtectedPath, safeNext } from '@/lib/auth/policy';

type CookieWrite = { name: string; value: string; options?: { maxAge?: number } };

/** @supabase/ssr removes a cookie by writing an empty value with maxAge 0 (cookies.js, applyServerStorage). */
const isDeletion = (w: CookieWrite) => w.value === '' || w.options?.maxAge === 0;

/** Auth is not configured on this server: refuse, never redirect. Shared with the email-link callback. */
export function notConfigured() {
  return new NextResponse('Sign-in is not available on this server.', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/**
 * Runs before every page request (proxy.ts). It refreshes the session cookies when the access token has
 * expired, then makes the optimistic redirects:
 *   - signed out on a protected page -> /sign-in?next=<page> (with reason=expired when a session had existed);
 *   - signed in on sign-in, sign-up or forgot-password -> Home, or the safe `next`;
 *   - rate limited by the auth service (HTTP 429) -> the session cookies are kept, the request is not signed
 *     in, and a protected page or a form post gets a 503 with Retry-After instead of a sign-in redirect.
 * This is NOT the access check. Pages and actions check the session again in the data access layer
 * (lib/viewer.ts), so a request that skips the proxy still gets nothing.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = authConfig();
  const hadSession = request.cookies.getAll().some((c) => AUTH_COOKIE.test(c.name));
  let signedIn = false;
  let sessionEnded = false;

  let rateLimited = false;
  if (config && hadSession) {
    // Cookie writes are held back until the auth service has answered, so a rate-limited answer can be told
    // apart from a real end of the session (below).
    const writes: CookieWrite[] = [];
    const writeHeaders: Record<string, string> = {};
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions: AUTH_COOKIE_OPTIONS,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list, headers) {
          writes.push(...list);
          Object.assign(writeHeaders, headers);
        },
      },
    });
    // getUser() asks the auth service, so a revoked or expired session is not trusted from the cookie alone.
    const { data, error } = await supabase.auth.getUser();
    // Only a confirmed email address counts (R1), as in lib/viewer.ts.
    signedIn = !error && !!data.user?.email_confirmed_at;
    // HTTP 429: the auth service refused to look at the request at all, so the refresh token was neither used
    // nor revoked. auth-js still clears the session when the access token has expired; those deletions are
    // dropped here so the person stays signed in once the limit passes. Writes of new tokens (a refresh that
    // succeeded before a later call was limited) are kept. This request is still NOT signed in.
    rateLimited = !signedIn && error?.status === 429;
    // Only an answer from the auth service ends a session; a network failure or a rate limit does not.
    sessionEnded = !signedIn && !!error && !rateLimited && error.name !== 'AuthRetryableFetchError';
    const kept = rateLimited ? writes.filter((w) => !isDeletion(w)) : writes;
    if (kept.length) {
      for (const { name, value } of kept) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of kept) response.cookies.set(name, value, options);
    }
    for (const [k, v] of Object.entries(writeHeaders)) response.headers.set(k, v);
  }

  const path = request.nextUrl.pathname;
  // Without valid auth settings (including SITE_URL) no redirect is built at all: a protected page gets a
  // plain 503, so no Location can ever come from the request's URL, Host or forwarded-host headers.
  if (!config) return isProtectedPath(path) ? notConfigured() : response;
  const base = config.siteUrl;
  const withSessionCookies = (r: NextResponse) => {
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    const cache = response.headers.get('cache-control');
    if (cache) r.headers.set('cache-control', cache);
    return r;
  };
  const redirectTo = (target: URL) => withSessionCookies(NextResponse.redirect(target));

  // Rate limited: neither signed in nor signed out. A protected page, or any form post (server actions
  // re-check the session and would otherwise clear it), gets "try again shortly" instead of a sign-in
  // redirect. Public pages are served as to a visitor who is not signed in, with the cookies left intact.
  if (rateLimited && (isProtectedPath(path) || !['GET', 'HEAD'].includes(request.method))) {
    return withSessionCookies(
      new NextResponse('Ceempod is busy right now. Please try again in a moment.', {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '30' },
      }),
    );
  }

  if (!signedIn && isProtectedPath(path)) {
    const to = new URL('/sign-in', base);
    to.searchParams.set('next', safeNext(path + request.nextUrl.search));
    if (sessionEnded) to.searchParams.set('reason', 'expired');
    return redirectTo(to);
  }
  if (signedIn && isAuthOnlyPath(path)) {
    return redirectTo(new URL(safeNext(request.nextUrl.searchParams.get('next')), base));
  }
  return response;
}
