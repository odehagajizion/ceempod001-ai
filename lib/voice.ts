// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Voice notes (communication upgrade). Pure; shared by the server and the browser.
 *
 * A voice note is a message with one private audio file. The database is the authority (migration 20261227120000):
 * the rule for sending a message decides who may send, and the rule for reading it decides who may listen.
 */
export const VOICE_MAX_MS = 5 * 60_000;
export const VOICE_MIN_MS = 500;
/** Also the bucket's limit. A request body on Vercel may be at most 4.5 MB. */
export const VOICE_MAX_BYTES = 4_000_000;
export const WAVE_BARS = 48;

export interface VoiceNote {
  noteId: string;
  durationMs: number;
  /** Loudness from 0 to 100, start to end. A picture only: it says nothing about the words. */
  waveform: number[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const level = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;

export function parseVoice(raw: unknown): VoiceNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.note_id !== 'string' || !UUID.test(o.note_id)) return null;
  if (typeof o.duration_ms !== 'number' || !(o.duration_ms > 0)) return null;
  const waveform = Array.isArray(o.waveform) ? o.waveform.filter(level).slice(0, 64) : [];
  return { noteId: o.note_id, durationMs: Math.floor(o.duration_ms), waveform };
}

/** The waveform as sent with the upload: "0,12,80,…". Null when it is not 1 to 64 whole numbers from 0 to 100. */
export function parseWaveform(text: string | null): number[] | null {
  if (!text || text.length > 260 || !/^\d{1,3}(,\d{1,3}){0,63}$/.test(text)) return null;
  const bars = text.split(',').map(Number);
  return bars.every(level) ? bars : null;
}

/** Loudness samples (0 to 1, any number of them) as a fixed number of bars, the loudest being 100. */
export function toWaveform(samples: readonly number[], bars = WAVE_BARS): number[] {
  if (samples.length === 0) return [0];
  const n = Math.min(bars, samples.length);
  const peaks = Array.from({ length: n }, (_, i) =>
    Math.max(...samples.slice(Math.floor((i * samples.length) / n), Math.max(Math.floor((i * samples.length) / n) + 1, Math.floor(((i + 1) * samples.length) / n)))),
  );
  const top = Math.max(...peaks);
  return peaks.map((p) => (top > 0.005 ? Math.max(0, Math.min(100, Math.round((p / top) * 100))) : 0));
}

/** "0:07", "4:59", "1:02:03". Also used for calls. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

/** The same for screen readers: "1 minute 5 seconds". */
export function spokenDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const part = (n: number, unit: string) => (n ? `${n} ${unit}${n === 1 ? '' : 's'}` : '');
  return [part(Math.floor(s / 3600), 'hour'), part(Math.floor((s % 3600) / 60), 'minute'), part(s % 60, 'second')].filter(Boolean).join(' ') || '0 seconds';
}
