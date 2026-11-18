'use client';

import { useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, RadioGroup, TextField, TextareaField } from '@/components/ui/Field';
import { labelOf } from '@/lib/pods';
import {
  APPLICATION_STEPS,
  APP_LIMITS,
  AREA_OPTIONS,
  EMPTY_APPLICATION,
  STAGE_OPTIONS,
  SUPPORT_OPTIONS,
  TEAM_OPTIONS,
  validateApplication,
  type ApplicationDraft,
  type ApplicationErrors,
  type ApplicationStepId,
} from '@/lib/ventures';
import o from '../onboarding/onboarding.module.css';
import { StatusGuide } from './StatusGuide';
import styles from './ventures.module.css';

const LABELS: Record<keyof ApplicationDraft, string> = {
  name: 'Venture name',
  summary: 'One-sentence summary',
  areas: 'Areas',
  problem: 'Problem',
  approach: 'Approach',
  stage: 'Stage',
  team: 'Team',
  support: 'Support',
  links: 'Links',
  accurate: 'Accuracy',
  understandsReview: 'Guild review',
};
const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className={o.fieldError}>
      <AppIcon name="alert" size={16} />
      <span>{error}</span>
    </p>
  );
}

/**
 * Apply with a venture (UI-1D): a venture proposal reviewed by the Guild. Applications cannot be sent yet
 * (accounts C1, database B1), so "Submit" ends on an honest "ready, not sent" screen. In memory only.
 */
export function VentureApplicationFlow() {
  const [step, setStep] = useState(0);
  const [d, setD] = useState<ApplicationDraft>(EMPTY_APPLICATION);
  const [errors, setErrors] = useState<ApplicationErrors>({});
  const [done, setDone] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step, done]);

  const current = APPLICATION_STEPS[step] ?? APPLICATION_STEPS[0];
  const last = step === APPLICATION_STEPS.length - 1;
  const update = (patch: Partial<ApplicationDraft>) => {
    const next = { ...d, ...patch };
    setD(next);
    if (Object.keys(errors).length) setErrors(validateApplication(current.id, next));
  };
  const go = (id: ApplicationStepId) => {
    setErrors({});
    setStep(APPLICATION_STEPS.findIndex((s) => s.id === id));
  };
  const next = () => {
    const e = validateApplication(current.id, d);
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.getElementById('app-errors')?.focus());
      return;
    }
    if (last) setDone(true);
    else setStep(step + 1);
  };

  if (done) {
    return (
      <div className={styles.page}>
        <header className={styles.head}>
          <h1 ref={heading} tabIndex={-1} className={`${styles.title} ${o.title}`}>
            Your application is ready to send
          </h1>
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="info" size={18} />
            <span>
              Applications cannot be sent to the Guild yet: they are not connected to a database.
              Nothing was sent or saved, and leaving this page discards it.
            </span>
          </p>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              onClick={() => {
                setDone(false);
                go('venture');
              }}
            >
              Edit application
            </Button>
            <ButtonLink href="/ventures/applications" variant="ghost">
              My applications
            </ButtonLink>
          </div>
        </header>
        <StatusGuide />
      </div>
    );
  }

  const errorList = Object.entries(errors) as [keyof ApplicationDraft, string][];
  return (
    <section className={o.wrap} aria-labelledby="app-step-title">
      <ol className={o.progress} aria-label="Application steps">
        {APPLICATION_STEPS.map((s, i) => (
          <li
            key={s.id}
            className={o.progressItem}
            data-state={i < step ? 'done' : i === step ? 'current' : 'todo'}
            aria-current={i === step ? 'step' : undefined}
          >
            <span className={o.progressDot} aria-hidden="true">
              {i < step ? <AppIcon name="check" size={14} /> : i + 1}
            </span>
            <span className={o.progressLabel}>{s.title}</span>
          </li>
        ))}
      </ol>
      <p className={o.stepCount}>
        Venture application · step {step + 1} of {APPLICATION_STEPS.length}
      </p>
      <h1 id="app-step-title" ref={heading} tabIndex={-1} className={o.title}>
        {current.title}
      </h1>
      <p className={o.notice} data-backend-notice>
        <AppIcon name="info" size={18} />
        <span>Applications cannot be sent yet. You can prepare yours here; nothing is sent.</span>
      </p>
      {errorList.length > 0 && (
        <div id="app-errors" className={o.errors} role="alert" tabIndex={-1}>
          <h2 className={o.errorsTitle}>
            Check {errorList.length === 1 ? 'this answer' : 'these answers'}
          </h2>
          <ul>
            {errorList.map(([f, m]) => (
              <li key={f}>
                {LABELS[f]}: {m}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={o.body}>
        {current.id === 'venture' && (
          <>
            <TextField
              label="Venture name"
              required
              maxLength={APP_LIMITS.name[1]}
              value={d.name}
              onChange={(e) => update({ name: e.target.value })}
              error={errors.name}
            />
            <TextField
              label="One-sentence summary"
              hint="What it is and who it is for."
              required
              maxLength={APP_LIMITS.summary[1]}
              value={d.summary}
              onChange={(e) => update({ summary: e.target.value })}
              error={errors.summary}
            />
            <fieldset className={o.fieldset} aria-invalid={errors.areas ? true : undefined}>
              <legend className={o.legend}>
                Areas <span className={o.req}>(required)</span>
              </legend>
              <p className={o.hint}>
                Up to {APP_LIMITS.areas}. {d.areas.length} chosen.
              </p>
              <div className={o.choices}>
                {AREA_OPTIONS.map((a) => {
                  const checked = d.areas.includes(a.value);
                  return (
                    <Checkbox
                      key={a.value}
                      label={a.label}
                      checked={checked}
                      disabled={!checked && d.areas.length >= APP_LIMITS.areas}
                      onChange={() => update({ areas: toggle(d.areas, a.value) })}
                    />
                  );
                })}
              </div>
              <FieldError error={errors.areas} />
            </fieldset>
          </>
        )}

        {current.id === 'problem' && (
          <>
            <TextareaField
              label="What problem does it solve, and who has it?"
              hint={`Be specific about the people. ${d.problem.trim().length} of ${APP_LIMITS.longText[1]} characters.`}
              required
              rows={5}
              maxLength={APP_LIMITS.longText[1]}
              value={d.problem}
              onChange={(e) => update({ problem: e.target.value })}
              error={errors.problem}
            />
            <TextareaField
              label="How will you approach it?"
              hint={`What you will build or test first. ${d.approach.trim().length} of ${APP_LIMITS.longText[1]} characters.`}
              required
              rows={5}
              maxLength={APP_LIMITS.longText[1]}
              value={d.approach}
              onChange={(e) => update({ approach: e.target.value })}
              error={errors.approach}
            />
          </>
        )}

        {current.id === 'stage' && (
          <>
            <RadioGroup
              legend="What stage is the venture at?"
              name="stage"
              required
              options={STAGE_OPTIONS.map((s) => ({ value: s.value, label: s.label, hint: s.hint }))}
              value={d.stage}
              onChange={(v) => update({ stage: v })}
              error={errors.stage}
            />
            <RadioGroup
              legend="Who are you working with?"
              name="team"
              required
              options={TEAM_OPTIONS.map((t) => ({ value: t.value, label: t.label }))}
              value={d.team}
              onChange={(v) => update({ team: v })}
              error={errors.team}
            />
          </>
        )}

        {current.id === 'support' && (
          <>
            <fieldset className={o.fieldset} aria-invalid={errors.support ? true : undefined}>
              <legend className={o.legend}>
                What support would help most? <span className={o.req}>(required)</span>
              </legend>
              {SUPPORT_OPTIONS.map((s) => (
                <Checkbox
                  key={s.value}
                  label={s.label}
                  checked={d.support.includes(s.value)}
                  onChange={() => update({ support: toggle(d.support, s.value) })}
                />
              ))}
              <FieldError error={errors.support} />
            </fieldset>
            <fieldset className={o.fieldset} aria-invalid={errors.links ? true : undefined}>
              <legend className={o.legend}>
                Links <span className={o.req}>(optional)</span>
              </legend>
              <p className={o.hint}>
                A prototype, repository, pitch or anything that shows the work. Up to{' '}
                {APP_LIMITS.links}, https only.
              </p>
              {d.links.map((l, i) => (
                <div key={i} className={styles.linkRow}>
                  <TextField
                    label={`Link ${i + 1}`}
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    maxLength={APP_LIMITS.link}
                    value={l}
                    onChange={(e) =>
                      update({ links: d.links.map((x, j) => (j === i ? e.target.value : x)) })
                    }
                  />
                  {d.links.length > 1 && (
                    <Button
                      variant="ghost"
                      onClick={() => update({ links: d.links.filter((_, j) => j !== i) })}
                    >
                      Remove<span className="cp-visually-hidden"> link {i + 1}</span>
                    </Button>
                  )}
                </div>
              ))}
              {d.links.length < APP_LIMITS.links && (
                <Button variant="secondary" onClick={() => update({ links: [...d.links, ''] })}>
                  Add another link
                </Button>
              )}
              <FieldError error={errors.links} />
            </fieldset>
          </>
        )}

        {current.id === 'review' && (
          <>
            <dl className={o.summary}>
              {(
                [
                  ['Venture name', d.name.trim(), 'venture'],
                  ['Summary', d.summary.trim(), 'venture'],
                  ['Areas', d.areas.map((a) => labelOf(AREA_OPTIONS, a)).join(', '), 'venture'],
                  ['Problem', d.problem.trim(), 'problem'],
                  ['Approach', d.approach.trim(), 'problem'],
                  ['Stage', labelOf(STAGE_OPTIONS, d.stage), 'stage'],
                  ['Team', labelOf(TEAM_OPTIONS, d.team), 'stage'],
                  [
                    'Support',
                    d.support.map((s) => labelOf(SUPPORT_OPTIONS, s)).join(', '),
                    'support',
                  ],
                  [
                    'Links',
                    d.links
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .join(', ') || 'None',
                    'support',
                  ],
                ] as [string, string, ApplicationStepId][]
              ).map(([label, value, s]) => (
                <div key={label} className={o.summaryRow}>
                  <dt>{label}</dt>
                  <dd className={styles.wrapText}>{value}</dd>
                  <dd>
                    <button type="button" className={o.linkButton} onClick={() => go(s)}>
                      Change<span className="cp-visually-hidden"> {label.toLowerCase()}</span>
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
            <fieldset className={o.fieldset}>
              <legend className={o.legend}>Before you submit</legend>
              <Checkbox
                label="The information in this application is accurate."
                checked={d.accurate}
                onChange={(e) => update({ accurate: e.target.checked })}
              />
              <FieldError error={errors.accurate} />
              <Checkbox
                label="I understand the Guild reviews applications, may ask for changes, and writes feedback I will see."
                checked={d.understandsReview}
                onChange={(e) => update({ understandsReview: e.target.checked })}
              />
              <FieldError error={errors.understandsReview} />
            </fieldset>
          </>
        )}
      </div>

      <div className={o.nav}>
        {step > 0 ? (
          <Button
            variant="secondary"
            onClick={() => {
              setErrors({});
              setStep(step - 1);
            }}
          >
            Back
          </Button>
        ) : (
          <ButtonLink href="/discover" variant="secondary">
            Cancel
          </ButtonLink>
        )}
        <Button onClick={next}>{last ? 'Submit application' : 'Continue'}</Button>
      </div>
    </section>
  );
}
