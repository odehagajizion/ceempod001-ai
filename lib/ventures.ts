import type { Role } from './routes';
// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import { INTEREST_OPTIONS, type Option } from './legacy-setup.ts';
import type { Loaded } from './pods.ts';

/**
 * Ventures and Guild review (UI-1D screens; E1 + H3 spec v1, R-18). Pure: no network, no secrets.
 *
 * A venture application is a member's venture proposal, reviewed by the Guild, with a decision and feedback the
 * applicant sees. Confidential notes stay inside the Guild and are never part of the applicant's view.
 *
 * The database is the authority (migration 20261204120000): it checks every value, who may read or decide, and
 * independence (review_conflict). This module validates forms early, maps the database's answers defensively and
 * shapes the screens; lib/ventures-data.ts loads on the server. Still NOT built (placeholders only): analytics
 * scoping (GAP-07) and removing or pausing members (GAP-08). "Mentoring" is not offered (R-05).
 */

/* ------------------------------------------------------------------ application form */

export const STAGE_OPTIONS: readonly Option[] = [
  { value: 'idea', label: 'An idea', hint: 'Not built yet.' },
  { value: 'prototype', label: 'A prototype', hint: 'Something people can try.' },
  { value: 'users', label: 'Early users', hint: 'People use it regularly.' },
  { value: 'revenue', label: 'Early revenue', hint: 'Someone pays for it.' },
];

export const TEAM_OPTIONS: readonly Option[] = [
  { value: 'solo', label: 'Just me so far' },
  { value: 'pod', label: 'With my Pod' },
  { value: 'others', label: 'With people outside Ceempod' },
];

export const SUPPORT_OPTIONS: readonly Option[] = [
  { value: 'teammates', label: 'Teammates to build with' },
  { value: 'feedback', label: 'Honest feedback on the idea' },
  { value: 'technical', label: 'Technical help' },
  { value: 'design', label: 'Design help' },
  { value: 'business', label: 'Business and market help' },
];

export const AREA_OPTIONS: readonly Option[] = INTEREST_OPTIONS;

export const APPLICATION_STEPS = [
  { id: 'venture', title: 'Your venture' },
  { id: 'problem', title: 'Problem and approach' },
  { id: 'stage', title: 'Stage and team' },
  { id: 'support', title: 'Support and links' },
  { id: 'review', title: 'Review and submit' },
] as const;
export type ApplicationStepId = (typeof APPLICATION_STEPS)[number]['id'];

export interface ApplicationDraft {
  name: string;
  summary: string;
  areas: string[];
  problem: string;
  approach: string;
  stage: string;
  team: string;
  support: string[];
  links: string[];
  accurate: boolean;
  understandsReview: boolean;
}

export const EMPTY_APPLICATION: ApplicationDraft = {
  name: '',
  summary: '',
  areas: [],
  problem: '',
  approach: '',
  stage: '',
  team: '',
  support: [],
  links: [''],
  accurate: false,
  understandsReview: false,
};

export const APP_LIMITS = {
  name: [3, 60],
  summary: [20, 140],
  areas: 3,
  longText: [40, 1200],
  links: 3,
  link: 500,
} as const;

const values = (o: readonly Option[]) => new Set(o.map((x) => x.value));
const AREAS = values(AREA_OPTIONS);
const STAGES = values(STAGE_OPTIONS);
const TEAMS = values(TEAM_OPTIONS);
const SUPPORT = values(SUPPORT_OPTIONS);
const within = (s: string, [min, max]: readonly [number, number]) =>
  s.length >= min && s.length <= max;

/** https links people can open; no credentials, no local hosts. */
export function validLink(raw: string): boolean {
  const s = raw.trim();
  if (s === '' || s.length > APP_LIMITS.link || /\s/.test(s)) return false;
  try {
    const u = new URL(s);
    return (
      u.protocol === 'https:' && u.hostname.includes('.') && u.username === '' && u.password === ''
    );
  } catch {
    return false;
  }
}

export type ApplicationErrors = Partial<Record<keyof ApplicationDraft, string>>;

export function validateApplication(
  step: ApplicationStepId,
  d: ApplicationDraft,
): ApplicationErrors {
  const e: ApplicationErrors = {};
  if (step === 'venture') {
    if (!within(d.name.trim(), APP_LIMITS.name))
      e.name = `Name the venture in ${APP_LIMITS.name[0]} to ${APP_LIMITS.name[1]} characters.`;
    if (!within(d.summary.trim(), APP_LIMITS.summary))
      e.summary = `Describe it in one sentence of ${APP_LIMITS.summary[0]} to ${APP_LIMITS.summary[1]} characters.`;
    if (d.areas.length === 0 || d.areas.some((a) => !AREAS.has(a)))
      e.areas = 'Choose at least one area.';
    else if (d.areas.length > APP_LIMITS.areas) e.areas = `Choose up to ${APP_LIMITS.areas} areas.`;
  }
  if (step === 'problem') {
    const [min, max] = APP_LIMITS.longText;
    if (!within(d.problem.trim(), APP_LIMITS.longText))
      e.problem = `Describe the problem and who has it in ${min} to ${max} characters.`;
    if (!within(d.approach.trim(), APP_LIMITS.longText))
      e.approach = `Describe your approach in ${min} to ${max} characters.`;
  }
  if (step === 'stage') {
    if (!STAGES.has(d.stage)) e.stage = 'Choose the stage the venture is at.';
    if (!TEAMS.has(d.team)) e.team = 'Choose who you are working with.';
  }
  if (step === 'support') {
    if (d.support.length === 0 || d.support.some((s) => !SUPPORT.has(s)))
      e.support = 'Choose at least one kind of support.';
    const links = d.links.map((l) => l.trim()).filter(Boolean);
    if (links.length > APP_LIMITS.links) e.links = `Add up to ${APP_LIMITS.links} links.`;
    else if (links.some((l) => !validLink(l))) e.links = 'Links must be full https:// addresses.';
  }
  if (step === 'review') {
    if (!d.accurate) e.accurate = 'Confirm that the application is accurate.';
    if (!d.understandsReview)
      e.understandsReview = 'Confirm that you understand how the Guild reviews applications.';
  }
  return e;
}

export function applicationComplete(d: ApplicationDraft): boolean {
  return APPLICATION_STEPS.every((s) => Object.keys(validateApplication(s.id, d)).length === 0);
}

/* ------------------------------------------------------------------ status and records */

export const APPLICATION_STATUSES = {
  submitted: {
    label: 'Submitted',
    tone: 'info',
    body: 'The Guild has your application and will assign a reviewer.',
  },
  'in-review': {
    label: 'In review',
    tone: 'info',
    body: 'A Guild reviewer is reading your application.',
  },
  'changes-requested': {
    label: 'Changes requested',
    tone: 'warning',
    body: 'The Guild asked for changes. Read the feedback and update your application.',
  },
  accepted: {
    label: 'Accepted',
    tone: 'success',
    body: 'Your venture is accepted. Next, form or grow its Pod.',
  },
  declined: {
    label: 'Not accepted',
    tone: 'danger',
    body: 'Not accepted this time. The feedback explains why and what would change the outcome.',
  },
} as const;
export type ApplicationStatus = keyof typeof APPLICATION_STATUSES;
export type DecisionOutcome = 'accepted' | 'changes-requested' | 'declined';

export interface ApplicationEvent {
  id: string;
  at: string;
  status: ApplicationStatus;
  /** Feedback written for the applicant (decisions only). */
  feedback?: string;
}

/** What the applicant sees. It has no field for confidential notes. */
export interface ApplicantApplication {
  id: string;
  /** The reference shown to people (for example V-2001); 0 for previews. */
  ref?: number;
  name: string;
  summary: string;
  status: ApplicationStatus;
  submittedAt: string;
  history: ApplicationEvent[];
  /** The applicant's own latest answers (their own data; used to resubmit after changes are requested). */
  draft?: ApplicationDraft;
}

export interface ConfidentialNote {
  id: string;
  at: string;
  author: string;
  text: string;
}

/** The Guild's record: the application plus Guild-only notes. */
export interface GuildApplication extends ApplicantApplication {
  applicantName: string;
  draft: ApplicationDraft;
  confidentialNotes: ConfidentialNote[];
  /** The database's answer: a Guild lead at aal2 may decide. Absent in previews. */
  canDecide?: boolean;
}

/**
 * The applicant's view of a Guild record. Built field by field (never by spreading the record), so a field
 * added to the Guild record can never leak to the applicant by accident.
 */
export function toApplicantView(g: GuildApplication): ApplicantApplication {
  return {
    id: g.id,
    name: g.name,
    summary: g.summary,
    status: g.status,
    submittedAt: g.submittedAt,
    history: g.history.map((h) => ({
      id: h.id,
      at: h.at,
      status: h.status,
      ...(h.feedback ? { feedback: h.feedback } : {}),
    })),
  };
}

/** The latest feedback written for the applicant, if any. */
export function latestFeedback(a: ApplicantApplication): ApplicationEvent | undefined {
  return [...a.history].reverse().find((h) => h.feedback);
}

/* ------------------------------------------------------------------ Guild permissions */

/**
 * Provisional permissions (UI-1D), the most conservative reading until operating decisions are made:
 * Guild reviewers and leads review applications and write confidential notes; only Guild leads record
 * decisions; Guild safety reviewers work on reports, not applications. Enforcement belongs on the server
 * (data access layer and RLS) when it exists; this function only shapes the interface.
 */
export type GuildAction = 'view-applications' | 'write-note' | 'decide';
const PERMISSIONS: Record<GuildAction, readonly Role[]> = {
  'view-applications': ['guild_reviewer', 'guild_lead'],
  'write-note': ['guild_reviewer', 'guild_lead'],
  decide: ['guild_lead'],
};
export function guildCan(roles: readonly Role[], action: GuildAction): boolean {
  return roles.some((r) => PERMISSIONS[action].includes(r));
}

export const DECISION_LIMITS = { feedback: [40, 1500], note: [5, 1500] } as const;

export function validateDecision(outcome: string, feedback: string): string {
  if (!['accepted', 'changes-requested', 'declined'].includes(outcome)) return 'Choose a decision.';
  const [min, max] = DECISION_LIMITS.feedback;
  if (!within(feedback.trim(), DECISION_LIMITS.feedback))
    return `Write feedback for the applicant in ${min} to ${max} characters. Explain the reason and what would change it.`;
  return '';
}

export function validateNote(text: string): string {
  const [min, max] = DECISION_LIMITS.note;
  return within(text.trim(), DECISION_LIMITS.note)
    ? ''
    : `Write the note in ${min} to ${max} characters.`;
}

/* ------------------------------------------------------------------ data (E1 + H3) */

/**
 * What a page receives (loaded on the server by lib/ventures-data.ts). The database decides who may see what;
 * `forbidden` and `unavailable` are shown honestly, never as empty lists.
 */
export type GuildLoaded<T> = Loaded<T> | { kind: 'forbidden' } | { kind: 'unavailable' };

/** One row of the Guild queue (V-5): content only when the reviewer may work on it, otherwise why not. */
export interface QueueItem {
  id: string;
  ref: number;
  status: ApplicationStatus;
  submittedAt: string;
  name?: string;
  summary?: string;
  // No applicant name in the queue: it is shown, and logged, only when an application is opened (R-09).
  conflict?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Database statuses use underscores; the screens use the UI-1D names. */
const FROM_DB: Record<string, ApplicationStatus> = {
  submitted: 'submitted',
  in_review: 'in-review',
  changes_requested: 'changes-requested',
  accepted: 'accepted',
  declined: 'declined',
};
export const statusFromDb = (s: unknown): ApplicationStatus | null =>
  typeof s === 'string' && s in FROM_DB ? (FROM_DB[s] ?? null) : null;
/** The database's name for a decision outcome. */
export const outcomeToDb = (o: DecisionOutcome) =>
  o === 'changes-requested' ? 'changes_requested' : o;

/** Why a reviewer cannot see an application (review_conflict). */
export const CONFLICT_NAMES: Record<string, string> = {
  self: 'your own application',
  declared_link: 'someone you declared a link with',
  same_pod: 'someone in a Pod with you',
};

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const strs = (v: unknown, max = 10) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : [];

/** The form's answers from the database's proposal JSON (the confirmations are the applicant's own). */
export function draftFromDb(raw: unknown): ApplicationDraft {
  const p = obj(raw);
  const links = strs(p.links, APP_LIMITS.links);
  return {
    name: str(p.name, APP_LIMITS.name[1]),
    summary: str(p.summary, APP_LIMITS.summary[1]),
    areas: strs(p.areas, APP_LIMITS.areas).filter((a) => AREAS.has(a)),
    problem: str(p.problem, APP_LIMITS.longText[1]),
    approach: str(p.approach, APP_LIMITS.longText[1]),
    stage: STAGES.has(str(p.stage)) ? str(p.stage) : '',
    team: TEAMS.has(str(p.team)) ? str(p.team) : '',
    support: strs(p.support).filter((s) => SUPPORT.has(s)),
    links: links.length ? links : [''],
    accurate: false,
    understandsReview: false,
  };
}

/** The proposal JSON submit_venture and resubmit_venture expect: only the database's keys. */
export function proposalPayload(d: ApplicationDraft) {
  return {
    name: d.name.trim(),
    summary: d.summary.trim(),
    areas: d.areas,
    problem: d.problem.trim(),
    approach: d.approach.trim(),
    stage: d.stage,
    team: d.team,
    support: d.support,
    links: d.links.map((l) => l.trim()).filter(Boolean),
  };
}

function historyFromDb(raw: unknown): ApplicationEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((h) => {
    const e = obj(h);
    const status = statusFromDb(e.status);
    if (!isUuid(e.id) || !status) return [];
    const feedback = str(e.feedback, DECISION_LIMITS.feedback[1]);
    return [{ id: e.id, at: str(e.at, 40), status, ...(feedback ? { feedback } : {}) }];
  });
}

/** get_my_ventures(): the applicant's own applications. There is no field for notes. */
export function parseMyVentures(raw: unknown): ApplicantApplication[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const a = obj(r);
    const status = statusFromDb(a.status);
    if (!isUuid(a.application_id) || !status) return [];
    const draft = draftFromDb(a.proposal);
    return [
      {
        id: a.application_id,
        ref: typeof a.ref === 'number' ? a.ref : 0,
        name: draft.name,
        summary: draft.summary,
        status,
        submittedAt: str(a.created_at, 40),
        history: historyFromDb(a.history),
        draft,
      },
    ];
  });
}

/** get_venture_queue(): rows the reviewer may open carry content; the others only say why not. */
export function parseQueue(raw: unknown): QueueItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const a = obj(r);
    const status = statusFromDb(a.status);
    if (!isUuid(a.application_id) || !status) return [];
    const base = {
      id: a.application_id,
      ref: typeof a.ref === 'number' ? a.ref : 0,
      status,
      submittedAt: str(a.created_at, 40),
    };
    const conflict = str(a.conflict, 40);
    return [
      conflict
        ? { ...base, conflict }
        : {
            ...base,
            name: str(a.name, APP_LIMITS.name[1]),
            summary: str(a.summary, APP_LIMITS.summary[1]),
          },
    ];
  });
}

const NOTE_AUTHORS: Record<string, string> = {
  you: 'You',
  guild_lead: 'A Guild lead',
  guild_reviewer: 'A Guild reviewer',
};

/** get_venture_application(): the Guild's record, or null when the answer is malformed. */
export function parseGuildApplication(raw: unknown): GuildApplication | null {
  const a = obj(raw);
  const status = statusFromDb(a.status);
  if (!isUuid(a.application_id) || !status) return null;
  const draft = draftFromDb(a.proposal);
  const notes = Array.isArray(a.notes) ? a.notes : [];
  return {
    id: a.application_id,
    ref: typeof a.ref === 'number' ? a.ref : 0,
    name: draft.name,
    summary: draft.summary,
    status,
    submittedAt: str(a.created_at, 40),
    history: historyFromDb(a.history),
    applicantName: str(a.applicant, 80) || 'A Ceempod member',
    draft,
    confidentialNotes: notes.flatMap((n) => {
      const x = obj(n);
      if (!isUuid(x.id)) return [];
      return [
        {
          id: x.id,
          at: str(x.at, 40),
          author: NOTE_AUTHORS[str(x.author, 20)] ?? 'A Guild member',
          text: str(x.text, DECISION_LIMITS.note[1]),
        },
      ];
    }),
    canDecide: a.can_decide === true,
  };
}

/** Counts per status for the queue header, from the records given (no estimates). */
export function statusCounts(
  apps: readonly Pick<ApplicantApplication, 'status'>[],
): Record<ApplicationStatus, number> {
  const out = {
    submitted: 0,
    'in-review': 0,
    'changes-requested': 0,
    accepted: 0,
    declined: 0,
  } as Record<ApplicationStatus, number>;
  for (const a of apps) if (a.status in out) out[a.status]++;
  return out;
}
