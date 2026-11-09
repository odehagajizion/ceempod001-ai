import { NextResponse, type NextRequest } from 'next/server';
import { otpLinkType, safeNext } from '@/lib/auth/policy';
import { createAuthClient } from '@/lib/supabase/server';

/**
 * Where email links land (confirm sign-up, reset password). Accepts either a PKCE `code` or a
 * `token_hash` + `type`, turns it into a session cookie, and continues to the safe `next` path.
 * Any failure (expired, used, tampered, or an error from the auth service) goes to sign-in with a fixed
 * notice; nothing from the query string is shown.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get('next'));
  const supabase = await createAuthClient();
  let ok = false;
  if (supabase) {
    const code = params.get('code');
    const tokenHash = params.get('token_hash');
    const type = otpLinkType(params.get('type'));
    if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
    else if (tokenHash && type)
      ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }
  const to = ok ? next : '/sign-in?reason=link-expired';
  return NextResponse.redirect(new URL(to, request.url));
}
