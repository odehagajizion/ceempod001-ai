// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Calls and Pod meetings (communication upgrade). Pure; shared by the server and the browser.
 *
 * The database is the authority (migration 20261227130000): who may start, join and stay (the rule for sending a
 * message in that conversation), what state a call is in, limits, and names by each member's profile rule. This module
 * checks forms before sending and reads the functions' JSON defensively. No provider names or ids of accounts here.
 */
export type Media = 'audio' | 'video';
export type MeetingStatus = 'scheduled' | 'ringing' | 'live' | 'ended' | 'declined' | 'missed' | 'cancelled';
const STATUSES = new Set(['scheduled', 'ringing', 'live', 'ended', 'declined', 'missed', 'cancelled']);
export const isOpen = (s: MeetingStatus) => s === 'ringing' || s === 'live';

export interface Person {
  /** Also how the media connection names them. */
  participantId: string;
  name: string;
  isMe: boolean;
  response: 'invited' | 'accepted' | 'declined';
  attended: boolean;
  present: boolean;
}
export interface Meeting {
  meetingId: string;
  conversationId: string;
  podId: string;
  kind: 'direct' | 'pod';
  media: Media;
  status: MeetingStatus;
  title: string;
  description: string;
  scheduledFor: string;
  plannedMinutes: number;
  createdAt: string;
  startedAt: string;
  endedAt: string;
  elapsedMs: number;
  createdByMe: boolean;
  createdBy: string;
  canManage: boolean;
  canJoin: boolean;
  people: Person[];
  tasks: { title: string; status: string }[];
}
export interface PodMeetings {
  live: Meeting | null;
  upcoming: Meeting[];
  history: Meeting[];
}
/** Something the member should hear about now. */
export interface CallNotice {
  meetingId: string;
  conversationId: string;
  podId: string;
  kind: 'direct' | 'pod';
  media: Media;
  title: string;
  why: 'incoming' | 'started' | 'soon' | 'active';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
export const isMedia = (v: unknown): v is Media => v === 'audio' || v === 'video';
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown) => (Array.isArray(v) ? v : []).map(obj);
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const NOBODY = 'A Ceempod member';

export function parseMeeting(raw: unknown): Meeting | null {
  const m = obj(raw);
  if (!isUuid(m.meeting_id) || !isUuid(m.conversation_id) || !STATUSES.has(str(m.status))) return null;
  if ((m.kind !== 'direct' && m.kind !== 'pod') || !isMedia(m.media)) return null;
  return {
    meetingId: m.meeting_id,
    conversationId: m.conversation_id,
    podId: isUuid(m.pod_id) ? m.pod_id : '',
    kind: m.kind,
    media: m.media,
    status: m.status as MeetingStatus,
    title: str(m.title, 80) || (m.kind === 'pod' ? 'Pod meeting' : NOBODY),
    description: str(m.description, LIMITS.description),
    scheduledFor: str(m.scheduled_for, 64),
    plannedMinutes: num(m.planned_minutes),
    createdAt: str(m.created_at, 64),
    startedAt: str(m.started_at, 64),
    endedAt: str(m.ended_at, 64),
    elapsedMs: num(m.elapsed_ms),
    createdByMe: m.created_by_me === true,
    createdBy: str(m.created_by, 60) || NOBODY,
    canManage: m.can_manage === true,
    canJoin: m.can_join === true,
    people: list(m.participants).flatMap((p) =>
      isUuid(p.participant_id)
        ? [
            {
              participantId: p.participant_id,
              name: str(p.name, 60) || NOBODY,
              isMe: p.is_me === true,
              response: p.response === 'accepted' || p.response === 'declined' ? p.response : 'invited',
              attended: p.attended === true,
              present: p.present === true,
            },
          ]
        : [],
    ),
    tasks: list(m.tasks).map((t) => ({ title: str(t.title, 120), status: str(t.status, 20) })),
  };
}
const meetings = (raw: unknown) => (Array.isArray(raw) ? raw : []).map(parseMeeting).filter((m): m is Meeting => !!m);
export const parseMeetings = meetings;
export function parsePodMeetings(raw: unknown): PodMeetings {
  const o = obj(raw);
  return { live: parseMeeting(o.live), upcoming: meetings(o.upcoming), history: meetings(o.history) };
}
export function parseNotices(raw: unknown): CallNotice[] {
  return list(raw).flatMap((n) =>
    isUuid(n.meeting_id) && isUuid(n.conversation_id) && (n.kind === 'direct' || n.kind === 'pod') && isMedia(n.media) &&
    (n.why === 'incoming' || n.why === 'started' || n.why === 'soon' || n.why === 'active')
      ? [{ meetingId: n.meeting_id, conversationId: n.conversation_id, podId: isUuid(n.pod_id) ? n.pod_id : '', kind: n.kind, media: n.media, title: str(n.title, 80) || NOBODY, why: n.why }]
      : [],
  );
}
/** Missed calls by conversation. */
export function parseMissed(raw: unknown): Record<string, number> {
  return Object.fromEntries(Object.entries(obj(raw)).filter(([k, v]) => isUuid(k) && num(v) > 0).map(([k, v]) => [k, num(v)]));
}
/** Ids the provider must be told about: rooms to close, and places to remove. */
export function parseCleanup(raw: unknown): { close: string[]; remove: { meetingId: string; participantId: string }[] } {
  const o = obj(raw);
  return {
    close: (Array.isArray(o.close) ? o.close : []).filter(isUuid),
    remove: list(o.remove).flatMap((r) =>
      isUuid(r.meeting_id) && isUuid(r.participant_id) ? [{ meetingId: r.meeting_id, participantId: r.participant_id }] : [],
    ),
  };
}
export const parseIds = (raw: unknown): string[] => (Array.isArray(raw) ? raw : []).filter(isUuid);

/* ------------------------------------------------------------------------------------------------ wording */

/** One line for a past call in a direct conversation. */
export function callLine(m: Meeting): string {
  const what = m.media === 'video' ? 'video call' : 'audio call';
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  if (m.status === 'missed') return m.createdByMe ? `${cap(what)}: no answer` : `Missed ${what}`;
  if (m.status === 'declined') return m.createdByMe ? `${cap(what)}: declined` : `${cap(what)} you declined`;
  return cap(what);
}
export const mediaName = (m: Media) => (m === 'video' ? 'Video' : 'Audio only');
export const responseName = (r: Person['response']) =>
  r === 'accepted' ? 'Coming' : r === 'declined' ? 'Not coming' : 'No answer yet';

/* ------------------------------------------------------------------------------------ planning a meeting */

export const LIMITS = { title: 80, description: 500 } as const;
export const DURATIONS = [15, 30, 45, 60, 90, 120] as const;
export interface PlanForm {
  title: string;
  description: string;
  date: string;
  time: string;
  minutes: number;
  media: string;
}
export type PlanErrors = Partial<Record<keyof PlanForm, string>>;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function validateTitle(title: string, required: boolean): string | undefined {
  const t = title.trim();
  if (!t) return required ? 'Give the meeting a title.' : undefined;
  if (t.length > LIMITS.title) return `Use ${LIMITS.title} characters or fewer.`;
  if (CONTROL.test(t) || /[\n\t]/.test(t)) return 'Use one line without special characters.';
  return undefined;
}
/** Checks the form and gives the moment it means in the member's own time zone. */
export function readPlan(f: PlanForm, zone: string | undefined, now = Date.now()): { errors: PlanErrors; at: Date | null } {
  const errors: PlanErrors = {};
  const t = validateTitle(f.title, true);
  if (t) errors.title = t;
  if (f.description.trim().length > LIMITS.description) errors.description = `Use ${LIMITS.description} characters or fewer.`;
  else if (CONTROL.test(f.description)) errors.description = 'Remove the special characters.';
  if (!(DURATIONS as readonly number[]).includes(f.minutes)) errors.minutes = 'Choose a length.';
  if (!isMedia(f.media)) errors.media = 'Choose video or audio only.';
  const at = zonedTime(f.date, f.time, zone);
  if (!at) errors.date = 'Choose a date and a time.';
  else if (at.getTime() < now + 5 * 60_000) errors.date = 'Choose a time at least 5 minutes from now.';
  else if (at.getTime() > now + 90 * 86_400_000) errors.date = 'Choose a date in the next 90 days.';
  return { errors, at: errors.date ? null : at };
}

/** "2027-03-28" and "09:30" on the clocks of a time zone, as a moment. A time that a clock change skips moves on. */
export function zonedTime(date: string, time: string, zone: string | undefined): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(wall) || new Date(wall).toISOString().slice(0, 10) !== date) return null;
  const offset = (at: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone || 'UTC', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(at);
    const n = (k: string) => Number(parts.find((p) => p.type === k)?.value);
    return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute')) - at;
  };
  try {
    const first = wall - offset(wall);
    return new Date(wall - offset(first));
  } catch {
    return null; // an unknown time zone
  }
}
