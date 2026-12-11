import 'server-only';
import { createAuthClient } from '@/lib/supabase/server';
import { parsePolicyStatus } from './declarations';

/**
 * The signed-in member's own declaration status (L2), read through get_my_policy_status (their own rows only).
 * Null when it cannot be read: callers then show an error or let the database decide. The database is the
 * enforcement point (require_onboarded and complete_onboarding refuse without the current declarations); the app
 * only decides what to offer.
 */
export async function readMyPolicyStatus() {
  const supabase = await createAuthClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_my_policy_status' as never);
  if (error) return null;
  return parsePolicyStatus(data);
}
