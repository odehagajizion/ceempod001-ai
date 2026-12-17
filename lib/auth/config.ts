/**
 * Auth service settings (batch C1). Read on the server at run time from fixed names:
 *
 *   SUPABASE_URL              the project's API URL (http is accepted only for a loopback address)
 *   SUPABASE_PUBLISHABLE_KEY  the publishable (or legacy anon) key; never a secret key
 *   SITE_URL                  this site's own origin, e.g. https://app.example.org. Email links (confirm
 *                             sign-up, reset password) return here. It is never taken from the request.
 *   AUTH_CLIENT_IP_HEADER     optional: the request header your host sets to the visitor's IP address
 *                             (one of CLIENT_IP_HEADERS). Only set it when the host overwrites that header,
 *                             otherwise anyone could choose their own address. Unset: no per-address limits.
 *   GOOGLE_SIGN_IN            optional: "on" shows "Continue with Google". Only set it once the Google provider is
 *                             switched on in the same Supabase project. It proves nothing about that project.
 *   TURNSTILE_SITE_KEY        optional: the public Cloudflare Turnstile site key. When set, sign-up, sign-in and the
 *                             email forms need a CAPTCHA token, which Supabase Auth checks. The SECRET key belongs in
 *                             the Supabase project's settings, never here.
 *   REGISTRATION_SECRET       optional: 32 or more random characters (lib/auth/registration-draft.ts).
 *
 * On Vercel these three are set for the Production environment only (see hostedDatabaseAllowed below).
 *
 * They are deliberately NOT `NEXT_PUBLIC_*`: those are copied into the build output, and the app has no
 * browser-side auth client. When any of the first three is missing or unsafe, authentication is "not
 * configured" (fail closed): sign-in sends nothing, and protected pages and the email-link callback answer
 * 503 with no redirect (lib/supabase/proxy.ts, app/auth/callback/route.ts).
 */

export interface AuthConfig {
  url: string;
  key: string;
  /** This site's origin, for links in emails. */
  siteUrl: string;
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

/** An https origin (or http on this machine) with nothing else: no credentials, path, query or hash. */
function parseOrigin(value: string | undefined, { pathAllowed }: { pathAllowed: boolean }): string | null {
  if (!value) return null;
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.username || u.password || u.search || u.hash) return null;
  if (!pathAllowed && u.pathname !== '/') return null;
  if (u.protocol === 'http:' ? !LOOPBACK.has(u.hostname) : u.protocol !== 'https:') return null;
  return u.origin;
}

export function parseAuthConfig(
  url: string | undefined,
  key: string | undefined,
  site: string | undefined,
): AuthConfig | null {
  const origin = parseOrigin(url, { pathAllowed: true });
  const siteUrl = parseOrigin(site, { pathAllowed: false });
  if (!origin || !siteUrl || !key || !publicKey(key)) return null;
  return { url: origin, key, siteUrl };
}

/**
 * Preview isolation: on Vercel, only the production deployment may use a hosted database. Preview and development
 * deployments run unfinished code, so they get no auth settings even when the variables are set for them by mistake.
 * On Vercel without a known environment it refuses too. A database on this machine is always allowed, and outside
 * Vercel (local work, CI) nothing changes. VERCEL and VERCEL_ENV are Vercel's own system variables.
 */
export function hostedDatabaseAllowed(
  databaseUrl: string,
  vercel: string | undefined,
  vercelEnv: string | undefined,
): boolean {
  if (!vercel && !vercelEnv) return true;
  return vercelEnv === 'production' || LOOPBACK.has(new URL(databaseUrl).hostname);
}

/** The only place the app reads its database address, so every database connection passes the check above. */
export function authConfig(): AuthConfig | null {
  const config = parseAuthConfig(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    process.env.SITE_URL,
  );
  if (!config || !hostedDatabaseAllowed(config.url, process.env.VERCEL, process.env.VERCEL_ENV)) return null;
  return config;
}

/** Google is offered only when the operator says the provider is switched on. Off by default. */
export const googleSignInEnabled = () => process.env.GOOGLE_SIGN_IN === 'on';

/** The public Turnstile site key, or null (no CAPTCHA). A malformed value counts as unset. */
export function turnstileSiteKey(value = process.env.TURNSTILE_SITE_KEY): string | null {
  return value && /^[0-9A-Za-z_-]{10,100}$/.test(value) ? value : null;
}

/** Headers that hosting platforms set to the visitor's address. Any other name is ignored. */
export const CLIENT_IP_HEADERS = [
  'x-forwarded-for',
  'x-real-ip',
  'x-vercel-forwarded-for',
  'cf-connecting-ip',
  'fly-client-ip',
] as const;

export function clientIpHeader(): string | null {
  const name = (process.env.AUTH_CLIENT_IP_HEADER ?? '').trim().toLowerCase();
  return (CLIENT_IP_HEADERS as readonly string[]).includes(name) ? name : null;
}

/**
 * Session cookies: HttpOnly (no browser code needs them), SameSite=Lax, Secure in production builds.
 * Chromium and Firefox treat http://localhost as secure, so local production builds work there; Safari (WebKit) does not
 * send these cookies over http, so signing in to a local production build does not hold in Safari. https is unaffected.
 */
export const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

/** Supabase SSR stores the session in `sb-<ref>-auth-token`, split into `.0`, `.1`… when large. */
export const AUTH_COOKIE = /^sb-[A-Za-z0-9-]+-auth-token(\.\d+)?$/;
