// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { validLink } from './profile.ts';

/**
 * Evidence review (batch D2; D2 spec v1, approved 19 Nov 2026: V-1 to V-13; R-16). Pure.
 *
 * The database is the authority (migration 20261126120000): who may assign, review or reply; the conflict check;
 * the repeat warning; that a review needs four ratings, a decision and feedback; that sent reviews never change.
 * This module shapes the screens and reads the functions' JSON defensively. The member never learns who reviewed.
 */

/** V-4: four general criteria for all evidence (there are no activities yet). */
export const CRITERIA = [
  'The work does what the goal needed.',
  'It shows the skill named.',
  'It is the member’s own work, with any help credited.',
  'The write-up says what to change next.',
] as const;

/**
 * C2.2: what evidence of a skill can look like, for the two skills whose work is mostly plans and decisions rather than a
 * built thing. Guidance for reading criterion 2 ("It shows the skill named") only: no score, no extra criterion, and the
 * decision stays the reviewer's (V-4, V-5 unchanged). Wording approved by the founder, 25 November 2026. Other skills: the four criteria.
 */
export const SKILL_GUIDANCE: Readonly<Partial<Record<string, string>>> = {
  product:
    'Product management can be shown by a problem statement, user or market findings, a prioritised plan or roadmap, a ' +
    'specification with acceptance criteria, or a decision write-up. Look for the member’s own reasoning about users, ' +
    'priorities and trade-offs, not only the finished document.',
  business:
    'Business and entrepreneurship can be shown by a business model or canvas, a costed plan or simple budget, pricing ' +
    'or market sizing, customer conversations, or a pitch. Look for stated assumptions and numbers or claims that can be ' +
    'followed. Real revenue or a registered business is not needed.',
};

export const RATINGS = [
  { value: 'not_yet', label: 'Not yet' },
  { value: 'meets', label: 'Meets' },
  { value: 'strong', label: 'Strong' },
] as const;
export type Rating = (typeof RATINGS)[number]['value'];
const RATING_SET = new Set<string>(RATINGS.map((r) => r.value));
export const ratingLabel = (r: string) => RATINGS.find((x) => x.value === r)?.label ?? '';

/** V-5: the two final decisions; "I need more information" is a question, not a decision. */
export const DECISIONS = [
  { value: 'meets', label: 'Meets the standard', hint: 'A level can rise once reviews count towards levels.' },
  { value: 'not_yet', label: 'Not yet: revise and resubmit', hint: 'No penalty. The member can send a revised version.' },
] as const;
export type Decision = (typeof DECISIONS)[number]['value'];
export const decisionLabel = (d: string) => DECISIONS.find((x) => x.value === d)?.label ?? '';

export const FEEDBACK_MAX = 2000;

export interface ReviewForm {
  ratings: string[];
  decision: string;
  feedback: string;
}
export type ReviewErrors = Partial<Record<'ratings' | 'decision' | 'feedback', string>>;

const CONTROL_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/** V-6: sending needs all four ratings, a decision and feedback (the database refuses anything less). */
export function validateReview(r: ReviewForm): ReviewErrors {
  const e: ReviewErrors = {};
  if (r.ratings.length !== CRITERIA.length || !r.ratings.every((x) => RATING_SET.has(x)))
    e.ratings = 'Rate all four criteria.';
  if (!DECISIONS.some((d) => d.value === r.decision)) e.decision = 'Choose a decision.';
  const f = r.feedback.trim();
  if (!f) e.feedback = 'Write feedback the member can use.';
  else if (f.length > FEEDBACK_MAX) e.feedback = `Use ${FEEDBACK_MAX} characters or fewer.`;
  else if (CONTROL_TEXT.test(f)) e.feedback = 'Remove the special characters.';
  return e;
}

export function textError(v: string, what: string): string | undefined {
  const t = v.trim();
  if (!t) return `Write ${what}.`;
  if (t.length > FEEDBACK_MAX) return `Use ${FEEDBACK_MAX} characters or fewer.`;
  if (CONTROL_TEXT.test(t)) return 'Remove the special characters.';
  return undefined;
}

/* ----------------------------------------------------------------------------------- reading JSON */

const str = (v: unknown, max = FEEDBACK_MAX) => (typeof v === 'string' ? v.slice(0, max) : '');
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

export interface SentReview {
  ratings: Rating[];
  decision: Decision | '';
  feedback: string;
  sentAt: string;
}
export interface Question {
  question: string;
  askedAt: string;
  reply: string;
  repliedAt: string;
}
export interface ReviewThread {
  assignmentId: string;
  status: 'open' | 'sent';
  assignedAt: string;
  question: Question | null;
  review: SentReview | null;
  corrections: { body: string; addedAt: string }[];
  /** D4: the member's appeal of this review, and until when one can be filed. */
  appeal: AppealState | null;
  appealUntil: string;
}

function parseReview(v: unknown): SentReview | null {
  const r = obj(v);
  if (!r.decision) return null;
  const ratings = [r.rating_1, r.rating_2, r.rating_3, r.rating_4].map((x) => (RATING_SET.has(str(x, 10)) ? str(x, 10) : '')) as Rating[];
  return {
    ratings,
    decision: DECISIONS.some((d) => d.value === r.decision) ? (r.decision as Decision) : '',
    feedback: str(r.feedback),
    sentAt: str(r.sent_at, 64),
  };
}
function parseQuestion(v: unknown): Question | null {
  const q = obj(v);
  if (!q.question) return null;
  return { question: str(q.question), askedAt: str(q.asked_at, 64), reply: str(q.reply), repliedAt: str(q.replied_at, 64) };
}
const corrections = (v: unknown) =>
  (Array.isArray(v) ? v : []).map(obj).map((c) => ({ body: str(c.body), addedAt: str(c.added_at, 64) })).filter((c) => c.body);

export function parseThreads(raw: unknown): ReviewThread[] {
  return (Array.isArray(raw) ? raw : []).map(obj).flatMap((t) => {
    const status = t.status === 'open' || t.status === 'sent' ? t.status : null;
    if (!status || typeof t.assignment_id !== 'string') return [];
    return [{
      assignmentId: t.assignment_id,
      status,
      assignedAt: str(t.assigned_at, 64),
      question: parseQuestion(t.question),
      review: parseReview(t.review),
      corrections: corrections(t.corrections),
      appeal: parseAppeal(t.appeal),
      appealUntil: str(t.appeal_until, 64),
    }];
  });
}

/** V-9: the member's tag for one piece of evidence, from its latest review thread. */
export function memberTag(latest: ReviewThread | undefined): string {
  if (!latest) return '';
  if (latest.review?.decision === 'meets') return 'Reviewed: Meets';
  if (latest.appeal?.outcome === 'upheld') return 'Appeal upheld';
  if (latest.appeal?.outcome === 'not_upheld') return 'Appeal not upheld';
  if (latest.appeal) return 'Under appeal';
  if (latest.review?.decision === 'not_yet') return 'Reviewed: Not yet';
  if (latest.question && !latest.question.reply) return 'Question from your reviewer';
  return 'Awaiting review';
}

export interface ReviewCase {
  assignmentId: string;
  status: 'open' | 'sent';
  memberName: string;
  goalTitle: string;
  skill: string;
  title: string;
  links: string[];
  summary: string;
  submittedAt: string;
  question: Question | null;
  review: SentReview | null;
  corrections: { body: string; addedAt: string }[];
  /** D4 A-9: the original reviewer sees only the appeal's outcome. */
  appealOutcome: string;
}

export function parseCase(raw: unknown): ReviewCase | null {
  const c = obj(raw);
  const status = c.status === 'open' || c.status === 'sent' ? c.status : null;
  if (!status || typeof c.assignment_id !== 'string') return null;
  return {
    assignmentId: c.assignment_id,
    status,
    memberName: str(c.member_name, 50) || 'A Ceempod member',
    goalTitle: str(c.goal_title, 100),
    skill: str(c.skill, 40),
    title: str(c.title, 100),
    links: Array.isArray(c.links) ? c.links.filter((l): l is string => typeof l === 'string' && validLink(l)).slice(0, 3) : [],
    summary: str(c.summary),
    submittedAt: str(c.submitted_at, 64),
    question: parseQuestion(c.question),
    review: parseReview(c.review),
    corrections: corrections(c.corrections),
    appealOutcome: c.appeal_outcome === 'upheld' || c.appeal_outcome === 'not_upheld' ? c.appeal_outcome : '',
  };
}

export interface AssignmentRow {
  assignmentId: string;
  status: 'open' | 'sent';
  assignedAt: string;
  skill: string;
  title: string;
  waitingForReply: boolean;
}
export function parseAssignments(raw: unknown): AssignmentRow[] {
  return (Array.isArray(raw) ? raw : []).map(obj).flatMap((a) => {
    const status = a.status === 'open' || a.status === 'sent' ? a.status : null;
    if (!status || typeof a.assignment_id !== 'string') return [];
    return [{
      assignmentId: a.assignment_id,
      status,
      assignedAt: str(a.assigned_at, 64),
      skill: str(a.skill, 40),
      title: str(a.title, 100),
      waitingForReply: a.waiting_for_reply === true,
    }];
  });
}

export interface QueueItem {
  evidenceId: string;
  skill: string;
  submittedAt: string;
}
export const parseQueue = (raw: unknown): QueueItem[] =>
  (Array.isArray(raw) ? raw : []).map(obj).flatMap((q) =>
    typeof q.evidence_id === 'string' ? [{ evidenceId: q.evidence_id, skill: str(q.skill, 40), submittedAt: str(q.submitted_at, 64) }] : [],
  );

export interface ReviewerOption {
  reviewerId: string;
  name: string;
  conflict: '' | 'self' | 'declared_link' | 'same_pod';
  repeat: boolean;
}
export const parseOptions = (raw: unknown): ReviewerOption[] =>
  (Array.isArray(raw) ? raw : []).map(obj).flatMap((o) =>
    typeof o.reviewer_id === 'string'
      ? [{
          reviewerId: o.reviewer_id,
          name: str(o.name, 50) || 'A reviewer',
          conflict: o.conflict === 'self' || o.conflict === 'declared_link' || o.conflict === 'same_pod' ? o.conflict : '',
          repeat: o.repeat === true,
        }]
      : [],
  );

export const conflictLabel = (c: ReviewerOption['conflict']) =>
  c === 'self'
    ? 'Cannot review their own evidence'
    : c === 'declared_link'
      ? 'Declared a conflict with this member'
      : c === 'same_pod'
        ? 'In a Pod with this member'
        : '';

/* --------------------------------------------------------------------------------------- appeals (D4) */

export type AppealOutcome = 'upheld' | 'not_upheld';
export const appealOutcomeLabel = (o: string) =>
  o === 'upheld' ? 'Appeal upheld: the evidence meets the standard' : o === 'not_upheld' ? 'Appeal not upheld: the review stands' : '';

export interface AppealState {
  status: 'filed' | 'assigned' | 'decided';
  reason: string;
  filedAt: string;
  outcome: AppealOutcome | '';
  reasoning: string;
  decidedAt: string;
}

export function parseAppeal(v: unknown): AppealState | null {
  const a = obj(v);
  if (a.status !== 'filed' && a.status !== 'assigned' && a.status !== 'decided') return null;
  return {
    status: a.status,
    reason: str(a.reason),
    filedAt: str(a.filed_at, 64),
    outcome: a.outcome === 'upheld' || a.outcome === 'not_upheld' ? a.outcome : '',
    reasoning: str(a.reasoning),
    decidedAt: str(a.decided_at, 64),
  };
}

/** A-1, A-2: an appeal is offered for a "Not yet" review, once, until the window closes. */
export function canAppeal(t: Pick<ReviewThread, 'review' | 'appeal' | 'appealUntil'>, now = Date.now()): boolean {
  return t.review?.decision === 'not_yet' && !t.appeal && !!t.appealUntil && new Date(t.appealUntil).getTime() > now;
}

export interface AppealCase {
  appealId: string;
  status: 'assigned' | 'decided';
  reason: string;
  outcome: AppealOutcome | '';
  reasoning: string;
  memberName: string;
  goalTitle: string;
  skill: string;
  title: string;
  links: string[];
  summary: string;
  review: SentReview | null;
  corrections: { body: string; addedAt: string }[];
}

export function parseAppealCase(raw: unknown): AppealCase | null {
  const c = obj(raw);
  if ((c.status !== 'assigned' && c.status !== 'decided') || typeof c.appeal_id !== 'string') return null;
  return {
    appealId: c.appeal_id,
    status: c.status,
    reason: str(c.reason),
    outcome: c.outcome === 'upheld' || c.outcome === 'not_upheld' ? c.outcome : '',
    reasoning: str(c.reasoning),
    memberName: str(c.member_name, 50) || 'A Ceempod member',
    goalTitle: str(c.goal_title, 100),
    skill: str(c.skill, 40),
    title: str(c.title, 100),
    links: Array.isArray(c.links) ? c.links.filter((l): l is string => typeof l === 'string' && validLink(l)).slice(0, 3) : [],
    summary: str(c.summary),
    review: parseReview(c.review),
    corrections: corrections(c.corrections),
  };
}

export interface AppealQueueItem {
  appealId: string;
  filedAt: string;
  skill: string;
  options: { reviewerId: string; name: string; conflict: string }[];
}
export const parseAppealQueue = (raw: unknown): AppealQueueItem[] =>
  (Array.isArray(raw) ? raw : []).map(obj).flatMap((q) =>
    typeof q.appeal_id === 'string'
      ? [{
          appealId: q.appeal_id,
          filedAt: str(q.filed_at, 64),
          skill: str(q.skill, 40),
          options: (Array.isArray(q.options) ? q.options : []).map(obj).flatMap((o) =>
            typeof o.reviewer_id === 'string'
              ? [{ reviewerId: o.reviewer_id, name: str(o.name, 50) || 'A reviewer', conflict: str(o.conflict, 40) }]
              : [],
          ),
        }]
      : [],
  );

export const deciderConflictLabel = (c: string) =>
  c === 'original_reviewer' ? 'Wrote the original review' : c === 'self' ? 'Is the member' : c === 'declared_link' ? 'Declared a conflict with this member' : c === 'same_pod' ? 'In a Pod with this member' : c === 'not_reviewer' ? 'Not a reviewer' : '';

export interface AppealCaseRow {
  appealId: string;
  status: 'assigned' | 'decided';
  assignedAt: string;
  skill: string;
  title: string;
}
export const parseAppealCases = (raw: unknown): AppealCaseRow[] =>
  (Array.isArray(raw) ? raw : []).map(obj).flatMap((a) =>
    typeof a.appeal_id === 'string' && (a.status === 'assigned' || a.status === 'decided')
      ? [{ appealId: a.appeal_id, status: a.status, assignedAt: str(a.assigned_at, 64), skill: str(a.skill, 40), title: str(a.title, 100) }]
      : [],
  );
