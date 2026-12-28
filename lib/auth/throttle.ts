/**
 * Ceempod's own limits on sign-in attempts and account emails (batch C1, review finding M2).
 *
 * Every auth call is made by this server, so the auth service sees the server's address, not the
 * visitor's: its per-address limits would be shared by everyone. These limits sit in front of it, keyed by
 * the account (email address) and, when the host provides a trusted header, by the visitor's address.
 *
 * PILOT THRESHOLDS, approved 2026-11-09 (docs/phase2/C1_GAP25_AUTH_SECURITY_READINESS.md §5) for a
 * controlled pilot. Review them after the first two pilot weeks. A public launch needs its own decision.
 *
 * Limits are counted in this server process's memory. With several server instances each counts on its
 * own, and a restart forgets them: the pilot must run as one long-lived server process until the shared
 * store (report §4.1) exists. Keys are hashed, so no email address or IP address is kept in memory as text.
 */
import { createHash } from 'node:crypto';
import { isIP } from 'node:net';

export interface Limit {
  max: number;
  windowMs: number;
}

const MINUTE = 60_000;

export const PILOT_LIMITS = {
  /**
   * Failed sign-ins for one email address from one visitor address. Without a trusted address header every
   * visitor counts as the same address, so this is then a per-account limit.
   */
  signInPerAccountClient: { max: 10, windowMs: 15 * MINUTE },
  /** Failed sign-ins for one email address from all addresses together: limits distributed guessing. */
  signInPerAccount: { max: 50, windowMs: 60 * MINUTE },
  /** Failed sign-ins from one visitor address, across all accounts. */
  signInPerClient: { max: 50, windowMs: 15 * MINUTE },
  /** Sign-up and reset emails for one email address. */
  emailPerAccount: { max: 3, windowMs: 60 * MINUTE },
  /** Sign-up and reset emails requested from one visitor address (room for an onboarding session). */
  emailPerClient: { max: 60, windowMs: 60 * MINUTE },
  /**
   * Failed MFA codes for one account (step-up and enrolment, MFA spec v3 §3). Same value as the approved
   * per-account sign-in limit; the Auth service's own MFA limits still apply behind it.
   */
  mfaPerAccount: { max: 10, windowMs: 15 * MINUTE },
  /**
   * Onboarding writes for one account (C2): every save counts. Five steps, saved again after going back,
   * fit easily; scripted floods do not. Per instance until the shared-limiter decision.
   */
  onboardingPerAccount: { max: 60, windowMs: 15 * MINUTE },
  /**
   * Profile and privacy writes for one account (C3): saves, visibility changes and time zone. Every write
   * counts. Per instance until the shared-limiter decision.
   */
  profilePerAccount: { max: 60, windowMs: 15 * MINUTE },
  /**
   * Pod workspace writes for one account (E2b W-11): tasks, moves, check-ins and the overview. Every write
   * counts. Per instance until the shared-limiter decision.
   */
  podWorkPerAccount: { max: 20, windowMs: MINUTE },
  /**
   * Messaging writes for one account (F spec M-5, R-24): messages, new direct conversations, block and unblock.
   * The database enforces the approved limits (20 messages a minute, 300 a day, 10 new direct conversations a
   * day); this is the per-instance guard in front of it.
   */
  messagingPerAccount: { max: 20, windowMs: MINUTE },
  /**
   * Venture writes for one account (E1 + H3): submissions, notes, review steps and decisions. The database's own
   * limit (3 submissions a day) still applies behind it. Per instance until the shared-limiter decision.
   */
  venturesPerAccount: { max: 30, windowMs: 15 * MINUTE },
  /** Read positions (Inbox): one per conversation view; generous, separate from sending (K security review). */
  readMarksPerAccount: { max: 120, windowMs: MINUTE },
  /** Voice notes (communication upgrade): uploads, then plays. The database allows 20 in 10 minutes, 100 a day. */
  voicePerAccount: { max: 20, windowMs: 10 * MINUTE },
  voicePlaysPerAccount: { max: 120, windowMs: MINUTE },
  /**
   * Calls: starting, joining, answering, leaving; "I am still here" (every 15 s, every 3 s while it rings); and asking
   * for news (every 5 s per open tab). The database limits how many calls one member can start.
   */
  callsPerAccount: { max: 60, windowMs: MINUTE },
  callBeatsPerAccount: { max: 90, windowMs: MINUTE },
  callPollsPerAccount: { max: 120, windowMs: MINUTE },
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof PILOT_LIMITS;

/** Most keys kept at once; the oldest are dropped first, so memory stays bounded under a flood. */
const MAX_KEYS = 50_000;

export class Throttle {
  private hits = new Map<string, number[]>();
  /** Entries of `hits` that belong to reservations still in flight (not yet confirmed or released). */
  private pending = new Map<string, number[]>();
  private limits: Record<LimitName, Limit>;

  constructor(limits: Record<LimitName, Limit> = PILOT_LIMITS) {
    this.limits = limits;
  }

  private key(name: LimitName, subject: string) {
    return name + ':' + createHash('sha256').update(subject).digest('base64url');
  }

  private recent(key: string, windowMs: number, now: number): number[] {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length) this.hits.set(key, list);
    else this.hits.delete(key);
    return list;
  }

  /** True when `subject` has used up `name`. A null subject (no trusted address) is never limited. */
  blocked(name: LimitName, subject: string | null, now = Date.now()): boolean {
    if (subject === null) return false;
    const { max, windowMs } = this.limits[name];
    return this.recent(this.key(name, subject), windowMs, now).length >= max;
  }

  record(name: LimitName, subject: string | null, now = Date.now()): void {
    if (subject === null) return;
    const key = this.key(name, subject);
    const list = this.recent(key, this.limits[name].windowMs, now);
    this.hits.delete(key); // re-insert at the end: Map order is the eviction order
    this.hits.set(key, [...list, now]);
    while (this.hits.size > MAX_KEYS) this.hits.delete(this.hits.keys().next().value as string);
  }

  /**
   * Removes the completed attempts for `subject`. Attempts still in flight (reserved, not yet confirmed or
   * released) stay counted: a success must not wipe out a simultaneous attempt that may yet fail.
   */
  clear(name: LimitName, subject: string | null): void {
    if (subject === null) return;
    const key = this.key(name, subject);
    const inFlight = [...(this.pending.get(key) ?? [])];
    const kept: number[] = [];
    for (const at of this.hits.get(key) ?? []) {
      const i = inFlight.indexOf(at);
      if (i < 0) continue;
      kept.push(at);
      inFlight.splice(i, 1);
    }
    if (kept.length) this.hits.set(key, kept);
    else this.hits.delete(key);
  }

  /**
   * Checks every bucket and, only if none is used up, counts one attempt in each: all or nothing, with no
   * await in between, so attempts that arrive at the same time cannot all pass the check before any is
   * counted (Node runs this synchronously). Returns null when a bucket is used up (nothing is counted), or
   * a reservation that is in flight until it is settled with confirm() (it counts) or release() (it does
   * not). Every reservation must be settled exactly once. Null subjects (no trusted address) are skipped,
   * as in blocked() and record().
   */
  reserve(
    entries: readonly (readonly [LimitName, string | null])[],
    now = Date.now(),
  ): Reservation | null {
    if (entries.some(([name, subject]) => this.blocked(name, subject, now))) return null;
    const reservation: Reservation = [];
    for (const [name, subject] of entries) {
      if (subject === null) continue;
      this.record(name, subject, now);
      const key = this.key(name, subject);
      this.pending.set(key, [...(this.pending.get(key) ?? []), now]);
      reservation.push({ key, at: now });
    }
    return reservation;
  }

  /** Settles a reservation as counted (a failed attempt): it stays, and clear() can now remove it. */
  confirm(reservation: Reservation): void {
    for (const { key, at } of reservation) removeOne(this.pending, key, at);
  }

  /** Settles a reservation as not counted: takes back exactly its own entries, leaving every other count. */
  release(reservation: Reservation): void {
    for (const { key, at } of reservation) {
      removeOne(this.hits, key, at);
      removeOne(this.pending, key, at);
    }
  }
}

/** Removes one occurrence of `at` from the list under `key`, dropping the key when the list empties. */
function removeOne(map: Map<string, number[]>, key: string, at: number): void {
  const list = map.get(key);
  const i = list ? list.indexOf(at) : -1;
  if (!list || i < 0) return;
  list.splice(i, 1);
  if (!list.length) map.delete(key);
}

/** Attempts counted by Throttle.reserve(), by hashed key and time. */
export type Reservation = { key: string; at: number }[];

/** The account a limit applies to: the email address, compared without case or surrounding space. */
export const accountKey = (email: string) => email.trim().toLowerCase();

/**
 * One account from one visitor address. Without a trusted address (null) every visitor shares one key per
 * account, so the limit falls back to per-account.
 */
export const accountClientKey = (account: string, client: string | null) =>
  `${account}\n${client ?? '-'}`;

/**
 * The visitor's address from the one header the host is trusted to set (config: AUTH_CLIENT_IP_HEADER).
 * For a list (x-forwarded-for) the LAST entry is used: it is the one the host's own proxy added, while
 * earlier entries are whatever the client sent and can be forged. Anything that is not an IP address is
 * ignored, and without a configured header there is no per-address limit (null).
 */
export function clientAddress(
  headerName: string | null,
  get: (name: string) => string | null,
): string | null {
  if (!headerName) return null;
  const last = (get(headerName) ?? '').split(',').pop()?.trim() ?? '';
  return isIP(last) ? last : null;
}

/** One throttle per server process (see the note at the top about several instances). */
const g = globalThis as typeof globalThis & { __ceempodAuthThrottle?: Throttle };
export const authThrottle: Throttle = (g.__ceempodAuthThrottle ??= new Throttle());
