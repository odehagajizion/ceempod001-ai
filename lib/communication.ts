import type { Viewer } from './viewer';
// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import type { Loaded } from './pods.ts';

/**
 * Notifications, inbox, notices and the access log (UI-1E). Pure apart from the async loaders.
 *
 * Messaging is not built: block behaviour (GAP-04), edit/delete (GAP-20), rate limits (GAP-25) and who
 * answers support (GAP-15) are undecided, and there must never be unrestricted messaging. The interface
 * shows these areas with honest states only. Email notifications wait for a sender and provider (GAP-26),
 * so only in-app preferences can be set. Loaders never return invented records.
 */

/* ------------------------------------------------------------------ notification preferences */

export const NOTIFICATION_CATEGORIES = [
  { id: 'pod', label: 'Pod activity', hint: 'New members, check-ins and changes in your Pods.' },
  {
    id: 'tasks',
    label: 'Tasks assigned to you',
    hint: 'When a task is assigned to you or its due date changes.',
  },
  {
    id: 'reviews',
    label: 'Reviews',
    hint: 'When your work is reviewed, or someone asks you to review.',
  },
  {
    id: 'applications',
    label: 'Venture applications',
    hint: 'Status changes and feedback on your applications.',
  },
  {
    id: 'notices',
    label: 'Notices about you',
    hint: 'Decisions and actions that concern you, with ways to appeal. Always on, so you are never left unaware.',
    locked: true,
  },
] as const;
export type CategoryId = (typeof NOTIFICATION_CATEGORIES)[number]['id'];
export type Preferences = Record<CategoryId, boolean>;

export const DEFAULT_PREFERENCES: Preferences = {
  pod: true,
  tasks: true,
  reviews: true,
  applications: true,
  notices: true,
};

/** Applies a change; locked categories can never be turned off. */
export function setPreference(p: Preferences, id: CategoryId, on: boolean): Preferences {
  const cat = NOTIFICATION_CATEGORIES.find((c) => c.id === id);
  if (!cat) return p;
  if ('locked' in cat && cat.locked) return { ...p, [id]: true };
  return { ...p, [id]: on };
}

export function parsePreferences(raw: unknown): Preferences | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 2_000) return null;
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const out = { ...DEFAULT_PREFERENCES };
  for (const c of NOTIFICATION_CATEGORIES) {
    if (typeof o[c.id] === 'boolean') out[c.id] = o[c.id] as boolean;
    if ('locked' in c && c.locked) out[c.id] = true;
  }
  return out;
}

/* ------------------------------------------------------------------ records (real data only) */

export interface Notification {
  id: string;
  at: string;
  category: CategoryId;
  text: string;
  href?: string;
  read: boolean;
}

export const CONVERSATION_KINDS = [
  { id: 'pod', label: 'Pod conversations', body: 'One conversation for each Pod you belong to.' },
  {
    id: 'direct',
    label: 'Direct messages',
    body: 'One-to-one conversations with people you work with.',
  },
  {
    id: 'support',
    label: 'Support',
    body: 'Questions to the Ceempod team about your account or the platform.',
  },
] as const;

export interface Conversation {
  id: string;
  kind: (typeof CONVERSATION_KINDS)[number]['id'];
  title: string;
  lastAt: string;
  unread: number;
}

export interface AccessLogEntry {
  id: string;
  at: string;
  /** Who: "You", "A Guild reviewer", and so on, as the data layer describes them. */
  actor: string;
  action: string;
  reason: string;
}

export interface Notice {
  id: string;
  at: string;
  title: string;
  body: string;
  appealHref?: string;
}

const own =
  <T>() =>
  async (viewer: Viewer): Promise<Loaded<T>> =>
    viewer.signedIn ? { kind: 'not-connected' } : { kind: 'signed-out' };

/** The viewer's own records only. No data source yet: never returns records. */
export const getNotifications = own<Notification[]>();
export const getConversations = own<Conversation[]>();
export const getAccessLog = own<AccessLogEntry[]>();
export const getNotices = own<Notice[]>();

export function unreadCount(items: readonly Pick<Notification, 'read'>[]): number {
  return items.filter((n) => !n.read).length;
}
