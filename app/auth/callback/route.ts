import { NextResponse, type NextRequest } from 'next/server';
import { authConfig } from '@/lib/auth/config';
import { logAuthEvent } from '@/lib/auth/events';
import { safeNext } from '@/lib/auth/policy';
import { continueRegistration } from '@/lib/registration-data';
import { createAuthClient } from '@/lib/supabase/server';
import { notConfigured } from '@/lib/supabase/proxy';

/**
 * Where email links (confirm sign-up, reset password) and Google sign-in (R1) land. Accepts only a PKCE `code`, which
 * works together with the code-verifier cookie set in the browser that started, so a link cannot be used to sign
 * someone else's browser in. It becomes a session cookie, then the visit continues to the safe `next` path on this
 * site (SITE_URL), or to the last step of registration. Any failure (expired, used, tampered, cancelled, or an error
 * from the auth service) goes to sign-in with a fixed notice; nothing from the query string is shown. `via` only
 * chooses that notice: it never changes who signs in, their category or where they go.
 * A session whose email address is not confirmed is refused: the auth service's own record decides, not the provider's
 * profile. Without valid auth settings it answers 503 and redirects nowhere: the request's URL and Host headers are
 * never used as a redirect origin.
 */
export async function GET(request: NextRequest) {
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase) return notConfigured();
  const params = request.nextUrl.searchParams;
  const google = params.get('via') === 'google';
  const code = params.get('code');
  let to = google ? '/sign-in?reason=google-failed' : '/sign-in?reason=link-expired';
  const { data, error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : { data: null, error: true };
  if (!error && data?.user) {
    if (data.user.email_confirmed_at) {
      const next = safeNext(params.get('next'));
      to = next === '/reset-password' ? next : await continueRegistration(supabase, data.user, next);
    } else {
      logAuthEvent('unconfirmed-session-refused');
      await supabase.auth.signOut({ scope: 'local' });
    }
  } else if (google) logAuthEvent('google-refused');
  return NextResponse.redirect(new URL(to, config.siteUrl));
}
