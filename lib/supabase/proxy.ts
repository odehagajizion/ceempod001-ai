import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE, AUTH_COOKIE_OPTIONS, authConfig } from '@/lib/auth/config';
import { isAuthOnlyPath, isProtectedPath, safeNext } from '@/lib/auth/policy';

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
 *   - signed in on sign-in, sign-up or forgot-password -> Home, or the safe `next`.
 * This is NOT the access check. Pages and actions check the session again in the data access layer
 * (lib/viewer.ts), so a request that skips the proxy still gets nothing.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = authConfig();
  const hadSession = request.cookies.getAll().some((c) => AUTH_COOKIE.test(c.name));
  let signedIn = false;
  let sessionEnded = false;

  if (config && hadSession) {
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions: AUTH_COOKIE_OPTIONS,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list, headers) {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          for (const [k, v] of Object.entries(headers)) response.headers.set(k, v);
        },
      },
    });
    // getUser() asks the auth service, so a revoked or expired session is not trusted from the cookie alone.
    const { data, error } = await supabase.auth.getUser();
    signedIn = !error && !!data.user;
    // Only an answer from the auth service ends a session; a network failure does not claim it did.
    sessionEnded = !signedIn && !!error && error.name !== 'AuthRetryableFetchError';
  }

  const path = request.nextUrl.pathname;
  // Without valid auth settings (including SITE_URL) no redirect is built at all: a protected page gets a
  // plain 503, so no Location can ever come from the request's URL, Host or forwarded-host headers.
  if (!config) return isProtectedPath(path) ? notConfigured() : response;
  const base = config.siteUrl;
  const redirectTo = (target: URL) => {
    const r = NextResponse.redirect(target);
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    const cache = response.headers.get('cache-control');
    if (cache) r.headers.set('cache-control', cache);
    return r;
  };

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
