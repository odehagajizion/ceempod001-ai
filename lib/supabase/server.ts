import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { AUTH_COOKIE_OPTIONS, authConfig } from '@/lib/auth/config';

/**
 * A Supabase client for one server request (Server Components, Server Actions, Route Handlers), using the
 * publishable key and the request's session cookies. Never shared between requests, never privileged.
 * Returns null when authentication is not configured.
 */
export async function createAuthClient() {
  // Read the cookies first, even when auth is not configured: this marks every page that checks the
  // session as rendered per request, so a page is never built once and served to everyone.
  const store = await cookies();
  const config = authConfig();
  if (!config) return null;
  return createServerClient(config.url, config.key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. proxy.ts refreshes the session on every request instead.
        }
      },
    },
  });
}
