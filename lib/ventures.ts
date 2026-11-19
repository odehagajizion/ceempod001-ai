import type { Role } from './routes';
import type { Viewer } from './viewer';
// Explicit .ts extension: the unit tests run this module directly with Node's type stripping.
import { INTEREST_OPTIONS, type Option } from './legacy-setup.ts';
import type { Loaded } from './pods.ts';

/**
 * Ventures and Guild operations (UI-1D).
 *
 * Product decision (from the UI-1 brief; resolves readiness-plan GAP-12 for this batch): a venture
 * application is a member's venture proposal, reviewed by the Guild, with a decision and feedback the
 * applicant sees. Confidential notes stay inside the Guild and are never part of the applicant's view.
 *
 * Still unresolved and therefore NOT built (placeholders only): how Guild roles are granted (GAP-13),
 * analytics scoping (GAP-07), removing or pausing members (GAP-08) and reviewer operations.
 *
 * No data source exists yet (accounts C1, database B1, roles B2). Loaders never return applications, and
 * nothing here invents applicants, decisions or notes.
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
  { value: 'mentoring', label: 'Mentoring from experienced builders' },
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
  name: string;
  summary: string;
  status: ApplicationStatus;
  submittedAt: string;
  history: ApplicationEvent[];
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

/* ------------------------------------------------------------------ loaders */

export type GuildLoaded<T> = Loaded<T> | { kind: 'forbidden' };

export async function getMyApplications(viewer: Viewer): Promise<Loaded<ApplicantApplication[]>> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  return { kind: 'not-connected' };
}

/** The Guild application queue. Checked in this order: signed in, permitted, data source. */
export async function getGuildQueue(viewer: Viewer): Promise<GuildLoaded<GuildApplication[]>> {
  if (!viewer.signedIn) return { kind: 'signed-out' };
  if (!guildCan(viewer.roles, 'view-applications')) return { kind: 'forbidden' };
  return { kind: 'not-connected' };
}

const APP_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
export async function getGuildApplication(
  viewer: Viewer,
  id: string,
): Promise<GuildLoaded<GuildApplication>> {
  if (!APP_ID.test(id)) return { kind: 'not-found' };
  if (!viewer.signedIn) return { kind: 'signed-out' };
  if (!guildCan(viewer.roles, 'view-applications')) return { kind: 'forbidden' };
  return { kind: 'not-connected' };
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
