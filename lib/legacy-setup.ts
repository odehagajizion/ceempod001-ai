/**
 * LEGACY: the UI-1A setup model, kept only for screens not yet rebuilt. Onboarding itself moved to
 * lib/onboarding.ts in batch C2 (board fields, saved to the account). Still used here until C3 rebuilds the
 * profile: the "areas" and participation lists (Profile, Pods, Ventures) and parseDraft (the profile's "Use my
 * setup answers", which reads an old browser-tab draft; C2 no longer writes one).
 *
 * Original note (UI-1A). Pure: no React, no storage, no network.
 *
 * Product rules applied here:
 * - One account for everyone. "Learner" and "Builder" describe how someone takes part; they are not
 *   separate portals and can be changed at any time.
 * - Ceempod is not only for university students: the "where you are now" options cover people at any stage.
 * - Profiles are private by default.
 *
 * Accounts do not exist yet (authentication is batch C1), so nothing here is sent anywhere. The flow keeps
 * a draft in the browser tab only (see OnboardingFlow), and parseDraft treats that draft as untrusted input.
 */

export const ONBOARDING_STEPS = [
  { id: 'welcome', title: 'Welcome to Ceempod' },
  { id: 'about', title: 'About you' },
  { id: 'interests', title: 'What you want to work on' },
  { id: 'goals', title: 'Your goal and your time' },
  { id: 'review', title: 'Privacy and review' },
] as const;

export type StepId = (typeof ONBOARDING_STEPS)[number]['id'];

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

export const STAGE_OPTIONS: readonly Option[] = [
  { value: 'new-field', label: 'Learning a new field' },
  { value: 'studying', label: 'Studying (school, college or university)' },
  { value: 'working', label: 'Working and building new skills' },
  { value: 'changing', label: 'Changing careers' },
  { value: 'building', label: 'Building my own project or venture' },
  { value: 'other', label: 'Something else' },
];

export const PARTICIPATION_OPTIONS: readonly Option[] = [
  { value: 'learner', label: 'Learner', hint: 'Mostly here to learn by doing real project work.' },
  {
    value: 'builder',
    label: 'Builder',
    hint: 'Mostly here to build, lead or ship projects with others.',
  },
  { value: 'both', label: 'Both', hint: 'A mix of learning and building.' },
];

export const INTEREST_OPTIONS: readonly Option[] = [
  { value: 'software', label: 'Software development' },
  { value: 'data-ai', label: 'Data and AI' },
  { value: 'design', label: 'Design and user experience' },
  { value: 'product', label: 'Product management' },
  { value: 'marketing', label: 'Marketing and growth' },
  { value: 'business', label: 'Business and operations' },
  { value: 'content', label: 'Writing and content' },
  { value: 'hardware', label: 'Hardware and engineering' },
  { value: 'other', label: 'Something else' },
];

export const GOAL_OPTIONS: readonly Option[] = [
  { value: 'skill', label: 'Learn a new skill by doing real work' },
  { value: 'project', label: 'Build a project with other people' },
  { value: 'venture', label: 'Join or start a venture' },
  { value: 'explore', label: 'Look around first' },
];

export const TIME_OPTIONS: readonly Option[] = [
  { value: 'lt3', label: 'Less than 3 hours a week' },
  { value: '3-6', label: '3 to 6 hours a week' },
  { value: '6-10', label: '6 to 10 hours a week' },
  { value: 'gt10', label: 'More than 10 hours a week' },
];

export const MAX_INTERESTS = 5;
export const MAX_NAME_LENGTH = 50;

export interface OnboardingAnswers {
  displayName: string;
  stage: string;
  participation: string;
  interests: string[];
  goal: string;
  time: string;
}

export const EMPTY_ANSWERS: OnboardingAnswers = Object.freeze({
  displayName: '',
  stage: '',
  participation: '',
  interests: [],
  goal: '',
  time: '',
}) as OnboardingAnswers;

const values = (options: readonly Option[]) => new Set(options.map((o) => o.value));
const STAGES = values(STAGE_OPTIONS);
const PARTICIPATION = values(PARTICIPATION_OPTIONS);
const INTERESTS = values(INTEREST_OPTIONS);
const GOALS = values(GOAL_OPTIONS);
const TIMES = values(TIME_OPTIONS);

export type StepErrors = Partial<Record<keyof OnboardingAnswers, string>>;

/** Validation for one step. An empty object means the step is complete. */
export function validateStep(step: StepId, a: OnboardingAnswers): StepErrors {
  const errors: StepErrors = {};
  if (step === 'about') {
    const name = a.displayName.trim();
    if (name === '') errors.displayName = 'Enter the name you want other members to see.';
    else if (name.length > MAX_NAME_LENGTH)
      errors.displayName = `Use ${MAX_NAME_LENGTH} characters or fewer.`;
    if (!STAGES.has(a.stage)) errors.stage = 'Choose the option that fits you best.';
    if (!PARTICIPATION.has(a.participation))
      errors.participation = 'Choose how you expect to take part. You can change this later.';
  }
  if (step === 'interests') {
    if (a.interests.length === 0) errors.interests = 'Choose at least one area.';
    else if (a.interests.length > MAX_INTERESTS)
      errors.interests = `Choose up to ${MAX_INTERESTS} areas.`;
  }
  if (step === 'goals') {
    if (!GOALS.has(a.goal)) errors.goal = 'Choose your main goal for now.';
    if (!TIMES.has(a.time)) errors.time = 'Choose roughly how much time you have.';
  }
  return errors;
}

/** Index of the first step that is not complete, or the review step when everything is complete. */
export function firstIncompleteStep(a: OnboardingAnswers): number {
  for (let i = 1; i < ONBOARDING_STEPS.length - 1; i++) {
    const s = ONBOARDING_STEPS[i];
    if (s && Object.keys(validateStep(s.id, a)).length > 0) return i;
  }
  return ONBOARDING_STEPS.length - 1;
}

export function isComplete(a: OnboardingAnswers): boolean {
  return ONBOARDING_STEPS.every((s) => Object.keys(validateStep(s.id, a)).length === 0);
}

const labelOf = (options: readonly Option[], v: string) =>
  options.find((o) => o.value === v)?.label ?? 'Not answered';

/** The review list: what the person entered, in plain words, with the step to edit each answer. */
export function summarise(a: OnboardingAnswers): { label: string; value: string; step: StepId }[] {
  return [
    { label: 'Name', value: a.displayName.trim() || 'Not answered', step: 'about' },
    { label: 'Where you are now', value: labelOf(STAGE_OPTIONS, a.stage), step: 'about' },
    {
      label: 'How you take part',
      value: labelOf(PARTICIPATION_OPTIONS, a.participation),
      step: 'about',
    },
    {
      label: 'Areas',
      value: a.interests.length
        ? a.interests.map((v) => labelOf(INTEREST_OPTIONS, v)).join(', ')
        : 'Not answered',
      step: 'interests',
    },
    { label: 'Main goal', value: labelOf(GOAL_OPTIONS, a.goal), step: 'goals' },
    { label: 'Time', value: labelOf(TIME_OPTIONS, a.time), step: 'goals' },
  ];
}

/**
 * Parses a stored draft. Storage is untrusted: unknown fields are dropped, unknown option values are
 * cleared, strings are length-limited, and anything malformed returns null.
 */
export function parseDraft(raw: unknown): OnboardingAnswers | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 10_000) return null;
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const pick = (value: unknown, allowed: Set<string>) =>
    typeof value === 'string' && allowed.has(value) ? value : '';
  const interests = Array.isArray(o.interests)
    ? [
        ...new Set(
          o.interests.filter((x): x is string => typeof x === 'string' && INTERESTS.has(x)),
        ),
      ].slice(0, MAX_INTERESTS)
    : [];
  return {
    displayName:
      typeof o.displayName === 'string' ? o.displayName.slice(0, MAX_NAME_LENGTH * 2) : '',
    stage: pick(o.stage, STAGES),
    participation: pick(o.participation, PARTICIPATION),
    interests,
    goal: pick(o.goal, GOALS),
    time: pick(o.time, TIMES),
  };
}
