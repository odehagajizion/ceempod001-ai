import { json } from '@/lib/api';
import { parseNotices } from '@/lib/calls';
import { callRequest, refusal } from '@/lib/calls/request';

/** What a signed-in member should hear about now: a call ringing, a meeting that started or is about to. */
export async function GET(request: Request) {
  const r = await callRequest(request, 'callPollsPerAccount');
  if (r instanceof Response) return r;
  const { data, error } = await r.supabase.rpc('get_call_updates');
  return error ? refusal(error.code) : json(200, { notices: parseNotices(data) });
}
