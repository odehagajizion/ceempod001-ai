import { after } from 'next/server';
import { LATER, SIGN_IN, fromThisSite, json, problem } from '@/lib/api';
import { authThrottle } from '@/lib/auth/throttle';
import { voiceNotesOn } from '@/lib/calls/config';
import { createAuthClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';
import { VOICE_MAX_BYTES, VOICE_MAX_MS, VOICE_MIN_MS, parseWaveform } from '@/lib/voice';
import { readVoice } from '@/lib/voice-audio';

/**
 * Sends a voice note: the recording is the request body. The database decides whether this member may send in this
 * conversation (private.can_send), before the file is stored and again when it is sent; Storage checks it a third time.
 * Format, sound only, size and length are read from the bytes. Neither the audio nor who sent it is ever logged.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const M = {
  size: 'That recording is too large.',
  format: 'That is not a recording Ceempod can use.',
  length: 'A voice note can be from half a second to 5 minutes long.',
  cannot: 'You can’t send messages in this conversation.',
  limit: 'You have reached the limit for voice notes or messages. Wait, then try again.',
  gone: 'This conversation is not available.',
} as const;

export async function POST(request: Request) {
  if (!voiceNotesOn()) return problem(404, 'Not found.');
  if (!fromThisSite(request)) return problem(403, LATER);
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) return problem(401, SIGN_IN);
  if (authThrottle.blocked('voicePerAccount', viewer.userId)) return problem(429, M.limit);
  authThrottle.record('voicePerAccount', viewer.userId);

  const query = new URL(request.url).searchParams;
  const conversation = query.get('conversation') ?? '';
  const waveform = parseWaveform(query.get('waveform'));
  if (!UUID.test(conversation) || !waveform) return problem(400, M.format);
  const bytes = await readBody(request, VOICE_MAX_BYTES);
  if (bytes === 'too large') return problem(413, M.size);
  const audio = readVoice(bytes);
  if (!audio) return problem(415, M.format);
  if (audio.durationMs < VOICE_MIN_MS || audio.durationMs > VOICE_MAX_MS + 1000) return problem(422, M.length);

  const supabase = await createAuthClient();
  if (!supabase) return problem(503, LATER);
  const failed = (code?: string) =>
    code === 'P0002' ? problem(404, M.gone)
    : code === '42501' ? problem(403, M.cannot)
    : code === '54000' ? problem(429, M.limit)
    : problem(503, LATER);

  const note = await supabase.rpc('begin_voice_note', { p_conversation: conversation });
  if (note.error) return failed(note.error.code);
  const stored = await supabase.storage.from('voice-notes').upload(note.data, bytes, { contentType: audio.type, upsert: false });
  if (stored.error) return failed();
  const sent = await supabase.rpc('send_voice_note', {
    p_note: note.data,
    p_duration_ms: Math.min(audio.durationMs, VOICE_MAX_MS),
    p_waveform: waveform,
  });
  if (sent.error) return failed(sent.error.code);

  // Files whose note is gone (never sent, or erased with an account). Best effort; the next voice note tries again.
  after(async () => {
    const names = await supabase.rpc('take_voice_erasures');
    if (Array.isArray(names.data) && names.data.length) await supabase.storage.from('voice-notes').remove(names.data);
  });
  return json(201, { sent: true });
}

/** Reads at most `max` bytes, whatever the length header says. */
async function readBody(request: Request, max: number): Promise<Uint8Array | 'too large'> {
  if (Number(request.headers.get('content-length') ?? 0) > max) return 'too large';
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return 'too large';
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}
