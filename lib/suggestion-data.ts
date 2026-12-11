import 'server-only';
import { parseSuggestedRequests, parseSuggestions, type Blocked, type Factors, type Suggestion } from './suggestions';
import { createAuthClient } from './supabase/server';

/** E3b reads. Fails closed: an error shows no suggestions and no tags, never a guess. */
export async function loadMySuggestions(): Promise<
  { kind: 'ready'; live: boolean; blocked: Blocked; suggestions: Suggestion[] } | { kind: 'unavailable' }
> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc('get_my_pod_suggestions');
  return error ? { kind: 'unavailable' } : { kind: 'ready', ...parseSuggestions(data) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** For the Founder: reasons on requests that came from a suggestion. Empty when not the Founder or on any error. */
export async function loadSuggestedRequests(podId: string): Promise<Record<string, Factors>> {
  if (!UUID.test(podId)) return {};
  const supabase = await createAuthClient();
  if (!supabase) return {};
  const { data, error } = await supabase.rpc('get_pod_suggested_requests', { p_pod: podId });
  return error ? {} : parseSuggestedRequests(data);
}
