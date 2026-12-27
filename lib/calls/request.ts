import 'server-only';
import { LATER, SIGN_IN, fromThisSite, problem } from '@/lib/api';
import { authThrottle, type LimitName } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';
import { callProvider } from './provider';

/** The checks every call address makes first: calls are on, this site is asking, someone is signed in, not too often. */
export async function callRequest(request: Request, limit: LimitName) {
  const provider = callProvider();
  if (!provider) return problem(404, 'Not found.');
  if (request.method !== 'GET' && !fromThisSite(request)) return problem(403, LATER);
  const supabase = await createAuthClient();
  if (!supabase) return problem(503, LATER);
  const me = (await supabase.auth.getClaims()).data?.claims.sub;
  if (!me) return problem(401, SIGN_IN);
  if (authThrottle.blocked(limit, me)) return problem(429, 'Too many tries in a short time. Wait a minute.');
  authThrottle.record(limit, me);
  return { provider, supabase };
}

/** The database's refusals, in words. "Not found" is the same for a call that never existed and one you may not see. */
export function refusal(code: string | undefined) {
  if (code === 'P0002') return problem(404, 'This call is not available.');
  if (code === '42501') return problem(403, 'You can’t join or make calls here.');
  if (code === '54000') return problem(429, 'You have reached the limit for calls. Wait a while, then try again.');
  if (code === '55000') return problem(409, 'This call is over.');
  if (code === '22023' || code === '23514') return problem(400, 'Check what you entered and try again.');
  return problem(503, LATER);
}
