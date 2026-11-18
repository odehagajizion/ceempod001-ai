'use client';

import { useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, RadioGroup, TextField, TextareaField } from '@/components/ui/Field';
import {
  AREA_OPTIONS,
  EMPTY_POD_DRAFT,
  FORMATION_STEPS,
  MAX_AREAS,
  MAX_POD_NAME,
  MAX_POD_SIZE,
  MAX_PURPOSE,
  MIN_POD_SIZE,
  RESPONSIBILITIES,
  RHYTHM_OPTIONS,
  WEEKLY_TIME_OPTIONS,
  labelOf,
  previewPod,
  validateFormation,
  type DraftErrors,
  type FormationStepId,
  type PodDraft,
} from '@/lib/pods';
import o from '../onboarding/onboarding.module.css';
import { PodWorkspace } from './PodWorkspace';
import styles from './pods.module.css';

const FIELD_LABELS: Record<keyof PodDraft, string> = {
  name: 'Name',
  purpose: 'Purpose',
  areas: 'Areas',
  size: 'Size',
  weeklyTime: 'Time',
  rhythm: 'Working style',
  needs: 'Responsibilities needed',
  myRoles: 'Your responsibilities',
};

const SIZES = Array.from({ length: MAX_POD_SIZE - MIN_POD_SIZE + 1 }, (_, i) => MIN_POD_SIZE + i);
const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

/**
 * Start a Pod (UI-1B): purpose, shape, roles, review. Pods cannot be saved yet (accounts, C1; database, B1),
 * so "Create Pod" shows the workspace preview built only from these answers and says nothing was saved.
 * The draft lives in memory only; leaving the page discards it.
 */
export function StartPodFlow() {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<PodDraft>(EMPTY_POD_DRAFT);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [created, setCreated] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step, created]);

  const current = FORMATION_STEPS[step] ?? FORMATION_STEPS[0];
  const last = step === FORMATION_STEPS.length - 1;

  function update(patch: Partial<PodDraft>) {
    const next = { ...draft, ...patch };
    // Keep "your responsibilities" inside what the Pod needs.
    next.myRoles = next.myRoles.filter((r) => next.needs.includes(r));
    setDraft(next);
    if (Object.keys(errors).length) setErrors(validateFormation(current.id, next));
  }

  function go(id: FormationStepId) {
    setErrors({});
    setStep(FORMATION_STEPS.findIndex((s) => s.id === id));
  }

  function next() {
    const e = validateFormation(current.id, draft);
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.getElementById('pod-errors')?.focus());
      return;
    }
    if (last) setCreated(true);
    else setStep(step + 1);
  }

  if (created) {
    return (
      <div className={styles.page}>
        <header className={styles.head}>
          <h1 ref={heading} tabIndex={-1} className={`${styles.title} ${o.title}`}>
            Preview of your Pod
          </h1>
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="info" size={18} />
            <span>
              Pods cannot be created yet: they are not connected to a database. Nothing was saved
              or sent.
              Below is how the workspace will look, built only from your answers.
            </span>
          </p>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              onClick={() => {
                setCreated(false);
                go('purpose');
              }}
            >
              Edit details
            </Button>
            <ButtonLink href="/pods" variant="ghost">
              Discard and go to My Pods
            </ButtonLink>
          </div>
        </header>
        <section className={styles.preview} aria-label="Workspace preview">
          <p className={styles.previewBadge}>
            <AppIcon name="info" size={16} /> Preview: not saved
          </p>
          <PodWorkspace pod={previewPod(draft)} headingLevel={2} />
        </section>
      </div>
    );
  }

  const errorList = Object.entries(errors) as [keyof PodDraft, string][];

  return (
    <section className={o.wrap} aria-labelledby="pod-step-title">
      <ol className={styles.progress4} aria-label="Steps">
        {FORMATION_STEPS.map((s, i) => (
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
        Start a Pod · step {step + 1} of {FORMATION_STEPS.length}
      </p>
      <h1 id="pod-step-title" ref={heading} tabIndex={-1} className={o.title}>
        {current.title}
      </h1>
      <p className={o.notice} data-backend-notice>
        <AppIcon name="info" size={18} />
        <span>
          Pods cannot be saved yet. You can describe your Pod and preview its workspace; nothing is
          sent.
        </span>
      </p>

      {errorList.length > 0 && (
        <div id="pod-errors" className={o.errors} role="alert" tabIndex={-1}>
          <h2 className={o.errorsTitle}>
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

      <div className={o.body}>
        {current.id === 'purpose' && (
          <>
            <TextField
              label="Pod name"
              hint="Short and clear. You can change it later."
              required
              maxLength={MAX_POD_NAME}
              value={draft.name}
              onChange={(e) => update({ name: e.target.value })}
              error={errors.name}
            />
            <TextareaField
              label="What will the Pod work on?"
              hint={`The kind of project and who it helps. ${draft.purpose.trim().length} of ${MAX_PURPOSE} characters.`}
              required
              rows={4}
              maxLength={MAX_PURPOSE}
              value={draft.purpose}
              onChange={(e) => update({ purpose: e.target.value })}
              error={errors.purpose}
            />
            <fieldset
              className={o.fieldset}
              aria-invalid={errors.areas ? true : undefined}
              aria-describedby="pod-areas-hint"
            >
              <legend className={o.legend}>
                Areas <span className={o.req}>(required)</span>
              </legend>
              <p id="pod-areas-hint" className={o.hint}>
                Up to {MAX_AREAS}. {draft.areas.length} chosen.
              </p>
              <div className={o.choices}>
                {AREA_OPTIONS.map((a) => {
                  const checked = draft.areas.includes(a.value);
                  return (
                    <Checkbox
                      key={a.value}
                      label={a.label}
                      checked={checked}
                      disabled={!checked && draft.areas.length >= MAX_AREAS}
                      onChange={() => update({ areas: toggle(draft.areas, a.value) })}
                    />
                  );
                })}
              </div>
              {errors.areas && (
                <p className={o.fieldError}>
                  <AppIcon name="alert" size={16} />
                  <span>{errors.areas}</span>
                </p>
              )}
            </fieldset>
          </>
        )}

        {current.id === 'shape' && (
          <>
            <RadioGroup
              legend="How many people, including you?"
              hint={`Pods have ${MIN_POD_SIZE} to ${MAX_POD_SIZE} people, so everyone has real work to do.`}
              name="size"
              required
              options={SIZES.map((n) => ({ value: String(n), label: `${n} people` }))}
              value={String(draft.size)}
              onChange={(v) => update({ size: Number(v) })}
              error={errors.size}
            />
            <RadioGroup
              legend="How much time should members expect to give?"
              name="weeklyTime"
              required
              options={WEEKLY_TIME_OPTIONS.map((w) => ({ value: w.value, label: w.label }))}
              value={draft.weeklyTime}
              onChange={(v) => update({ weeklyTime: v })}
              error={errors.weeklyTime}
            />
            <RadioGroup
              legend="How will you work together?"
              name="rhythm"
              required
              options={RHYTHM_OPTIONS.map((r) => ({
                value: r.value,
                label: r.label,
                hint: r.hint,
              }))}
              value={draft.rhythm}
              onChange={(v) => update({ rhythm: v })}
              error={errors.rhythm}
            />
          </>
        )}

        {current.id === 'roles' && (
          <>
            <fieldset
              className={o.fieldset}
              aria-invalid={errors.needs ? true : undefined}
              aria-describedby="pod-needs-hint"
            >
              <legend className={o.legend}>
                Which responsibilities does the Pod need? <span className={o.req}>(required)</span>
              </legend>
              <p id="pod-needs-hint" className={o.hint}>
                Every Pod needs a coordinator. A Pod of {draft.size} can cover up to {draft.size}.
              </p>
              {RESPONSIBILITIES.map((r) => (
                <Checkbox
                  key={r.value}
                  label={r.required ? `${r.label} (always needed)` : r.label}
                  hint={r.hint}
                  checked={draft.needs.includes(r.value)}
                  disabled={r.required}
                  onChange={() => update({ needs: toggle(draft.needs, r.value) })}
                />
              ))}
              {errors.needs && (
                <p className={o.fieldError}>
                  <AppIcon name="alert" size={16} />
                  <span>{errors.needs}</span>
                </p>
              )}
            </fieldset>
            <fieldset className={o.fieldset} aria-invalid={errors.myRoles ? true : undefined}>
              <legend className={o.legend}>
                Which will you take on? <span className={o.req}>(required)</span>
              </legend>
              {draft.needs.map((v) => (
                <Checkbox
                  key={v}
                  label={labelOf(RESPONSIBILITIES, v)}
                  checked={draft.myRoles.includes(v)}
                  onChange={() => update({ myRoles: toggle(draft.myRoles, v) })}
                />
              ))}
              {errors.myRoles && (
                <p className={o.fieldError}>
                  <AppIcon name="alert" size={16} />
                  <span>{errors.myRoles}</span>
                </p>
              )}
            </fieldset>
          </>
        )}

        {current.id === 'review' && (
          <dl className={o.summary}>
            {(
              [
                ['Name', draft.name.trim(), 'purpose'],
                ['Purpose', draft.purpose.trim(), 'purpose'],
                ['Areas', draft.areas.map((a) => labelOf(AREA_OPTIONS, a)).join(', '), 'purpose'],
                ['Size', `${draft.size} people`, 'shape'],
                ['Time', labelOf(WEEKLY_TIME_OPTIONS, draft.weeklyTime), 'shape'],
                ['Working style', labelOf(RHYTHM_OPTIONS, draft.rhythm), 'shape'],
                [
                  'Responsibilities needed',
                  draft.needs.map((r) => labelOf(RESPONSIBILITIES, r)).join(', '),
                  'roles',
                ],
                [
                  'You will take on',
                  draft.myRoles.map((r) => labelOf(RESPONSIBILITIES, r)).join(', '),
                  'roles',
                ],
              ] as [string, string, FormationStepId][]
            ).map(([label, value, s]) => (
              <div key={label} className={o.summaryRow}>
                <dt>{label}</dt>
                <dd>{value}</dd>
                <dd>
                  <button type="button" className={o.linkButton} onClick={() => go(s)}>
                    Change<span className="cp-visually-hidden"> {label.toLowerCase()}</span>
                  </button>
                </dd>
              </div>
            ))}
          </dl>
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
        <Button onClick={next}>{last ? 'Create Pod' : 'Continue'}</Button>
      </div>
    </section>
  );
}
