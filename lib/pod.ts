// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { INTEREST_OPTIONS, SKILL_OPTIONS, type Option } from './onboarding.ts';
import { leadKind, type LeadKind } from './leads.ts';

/**
 * Pods and membership (batch E2a; E2a spec v1, approved 19 Nov 2026: E-1 to E-10; R-19, R-20, R-23). Pure.
 *
 * The database is the authority (migration 20261129120000): who may create, join, decide, leave or close; seats and
 * pilot limits; members-only Pod pages ("not found" for anyone else); names shown only as each member allows.
 * This module shapes the screens, checks forms before sending, and reads the functions' JSON defensively.
 */

export const FOCUS_SKILLS = SKILL_OPTIONS;
const SKILLS = new Set(FOCUS_SKILLS.map((s) => s.value));
export const WEEKLY_TIME: readonly Option[] = [
  { value: 'lt3', label: 'Under 3 hours a week' },
  { value: '3-6', label: '3 to 6 hours a week' },
  { value: '6-10', label: '6 to 10 hours a week' },
  { value: 'gt10', label: 'Over 10 hours a week' },
];
export const RHYTHM: readonly Option[] = [
  { value: 'async', label: 'Mostly in our own time' },
  { value: 'weekly', label: 'A weekly check-in' },
  { value: 'live', label: 'Working together live' },
];
export const LABELS: readonly Option[] = [
  { value: 'learner', label: 'Learner' },
  { value: 'builder', label: 'Builder' },
];
export const LIMITS = { name: 60, purposeMin: 20, purpose: 400, skills: 3, seatsMin: 3, seatsMax: 6, note: 500, interests: 2 } as const;
/** E3a (PE-6): optional Pod interests, from the onboarding interest list. */
export const POD_INTERESTS = INTEREST_OPTIONS;
const INTERESTS = new Set(POD_INTERESTS.map((o) => o.value));
const label = (o: readonly Option[], v: string) => o.find((x) => x.value === v)?.label ?? '';
export const skillName = (v: string) => label(FOCUS_SKILLS, v);
export const weeklyTimeName = (v: string) => label(WEEKLY_TIME, v);
export const rhythmName = (v: string) => label(RHYTHM, v);
export const labelName = (v: string) => label(LABELS, v);
export const interestName = (v: string) => label(POD_INTERESTS, v);

/** PE-6: up to 2 interests from the list, no repeats. The database checks the same. */
export const interestsOk = (v: string[]) =>
  v.length <= LIMITS.interests && v.every((x) => INTERESTS.has(x)) && new Set(v).size === v.length;

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export interface PodForm {
  name: string;
  purpose: string;
  focusSkills: string[];
  seats: number;
  weeklyTime: string;
  rhythm: string;
  label: string;
}
export type PodErrors = Partial<Record<keyof PodForm, string>>;

/** E-2: the same rules the database checks. */
export function validatePod(f: PodForm): PodErrors {
  const e: PodErrors = {};
  const name = f.name.trim();
  if (!name) e.name = 'Give the Pod a name.';
  else if (name.length > LIMITS.name) e.name = `Use ${LIMITS.name} characters or fewer.`;
  else if (CONTROL.test(name) || /[\n\t]/.test(name)) e.name = 'Use one line without special characters.';
  const purpose = f.purpose.trim();
  if (purpose.length < LIMITS.purposeMin) e.purpose = `Say what the Pod will work on, in at least ${LIMITS.purposeMin} characters.`;
  else if (purpose.length > LIMITS.purpose) e.purpose = `Use ${LIMITS.purpose} characters or fewer.`;
  else if (CONTROL.test(purpose)) e.purpose = 'Remove the special characters.';
  if (f.focusSkills.length < 1 || f.focusSkills.length > LIMITS.skills || !f.focusSkills.every((s) => SKILLS.has(s)))
    e.focusSkills = `Choose 1 to ${LIMITS.skills} focus skills.`;
  if (!Number.isInteger(f.seats) || f.seats < LIMITS.seatsMin || f.seats > LIMITS.seatsMax)
    e.seats = `Choose ${LIMITS.seatsMin} to ${LIMITS.seatsMax} seats, including you.`;
  if (!WEEKLY_TIME.some((o) => o.value === f.weeklyTime)) e.weeklyTime = 'Choose the weekly time.';
  if (!RHYTHM.some((o) => o.value === f.rhythm)) e.rhythm = 'Choose how the Pod works.';
  if (!LABELS.some((o) => o.value === f.label)) e.label = 'Choose Learner or Builder.';
  return e;
}

/* ----------------------------------------------------------------------------------------- reading */

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PodCard {
  podId: string;
  name: string;
  purpose: string;
  focusSkills: string[];
  seats: number;
  openSeats: number;
  weeklyTime: string;
  rhythm: string;
  /** E3a (PE-6): may be empty. */
  interests: string[];
  founder: string;
  /** R-26b: who leads the Pod. `founder` names the Founder or, with no Founder, the interim lead. */
  lead: LeadKind;
}
export function parseCard(raw: unknown): PodCard | null {
  const c = obj(raw);
  if (!UUID.test(str(c.pod_id, 64))) return null;
  return {
    podId: str(c.pod_id, 64),
    name: str(c.name, LIMITS.name),
    purpose: str(c.purpose, LIMITS.purpose),
    focusSkills: Array.isArray(c.focus_skills) ? c.focus_skills.filter((s): s is string => typeof s === 'string' && SKILLS.has(s)) : [],
    seats: num(c.seats),
    openSeats: Math.max(0, num(c.open_seats)),
    weeklyTime: str(c.weekly_time, 10),
    rhythm: str(c.rhythm, 10),
    interests: Array.isArray(c.interests)
      ? c.interests.filter((s): s is string => typeof s === 'string' && INTERESTS.has(s)).slice(0, LIMITS.interests)
      : [],
    founder: str(c.founder, 50) || 'A Ceempod member',
    lead: leadKind(c.lead),
  };
}
export const parseCards = (raw: unknown) => (Array.isArray(raw) ? raw : []).map(parseCard).filter((c): c is PodCard => !!c);

export interface MyPod extends PodCard {
  role: 'founder' | 'member' | 'interim_lead';
  label: string;
  pendingRequests: number;
}
export interface MyRequest {
  requestId: string;
  podId: string;
  podName: string;
  label: string;
  requestedAt: string;
}
export function parseMyPods(raw: unknown): { pods: MyPod[]; requests: MyRequest[] } {
  const o = obj(raw);
  const pods = (Array.isArray(o.pods) ? o.pods : []).flatMap((p) => {
    const card = parseCard(p);
    const x = obj(p);
    return card ? [{ ...card, role: x.role === 'founder' ? ('founder' as const) : x.role === 'interim_lead' ? ('interim_lead' as const) : ('member' as const), label: str(x.label, 10), pendingRequests: num(x.pending_requests) }] : [];
  });
  const requests = (Array.isArray(o.requests) ? o.requests : []).map(obj).flatMap((r) =>
    UUID.test(str(r.request_id, 64)) ? [{ requestId: str(r.request_id, 64), podId: str(r.pod_id, 64), podName: str(r.pod_name, LIMITS.name), label: str(r.label, 10), requestedAt: str(r.requested_at, 64) }] : [],
  );
  return { pods, requests };
}

/**
 * E3: a Pod's skill coverage (get_pod_skill_coverage), for its members. Per focus skill, how many current members can
 * contribute it and how many are learning it, counted ONLY among members who share their Skills row with My Pods or
 * All members (`sharing` of `members`). Counts only: never names, levels or a score.
 */
export interface SkillCoverage {
  members: number;
  sharing: number;
  skills: { skill: string; contribute: number; learn: number }[];
}
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
export function parseCoverage(raw: unknown): SkillCoverage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const members = count(o.members);
  const sharing = Math.min(count(o.sharing), members);
  const skills = (Array.isArray(o.skills) ? o.skills : []).flatMap((r) => {
    if (!r || typeof r !== 'object') return [];
    const x = r as Record<string, unknown>;
    if (typeof x.skill !== 'string' || !SKILLS.has(x.skill)) return [];
    return [{ skill: x.skill, contribute: Math.min(count(x.contribute), sharing), learn: Math.min(count(x.learn), sharing) }];
  });
  return { members, sharing, skills };
}
/** One focus skill in plain words, e.g. "1 can contribute, 2 learning" or "No one contributes it yet". */
export function coverageLine(s: SkillCoverage['skills'][number]): string {
  return [s.contribute === 0 ? 'No one contributes it yet' : `${s.contribute} can contribute`, s.learn === 0 ? '' : `${s.learn} learning`]
    .filter(Boolean)
    .join(', ');
}

export interface PodDetail extends PodCard {
  status: 'open' | 'closed';
  /** The Founder, or the interim lead (R-26b): the lead's tools are theirs. */
  founderIsMe: boolean;
  /** E3a (PE-4): the Founder's own setting; null for everyone else. */
  openToSuggestions: boolean | null;
  /** R-26b: whether this member asked the Guild for an interim lead. */
  leadRequested: boolean;
  members: { name: string; role: string; label: string; isMe: boolean }[];
  requests: { requestId: string; name: string; note: string; label: string; requestedAt: string }[];
}
export function parseDetail(raw: unknown): PodDetail | null {
  const card = parseCard(raw);
  if (!card) return null;
  const o = obj(raw);
  return {
    ...card,
    status: o.status === 'closed' ? 'closed' : 'open',
    founderIsMe: o.founder_is_me === true,
    openToSuggestions: o.founder_is_me === true && typeof o.open_to_suggestions === 'boolean' ? o.open_to_suggestions : null,
    leadRequested: o.lead_requested === true,
    members: (Array.isArray(o.members) ? o.members : []).map(obj).map((m) => ({
      name: str(m.name, 50) || 'A Ceempod member',
      role: m.role === 'founder' ? 'founder' : m.role === 'interim_lead' ? 'interim_lead' : 'member',
      label: str(m.label, 10),
      isMe: m.is_me === true,
    })),
    requests: (Array.isArray(o.requests) ? o.requests : []).map(obj).flatMap((r) =>
      UUID.test(str(r.request_id, 64))
        ? [{ requestId: str(r.request_id, 64), name: str(r.name, 50) || 'A Ceempod member', note: str(r.note, LIMITS.note), label: str(r.label, 10), requestedAt: str(r.requested_at, 64) }]
        : [],
    ),
  };
}
