// Communication upgrade: calls and meetings. Settings, tokens, times and parsing. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callSources, parseCallsConfig } from '../../lib/calls/config.ts';
import { TOKEN_SECONDS, livekitProvider } from '../../lib/calls/livekit.ts';
import { callLine, parseCleanup, parseIds, parseMeeting, parseMissed, parseNotices, readPlan, zonedTime } from '../../lib/calls.ts';
import { buildCsp, createNonce } from '../../lib/security/csp.ts';

const ID = 'b1000000-0000-4000-8000-000000000001';
const SECRET = 'unit-test-only-not-a-real-secret-0000';
const cloud = parseCallsConfig('wss://ceempod-test.livekit.cloud', 'APItestkey', SECRET)!;

test('settings: all three or nothing; wss only, ws for this machine only', () => {
  assert.equal(cloud.apiUrl, 'https://ceempod-test.livekit.cloud');
  assert.equal(parseCallsConfig('ws://127.0.0.1:7880', 'devkey', SECRET)?.apiUrl, 'http://127.0.0.1:7880');
  for (const [u, k, s] of [
    [undefined, 'k12', SECRET], ['wss://x.example', undefined, SECRET], ['wss://x.example', 'k12', undefined], ['wss://x.example', 'k12', 'short'],
    ['ws://x.example', 'k12', SECRET], ['https://x.example', 'k12', SECRET], ['wss://x.example/path', 'k12', SECRET],
    ['wss://u:p@x.example', 'k12', SECRET], ['wss://x.example?a=1', 'k12', SECRET], ['not a url', 'k12', SECRET], ['wss://x.example', 'bad key', SECRET],
  ]) assert.equal(parseCallsConfig(u, k, s), null, String(u));
});

test('the browser may connect to the provider only when calls are configured, and to nothing wider', () => {
  const connect = (calls: string[]) => buildCsp({ nonce: createNonce(), calls }).split('; ').find((d) => d.startsWith('connect-src'));
  assert.equal(connect(callSources(null)), "connect-src 'self'");
  assert.equal(connect(callSources(cloud)), "connect-src 'self' https://*.livekit.cloud wss://*.livekit.cloud");
  assert.deepEqual(callSources(parseCallsConfig('wss://calls.example.org', 'k12', SECRET)), ['https://calls.example.org', 'wss://calls.example.org']);
  assert.deepEqual(callSources(parseCallsConfig('wss://evil-livekit.cloud', 'k12', SECRET)), ['https://evil-livekit.cloud', 'wss://evil-livekit.cloud']);
});

test('a token is for one person and one room, two minutes, and gives no other power', async () => {
  const jwt = await livekitProvider(cloud).joinToken('room-1', 'person-1');
  const claims = JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString());
  assert.equal(claims.sub, 'person-1');
  assert.ok(claims.exp - Math.floor(Date.now() / 1000) <= TOKEN_SECONDS);
  assert.deepEqual(claims.video, {
    roomJoin: true, room: 'room-1', canSubscribe: true, canPublish: true, canPublishSources: ['microphone', 'camera'], canPublishData: false, canUpdateOwnMetadata: false,
  });
  assert.ok(!('name' in claims) && !('metadata' in claims) && !('attributes' in claims), 'no name or other personal detail');
  assert.ok(!jwt.includes(SECRET));
});

test('a planned time is on the member’s own clock, across clock changes', () => {
  assert.equal(zonedTime('2027-01-15', '09:30', 'Africa/Lagos')?.toISOString(), '2027-01-15T08:30:00.000Z');
  assert.equal(zonedTime('2027-07-01', '09:00', 'Europe/London')?.toISOString(), '2027-07-01T08:00:00.000Z');
  assert.equal(zonedTime('2027-03-28', '12:00', 'Europe/London')?.toISOString(), '2027-03-28T11:00:00.000Z', 'the day clocks go forward');
  assert.equal(zonedTime('2027-10-31', '12:00', 'Europe/London')?.toISOString(), '2027-10-31T12:00:00.000Z', 'the day they go back');
  assert.equal(zonedTime('2027-01-15', '00:00', 'Pacific/Auckland')?.toISOString(), '2027-01-14T11:00:00.000Z');
  assert.equal(zonedTime('2027-01-15', '09:30', undefined)?.toISOString(), '2027-01-15T09:30:00.000Z');
  for (const [d, t, z] of [['2027-02-30', '09:00', 'UTC'], ['', '09:00', 'UTC'], ['2027-01-01', '24:00', 'UTC'], ['2027-01-01', '9:00', 'UTC'], ['2027-01-01', '09:00', 'Mars/Base']] as const)
    assert.equal(zonedTime(d, t, z), null, `${d} ${t} ${z}`);
});

test('planning form: title, a time from 5 minutes to 90 days ahead, a listed length and kind', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  const good = { title: 'Review', description: '', date: '2027-01-02', time: '10:00', minutes: 30, media: 'video' };
  assert.deepEqual(readPlan(good, 'UTC', now), { errors: {}, at: new Date('2027-01-02T10:00:00Z') });
  const wrong = (f: Partial<typeof good>) => Object.keys(readPlan({ ...good, ...f }, 'UTC', now).errors);
  assert.deepEqual(wrong({ title: ' ' }), ['title']);
  assert.deepEqual(wrong({ title: 'a\nb' }), ['title']);
  assert.deepEqual(wrong({ description: 'x'.repeat(501) }), ['description']);
  assert.deepEqual(wrong({ date: '2027-01-01', time: '00:04' }), ['date']);
  assert.deepEqual(wrong({ date: '2027-04-30' }), ['date']);
  assert.deepEqual(wrong({ minutes: 31 }), ['minutes']);
  assert.deepEqual(wrong({ media: 'screen' }), ['media']);
});

test('what the database returns is read defensively', () => {
  const raw = { meeting_id: ID, conversation_id: ID, kind: 'direct', media: 'video', status: 'missed', title: 'Kojo', created_by_me: true,
    participants: [{ participant_id: ID, name: 'Kojo', is_me: false, response: 'odd', attended: 'yes' }, { participant_id: 'x' }] };
  const m = parseMeeting(raw)!;
  assert.deepEqual(m.people, [{ participantId: ID, name: 'Kojo', isMe: false, response: 'invited', attended: false, present: false }]);
  assert.equal(callLine(m), 'Video call: no answer');
  assert.equal(callLine({ ...m, createdByMe: false }), 'Missed video call');
  assert.equal(callLine({ ...m, status: 'declined', createdByMe: false, media: 'audio' }), 'Audio call you declined');
  for (const bad of [null, { ...raw, status: 'recording' }, { ...raw, meeting_id: '1' }, { ...raw, media: 'screen' }]) assert.equal(parseMeeting(bad), null);
  assert.deepEqual(parseNotices([{ ...raw, why: 'incoming' }, { ...raw, why: 'spam' }]).map((n) => n.why), ['incoming']);
  assert.deepEqual(parseMissed({ [ID]: 2, x: 1, [ID.replace('b1', 'b2')]: 0 }), { [ID]: 2 });
  assert.deepEqual(parseCleanup({ close: [ID, '../x'], remove: [{ meeting_id: ID, participant_id: ID }, {}] }), { close: [ID], remove: [{ meetingId: ID, participantId: ID }] });
  assert.deepEqual(parseIds([ID, 1, null]), [ID]);
});
