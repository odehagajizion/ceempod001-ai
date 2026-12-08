'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { keepFields } from './keep-fields';
import { Checkbox, RadioGroup, SelectField, TextField, TextareaField } from '@/components/ui/Field';
import { POD_SETTING_COPY } from '@/lib/matching';
import { FOCUS_SKILLS, LABELS, LIMITS, POD_INTERESTS, RHYTHM, WEEKLY_TIME, type PodForm } from '@/lib/pod';
import {
  createPodAction,
  decideRequestAction,
  leavePodAction,
  requestJoinAction,
  savePodSuggestionSettingsAction,
  withdrawRequestAction,
  type PodState,
} from './pod-actions';
import styles from '../account/settings.module.css';

const IDLE: PodState = { status: 'idle' };
const LABEL_OPTIONS = LABELS.map((o) => ({
  value: o.value,
  label: o.label,
  hint: o.value === 'learner' ? 'You are here mainly to learn.' : 'You are here mainly to build and contribute.',
}));

export function PodOutcome({ state }: { state: PodState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p className={ok ? styles.notice : styles.formError} role={ok ? 'status' : 'alert'} data-pod-result>
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/* ------------------------------------------------------------------------------------------- create */

const EMPTY: PodForm = { name: '', purpose: '', focusSkills: [], seats: 4, weeklyTime: '', rhythm: '', label: 'builder' };

/** Start a Pod (E-2): one form. The database checks everything again and makes the creator the Founder. */
export function CreatePodForm() {
  const [state, act, pending] = useActionState(createPodAction, IDLE);
  const [f, setF] = useState<PodForm>(EMPTY);
  const set = (patch: Partial<PodForm>) => setF((x) => ({ ...x, ...patch }));
  const errors = state.status === 'error' ? (state.errors ?? {}) : {};
  const toggle = (v: string, on: boolean) =>
    set({ focusSkills: on ? [...f.focusSkills, v] : f.focusSkills.filter((s) => s !== v) });
  return (
    <form action={act} onSubmit={keepFields(act)} className={styles.form} aria-label="Start a Pod" data-create-pod noValidate>
      <PodOutcome state={state} />
      <TextField label="Pod name" name="name" required maxLength={LIMITS.name} value={f.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} />
      <TextareaField
        label="What will the Pod work on?"
        name="purpose"
        required
        rows={4}
        maxLength={LIMITS.purpose}
        hint={`${LIMITS.purposeMin} to ${LIMITS.purpose} characters. Members see this in Discover.`}
        value={f.purpose}
        onChange={(e) => set({ purpose: e.target.value })}
        error={errors.purpose}
      />
      <fieldset className={styles.fieldset} aria-invalid={errors.focusSkills ? true : undefined}>
        <legend className={styles.legend}>Focus skills (choose 1 to {LIMITS.skills})</legend>
        {errors.focusSkills && <p className={styles.formError} role="alert">{errors.focusSkills}</p>}
        {FOCUS_SKILLS.map((o) => (
          <Checkbox
            key={o.value}
            label={o.label}
            name="focusSkills"
            value={o.value}
            checked={f.focusSkills.includes(o.value)}
            disabled={!f.focusSkills.includes(o.value) && f.focusSkills.length >= LIMITS.skills}
            onChange={(e) => toggle(o.value, e.target.checked)}
          />
        ))}
      </fieldset>
      <SelectField label="Seats, including you" name="seats" required value={String(f.seats)} onChange={(e) => set({ seats: Number(e.target.value) })} error={errors.seats}>
        {[3, 4, 5, 6].map((n) => (
          <option key={n} value={n}>
            {n} people
          </option>
        ))}
      </SelectField>
      <RadioGroup legend="Weekly time" name="weeklyTime" required options={[...WEEKLY_TIME]} value={f.weeklyTime} onChange={(v) => set({ weeklyTime: v })} error={errors.weeklyTime} />
      <RadioGroup legend="How the Pod works" name="rhythm" required options={[...RHYTHM]} value={f.rhythm} onChange={(v) => set({ rhythm: v })} error={errors.rhythm} />
      <RadioGroup legend="Your label in this Pod" name="label" required options={LABEL_OPTIONS} value={f.label} onChange={(v) => set({ label: v })} error={errors.label} />
      <p className={styles.muted}>You become the Founder. The Founder decides who joins and cannot remove anyone in the pilot.</p>
      <Button type="submit" disabled={pending}>
        Create Pod
      </Button>
    </form>
  );
}

/* -------------------------------------------------------------------------------------------- join */

/** Ask to join (E-4): a short note and the member's label. The Founder decides. */
export function AskToJoin({ podId, podName }: { podId: string; podName: string }) {
  const [state, act, pending] = useActionState(requestJoinAction, IDLE);
  const [open, setOpen] = useState(false);
  if (state.status === 'done') return <PodOutcome state={state} />;
  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)} aria-label={`Ask to join ${podName}`}>
        Ask to join
      </Button>
    );
  return (
    <form action={act} onSubmit={keepFields(act)} className={styles.form} aria-label={`Ask to join ${podName}`} data-ask-to-join>
      <input type="hidden" name="pod" value={podId} />
      <PodOutcome state={state} />
      <RadioGroup legend="Join as" name="label" required options={LABEL_OPTIONS} defaultValue="builder" />
      <TextareaField label="A short note to the Founder" name="note" rows={3} maxLength={LIMITS.note} hint="What you hope to do in this Pod. Only the Founder sees it." />
      <p className={styles.muted}>The Founder decides who joins.</p>
      <div className={styles.saveRow}>
        <Button type="submit" disabled={pending}>
          Send request
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function WithdrawRequest({ requestId, podName }: { requestId: string; podName: string }) {
  const [state, act, pending] = useActionState(withdrawRequestAction, IDLE);
  return (
    <form action={act}>
      <input type="hidden" name="request" value={requestId} />
      <PodOutcome state={state} />
      <Button type="submit" variant="secondary" disabled={pending} aria-label={`Withdraw request to ${podName}`}>
        Withdraw request
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------------------------ Founder, leave */

/** The Founder accepts or declines (E-4). Accepting is the recorded Founder confirmation (E2 acceptance). */
export function DecideRequest({ podId, requestId, name }: { podId: string; requestId: string; name: string }) {
  const [state, act, pending] = useActionState(decideRequestAction, IDLE);
  return (
    <form action={act} className={styles.saveRow} aria-label={`Decide on the request from ${name}`} data-decide>
      <input type="hidden" name="pod" value={podId} />
      <input type="hidden" name="request" value={requestId} />
      <PodOutcome state={state} />
      <Button type="submit" name="decision" value="accept" disabled={pending}>
        Accept
      </Button>
      <Button type="submit" name="decision" value="decline" variant="secondary" disabled={pending}>
        Decline
      </Button>
    </form>
  );
}

/** Leave (a member) or close (the Founder, when alone), each confirmed first (E-5). */
export function LeaveOrClose({ podId, kind }: { podId: string; kind: 'leave' | 'close' }) {
  const [state, act, pending] = useActionState(leavePodAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const label = kind === 'leave' ? 'Leave this Pod' : 'Close this Pod';
  return (
    <form action={act} ref={form} data-leave>
      <input type="hidden" name="pod" value={podId} />
      <input type="hidden" name="kind" value={kind} />
      <PodOutcome state={state} />
      <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending}>
        {label}
      </Button>
      <ConfirmDialog
        open={confirming}
        title={kind === 'leave' ? 'Leave this Pod?' : 'Close this Pod?'}
        confirmLabel={label}
        tone="danger"
        busy={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          form.current?.requestSubmit();
        }}
      >
        {kind === 'leave' ? (
          <p>You stop being a member and lose access to this Pod. You can ask to join again later if it has a seat.</p>
        ) : (
          <p>The Pod stops appearing in Discover and any pending requests are declined. This cannot be undone.</p>
        )}
      </ConfirmDialog>
    </form>
  );
}

/* ------------------------------------------------------------------------------- suggestions (E3a) */

/**
 * The Founder's Pod settings for suggestions (PE-4) and the Pod's interests (PE-6), in one form. Both start empty
 * and off. While suggestions are not live (R-19) the form says so.
 */
export function PodSuggestionSettings({
  podId,
  open,
  interests,
  live,
}: {
  podId: string;
  open: boolean;
  interests: string[];
  live: boolean;
}) {
  const [state, act, pending] = useActionState(savePodSuggestionSettingsAction, IDLE);
  const [chosen, setChosen] = useState<string[]>(interests);
  const toggle = (v: string, on: boolean) => setChosen((x) => (on ? [...x, v] : x.filter((i) => i !== v)));
  return (
    <form action={act} className={styles.form} aria-label="Suggestions and interests" data-pod-suggestions>
      <input type="hidden" name="pod" value={podId} />
      <PodOutcome state={state} />
      <Checkbox
        label={POD_SETTING_COPY.label}
        hint={POD_SETTING_COPY.body}
        name="openToSuggestions"
        defaultChecked={open}
      />
      {!live && <p className={styles.muted}>{POD_SETTING_COPY.notLive}</p>}
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Interests (optional, up to {LIMITS.interests})</legend>
        <p className={styles.muted}>Shown on the Pod card in Discover.</p>
        {POD_INTERESTS.map((o) => (
          <Checkbox
            key={o.value}
            label={o.label}
            name="interests"
            value={o.value}
            checked={chosen.includes(o.value)}
            disabled={!chosen.includes(o.value) && chosen.length >= LIMITS.interests}
            onChange={(e) => toggle(o.value, e.target.checked)}
          />
        ))}
      </fieldset>
      <Button type="submit" variant="secondary" disabled={pending}>
        Save
      </Button>
    </form>
  );
}

/* ---------------------------------------------------------------------------------------- Discover */

/** Discover filters (E-7): a plain GET form, so a filtered list has its own address and works without scripts. */
export function PodFilters({ skill, weeklyTime, openOnly }: { skill: string; weeklyTime: string; openOnly: boolean }) {
  return (
    <form method="get" action="/discover" className={styles.form} role="search" aria-label="Filter Pods" data-pod-filters>
      <SelectField label="Focus skill" name="skill" defaultValue={skill} hideRequirement>
        <option value="">Any skill</option>
        {FOCUS_SKILLS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
      <SelectField label="Weekly time" name="time" defaultValue={weeklyTime} hideRequirement>
        <option value="">Any time</option>
        {WEEKLY_TIME.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
      <Checkbox label="Include Pods with no open seats" name="full" value="1" defaultChecked={!openOnly} />
      <div className={styles.saveRow}>
        <Button type="submit" variant="secondary">
          Show Pods
        </Button>
        <ButtonLink href="/discover" variant="ghost">
          Clear filters
        </ButtonLink>
      </div>
    </form>
  );
}
