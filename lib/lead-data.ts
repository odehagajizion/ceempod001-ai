import 'server-only';
import { parseFounderless, parsePodNotices, parseProposals, type FounderlessPod, type LeadProposal, type PodNotice } from './leads';
import { createAuthClient } from './supabase/server';

/** R-26b reads. Fail closed: an error is "unavailable" (Guild list) or an empty list (member side), never a guess. */
export async function loadFounderless(): Promise<{ kind: 'ready'; data: FounderlessPod[] } | { kind: 'forbidden' } | { kind: 'unavailable' }> {
  const supabase = await createAuthClient();
  if (!supabase) return { kind: 'unavailable' };
  const { data, error } = await supabase.rpc('list_founderless_pods');
  if (error) return error.code === '42501' ? { kind: 'forbidden' } : { kind: 'unavailable' };
  return { kind: 'ready', data: parseFounderless(data) };
}

export async function loadMyLeadUpdates(): Promise<{ proposals: LeadProposal[]; notices: PodNotice[] }> {
  const supabase = await createAuthClient();
  if (!supabase) return { proposals: [], notices: [] };
  const [p, n] = await Promise.all([supabase.rpc('get_my_lead_proposals'), supabase.rpc('get_my_pod_notices')]);
  return { proposals: p.error ? [] : parseProposals(p.data), notices: n.error ? [] : parsePodNotices(n.data) };
}
