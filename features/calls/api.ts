import type { CallNotice, Meeting } from '@/lib/calls';
import { ownRequest } from '@/lib/own-site';

/** The browser's side of /api/calls. Every answer is either what was asked for, or a status and words to show. */
export type Answer<T> = { ok: true; data: T } | { ok: false; status: number; message: string };
const OFFLINE = 'Ceempod could not be reached. Check your connection.';

async function ask<T>(path: string, read: (body: Record<string, unknown>) => T | null, init: RequestInit): Promise<Answer<T>> {
  try {
    const res = await ownRequest(path, init);
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const data = res.ok ? read(body) : null;
    if (data !== null) return { ok: true, data };
    return { ok: false, status: res.status, message: typeof body.error === 'string' ? body.error : 'That did not work. Try again shortly.' };
  } catch {
    return { ok: false, status: 0, message: OFFLINE };
  }
}
const post = <T>(path: string, read: (b: Record<string, unknown>) => T | null, body?: unknown, keepalive = false) =>
  ask(path, read, { method: 'POST', keepalive, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
const text = (v: unknown) => (typeof v === 'string' && v ? v : null);

export type Start = { conversation: string; media: 'audio' | 'video' } | { pod: string; media: 'audio' | 'video'; title?: string };
export const startCall = (what: Start) => post('/api/calls', (b) => text(b.meetingId), what);
export const joinCall = (id: string) =>
  post(`/api/calls/${id}/join`, (b) => {
    // The server has already read and checked the meeting; it is sent on in the app's own shape.
    const url = text(b.url);
    const token = text(b.token);
    return url && token && b.meeting ? { meeting: b.meeting as Meeting, url, token } : null;
  });
export const beat = (id: string) => post(`/api/calls/${id}/beat`, (b) => (b.meeting ? (b.meeting as Meeting) : null));
export const respond = (id: string, accept: boolean) => post(`/api/calls/${id}/respond`, () => true, { accept });
/** keepalive: also arrives when the page is being closed. */
export const leaveCall = (id: string) => post(`/api/calls/${id}/leave`, () => true, {}, true);
export const endCall = (id: string) => post(`/api/calls/${id}/end`, () => true);
export const updates = () => ask('/api/calls/updates', (b) => (Array.isArray(b.notices) ? (b.notices as CallNotice[]) : null), {});
