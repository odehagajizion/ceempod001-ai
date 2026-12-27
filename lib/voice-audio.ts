// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Checks an uploaded recording from its BYTES (never from the file name or the type the browser claims): the
 * container, that it holds sound only, and how long it is. Pure. Accepts what browsers record: WebM (Chrome, Edge,
 * Firefox, newer Safari), Ogg (Firefox) and MP4, ordinary or fragmented (Safari). Anything else, anything with
 * video, and anything malformed is null.
 */
export type VoiceType = 'audio/webm' | 'audio/ogg' | 'audio/mp4';
export interface VoiceFacts {
  type: VoiceType;
  durationMs: number;
}

export function readVoice(bytes: Uint8Array): VoiceFacts | null {
  if (bytes.length < 32) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (view.getUint32(0) === 0x1a45dfa3) return facts('audio/webm', webmDuration(view));
    if (ascii(view, 0, 4) === 'OggS') return facts('audio/ogg', oggDuration(view));
    if (ascii(view, 4, 4) === 'ftyp') return facts('audio/mp4', mp4Duration(view));
  } catch {
    // A length that points past the end of the file (RangeError): malformed.
  }
  return null;
}

const facts = (type: VoiceType, ms: number | null): VoiceFacts | null =>
  ms !== null && Number.isFinite(ms) && ms >= 1 ? { type, durationMs: Math.round(ms) } : null;

function ascii(v: DataView, at: number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint8(at + i));
  return s;
}
function uint(v: DataView, at: number, n: number): number {
  let x = 0;
  for (let i = 0; i < n; i++) x = x * 256 + v.getUint8(at + i);
  return x;
}

/* -------------------------------------------------------------------------------------------- WebM (EBML) */

const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TRACKS = 0x1654ae6b;
const TRACK = 0xae;
const CLUSTER = 0x1f43b675;
const BLOCK_GROUP = 0xa0;
const PARENTS = new Set([SEGMENT, INFO, TRACKS, TRACK, CLUSTER, BLOCK_GROUP]);

/** A recorder writes no total length and leaves sizes "unknown", so the last block's time is the length. */
function webmDuration(v: DataView): number | null {
  let at = 0;
  let scale = 1_000_000; // nanoseconds per tick
  let cluster = 0;
  let last = -1;
  let sound = false;
  while (at < v.byteLength) {
    const id = vint(v, at, false);
    if (at + id.size >= v.byteLength) break;
    const len = vint(v, at + id.size, true);
    const body = at + id.size + len.size;
    if (PARENTS.has(id.value)) {
      at = body; // step inside
      continue;
    }
    if (len.unknown) return null;
    const n = len.value;
    if (body + n > v.byteLength) break; // cut off in the middle of the last block: what came before counts
    if (id.value === 0x4282 && ascii(v, body, n).replace(/\0+$/, '') !== 'webm') return null;
    if (id.value === 0x2ad7b1) scale = uint(v, body, Math.min(n, 8));
    if (id.value === 0x83) {
      if (uint(v, body, Math.min(n, 8)) !== 2) return null; // a track that is not sound
      sound = true;
    }
    if (id.value === 0xe7) cluster = uint(v, body, Math.min(n, 8));
    if (id.value === 0xa3 || id.value === 0xa1) {
      const track = vint(v, body, true);
      last = Math.max(last, cluster + v.getInt16(body + track.size));
    }
    at = body + n;
  }
  return sound && last >= 0 ? (last * scale) / 1_000_000 : null;
}

/** A variable-length number. Ids keep their length marker; sizes drop it, and all ones means "unknown". */
function vint(v: DataView, at: number, strip: boolean): { value: number; size: number; unknown: boolean } {
  const first = v.getUint8(at);
  const size = Math.clz32(first) - 23;
  if (size > 8) throw new RangeError('not a length');
  let value = strip ? first & (0xff >> size) : first;
  let ones = (first & (0xff >> size)) === 0xff >> size;
  for (let i = 1; i < size; i++) {
    const b = v.getUint8(at + i);
    ones &&= b === 0xff;
    value = value * 256 + b;
  }
  return { value, size, unknown: strip && ones };
}

/* ------------------------------------------------------------------------------------------------- Ogg Opus */

function oggDuration(v: DataView): number | null {
  let at = 0;
  let serial = -1;
  let skip = 0;
  let last = 0;
  while (at + 27 <= v.byteLength) {
    if (ascii(v, at, 4) !== 'OggS') return null;
    const segments = v.getUint8(at + 26);
    let size = 0;
    for (let i = 0; i < segments; i++) size += v.getUint8(at + 27 + i);
    const body = at + 27 + segments;
    if (serial < 0) {
      if (ascii(v, body, 8) !== 'OpusHead') return null;
      serial = v.getUint32(at + 14);
      skip = v.getUint16(body + 10, true);
    } else if (v.getUint32(at + 14) !== serial) return null; // a second stream
    const low = v.getUint32(at + 6, true);
    const high = v.getUint32(at + 10, true);
    if (high !== 0xffffffff) last = Math.max(last, high * 2 ** 32 + low);
    at = body + size;
  }
  return ((last - skip) / 48_000) * 1000; // Opus always counts at 48 kHz
}

/* ------------------------------------------------------------------------------------------------------ MP4 */

const BOXES = new Set(['moov', 'trak', 'mdia', 'mvex', 'moof', 'traf']);

function mp4Duration(v: DataView): number | null {
  let rate = 0;
  let whole = 0;
  let pieces = 0;
  let perSample = 0;
  let fallback = 0;
  let sound = 0;
  let other = 0;
  const walk = (from: number, to: number) => {
    for (let at = from; at + 8 <= to; ) {
      let size = v.getUint32(at);
      let head = 8;
      if (size === 1) {
        size = uint(v, at + 8, 8);
        head = 16;
      }
      if (size === 0) size = to - at;
      if (size < head || at + size > to) throw new RangeError('bad box');
      const type = ascii(v, at + 4, 4);
      const b = at + head;
      if (BOXES.has(type)) walk(b, at + size);
      else if (type === 'mdhd') {
        const long = v.getUint8(b) === 1;
        rate = v.getUint32(b + (long ? 20 : 12));
        whole = long ? uint(v, b + 24, 8) : v.getUint32(b + 16);
        if (whole >= 0xffffffff) whole = 0;
      } else if (type === 'hdlr') {
        if (ascii(v, b + 8, 4) === 'soun') sound += 1;
        else other += 1;
      } else if (type === 'trex') fallback = v.getUint32(b + 12);
      else if (type === 'tfhd') {
        const flags = v.getUint32(b) & 0xffffff;
        const p = b + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0);
        perSample = flags & 8 ? v.getUint32(p) : fallback;
      } else if (type === 'trun') {
        const flags = v.getUint32(b) & 0xffffff;
        const count = v.getUint32(b + 4);
        const step = 4 * [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length;
        if (flags & 0x100) {
          let p = b + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
          if (p + count * step > at + size) throw new RangeError('bad run');
          for (let i = 0; i < count; i++, p += step) pieces += v.getUint32(p);
        } else pieces += count * perSample;
      }
      at += size;
    }
  };
  walk(0, v.byteLength);
  if (sound !== 1 || other > 0 || rate === 0) return null;
  return (Math.max(whole, pieces) / rate) * 1000;
}
