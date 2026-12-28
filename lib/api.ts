import 'server-only';
import { authConfig } from '@/lib/auth/config';

/**
 * For the few addresses that the app's own scripts call directly (voice files, calls). Pages use server actions, which
 * Next.js guards against other sites; these addresses make the same check themselves.
 */
export const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } });
export const problem = (status: number, message: string) => json(status, { error: message });

export const SIGN_IN = 'Your session has ended. Sign in again.';
export const LATER = 'That did not work. Try again shortly.';

/** True when a request that changes something comes from this site's own pages. Session cookies are SameSite=Lax too. */
export function fromThisSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = request.headers.get('origin');
  return !!origin && origin === authConfig()?.siteUrl;
}
