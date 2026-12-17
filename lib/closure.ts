// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * L3a: closing an account (L3 spec v1, approved 5 December 2026). Pure.
 *
 * The database (20261213120000) is the authority: the 14-day cooling-off, the freeze while closing, cancelling, and the
 * Guild lead carrying it out through the R-26 / R-26b deletion path. This module reads its JSON defensively and holds the
 * fixed wording, which says plainly what is erased and what is kept for others (L3-4) and makes no legal claim (L3-12).
 */
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const time = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : '');
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const COOLING_OFF_DAYS = 14;
export const REMOVAL_NOTE_MAX = 1000;

export interface OpenItems {
  podsLedWithMembers: number;
  reviewsAssigned: number;
  appealsAssigned: number;
}
const items = (v: unknown): OpenItems => {
  const o = obj(v);
  return {
    podsLedWithMembers: count(o.pods_led_with_members),
    reviewsAssigned: count(o.reviews_assigned),
    appealsAssigned: count(o.appeals_assigned),
  };
};

export interface MyClosure {
  closing: boolean;
  requestedAt: string;
  closeAfter: string;
  openItems: OpenItems;
  mfaRequired: boolean;
}
/** get_my_closure() JSON. Unreadable means not closing (the page then offers nothing irreversible without a fresh read). */
export function parseMyClosure(raw: unknown): MyClosure {
  const o = obj(raw);
  return {
    closing: o.closing === true,
    requestedAt: time(o.requested_at),
    closeAfter: time(o.close_after),
    openItems: items(o.open_items),
    mfaRequired: o.mfa_required === true,
  };
}

export interface QueueItem {
  requestId: string;
  name: string;
  requestedAt: string;
  closeAfter: string;
  dueBy: string;
  ready: boolean;
  removalNote: string;
  openItems: OpenItems;
}
/** get_closure_queue() JSON (Guild lead). */
export function parseQueue(raw: unknown): QueueItem[] {
  return (Array.isArray(raw) ? raw : []).map(obj).flatMap((r) =>
    typeof r.request_id === 'string' && UUID.test(r.request_id)
      ? [{
          requestId: r.request_id,
          name: typeof r.name === 'string' && r.name ? r.name.slice(0, 50) : 'A Ceempod member',
          requestedAt: time(r.requested_at),
          closeAfter: time(r.close_after),
          dueBy: time(r.due_by),
          ready: r.ready === true,
          removalNote: typeof r.removal_note === 'string' ? r.removal_note.slice(0, REMOVAL_NOTE_MAX) : '',
          openItems: items(r.open_items),
        }]
      : [],
  );
}

/** Whole days from `now` to `iso` (negative when past). */
export const daysUntil = (iso: string, now = Date.now()) => Math.ceil((Date.parse(iso) - now) / 86_400_000);

/** The open items, in words; empty when there are none. */
export function openItemLines(i: OpenItems): string[] {
  const n = (k: number, one: string, many: string) => (k === 1 ? one : many.replace('#', String(k)));
  return [
    i.podsLedWithMembers ? n(i.podsLedWithMembers, 'You lead a Pod that has other members. It will be kept for them without you; a Guild lead can ask a member to lead it.', 'You lead # Pods that have other members. They will be kept for them without you; a Guild lead can ask a member to lead each.') : '',
    i.reviewsAssigned ? n(i.reviewsAssigned, 'You have a review to write. It will go back to the queue for another reviewer.', 'You have # reviews to write. They will go back to the queue for other reviewers.') : '',
    i.appealsAssigned ? n(i.appealsAssigned, 'You have an appeal to decide. It will go back to a Guild lead to reassign.', 'You have # appeals to decide. They will go back to a Guild lead to reassign.') : '',
  ].filter(Boolean);
}

/** L3-4: what happens, in plain words, from R-26 and R-26b. */
export const CLOSURE_SUMMARY = {
  erased: [
    'Your profile, setup answers, skills, learning goals, evidence and skill levels.',
    'Your messages, in Pod conversations and direct conversations.',
    'Your Pod memberships, and your access log.',
  ],
  kept: [
    'Pods you are in keep going for their other members, without you. A Pod you founded keeps going too, with no Founder.',
    'Reviews you wrote for other members stay with them, without your name.',
    'If you paid a joining fee, the record of the payment (amount, dates and Paystack reference) stays, without your account.',
    'In a direct conversation, the other person keeps their own messages; you are shown as “A former member”.',
  ],
  notAutomatic:
    'Text other people wrote that mentions you (for example a task title or their own message) is not searched or removed automatically. Tell us below about anything you want removed, and a Guild lead will look at each item by hand.',
  timing:
    'Your account closes after 14 days. Until then it is hidden: everything you shared becomes private, Pod suggestions are turned off, and you cannot send messages or make changes. You can cancel at any time in those 14 days by signing in.',
} as const;
