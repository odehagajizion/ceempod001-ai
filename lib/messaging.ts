// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Messaging and block (batch Fa; F spec v1, approved 20 Nov 2026: M-1 to M-14; R-21, R-24). Pure.
 *
 * The database is the authority (migration 20261201120000): who may read (participants only; "not found" for
 * anyone else), who may send (direct only between people who share a Pod; blocks), limits, and names by each
 * member's profile rule. This module checks the composer before sending and reads the functions' JSON defensively.
 * Message text is shown as plain text; links are not made clickable (M-3).
 */

import { parseVoice, type VoiceNote } from './voice.ts';

export const MESSAGE_MAX = 2000;
export const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pod', label: 'Pods' },
  { value: 'direct', label: 'Direct' },
] as const;
export type Filter = (typeof FILTERS)[number]['value'];
export const filterOf = (v: unknown): Filter =>
  FILTERS.some((f) => f.value === v) ? (v as Filter) : 'all';

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** M-3: 1 to 2,000 characters, no control characters (line breaks and tabs are fine). */
export function validateMessage(body: string): string | undefined {
  const t = body.trim();
  if (!t) return 'Write a message first.';
  if (t.length > MESSAGE_MAX) return `Use ${MESSAGE_MAX} characters or fewer.`;
  if (CONTROL.test(t)) return 'Remove the special characters.';
  return undefined;
}

/* ----------------------------------------------------------------------------------------- reading */

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

export interface ConversationRow {
  conversationId: string;
  kind: 'pod' | 'direct';
  title: string;
  lastMessageAt: string;
  unread: number;
  canSend: boolean;
  /** R-26b DC-2: the other person left Ceempod ("A former member"). */
  departed: boolean;
}
export function parseInbox(raw: unknown): ConversationRow[] {
  return (Array.isArray(raw) ? raw : []).map(obj).flatMap((c) =>
    isUuid(c.conversation_id) && (c.kind === 'pod' || c.kind === 'direct')
      ? [
          {
            conversationId: c.conversation_id,
            kind: c.kind,
            title: str(c.title, 60) || 'A Ceempod member',
            lastMessageAt: str(c.last_message_at, 64),
            unread: num(c.unread),
            canSend: c.can_send === true,
            departed: c.departed === true,
          },
        ]
      : [],
  );
}
export const inFilter = (rows: readonly ConversationRow[], f: Filter) =>
  f === 'all' ? [...rows] : rows.filter((r) => r.kind === f);

export interface Message {
  messageId: string;
  seq: number;
  body: string;
  sentAt: string;
  isMe: boolean;
  sender: string;
  /** A voice note's sound (null for text). Its body is the fixed text "Voice note". */
  voice: VoiceNote | null;
}
export interface Conversation {
  conversationId: string;
  kind: 'pod' | 'direct';
  title: string;
  podId: string;
  otherMemberId: string;
  iBlocked: boolean;
  canSend: boolean;
  /** R-26b DC-2, DC-3: the other person left Ceempod; read-only, and the remaining member may delete it. */
  departed: boolean;
  messages: Message[];
  hasMore: boolean;
}
export function parseConversation(raw: unknown): Conversation | null {
  const o = obj(raw);
  if (!isUuid(o.conversation_id) || (o.kind !== 'pod' && o.kind !== 'direct')) return null;
  return {
    conversationId: o.conversation_id,
    kind: o.kind,
    title: str(o.title, 60) || 'A Ceempod member',
    podId: isUuid(o.pod_id) ? o.pod_id : '',
    otherMemberId: isUuid(o.other_member_id) ? o.other_member_id : '',
    iBlocked: o.i_blocked === true,
    canSend: o.can_send === true,
    departed: o.departed === true,
    messages: (Array.isArray(o.messages) ? o.messages : [])
      .map(obj)
      .flatMap((m) =>
        isUuid(m.message_id) && num(m.seq) > 0
          ? [
              {
                messageId: m.message_id,
                seq: num(m.seq),
                body: str(m.body, MESSAGE_MAX),
                sentAt: str(m.sent_at, 64),
                isMe: m.is_me === true,
                sender: str(m.sender, 60) || 'A Ceempod member',
                voice: parseVoice(m.voice),
              },
            ]
          : [],
      )
      .sort((a, b) => a.seq - b.seq),
    hasMore: o.has_more === true,
  };
}

export interface Person {
  memberId: string;
  name: string;
  blockedByMe: boolean;
}
export function parsePeople(raw: unknown): Person[] {
  return (Array.isArray(raw) ? raw : [])
    .map(obj)
    .flatMap((p) =>
      isUuid(p.member_id)
        ? [
            {
              memberId: p.member_id,
              name: str(p.name, 60) || 'A Ceempod member',
              blockedByMe: p.blocked_by_me === true,
            },
          ]
        : [],
    );
}
export function parseBlocks(raw: unknown): { memberId: string; name: string; since: string }[] {
  return (Array.isArray(raw) ? raw : [])
    .map(obj)
    .flatMap((b) =>
      isUuid(b.member_id)
        ? [
            {
              memberId: b.member_id,
              name: str(b.name, 60) || 'A Ceempod member',
              since: str(b.since, 64),
            },
          ]
        : [],
    );
}
