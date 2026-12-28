// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Reporting and the safety queue (batch Fb; F spec v1, approved 20 Nov 2026: M-9 to M-11; R-21). Pure.
 *
 * The database is the authority (migration 20261202120000): who may report (participants, never their own message),
 * who assigns (a Guild lead at aal2), who reads (the assigned safety reviewer at aal2, exactly one message), and who
 * is told what (the reported member: the outcome only, at closing). This module reads the functions' JSON
 * defensively and holds the fixed wording.
 */

import { parseVoice, type VoiceNote } from './voice.ts';

export const CATEGORIES = [
  { value: 'safety', label: 'Threat or fear for my safety' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'conduct', label: 'Something else that breaks the conduct code' },
] as const;
export const OUTCOMES = [
  { value: 'no_action', label: 'No action needed' },
  { value: 'guidance', label: 'Guidance given to the member' },
  { value: 'referred', label: 'Referred to the Guild lead' },
] as const;
export type Category = (typeof CATEGORIES)[number]['value'];
export type Outcome = (typeof OUTCOMES)[number]['value'];
export const isCategory = (v: unknown): v is Category => CATEGORIES.some((c) => c.value === v);
export const isOutcome = (v: unknown): v is Outcome => OUTCOMES.some((o) => o.value === v);
export const categoryName = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? '';
export const outcomeName = (v: string) => OUTCOMES.find((o) => o.value === v)?.label ?? '';
export const NOTE_MAX = 500;
export const statusName = (s: string) =>
  s === 'closed'
    ? 'Closed'
    : s === 'assigned'
      ? 'A safety reviewer is looking at it'
      : 'Waiting for a reviewer';

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** An optional note: up to 500 characters, no control characters. */
export function validateNote(note: string, required = false): string | undefined {
  const t = note.trim();
  if (required && !t) return 'Write a note first.';
  if (t.length > NOTE_MAX) return `Use ${NOTE_MAX} characters or fewer.`;
  if (CONTROL.test(t)) return 'Remove the special characters.';
  return undefined;
}

/* ----------------------------------------------------------------------------------------- reading */

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const ref = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? `R-${v}` : '');
const list = (v: unknown) => (Array.isArray(v) ? v : []).map(obj);

export interface MyReport {
  reportId: string;
  ref: string;
  category: string;
  status: string;
  outcome: string;
  createdAt: string;
  messageId: string;
}
export const parseMyReports = (raw: unknown): MyReport[] =>
  list(raw).flatMap((r) =>
    isUuid(r.report_id) && isCategory(r.category)
      ? [
          {
            reportId: r.report_id,
            ref: ref(r.ref),
            category: r.category,
            status: str(r.status, 20),
            outcome: isOutcome(r.outcome) ? r.outcome : '',
            createdAt: str(r.created_at, 64),
            messageId: isUuid(r.message_id) ? r.message_id : '',
          },
        ]
      : [],
  );

export interface Notice {
  kind: 'reporter' | 'reported';
  ref: string;
  category: string;
  outcome: string;
  createdAt: string;
}
export const parseNotices = (raw: unknown): Notice[] =>
  list(raw).flatMap((n) =>
    (n.kind === 'report_closed_reporter' || n.kind === 'report_closed_reported') &&
    isCategory(n.category) &&
    isOutcome(n.outcome)
      ? [
          {
            kind: n.kind === 'report_closed_reporter' ? 'reporter' : 'reported',
            ref: ref(n.ref),
            category: n.category,
            outcome: n.outcome,
            createdAt: str(n.created_at, 64),
          },
        ]
      : [],
  );

/** The fixed notice wording (M-11): the reported member never learns who reported. */
export function noticeText(n: Notice): string {
  return n.kind === 'reporter'
    ? `Your report ${n.ref} is closed. Outcome: ${outcomeName(n.outcome)}.`
    : `A message you sent was reported as “${categoryName(n.category)}”. A Guild safety reviewer looked at it. Outcome: ${outcomeName(n.outcome)}.`;
}

export interface QueueItem {
  reportId: string;
  ref: string;
  category: string;
  status: string;
  createdAt: string;
}
export const parseQueue = (raw: unknown): QueueItem[] =>
  list(raw).flatMap((r) =>
    isUuid(r.report_id) && isCategory(r.category)
      ? [
          {
            reportId: r.report_id,
            ref: ref(r.ref),
            category: r.category,
            status: str(r.status, 20),
            createdAt: str(r.created_at, 64),
          },
        ]
      : [],
  );

export interface SafetyReviewer {
  reviewerId: string;
  name: string;
  conflict: string;
}
export const parseReviewers = (raw: unknown): SafetyReviewer[] =>
  list(raw).flatMap((r) =>
    isUuid(r.reviewer_id)
      ? [
          {
            reviewerId: r.reviewer_id,
            name: str(r.name, 60) || 'A safety reviewer',
            conflict: str(r.conflict, 40),
          },
        ]
      : [],
  );
export const conflictName = (c: string) =>
  ({
    involved: 'Involved in the report',
    in_conversation: 'In the conversation',
    declared_link: 'Declared link',
    not_safety_reviewer: 'Not a safety reviewer',
  })[c] ?? '';

export interface AssignedReport {
  reportId: string;
  ref: string;
  category: string;
  status: string;
  outcome: string;
  createdAt: string;
  message: { body: string; sender: string; sentAt: string; voice?: VoiceNote } | null;
  notes: { author: 'reporter' | 'reviewer'; note: string; createdAt: string }[];
}
export function parseAssigned(raw: unknown): AssignedReport | null {
  const o = obj(raw);
  if (!isUuid(o.report_id) || !isCategory(o.category)) return null;
  const m = o.message === null || o.message === undefined ? null : obj(o.message);
  const voice = parseVoice(m?.voice);
  return {
    reportId: o.report_id,
    ref: ref(o.ref),
    category: o.category,
    status: str(o.status, 20),
    outcome: isOutcome(o.outcome) ? o.outcome : '',
    createdAt: str(o.created_at, 64),
    message: m
      ? {
          body: str(m.body, 2000),
          sender: str(m.sender, 60) || 'A Ceempod member',
          sentAt: str(m.sent_at, 64),
          ...(voice ? { voice } : {}),
        }
      : null,
    notes: list(o.notes).map((n) => ({
      author: n.author === 'reviewer' ? ('reviewer' as const) : ('reporter' as const),
      note: str(n.note, NOTE_MAX),
      createdAt: str(n.created_at, 64),
    })),
  };
}
