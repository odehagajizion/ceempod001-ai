import type { NextRequest } from 'next/server';
import { turnstileSiteKey } from '@/lib/auth/config';
import { paystackConfig } from '@/lib/payments/paystack';
import { buildCsp, createNonce } from '@/lib/security/csp';
import { updateSession } from '@/lib/supabase/proxy';

/**
 * Runs before every page request.
 * 1. Content-Security-Policy (K): a fresh nonce per request. Next.js reads it from the request's CSP header and puts
 *    it on its own scripts and styles; the same policy goes on the response. Pages are rendered per request
 *    (app/layout.tsx), so every page gets its nonce.
 * 2. Session refresh and optimistic sign-in redirects (batch C1). Access checks live in lib/viewer.ts.
 */
export async function proxy(request: NextRequest) {
  const csp = buildCsp({
    nonce: createNonce(),
    development: process.env.NODE_ENV === 'development',
    https: (process.env.SITE_URL ?? '').startsWith('https://'),
    captcha: turnstileSiteKey() !== null,
    checkoutOrigin: paystackConfig()?.checkoutOrigin,
  });
  // Set before updateSession builds its responses, so they forward these request headers to rendering.
  request.headers.set('content-security-policy', csp);
  const response = await updateSession(request);
  response.headers.set('content-security-policy', csp);
  return response;
}

export const config = {
  // Pages and route handlers only: not build assets, fonts or images.
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|txt|xml)$).*)',
  ],
};
