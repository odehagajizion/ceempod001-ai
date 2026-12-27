// Communication upgrade: voice notes. The audio checks run on real files made by ffmpeg, in the shapes browsers record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readVoice } from '../../lib/voice-audio.ts';
import { clock, parseVoice, parseWaveform, spokenDuration, toWaveform } from '../../lib/voice.ts';
import { mediaProblem } from '../../lib/media-problem.ts';
import { parseConversation } from '../../lib/messaging.ts';
import { parseAssigned } from '../../lib/reports.ts';

const file = (name: string) => new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'voice', name)));
const ID = 'b1000000-0000-4000-8000-000000000001';

test('real recordings: the format and the length come from the bytes', () => {
  for (const [name, type] of [['recorder.webm', 'audio/webm'], ['firefox.ogg', 'audio/ogg'], ['plain.m4a', 'audio/mp4'], ['safari.mp4', 'audio/mp4']] as const) {
    const v = readVoice(file(name));
    assert.equal(v?.type, type, name);
    assert.ok(Math.abs(v!.durationMs - 2000) < 120, `${name}: ${v!.durationMs} ms, 2000 recorded`);
  }
});

test('a file with pictures is refused, whichever container it is in', () => {
  assert.equal(readVoice(file('video.webm')), null);
  assert.equal(readVoice(file('video.mp4')), null);
});

test('anything else is refused: text, HTML, a script, images, empty, only the first bytes of a real file', () => {
  for (const s of ['', 'hello', '<!doctype html><script>alert(1)</script>'.repeat(3), '\x89PNG\r\n\x1a\n'.repeat(8), 'OggS'.repeat(20)])
    assert.equal(readVoice(new TextEncoder().encode(s)), null);
  for (const name of ['recorder.webm', 'firefox.ogg', 'plain.m4a']) assert.equal(readVoice(file(name).slice(0, 40)), null, name);
});

test('damaged files never throw and never loop: every byte flipped in turn, and every length cut', () => {
  for (const name of ['recorder.webm', 'firefox.ogg', 'plain.m4a', 'safari.mp4']) {
    const good = file(name);
    for (let i = 0; i < Math.min(good.length, 1500); i++) {
      const bad = good.slice();
      bad[i] = bad[i]! ^ 0xff;
      const v = readVoice(bad);
      assert.ok(v === null || (Number.isFinite(v.durationMs) && v.durationMs > 0));
      readVoice(good.slice(0, i));
    }
  }
});

test('the waveform sent with an upload: 1 to 64 whole numbers from 0 to 100', () => {
  assert.deepEqual(parseWaveform('0,50,100'), [0, 50, 100]);
  for (const bad of [null, '', '101', '1,,2', '1,2,', '-1', '1.5', 'a', Array(65).fill('1').join(',')]) assert.equal(parseWaveform(bad), null, String(bad));
});

test('samples become 48 bars at most, the loudest is 100, and silence stays flat', () => {
  const bars = toWaveform(Array.from({ length: 1000 }, (_, i) => i / 1000));
  assert.equal(bars.length, 48);
  assert.equal(Math.max(...bars), 100);
  assert.ok(bars.every((b, i) => i === 0 || b >= bars[i - 1]!));
  assert.deepEqual(toWaveform([0.001, 0.002]), [0, 0]);
  assert.deepEqual(toWaveform([]), [0]);
  assert.ok(parseWaveform(bars.join(',')));
});

test('lengths, for eyes and for screen readers', () => {
  assert.deepEqual([0, 7_900, 299_000, 3_723_000].map(clock), ['0:00', '0:07', '4:59', '1:02:03']);
  assert.equal(clock(Number.NaN), '0:00');
  assert.equal(spokenDuration(61_000), '1 minute 1 second');
  assert.equal(spokenDuration(200), '0 seconds');
});

test('a voice note is read defensively, and stays with its message', () => {
  assert.deepEqual(parseVoice({ note_id: ID, duration_ms: 4000, waveform: [1, 'x', 101, 100] }), { noteId: ID, durationMs: 4000, waveform: [1, 100] });
  for (const bad of [null, {}, { note_id: '../x', duration_ms: 1 }, { note_id: ID, duration_ms: 0 }]) assert.equal(parseVoice(bad), null);
  const c = parseConversation({ conversation_id: ID, kind: 'pod', messages: [
    { message_id: ID, seq: 1, body: 'Voice note', voice: { note_id: ID, duration_ms: 4000, waveform: [5] } }, { message_id: ID, seq: 2, body: 'Text', voice: null }] });
  assert.deepEqual(c?.messages.map((m) => m.voice?.durationMs ?? null), [4000, null]);
  const r = parseAssigned({ report_id: ID, category: 'safety', message: { body: 'Voice note', voice: { note_id: ID, duration_ms: 4000, waveform: [5] } } });
  assert.equal(r?.message?.voice?.noteId, ID);
});

test('microphone and camera problems say what to do', () => {
  assert.match(mediaProblem(new DOMException('', 'NotAllowedError'), 'microphone'), /Allow it in the site settings/);
  assert.match(mediaProblem(new DOMException('', 'NotFoundError'), 'camera'), /No camera was found/);
  assert.match(mediaProblem(new DOMException('', 'NotReadableError'), 'camera'), /in use by another app/);
  assert.match(mediaProblem(undefined, 'camera'), /could not be used/);
});
