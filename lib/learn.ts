// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { SKILL_OPTIONS } from './onboarding.ts';
import { validLink } from './profile.ts';

/**
 * Learning goals and evidence (batch D1; D1 spec v1, approved 19 Nov 2026: G-1 to G-11; R-12 to R-14). Pure.
 *
 * The database is the authority (migration 20261125120000): one active goal (R-12), evidence checked and locked
 * once a reviewer is assigned (R-13), member-only reads, every submitted change audited. This module shapes the
 * Learn page: limits, checks before sending, state wording, and reading rows defensively.
 */

export const SKILLS = SKILL_OPTIONS;
const SKILL_SET = new Set(SKILLS.map((s) => s.value));
export const skillLabel = (v: string) => SKILLS.find((s) => s.value === v)?.label ?? 'a skill';

/** R-14: three levels. They change only after a review that "meets" (D3). */
export const LEVELS = ['Exploring', 'Practising', 'Demonstrated'] as const;

export const LIMITS = { goalTitle: 100, why: 300, evidenceTitle: 100, links: 3, summary: 2000, perGoal: 30 } as const;

const CONTROL_LINE = /[\u0000-\u001f\u007f]/;
const CONTROL_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function lineError(v: string, max: number, required: boolean, what: string, text = false): string | undefined {
  const t = v.trim();
  if (!t) return required ? `Enter ${what}.` : undefined;
  if (t.length > max) return `Use ${max} characters or fewer.`;
  if ((text ? CONTROL_TEXT : CONTROL_LINE).test(t)) return 'Remove the special characters.';
  return undefined;
}

export interface GoalForm {
  title: string;
  focusSkill: string;
  why: string;
}
export type GoalErrors = Partial<Record<keyof GoalForm, string>>;

export function validateGoal(g: GoalForm): GoalErrors {
  const e: GoalErrors = {};
  const title = lineError(g.title, LIMITS.goalTitle, true, 'what you want to learn');
  if (title) e.title = title;
  if (!SKILL_SET.has(g.focusSkill)) e.focusSkill = 'Choose the skill this goal is about.';
  const why = lineError(g.why, LIMITS.why, false, 'why');
  if (why) e.why = why;
  return e;
}

export interface EvidenceForm {
  title: string;
  skill: string;
  links: string[];
  summary: string;
}
export type EvidenceErrors = Partial<Record<keyof EvidenceForm, string>>;

/**
 * G-4. A draft needs a title only; submitting also needs 1 to 3 https links and the summary (the database checks
 * the same rule when the status becomes completed).
 */
export function validateEvidence(v: EvidenceForm, forSubmit: boolean): EvidenceErrors {
  const e: EvidenceErrors = {};
  const title = lineError(v.title, LIMITS.evidenceTitle, true, 'a short title');
  if (title) e.title = title;
  if (!SKILL_SET.has(v.skill)) e.skill = 'Choose the skill this shows.';
  const links = v.links.map((l) => l.trim()).filter(Boolean);
  if (links.length > LIMITS.links) e.links = `Add up to ${LIMITS.links} links.`;
  else if (links.some((l) => !validLink(l))) e.links = 'Links must be full https:// addresses.';
  else if (new Set(links).size !== links.length) e.links = 'Each link can be added once.';
  else if (forSubmit && links.length === 0) e.links = 'Add at least one link to your work.';
  const summary = lineError(v.summary, LIMITS.summary, forSubmit, 'what you did and what you learned', true);
  if (summary) e.summary = summary;
  return e;
}

const orNull = (s: string) => (s.trim() === '' ? null : s.trim());

/** The JSON save_evidence(p_fields) expects. */
export function evidencePayload(v: EvidenceForm): Record<string, string | string[] | null> {
  return {
    title: v.title.trim(),
    skill: v.skill,
    links: [...new Set(v.links.map((l) => l.trim()).filter(Boolean))],
    summary: orNull(v.summary),
  };
}

/* ------------------------------------------------------------------------------------------ reading */

export type GoalStatus = 'active' | 'finished' | 'set_aside';
export interface Goal {
  id: string;
  title: string;
  focusSkill: string;
  why: string;
  status: GoalStatus;
  createdAt: string;
  closedAt: string;
}
export type EvidenceStatus = 'draft' | 'completed';
export interface Evidence {
  id: string;
  goalId: string;
  skill: string;
  title: string;
  links: string[];
  summary: string;
  status: EvidenceStatus;
  submittedAt: string;
  assigned: boolean;
  updatedAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');

export function parseGoal(row: unknown): Goal | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const status = str(r.status, 20);
  if (!UUID.test(str(r.id, 64)) || !['active', 'finished', 'set_aside'].includes(status)) return null;
  return {
    id: str(r.id, 64),
    title: str(r.title, LIMITS.goalTitle),
    focusSkill: SKILL_SET.has(str(r.focus_skill, 40)) ? str(r.focus_skill, 40) : '',
    why: str(r.why, LIMITS.why),
    status: status as GoalStatus,
    createdAt: str(r.created_at, 64),
    closedAt: str(r.closed_at, 64),
  };
}

export function parseEvidence(row: unknown): Evidence | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const status = str(r.status, 20);
  if (!UUID.test(str(r.id, 64)) || !['draft', 'completed'].includes(status)) return null;
  return {
    id: str(r.id, 64),
    goalId: str(r.goal_id, 64),
    skill: SKILL_SET.has(str(r.skill, 40)) ? str(r.skill, 40) : '',
    title: str(r.title, LIMITS.evidenceTitle),
    links: Array.isArray(r.links) ? r.links.filter((l): l is string => typeof l === 'string' && validLink(l)).slice(0, 3) : [],
    summary: str(r.summary, LIMITS.summary),
    status: status as EvidenceStatus,
    submittedAt: str(r.submitted_at, 64),
    assigned: typeof r.assigned_at === 'string' && r.assigned_at !== '',
    updatedAt: str(r.updated_at, 64),
  };
}

/** G-5: the words for each state. */
export function evidenceState(e: Pick<Evidence, 'status' | 'assigned'>): string {
  if (e.status === 'draft') return 'Draft, not sent';
  return e.assigned ? 'In review' : 'Completed, review pending';
}

/** G-6, G-7: what the member may still do with an item (the database enforces the same). */
export function evidenceActions(e: Pick<Evidence, 'status' | 'assigned'>, goalActive: boolean) {
  const open = goalActive && !e.assigned;
  return {
    edit: open,
    submit: open && e.status === 'draft',
    withdraw: open && e.status === 'completed',
    delete: open && e.status === 'draft',
  };
}

export const goalOutcomeLabel = (s: GoalStatus) =>
  s === 'finished' ? 'Finished' : s === 'set_aside' ? 'Set aside' : 'Active';

/* ------------------------------------------------------------------------------------- levels (D3) */

export type Level = 'exploring' | 'practising' | 'demonstrated';
export const LEVEL_LABEL: Record<Level, string> = { exploring: 'Exploring', practising: 'Practising', demonstrated: 'Demonstrated' };
export interface SkillLevel {
  skill: string;
  level: Level;
  /** S-6: each raise, with the evidence it came from. */
  basis: { title: string; to: Level; at: string }[];
}

/** get_my_levels() JSON (S-1, S-6). Untrusted: unknown skills and levels are dropped. */
export function parseLevels(raw: unknown): SkillLevel[] {
  const isLevel = (v: unknown): v is Level => v === 'exploring' || v === 'practising' || v === 'demonstrated';
  return (Array.isArray(raw) ? raw : []).flatMap((r) => {
    const o = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
    if (!SKILL_SET.has(str(o.skill, 40)) || !isLevel(o.level)) return [];
    const basis = (Array.isArray(o.basis) ? o.basis : []).flatMap((b) => {
      const x = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
      return isLevel(x.to) ? [{ title: str(x.title, LIMITS.evidenceTitle), to: x.to, at: str(x.at, 64) }] : [];
    });
    return [{ skill: str(o.skill, 40), level: o.level, basis }];
  });
}
