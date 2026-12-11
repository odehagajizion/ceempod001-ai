'use client';

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/Display';
import { Checkbox, RadioGroup, SelectField, TextField } from '@/components/ui/Field';
import {
  CONDUCT_POINTS_DRAFT,
  EXPERIENCE_OPTIONS,
  FEATURED_TIME_ZONES,
  FREE_TIME_OPTIONS,
  HOURS_OPTIONS,
  INTENT_OPTIONS,
  INTEREST_OPTIONS,
  LIMITS,
  STEPS,
  formatInZone,
  preferredTimeZone,
  validateStep,
  type Answers,
  type Option,
  type StepErrors,
  type StepNumber,
} from '@/lib/onboarding';
import { DECLARATIONS } from '@/lib/legal/declaration-text';
import type { DeclarationErrors, DeclarationItem } from '@/lib/legal/declarations';
import { DeclarationFields } from '../legal/DeclarationFields';
import { SkillsEditor, editorSkills } from '../skills/SkillsEditor';
import { skillLabel, validateMemberSkills, type MemberSkill, type SkillErrors } from '@/lib/skills';
import { completeAction, saveStepAction, type OnboardingState } from './actions';
import styles from './onboarding.module.css';

const IDLE: OnboardingState = { status: 'idle' };

const FIELD_LABELS: Record<keyof Answers, string> = {
  displayName: 'Display name',
  country: 'Country',
  city: 'City',
  intro: 'About you',
  intents: 'How you want to take part',
  experience: 'Experience',
  skills: 'Skills',
  learning: 'What you want to learn',
  interests: 'Interests',
  timeZone: 'Time zone',
  hours: 'Hours a week',
  freeTimes: 'Free times',
};

/** The browser's own time zone, read after hydration (the server has no browser zone). */
const noSubscribe = () => () => {};
const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
};
const noZone = () => null;

/** Shown when the member's saved answers cannot be read: never an empty form that could overwrite them. */
export function OnboardingUnavailable() {
  return (
    <section className={styles.wrap} aria-labelledby="onboarding-title">
      <h1 id="onboarding-title" className={styles.title}>
        Set up your account
      </h1>
      <ErrorState title="Your setup could not be loaded">
        <p>Nothing is lost. Try again shortly.</p>
      </ErrorState>
    </section>
  );
}

/**
 * Five-step onboarding (C2; the Onboarding board). Each Continue saves that step to the member's account
 * (C-10), so the flow resumes on any device. Steps 2 to 4 can be skipped (C-3). Finish needs the conduct-code
 * tick; the database records completion and acceptance and audits both (C-13). Placeholder styling until a
 * design board exists (NEW-33).
 */
export function OnboardingFlow({
  initialAnswers,
  initialStep,
  initialSkills = [],
  countries,
  zones,
  declarations = null,
}: {
  initialAnswers: Answers;
  initialStep: StepNumber;
  /** C2.1: the member's own per-skill list, as saved. */
  initialSkills?: readonly MemberSkill[];
  /** L2: the sign-up declarations to record now (email confirmed); null when the policies are not published. */
  declarations?: readonly DeclarationItem[] | null;
  /** Computed on the server (labels from Intl), so the client renders exactly the same options. */
  countries: Option[];
  zones: Option[];
}) {
  const [step, setStep] = useState<StepNumber>(initialStep);
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [clientErrors, setClientErrors] = useState<StepErrors>({});
  const [skills, setSkills] = useState<MemberSkill[]>([...initialSkills]);
  const [clientSkillErrors, setClientSkillErrors] = useState<SkillErrors>({});
  const [conductTicked, setConductTicked] = useState(false);
  const [conductError, setConductError] = useState(false);
  const [declarationErrors, setDeclarationErrors] = useState<DeclarationErrors>({});
  const [declarationTicked, setDeclarationTicked] = useState<string[]>([]);
  // Server messages older than the last Back or Skip belong to another step: not shown.
  const [navAt, setNavAt] = useState(0);
  const [saveState, save, saving] = useActionState(saveStepAction, IDLE);
  const [doneState, complete, completing] = useActionState(completeAction, IDLE);
  const detected = useSyncExternalStore(noSubscribe, browserZone, noZone);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // A successful save moves on (adjusting state from the action's new result, during render).
  const [seenSave, setSeenSave] = useState(saveState);
  if (saveState !== seenSave) {
    setSeenSave(saveState);
    if (saveState.status === 'saved') {
      setStep(saveState.next);
      setClientErrors({});
      setClientSkillErrors({});
    }
  }

  const done = doneState.status === 'done' ? doneState : null;
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step, done]);

  // Time zone: the saved one, else the browser's, else WAT (C-5).
  const zone = answers.timeZone || preferredTimeZone(detected);
  const zoneOptions = zones.some((z) => z.value === zone)
    ? zones
    : [{ value: zone, label: zone }, ...zones];

  if (done) {
    return (
      <section className={styles.wrap} aria-labelledby="onboarding-title">
        <span className={styles.doneIcon} aria-hidden="true">
          <AppIcon name="check" size={28} />
        </span>
        <h1 id="onboarding-title" ref={heading} tabIndex={-1} className={styles.title}>
          You are in{done.displayName ? `, ${done.displayName}` : ''}
        </h1>
        <p className={styles.lead}>We saved your answers. Only you can see them for now.</p>
        <p className={styles.hint} data-completed-at>
          Finished {formatInZone(done.completedAt, done.timeZone)}.
        </p>
        <p className={styles.lead}>
          Next: your Home shows one suggested first step and a few small ways to contribute.
        </p>
        <div className={styles.actions}>
          <ButtonLink href="/home">Go to Home</ButtonLink>
          <ButtonLink href="/discover" variant="secondary">
            Explore Pods and projects
          </ButtonLink>
        </div>
      </section>
    );
  }

  const current = STEPS[step - 1] ?? STEPS[0];
  const serverError = step === 5 ? doneState : saveState;
  const serverFailed =
    serverError.status === 'error' && serverError.at > navAt ? serverError : null;
  const errors: StepErrors = {
    ...(serverFailed?.errors ?? {}),
    ...clientErrors,
  };
  const errorList = Object.entries(errors) as [keyof Answers, string][];
  const skillErrors: SkillErrors =
    step === 3 ? { ...(serverFailed?.skillErrors ?? {}), ...clientSkillErrors } : {};
  const skillErrorList = Object.entries(skillErrors).filter((x): x is [string, string] => Boolean(x[1]));
  const message =
    serverFailed && !Object.keys(clientErrors).length && !skillErrorList.length
      ? serverFailed.message
      : undefined;

  const update = (patch: Partial<Answers>) => {
    const next = { ...answers, ...patch };
    setAnswers(next);
    if (Object.keys(clientErrors).length && step < 5) setClientErrors(validateStep(step, next));
  };
  const toggle = (
    field: 'intents' | 'skills' | 'learning' | 'interests' | 'freeTimes',
    value: string,
  ) =>
    update({
      [field]: answers[field].includes(value)
        ? answers[field].filter((v) => v !== value)
        : [...answers[field], value],
    });

  const focusErrors = () =>
    requestAnimationFrame(() => document.getElementById('onboarding-errors')?.focus());
  function beforeSubmit(e: FormEvent<HTMLFormElement>) {
    if (step === 5) {
      // L2: each declaration box must be ticked as well (the server checks again, with the versions).
      const data = new FormData(e.currentTarget);
      const ticked = (declarations ?? []).map((d) => d.field).filter((f) => data.get(f) === 'yes');
      const missing: DeclarationErrors = {};
      for (const d of declarations ?? [])
        if (!ticked.includes(d.field))
          missing[d.field] = DECLARATIONS.find((x) => x.field === d.field)!.missing;
      setDeclarationTicked(ticked);
      setDeclarationErrors(missing);
      if (!conductTicked || Object.keys(missing).length) {
        e.preventDefault();
        setClientErrors({});
        setConductError(true);
        focusErrors();
      }
      return;
    }
    const found = validateStep(step, { ...answers, timeZone: zone });
    setClientErrors(found);
    const foundSkills = step === 3 ? validateMemberSkills(editorSkills(skills)) : {};
    setClientSkillErrors(foundSkills);
    if (Object.keys(found).length || Object.keys(foundSkills).length) {
      e.preventDefault();
      focusErrors();
    }
  }
  const go = (n: StepNumber) => {
    setClientErrors({});
    setClientSkillErrors({});
    setConductError(false);
    setNavAt(Date.now());
    setStep(n);
  };

  const choices = (
    field: 'intents' | 'skills' | 'learning' | 'interests' | 'freeTimes',
    legend: string,
    options: readonly Option[],
    hint?: string,
  ) => (
    <fieldset className={styles.fieldset} aria-invalid={errors[field] ? true : undefined}>
      <legend className={styles.legend}>
        {legend} <span className={styles.req}>(optional)</span>
      </legend>
      {hint && <p className={styles.hint}>{hint}</p>}
      <div className={styles.choices}>
        {options.map((o) => (
          <Checkbox
            key={o.value}
            name={field}
            value={o.value}
            label={o.label}
            checked={answers[field].includes(o.value)}
            onChange={() => toggle(field, o.value)}
          />
        ))}
      </div>
      {errors[field] && (
        <p className={styles.fieldError}>
          <AppIcon name="alert" size={16} />
          <span>{errors[field]}</span>
        </p>
      )}
    </fieldset>
  );

  return (
    <section className={styles.wrap} aria-labelledby="onboarding-title">
      <ol className={styles.progress} aria-label="Setup steps">
        {STEPS.map((s) => (
          <li
            key={s.n}
            className={styles.progressItem}
            data-state={s.n < step ? 'done' : s.n === step ? 'current' : 'todo'}
            aria-current={s.n === step ? 'step' : undefined}
          >
            <span className={styles.progressDot} aria-hidden="true">
              {s.n < step ? <AppIcon name="check" size={14} /> : s.n}
            </span>
            <span className={styles.progressLabel}>{s.title}</span>
          </li>
        ))}
      </ol>

      <p className={styles.stepCount}>Step {step} of 5</p>
      <h1 id="onboarding-title" ref={heading} tabIndex={-1} className={styles.title}>
        {current.title}
      </h1>

      <p className={styles.notice}>
        <AppIcon name="lock" size={18} />
        <span>
          Your answers are saved to your account as you go. Only you can see them for now.
        </span>
      </p>

      {(errorList.length > 0 || skillErrorList.length > 0 || message || conductError) && (
        <div id="onboarding-errors" className={styles.errors} role="alert" tabIndex={-1}>
          <h2 className={styles.errorsTitle}>
            {conductError
              ? 'One more thing'
              : errorList.length || skillErrorList.length
                ? 'Check these answers'
                : 'Not saved'}
          </h2>
          <ul>
            {conductError && !conductTicked && <li>Please tick the box to continue.</li>}
            {conductError &&
              Object.values(declarationErrors).map((text) => <li key={text}>{text}</li>)}
            {errorList.map(([field, text]) => (
              <li key={field}>
                {FIELD_LABELS[field]}: {text}
              </li>
            ))}
            {skillErrorList.map(([skill, text]) => (
              <li key={`skill-${skill}`}>
                {skillLabel(skill)}: {text}
              </li>
            ))}
            {message && !conductError && <li>{message}</li>}
          </ul>
        </div>
      )}

      <form action={step === 5 ? complete : save} onSubmit={beforeSubmit} noValidate>
        <input type="hidden" name="step" value={step} />
        <div className={styles.body}>
          {step === 1 && (
            <>
              <TextField
                label="Display name"
                name="displayName"
                hint="The name other members will see. A first name is fine."
                required
                maxLength={LIMITS.displayName}
                autoComplete="given-name"
                value={answers.displayName}
                onChange={(e) => update({ displayName: e.target.value })}
                error={errors.displayName}
              />
              <SelectField
                label="Country (optional)"
                name="country"
                hint="Private. Only you can see this for now."
                value={answers.country}
                onChange={(e) => update({ country: e.target.value })}
                error={errors.country}
              >
                <option value="">Not given</option>
                {countries.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </SelectField>
              <TextField
                label="City (optional)"
                name="city"
                maxLength={LIMITS.city}
                autoComplete="address-level2"
                value={answers.city}
                onChange={(e) => update({ city: e.target.value })}
                error={errors.city}
              />
              <TextField
                label="A line about you (optional)"
                name="intro"
                hint={`Up to ${LIMITS.intro} characters.`}
                maxLength={LIMITS.intro}
                value={answers.intro}
                onChange={(e) => update({ intro: e.target.value })}
                error={errors.intro}
              />
              {choices('intents', 'How do you want to take part? Choose any.', INTENT_OPTIONS)}
            </>
          )}

          {step === 2 && (
            <RadioGroup
              legend="How much experience do you have? (optional)"
              hint="It is not a grade, and it is never shown as proof of competence."
              name="experience"
              options={EXPERIENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={answers.experience}
              onChange={(v) => update({ experience: v })}
              error={errors.experience}
            />
          )}

          {step === 3 && (
            <>
              {/* C2.1: the earlier answers are kept as they were (carried, not shown); skills are now per skill. */}
              {answers.skills.map((v) => (
                <input key={`s-${v}`} type="hidden" name="skills" value={v} />
              ))}
              {answers.learning.map((v) => (
                <input key={`l-${v}`} type="hidden" name="learning" value={v} />
              ))}
              <fieldset className={styles.fieldset}>
                <legend className={styles.legend}>
                  Your skills <span className={styles.req}>(optional)</span>
                </legend>
                <p className={styles.hint}>
                  For each skill, tick what applies. You can change this at any time from your profile.
                </p>
                <SkillsEditor
                  value={skills}
                  onChange={(next) => {
                    setSkills(next);
                    if (Object.keys(clientSkillErrors).length)
                      setClientSkillErrors(validateMemberSkills(editorSkills(next)));
                  }}
                  errors={skillErrors}
                />
              </fieldset>
              {choices('interests', 'Interests', INTEREST_OPTIONS)}
            </>
          )}

          {step === 4 && (
            <>
              <SelectField
                label="Time zone"
                name="timeZone"
                required
                hint="Times on Ceempod are shown in this zone. Type to jump in the list."
                value={zone}
                onChange={(e) => update({ timeZone: e.target.value })}
                error={errors.timeZone}
              >
                <optgroup label="Common">
                  {zoneOptions
                    .filter((z) => (FEATURED_TIME_ZONES as readonly string[]).includes(z.value))
                    .map((z) => (
                      <option key={z.value} value={z.value}>
                        {z.label}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="All time zones">
                  {zoneOptions
                    .filter((z) => !(FEATURED_TIME_ZONES as readonly string[]).includes(z.value))
                    .map((z) => (
                      <option key={z.value} value={z.value}>
                        {z.label}
                      </option>
                    ))}
                </optgroup>
              </SelectField>
              <RadioGroup
                legend="Hours a week (optional)"
                name="hours"
                options={HOURS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                value={answers.hours}
                onChange={(v) => update({ hours: v })}
                error={errors.hours}
              />
              {choices('freeTimes', 'Usual free times', FREE_TIME_OPTIONS)}
            </>
          )}

          {step === 5 && (
            <>
              <input type="hidden" name="timeZone" value={zone} />
              {declarations && (
                <>
                  <p className={styles.hint} data-declarations-intro>
                    Your email address is confirmed, so your declarations can now be recorded on
                    your account. Please confirm them here.
                  </p>
                  <DeclarationFields
                    items={declarations}
                    errors={declarationErrors}
                    ticked={declarationTicked}
                    legend="Your declarations"
                  />
                </>
              )}
              <p className={styles.notice} data-draft-notice>
                <AppIcon name="info" size={18} />
                <span>
                  Draft conduct code: the final wording will be published before the pilot.
                </span>
              </p>
              <ul className={styles.points}>
                {CONDUCT_POINTS_DRAFT.map((p) => (
                  <li key={p}>
                    <AppIcon name="check" size={18} />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              <details>
                <summary>Read the full conduct code</summary>
                <p className={styles.hint}>
                  The full conduct code is being written. Until it is published, the points above
                  are the code you agree to. When it changes, you will be asked to read and accept
                  it again.
                </p>
              </details>
              <Checkbox
                name="conduct"
                value="accepted"
                label="I have read the conduct code and I agree to follow it."
                checked={conductTicked}
                onChange={(e) => {
                  setConductTicked(e.target.checked);
                  if (e.target.checked) setConductError(false);
                }}
              />
            </>
          )}
        </div>

        <div className={styles.nav}>
          {step > 1 && (
            <Button type="button" variant="secondary" onClick={() => go((step - 1) as StepNumber)}>
              Back
            </Button>
          )}
          {step >= 2 && step <= 4 && (
            <Button type="button" variant="ghost" onClick={() => go(5)}>
              Skip optional steps
            </Button>
          )}
          <Button type="submit" disabled={saving || completing}>
            {step === 5
              ? completing
                ? 'Finishing…'
                : 'Finish'
              : saving
                ? 'Saving…'
                : 'Save and continue'}
          </Button>
        </div>
      </form>
    </section>
  );
}
