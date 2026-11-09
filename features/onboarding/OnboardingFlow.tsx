'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, RadioGroup, TextField } from '@/components/ui/Field';
import {
  EMPTY_ANSWERS,
  GOAL_OPTIONS,
  INTEREST_OPTIONS,
  MAX_INTERESTS,
  MAX_NAME_LENGTH,
  ONBOARDING_STEPS,
  PARTICIPATION_OPTIONS,
  STAGE_OPTIONS,
  TIME_OPTIONS,
  parseDraft,
  summarise,
  validateStep,
  type OnboardingAnswers,
  type StepErrors,
  type StepId,
} from '@/lib/onboarding';
import styles from './onboarding.module.css';

/**
 * The draft store. sessionStorage keeps answers for this browser tab only; they are gone when the tab
 * closes. If storage is blocked (private mode, policy), an in-memory copy keeps the flow working.
 * Read through useSyncExternalStore: the server snapshot is empty, so hydration always matches.
 */
const DRAFT_KEY = 'ceempod:onboarding-draft:v1';
const listeners = new Set<() => void>();
let memoryDraft: string | null = null;

function readRaw(): string | null {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY);
  } catch {
    return memoryDraft;
  }
}
function writeRaw(value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(DRAFT_KEY);
    else window.sessionStorage.setItem(DRAFT_KEY, value);
  } catch {
    memoryDraft = value;
  }
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const serverSnapshot = () => null;

const FIELD_LABELS: Record<keyof OnboardingAnswers, string> = {
  displayName: 'Name',
  stage: 'Where you are now',
  participation: 'How you take part',
  interests: 'Areas',
  goal: 'Main goal',
  time: 'Time',
};

/**
 * Five-step onboarding (UI-1A). Works fully in the browser; accounts do not exist yet (batch C1), so
 * answers are kept in this tab only and are never sent. The final screen says so plainly.
 */
export function OnboardingFlow() {
  const [step, setStep] = useState(0);
  const raw = useSyncExternalStore(subscribe, readRaw, serverSnapshot);
  const answers = useMemo(() => parseDraft(raw) ?? EMPTY_ANSWERS, [raw]);
  const [errors, setErrors] = useState<StepErrors>({});
  const [done, setDone] = useState(false);
  const [touched, setTouched] = useState(false);
  const restored = raw !== null && !touched;
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step, done]);

  const current = ONBOARDING_STEPS[step] ?? ONBOARDING_STEPS[0];
  const last = step === ONBOARDING_STEPS.length - 1;

  function update(patch: Partial<OnboardingAnswers>) {
    const next = { ...answers, ...patch };
    setTouched(true);
    writeRaw(JSON.stringify(next));
    if (Object.keys(errors).length) setErrors(validateStep(current.id, next));
  }

  function goTo(id: StepId) {
    setErrors({});
    setStep(ONBOARDING_STEPS.findIndex((s) => s.id === id));
  }

  function next() {
    const e = validateStep(current.id, answers);
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.getElementById('onboarding-errors')?.focus());
      return;
    }
    if (last) {
      setDone(true);
      return;
    }
    setStep(step + 1);
  }

  function back() {
    setErrors({});
    setStep(Math.max(0, step - 1));
  }

  function startOver() {
    writeRaw(null);
    setErrors({});
    setDone(false);
    setTouched(false);
    setStep(0);
  }

  if (done) {
    return (
      <section className={styles.wrap} aria-labelledby="onboarding-title">
        <span className={styles.doneIcon} aria-hidden="true">
          <AppIcon name="check" size={28} />
        </span>
        <h1 id="onboarding-title" ref={heading} tabIndex={-1} className={styles.title}>
          You are set up, {answers.displayName.trim()}
        </h1>
        <p className={styles.lead}>
          Next, find a Pod: a small team you learn and build with on a real project.
        </p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Saving answers to your account is not connected yet, so they are kept in this browser
            tab only. They were not sent to Ceempod and disappear when you close the tab.
          </span>
        </p>
        <div className={styles.actions}>
          <ButtonLink href="/discover">Explore Pods and projects</ButtonLink>
          <ButtonLink href="/home" variant="secondary">
            Go to your dashboard
          </ButtonLink>
          <Button variant="ghost" onClick={startOver}>
            Clear my answers
          </Button>
        </div>
      </section>
    );
  }

  const errorList = Object.entries(errors) as [keyof OnboardingAnswers, string][];

  return (
    <section className={styles.wrap} aria-labelledby="onboarding-title">
      <ol className={styles.progress} aria-label="Setup steps">
        {ONBOARDING_STEPS.map((s, i) => (
          <li
            key={s.id}
            className={styles.progressItem}
            data-state={i < step ? 'done' : i === step ? 'current' : 'todo'}
            aria-current={i === step ? 'step' : undefined}
          >
            <span className={styles.progressDot} aria-hidden="true">
              {i < step ? <AppIcon name="check" size={14} /> : i + 1}
            </span>
            <span className={styles.progressLabel}>{s.title}</span>
          </li>
        ))}
      </ol>

      <p className={styles.stepCount}>
        Step {step + 1} of {ONBOARDING_STEPS.length}
      </p>
      <h1 id="onboarding-title" ref={heading} tabIndex={-1} className={styles.title}>
        {current.title}
      </h1>

      <p className={styles.notice} data-backend-notice>
        <AppIcon name="info" size={18} />
        <span>
          Saving answers to your account is not connected yet. Your answers stay in this browser tab
          and are not sent to Ceempod.
        </span>
      </p>

      {restored && step === 0 && (
        <p className={styles.restored}>
          We kept your earlier answers in this tab.{' '}
          <button type="button" className={styles.linkButton} onClick={startOver}>
            Start over
          </button>
        </p>
      )}

      {errorList.length > 0 && (
        <div id="onboarding-errors" className={styles.errors} role="alert" tabIndex={-1}>
          <h2 className={styles.errorsTitle}>
            Check {errorList.length === 1 ? 'this answer' : 'these answers'}
          </h2>
          <ul>
            {errorList.map(([field, message]) => (
              <li key={field}>
                {FIELD_LABELS[field]}: {message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.body}>
        {current.id === 'welcome' && (
          <>
            <p className={styles.lead}>
              Ceempod is where people learn and build together. You join a small team, called a Pod,
              and work on a real project with real feedback.
            </p>
            <ul className={styles.points}>
              <li>
                <AppIcon name="pods" size={20} />
                <span>Learn by doing, in a Pod of people who share your goals.</span>
              </li>
              <li>
                <AppIcon name="learn" size={20} />
                <span>
                  Show what you can do with evidence from real work, not just certificates.
                </span>
              </li>
              <li>
                <AppIcon name="lock" size={20} />
                <span>Your profile is private until you choose to share it.</span>
              </li>
            </ul>
            <p className={styles.hint}>
              This takes about two minutes. You can change any answer later.
            </p>
          </>
        )}

        {current.id === 'about' && (
          <>
            <TextField
              label="Your name"
              hint="The name other members see. A first name is fine."
              required
              maxLength={MAX_NAME_LENGTH}
              autoComplete="given-name"
              value={answers.displayName}
              onChange={(e) => update({ displayName: e.target.value })}
              error={errors.displayName}
            />
            <RadioGroup
              legend="Where are you right now?"
              name="stage"
              required
              options={STAGE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={answers.stage}
              onChange={(v) => update({ stage: v })}
              error={errors.stage}
            />
            <RadioGroup
              legend="How do you expect to take part?"
              hint="This only describes how you take part. Everyone uses the same Ceempod, and you can change it any time."
              name="participation"
              required
              options={PARTICIPATION_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
                hint: o.hint,
              }))}
              value={answers.participation}
              onChange={(v) => update({ participation: v })}
              error={errors.participation}
            />
          </>
        )}

        {current.id === 'interests' && (
          <fieldset
            className={styles.fieldset}
            aria-describedby="interests-hint"
            aria-invalid={errors.interests ? true : undefined}
          >
            <legend className={styles.legend}>
              Which areas do you want to work in? <span className={styles.req}>(required)</span>
            </legend>
            <p id="interests-hint" className={styles.hint}>
              Choose up to {MAX_INTERESTS}. They help match you with Pods and projects.{' '}
              {answers.interests.length} chosen.
            </p>
            <div className={styles.choices}>
              {INTEREST_OPTIONS.map((o) => {
                const checked = answers.interests.includes(o.value);
                return (
                  <Checkbox
                    key={o.value}
                    label={o.label}
                    checked={checked}
                    disabled={!checked && answers.interests.length >= MAX_INTERESTS}
                    onChange={() =>
                      update({
                        interests: checked
                          ? answers.interests.filter((v) => v !== o.value)
                          : [...answers.interests, o.value],
                      })
                    }
                  />
                );
              })}
            </div>
            {errors.interests && (
              <p className={styles.fieldError}>
                <AppIcon name="alert" size={16} />
                <span>{errors.interests}</span>
              </p>
            )}
          </fieldset>
        )}

        {current.id === 'goals' && (
          <>
            <RadioGroup
              legend="What is your main goal right now?"
              name="goal"
              required
              options={GOAL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={answers.goal}
              onChange={(v) => update({ goal: v })}
              error={errors.goal}
            />
            <RadioGroup
              legend="How much time can you give each week?"
              hint="A rough guess is fine. Pods plan work around it."
              name="time"
              required
              options={TIME_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              value={answers.time}
              onChange={(v) => update({ time: v })}
              error={errors.time}
            />
          </>
        )}

        {current.id === 'review' && (
          <>
            <div className={styles.privacy}>
              <AppIcon name="lock" size={20} />
              <p>
                <strong>Private by default.</strong> Nothing below is visible to anyone until you
                choose to share it. You will decide who sees each part in Privacy settings.
              </p>
            </div>
            <dl className={styles.summary}>
              {summarise(answers).map((row) => (
                <div key={row.label} className={styles.summaryRow}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                  <dd>
                    <button
                      type="button"
                      className={styles.linkButton}
                      onClick={() => goTo(row.step)}
                    >
                      Change<span className="cp-visually-hidden"> {row.label.toLowerCase()}</span>
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>

      <div className={styles.nav}>
        {step > 0 && (
          <Button variant="secondary" onClick={back}>
            Back
          </Button>
        )}
        <Button onClick={next}>
          {last ? 'Finish setup' : step === 0 ? 'Get started' : 'Continue'}
        </Button>
      </div>
    </section>
  );
}
