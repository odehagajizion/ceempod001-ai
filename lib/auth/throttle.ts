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
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof PILOT_LIMITS;

/** Most keys kept at once; the oldest are dropped first, so memory stays bounded under a flood. */
const MAX_KEYS = 50_000;

export class Throttle {
  private hits = new Map<string, number[]>();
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

  clear(name: LimitName, subject: string | null): void {
    if (subject !== null) this.hits.delete(this.key(name, subject));
  }
}

/** The account a limit applies to: the email address, compared without case or surrounding space. */
export const accountKey = (email: string) => email.trim().toLowerCase();

/**
 * One account from one visitor address. Without a trusted address (null) every visitor shares one key per
 * account, so the limit falls back to per-account.
 */
export const accountClientKey = (account: string, client: string | null) => `${account}\n${client ?? '-'}`;

/**
 * The visitor's address from the one header the host is trusted to set (config: AUTH_CLIENT_IP_HEADER).
 * For a list (x-forwarded-for) the LAST entry is used: it is the one the host's own proxy added, while
 * earlier entries are whatever the client sent and can be forged. Anything that is not an IP address is
 * ignored, and without a configured header there is no per-address limit (null).
 */
export function clientAddress(headerName: string | null, get: (name: string) => string | null): string | null {
  if (!headerName) return null;
  const last = (get(headerName) ?? '').split(',').pop()?.trim() ?? '';
  return isIP(last) ? last : null;
}

/** One throttle per server process (see the note at the top about several instances). */
const g = globalThis as typeof globalThis & { __ceempodAuthThrottle?: Throttle };
export const authThrottle: Throttle = (g.__ceempodAuthThrottle ??= new Throttle());
