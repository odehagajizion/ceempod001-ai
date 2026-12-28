import { LATER, json, problem } from '@/lib/api';
import { isOpen, isUuid, parseIds, parseMeeting } from '@/lib/calls';
import { callRequest, refusal } from '@/lib/calls/request';
import { quietly, tidyRooms } from '@/lib/calls/rooms';

/** The most people in a room: a Pod's members, with room to spare; a call is two. */
const ROOM = { direct: 2, pod: 12 } as const;

/**
 * One step in a call: join, beat ("I am still here"), respond, leave, end. The database checks the member's right to it
 * EVERY time, from their session; nothing the browser says about who it is counts. A token is made only after the
 * database has agreed to a join, for that one person and that one room.
 */
export async function POST(request: Request, { params }: { params: Promise<{ meetingId: string; step: string }> }) {
  const { meetingId, step } = await params;
  const r = await callRequest(request, step === 'beat' ? 'callBeatsPerAccount' : 'callsPerAccount');
  if (r instanceof Response) return r;
  if (!isUuid(meetingId)) return refusal('P0002');
  const { supabase, provider } = r;
  const id = { p_meeting: meetingId };

  if (step === 'join') {
    const { data, error } = await supabase.rpc('join_meeting', id);
    if (error) return refusal(error.code);
    const meeting = parseMeeting(data);
    const me = meeting?.people.find((p) => p.isMe);
    if (!meeting || !me) return problem(503, LATER);
    try {
      await provider.openRoom(meeting.meetingId, ROOM[meeting.kind]);
      return json(200, { meeting, url: provider.url, token: await provider.joinToken(meeting.meetingId, me.participantId) });
    } catch {
      console.warn('calls: the provider did not open a room');
      await supabase.rpc('leave_meeting', id);
      return problem(503, 'Calls are not working right now. Try again shortly.');
    }
  }

  if (step === 'beat') {
    const { data, error } = await supabase.rpc('meeting_beat', id);
    if (error) {
      // No longer allowed here (left the Pod, blocked): take their own place away at the provider as well.
      if (error.code === 'P0002' || error.code === '42501') await tidyRooms(supabase, provider);
      return refusal(error.code);
    }
    const meeting = parseMeeting(data);
    if (!meeting) return problem(503, LATER);
    if (!isOpen(meeting.status)) await quietly('close', [provider.closeRoom(meetingId)]);
    else await quietly('remove', parseIds(data?.remove).map((p) => provider.removePerson(meetingId, p)));
    return json(200, { meeting });
  }

  if (step === 'respond') {
    const body: unknown = await request.json().catch(() => null);
    const accept = !!body && typeof body === 'object' && 'accept' in body && body.accept === true;
    const { error } = await supabase.rpc('respond_to_meeting', { ...id, p_accept: accept });
    return error ? refusal(error.code) : json(200, {});
  }

  if (step === 'leave' || step === 'end') {
    const { error } = await supabase.rpc(step === 'leave' ? 'leave_meeting' : 'end_meeting', id);
    if (error) return refusal(error.code);
    await tidyRooms(supabase, provider);
    return json(200, {});
  }
  return problem(404, 'Not found.');
}
