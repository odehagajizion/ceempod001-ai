import { LATER, SIGN_IN, problem } from '@/lib/api';
import { authThrottle } from '@/lib/auth/throttle';
import { createAuthClient } from '@/lib/supabase/server';

/**
 * One voice note's sound, read from the private bucket AS the signed-in member, so the storage policy decides each time:
 * people who can read the conversation now, or the safety reviewer a report about it is assigned to. Everyone else, and
 * a file that is gone, gets the same 404. There is no link that works without a session, and nothing is kept in a cache.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4']);

export async function GET(_: Request, { params }: { params: Promise<{ noteId: string }> }) {
  const { noteId } = await params;
  if (!UUID.test(noteId)) return problem(404, 'Not found.');
  const supabase = await createAuthClient();
  if (!supabase) return problem(503, LATER);
  const claims = await supabase.auth.getClaims();
  const me = claims.data?.claims.sub;
  if (!me) return problem(401, SIGN_IN);
  if (authThrottle.blocked('voicePlaysPerAccount', me)) return problem(429, LATER);
  authThrottle.record('voicePlaysPerAccount', me);
  // Hosted Storage answers a repeated address from its cache without asking whether this member may still listen.
  const fresh = { cacheNonce: crypto.randomUUID() };
  const { data, error } = await supabase.storage.from('voice-notes').download(noteId.toLowerCase(), fresh);
  if (error || !data || !TYPES.has(data.type)) return problem(404, 'Not found.');
  return new Response(data, {
    headers: {
      'content-type': data.type,
      'content-length': String(data.size),
      'cache-control': 'private, no-store',
      'content-disposition': 'inline',
      'cross-origin-resource-policy': 'same-origin',
    },
  });
}
