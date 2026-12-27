/**
 * Content-Security-Policy (K release readiness). Pure: the proxy calls it once per request with a fresh nonce.
 *
 * What the app actually loads (inventory, 23 Nov 2026): its own scripts and styles (Next.js), self-hosted fonts
 * (/fonts), its own images and one data: image (the MFA QR code), and requests to its own origin only (Supabase is
 * called from the server, never from the browser). No third-party scripts, frames, fonts or analytics, with one
 * exception (R1): when a Turnstile site key is set, the CAPTCHA's frame from challenges.cloudflare.com. Its script is
 * added by the app's own code, which 'strict-dynamic' allows, so script-src names no other site.
 *
 * Scripts: a per-request nonce with 'strict-dynamic'. Next.js reads the nonce from this header and puts it on its
 * own scripts; nothing else runs. No 'unsafe-inline', and no 'unsafe-eval' outside development (React's dev build
 * needs eval; production does not).
 *
 * Styles: the nonce covers Next.js's own <style> elements. ONE documented exception: style-src-attr
 * 'unsafe-inline', because React renders style={{…}} props as HTML style attributes (58 places in the app) and
 * nonces cannot apply to attributes. Style attributes cannot run script; removing them is a later hardening item.
 *
 * Voice notes and calls (communication upgrade): media-src blob: plays a voice note the page has just fetched from this
 * site or recorded. Only when calls are configured, connect-src also names the call provider; its library is part of the
 * app's own scripts.
 *
 * upgrade-insecure-requests only when the site is served over https (local test servers are http).
 */
export interface CspOptions {
  nonce: string;
  /** NODE_ENV === 'development': React's dev build needs eval, and the dev server a websocket. */
  development?: boolean;
  /** The site is served over https (production and previews). */
  https?: boolean;
  /** A Turnstile site key is set: allow the CAPTCHA's frame. */
  captcha?: boolean;
  /** Calls are configured: the provider's addresses (lib/calls/config.ts, callSources). Nothing else is ever added. */
  calls?: readonly string[];
}

const NONCE = /^[A-Za-z0-9+/_-]{16,}={0,2}$/;

export function buildCsp({ nonce, development = false, https = false, captcha = false, calls = [] }: CspOptions): string {
  if (!NONCE.test(nonce)) throw new Error('invalid CSP nonce');
  const directives: [string, ...string[]][] = [
    ['default-src', "'self'"],
    [
      'script-src',
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    ['style-src', "'self'", `'nonce-${nonce}'`],
    ['style-src-attr', "'unsafe-inline'"],
    ['img-src', "'self'", 'data:'],
    ['font-src', "'self'"],
    ['connect-src', "'self'", ...(development ? ['ws:'] : []), ...calls],
    ['media-src', "'self'", 'blob:'],
    ['frame-src', "'none'"],
    ...(captcha ? [['frame-src', 'https://challenges.cloudflare.com'] as [string, string]] : []),
    ['object-src', "'none'"],
    ['base-uri', "'none'"],
    ['form-action', "'self'"],
    ['frame-ancestors', "'none'"],
    ['manifest-src', "'self'"],
    ['worker-src', "'self'"],
  ];
  if (https) directives.push(['upgrade-insecure-requests']);
  return directives.map((d) => d.join(' ')).join('; ');
}

/** A fresh, unguessable nonce (128 random bits, base64). */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
