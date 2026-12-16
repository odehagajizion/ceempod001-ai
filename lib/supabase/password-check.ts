import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { authConfig } from '@/lib/auth/config';
import { authThrottle } from '@/lib/auth/throttle';

/**
 * L3a (L3-3): checks a signed-in member's password again before an irreversible request, WITHOUT changing their session
 * (a separate, unsaved client with the publishable key; nothing is stored). Counted against the same per-account limit
 * as sign-in, so it cannot be used to guess passwords faster.
 */
export async function passwordMatches(
  email: string,
  password: string,
  /** R1: needed when the Supabase project has CAPTCHA protection on; it applies to every password sign-in. */
  captchaToken?: string,
): Promise<'ok' | 'wrong' | 'limited' | 'captcha' | 'unavailable'> {
  const config = authConfig();
  if (!config || !email || !password) return 'unavailable';
  const reservation = authThrottle.reserve([['signInPerAccount', email.toLowerCase()]]);
  if (!reservation) return 'limited';
  let result: 'ok' | 'wrong' | 'captcha' | 'unavailable' = 'unavailable';
  try {
    const client = createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await client.auth.signInWithPassword({ email, password, options: { captchaToken } });
    if (!error && data.session) {
      result = 'ok';
      await client.auth.signOut({ scope: 'local' });
    } else if (error?.code === 'captcha_failed') result = 'captcha';
    else if (error?.status === 400) result = 'wrong';
  } catch {
    result = 'unavailable';
  } finally {
    if (result === 'wrong') authThrottle.confirm(reservation);
    else authThrottle.release(reservation);
  }
  return result;
}
