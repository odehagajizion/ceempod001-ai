import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '@/lib/auth/config';
import { safeNext } from '@/lib/auth/policy';
import { createAuthClient } from '@/lib/supabase/server';
import { notConfigured } from '@/lib/supabase/proxy';

/**
 * Where email links land (confirm sign-up, reset password). Accepts only a PKCE `code`, which works
 * together with the code-verifier cookie set in the browser that asked for the email, so a link cannot be
 * used to sign someone else's browser in. It becomes a session cookie, then the visit continues to the safe
 * `next` path on this site (SITE_URL). Any failure (expired, used, tampered, or an error from the auth
 * service) goes to sign-in with a fixed notice; nothing from the query string is shown.
 * Without valid auth settings it answers 503 and redirects nowhere: the request's URL and Host headers are
 * never used as a redirect origin.
 */
export async function GET(request: NextRequest) {
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase) return notConfigured();
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const ok = !!code && !(await supabase.auth.exchangeCodeForSession(code)).error;
  const to = ok ? safeNext(params.get('next')) : '/sign-in?reason=link-expired';
  return NextResponse.redirect(new URL(to, config.siteUrl));
}
