import 'server-only';
import { parseConsent, type MatchingConsent } from './matching';
import { createAuthClient } from './supabase/server';

/**
 * The member's own consent for Pod suggestions (E3a), read through get_my_matching_consent(). Fails closed: an error
 * is "unavailable", never "off", so the screen cannot claim a state it does not know.
 */
export type ConsentResult = { kind: 'ready'; data: MatchingConsent } | { kind: 'unavailable' };

export async function loadMatchingConsent(): Promise<ConsentResult> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc('get_my_matching_consent' as never);
  if (error) return { kind: 'unavailable' };
  return { kind: 'ready', data: parseConsent(data) };
}
