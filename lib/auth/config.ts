/**
 * Auth service settings (batch C1). Read on the server at run time from two fixed names:
 *
 *   SUPABASE_URL              the project's API URL (http is accepted only for a loopback address)
 *   SUPABASE_PUBLISHABLE_KEY  the publishable (or legacy anon) key; never a secret key
 *
 * They are deliberately NOT `NEXT_PUBLIC_*`: those are copied into the build output, and the app has no
 * browser-side auth client. When either is missing or unsafe, authentication is "not configured": sign-in
 * sends nothing and every protected page redirects to /sign-in (fail closed).
 */

export interface AuthConfig {
  url: string;
  key: string;
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Rejects secret keys and any legacy JWT key whose role is not the public one. */
function publicKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return false;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8')) as {
        role?: unknown;
      };
      return payload.role === 'anon';
    } catch {
      return false;
    }
  }
  return /^[A-Za-z0-9_.-]{8,}$/.test(key);
}

export function parseAuthConfig(url: string | undefined, key: string | undefined): AuthConfig | null {
  if (!url || !key) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.username || u.password || u.search || u.hash) return null;
  if (u.protocol === 'http:' ? !LOOPBACK.has(u.hostname) : u.protocol !== 'https:') return null;
  if (!publicKey(key)) return null;
  return { url: u.origin, key };
}

export function authConfig(): AuthConfig | null {
  return parseAuthConfig(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY);
}

/**
 * Session cookies: HttpOnly (no browser code needs them), SameSite=Lax, Secure in production builds.
 * Browsers treat http://localhost as secure, so local production builds still work.
 */
export const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

/** Supabase SSR stores the session in `sb-<ref>-auth-token`, split into `.0`, `.1`… when large. */
export const AUTH_COOKIE = /^sb-[A-Za-z0-9-]+-auth-token(\.\d+)?$/;
