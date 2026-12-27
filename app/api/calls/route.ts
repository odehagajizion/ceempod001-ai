import { json, problem } from '@/lib/api';
import { isMedia, isUuid, validateTitle } from '@/lib/calls';
import { callRequest, refusal } from '@/lib/calls/request';

/**
 * Starts a call in a direct conversation, or a meeting in a Pod now. If one is already on there, its id comes back
 * instead. This only creates it: the browser then joins like everyone else (…/join), where the token is made.
 */
export async function POST(request: Request) {
  const r = await callRequest(request, 'callsPerAccount');
  if (r instanceof Response) return r;
  const body: unknown = await request.json().catch(() => null);
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (!isMedia(b.media)) return problem(400, 'Choose an audio or a video call.');
  let started;
  if (isUuid(b.conversation)) {
    started = await r.supabase.rpc('start_direct_call', { p_conversation: b.conversation, p_media: b.media });
  } else if (isUuid(b.pod)) {
    const title = typeof b.title === 'string' ? b.title.slice(0, 200) : '';
    const wrong = validateTitle(title, false);
    if (wrong) return problem(400, wrong);
    started = await r.supabase.rpc('start_pod_meeting', { p_pod: b.pod, p_media: b.media, p_title: title });
  } else return problem(400, 'Choose a conversation or a Pod.');
  if (started.error) return refusal(started.error.code);
  return json(201, { meetingId: started.data });
}
