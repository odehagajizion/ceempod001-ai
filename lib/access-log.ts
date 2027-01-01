// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { SKILL_OPTIONS } from './onboarding.ts';
import { audienceLabel, isAudience, isRow, rowLabel, CHANGED_FIELD_LABELS } from './profile.ts';
import { categoryName, outcomeName } from './reports.ts';
import { interestName } from './pod.ts';

/**
 * The member's access log (batch C4; C4 spec v1, approved 19 Nov 2026: L-1 to L-10; R-06, R-11). Pure.
 *
 * Rows come from public.access_log_entries, which the database limits to events about the signed-in member and
 * whose `details` hold only the allowlisted facts per action (migration 20261124120000). This module turns a row
 * into plain words: who (never a person, L-2), what, what they could see or what changed (L-3), and why.
 * Unknown actions are "Other activity" with no details (L-7). Nothing here adds information the row lacks.
 */

export const PAGE_SIZE = 50;

/** L-4. Each filter is applied by the database query (see lib/access-log-data.ts). */
export const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'mine', label: 'Your changes' },
  { id: 'guild', label: 'Guild views' },
  { id: 'roles', label: 'Role changes' },
] as const;
export type FilterId = (typeof FILTERS)[number]['id'];
export const parseFilter = (v: unknown): FilterId =>
  FILTERS.some((f) => f.id === v) ? (v as FilterId) : 'all';

export const ROLE_ACTIONS = ['role.granted', 'role.revoked', 'role.bootstrapped'] as const;
export const GUILD_ACTORS = ['guild_reviewer', 'guild_safety_reviewer', 'guild_lead'] as const;

export interface LogEntry {
  id: string;
  at: string;
  action: string;
  actor: string;
  reason: string;
  correctsId: string;
  details: Record<string, unknown>;
}

const ACTORS: Record<string, string> = {
  you: 'You',
  system: 'Ceempod (system)',
  guild_lead: 'A Guild lead',
  guild_safety_reviewer: 'A Guild safety reviewer',
  guild_reviewer: 'A Guild reviewer',
  reviewer: 'A reviewer',
  member: 'A member',
};
const ROLE_NAMES: Record<string, string> = {
  reviewer: 'Reviewer',
  guild_reviewer: 'Guild reviewer',
  guild_safety_reviewer: 'Guild safety reviewer',
  guild_lead: 'Guild lead',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

/** A view row to an entry. Untrusted shape: anything malformed is dropped (returns null). */
export function parseEntry(row: unknown): LogEntry | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = str(r.id, 64);
  const at = str(r.occurred_at, 64);
  if (!UUID.test(id) || Number.isNaN(new Date(at).getTime())) return null;
  return {
    id,
    at,
    action: str(r.action, 60),
    actor: str(r.actor, 40),
    reason: str(r.reason),
    correctsId: UUID.test(str(r.corrects_event_id, 64)) ? str(r.corrects_event_id, 64) : '',
    details: r.details && typeof r.details === 'object' && !Array.isArray(r.details) ? (r.details as Record<string, unknown>) : {},
  };
}

const skill = (v: unknown) => SKILL_OPTIONS.find((s) => s.value === v)?.label ?? 'a skill';
const EVIDENCE_FIELDS: Record<string, string> = { title: 'title', skill: 'skill', links: 'links', summary: 'write-up' };
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const role = (v: unknown) => ROLE_NAMES[str(v, 40)] ?? 'a role';

export interface Described {
  who: string;
  what: string;
  /** What they could see, or what changed. Empty when there is nothing to add. */
  detail: string;
  /** The reason given, or empty. */
  why: string;
  known: boolean;
}

/** One entry in plain words (L-1 to L-3, L-7). */
export function describe(e: LogEntry): Described {
  const who = ACTORS[e.actor] ?? 'Someone';
  const d = e.details;
  const base = { who, why: e.reason, known: true };
  switch (e.action) {
    case 'role.granted':
      return { ...base, what: 'Gave you a role', detail: `Role: ${role(d.role)}` };
    case 'role.revoked':
      return { ...base, what: 'Removed a role from you', detail: `Role: ${role(d.role)}` };
    case 'role.bootstrapped':
      return { ...base, what: 'Set you up as the first Guild lead', detail: `Role: ${role(d.role)}` };
    case 'onboarding.completed':
      return { ...base, what: 'Finished setting up your account', detail: '' };
    // R1: registration. The category is not repeated here.
    case 'registration.completed':
      return { ...base, what: 'Created your account', detail: '' };
    case 'organisation.registered':
      return { ...base, what: 'Sent an organisation registration', detail: '' };
    // P1: the joining fee. Amounts and references are not repeated here.
    case 'joining_fee.paid':
      return { ...base, what: 'Paid your joining fee', detail: '' };
    case 'joining_fee.duplicate':
      return { ...base, what: 'Made a second joining fee payment, marked for refund', detail: '' };
    case 'goal.created':
      return { ...base, what: 'Added a learning goal', detail: d.focus_skill ? `Skill: ${skill(d.focus_skill)}` : '' };
    case 'goal.closed':
      return {
        ...base,
        what: d.outcome === 'finished' ? 'Finished a learning goal' : 'Set a learning goal aside',
        detail: '',
      };
    case 'evidence.submitted':
      return { ...base, what: 'Submitted evidence for review', detail: d.skill ? `Skill: ${skill(d.skill)}` : '' };
    case 'evidence.edited': {
      const fields = list(d.fields).map((f) => EVIDENCE_FIELDS[f] ?? 'another field');
      return { ...base, what: 'Changed submitted evidence', detail: fields.length ? `Changed: ${fields.join(', ')}` : '' };
    }
    case 'evidence.withdrawn':
      return { ...base, what: 'Withdrew evidence', detail: d.skill ? `Skill: ${skill(d.skill)}` : '' };
    case 'evidence.deleted':
      return { ...base, what: 'Deleted a draft that had been submitted before', detail: d.skill ? `Skill: ${skill(d.skill)}` : '' };
    case 'skill_level.raised': {
      const lv = (x: unknown) => ({ exploring: 'Exploring', practising: 'Practising', demonstrated: 'Demonstrated' })[str(x, 20) as 'exploring'] ?? '';
      return {
        ...base,
        what: 'Raised a skill level',
        detail: d.skill && lv(d.from) && lv(d.to) ? `${skill(d.skill)}: ${lv(d.from)} to ${lv(d.to)}` : '',
      };
    }
    case 'conduct.accepted':
      return { ...base, what: 'Accepted the code of conduct', detail: d.version ? `Version: ${str(d.version, 32)}` : '' };
    case 'profile.updated': {
      const fields = list(d.fields).map((f) => CHANGED_FIELD_LABELS[f] ?? 'another field');
      return { ...base, what: 'Changed your profile', detail: fields.length ? `Changed: ${fields.join(', ')}` : '' };
    }
    case 'profile.visibility_changed': {
      const ok = isRow(d.field) && isAudience(d.from) && isAudience(d.to);
      return {
        ...base,
        what: 'Changed who can see part of your profile',
        detail: ok
          ? `${rowLabel(d.field as never)}: ${audienceLabel(d.from as never)} to ${audienceLabel(d.to as never)}`
          : '',
      };
    }
    case 'profile.viewed': {
      const rows = list(d.fields).filter(isRow).map((r) => rowLabel(r));
      return { ...base, what: 'Viewed your profile', detail: rows.length ? `Could see: ${rows.join(', ')}` : '' };
    }
    // E2a, E2b: Pods and the workspace.
    case 'pod.created':
      return { ...base, what: 'Started a Pod', detail: '' };
    case 'pod.join_requested':
      return { ...base, what: 'Asked to join a Pod', detail: '' };
    case 'pod.join_withdrawn':
      return { ...base, what: 'Withdrew a request to join a Pod', detail: '' };
    case 'pod.join_decided':
      return { ...base, what: d.outcome === 'accepted' ? 'Accepted your request to join a Pod' : 'Declined your request to join a Pod', detail: '' };
    case 'pod.left':
      return { ...base, what: 'Left a Pod', detail: '' };
    case 'pod.closed':
      return { ...base, what: 'Closed a Pod', detail: '' };
    case 'pod.task_deleted':
      return { ...base, what: 'Deleted a Pod task', detail: '' };
    // E3a: consent for Pod suggestions, and the Founder's Pod settings. Only the new value, never more.
    case 'matching.consent_given':
      return { ...base, what: 'Turned on Pod suggestions', detail: '' };
    case 'matching.consent_withdrawn':
      return { ...base, what: 'Turned off Pod suggestions', detail: '' };
    // L3a: closing the account.
    case 'account.closure_requested':
      return { ...base, what: 'Asked to close your account', detail: '' };
    case 'account.closure_cancelled':
      return { ...base, what: 'Cancelled the closure of your account', detail: '' };
    // R-26b: interim Pod leads, and conversations with a member who left.
    case 'pod.lead_requested':
      return { ...base, what: 'Asked the Guild for an interim lead for a Pod', detail: '' };
    case 'pod.lead_proposed':
      return { ...base, what: 'Asked you to lead a Pod for now', detail: '' };
    case 'pod.lead_accepted':
      return { ...base, what: 'Became the interim lead of a Pod', detail: '' };
    case 'pod.lead_declined':
      return { ...base, what: 'Declined to lead a Pod', detail: '' };
    case 'pod.lead_stepped_down':
      return { ...base, what: 'Stepped down as interim lead of a Pod', detail: '' };
    case 'conversation.deleted':
      return { ...base, what: 'Deleted a conversation with a member who left Ceempod', detail: '' };
    case 'suggestion.accepted':
      return { ...base, what: 'Asked to join a Pod from a suggestion', detail: '' };
    case 'pod.suggestions_changed':
      return {
        ...base,
        what: d.open === true ? 'Opened a Pod to suggested members' : 'Closed a Pod to suggested members',
        detail: '',
      };
    case 'pod.interests_changed': {
      const names = list(d.interests).map(interestName).filter(Boolean);
      return { ...base, what: `Changed a Pod's interests`, detail: names.length ? `Interests: ${names.join(', ')}` : 'Interests: none' };
    }
    // L2: the member recorded their sign-up declarations (versions only).
    case 'policy.declared':
      return { ...base, what: 'Confirmed your declarations (age, Terms of Service, Privacy Policy)', detail: '' };
    // C2.1: the member changed their own self-assessed skills (details are in their skill history).
    case 'skills.updated':
      return { ...base, what: 'Changed your skills', detail: '' };
    // R-26: the last member left a Pod whose Founder had left Ceempod, so the Pod was erased.
    case 'pod.erased':
      return { ...base, what: 'A Pod you were the last member of was erased', detail: '' };
    // Fa, Fb, Guild people: block, reports and lookups. Never message or note text.
    case 'member.blocked':
      return { ...base, what: 'Blocked a member', detail: '' };
    case 'member.unblocked':
      return { ...base, what: 'Unblocked a member', detail: '' };
    case 'member.looked_up':
      return { ...base, what: 'Looked up your account to manage roles', detail: '' };
    case 'report.filed':
      return { ...base, what: 'Reported a message', detail: d.category ? `Concern: ${categoryName(str(d.category, 20))}` : '' };
    case 'report.assigned':
      return { ...base, what: 'Gave your report to a safety reviewer', detail: '' };
    case 'report.message_viewed':
      return { ...base, what: 'Read the one message you reported', detail: '' };
    case 'report.closed':
      return {
        ...base,
        what: 'Closed a report',
        detail: d.outcome ? `Outcome: ${outcomeName(str(d.outcome, 20))}${d.category ? ` (${categoryName(str(d.category, 20))})` : ''}` : '',
      };
    default:
      return { who, what: 'Other activity', detail: '', why: e.reason, known: false };
  }
}

/**
 * Keyset cursor for "Show older" (L-5): the last entry's exact time and id. The time is kept as the database
 * sent it (microseconds included): rounding it would skip or repeat entries within the same millisecond.
 */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
export function encodeCursor(e: Pick<LogEntry, 'at' | 'id'>): string {
  return `${e.at}_${e.id}`;
}
export function decodeCursor(v: unknown): { at: string; id: string } | null {
  if (typeof v !== 'string' || v.length > 100) return null;
  const cut = v.lastIndexOf('_');
  const at = v.slice(0, cut);
  const id = v.slice(cut + 1);
  if (cut < 1 || !TIMESTAMP.test(at) || !UUID.test(id)) return null;
  return { at, id };
}
