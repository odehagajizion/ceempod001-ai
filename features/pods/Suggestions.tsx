'use client';

import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/Display';
import { RadioGroup, SelectField, TextareaField } from '@/components/ui/Field';
import { leadTitle } from '@/lib/leads';
import { rhythmName, skillName, weeklyTimeName } from '@/lib/pod';
import { HIDE_REASONS, development, reasons, type Factors, type Suggestion } from '@/lib/suggestions';
import { askFromSuggestionAction, hideSuggestionAction, type SuggestionState } from './suggestion-actions';
import styles from '@/features/account/settings.module.css';

const IDLE: SuggestionState = { status: 'idle' };

function Outcome({ state }: { state: SuggestionState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p className={ok ? styles.notice : styles.formError} role={ok ? 'status' : 'alert'} data-suggestion-result>
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** The reasons, worded the same for the member and the Founder (PE-9). Labels are Fits, Partly or We do not know. */
export function Reasons({ factors }: { factors: Factors }) {
  const dev = development(factors);
  return (
    <>
      <ul className={styles.bullets} data-suggestion-reasons>
        {reasons(factors).map((r) => (
          <li key={r.factor}>
            <StatusChip tone={r.label === 'Fits' ? 'info' : 'neutral'} icon={null}>
              {r.label}
            </StatusChip>{' '}
            {r.text}
          </li>
        ))}
      </ul>
      {dev && <p className={styles.muted}>{dev}</p>}
    </>
  );
}

function SuggestionCard({ s }: { s: Suggestion }) {
  const [asking, setAsking] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [ask, askAct, askPending] = useActionState(askFromSuggestionAction, IDLE);
  const [hide, hideAct, hidePending] = useActionState(hideSuggestionAction, IDLE);
  const p = s.pod;
  return (
    <li className={styles.logRow} data-suggestion={p.podId}>
      <h3 className={styles.rowTitle}>{p.name}</h3>
      <p>{p.purpose}</p>
      <p className={styles.muted}>
        {p.focusSkills.map(skillName).join(', ')} · {weeklyTimeName(p.weeklyTime)} · {rhythmName(p.rhythm)} ·{' '}
        {p.openSeats} of {p.seats} seats open · {leadTitle(p.lead)}: {p.founder}
      </p>
      <p className={styles.legend}>Why we suggest it</p>
      <Reasons factors={s.factors} />
      <Outcome state={ask.status !== 'idle' ? ask : hide} />
      {!asking && !hiding && (
        <div className={styles.saveRow}>
          <Button onClick={() => setAsking(true)} aria-label={`Ask to join ${p.name}`}>
            Ask to join
          </Button>
          <Button variant="secondary" onClick={() => setHiding(true)} aria-label={`Not for me: ${p.name}`}>
            Not for me
          </Button>
        </div>
      )}
      {asking && (
        <form action={askAct} className={styles.form} aria-label={`Ask to join ${p.name}`}>
          <input type="hidden" name="pod" value={p.podId} />
          <TextareaField label="A short note to the Founder (optional)" name="note" rows={3} maxLength={500} />
          <RadioGroup
            legend="Join as"
            name="label"
            defaultValue="learner"
            options={[
              { value: 'learner', label: 'Learner', hint: 'You are here mainly to learn.' },
              { value: 'builder', label: 'Builder', hint: 'You are here mainly to build and contribute.' },
            ]}
          />
          <p className={styles.muted}>The Founder sees your request with these reasons, and decides. Nothing is final until then.</p>
          <div className={styles.saveRow}>
            <Button type="submit" disabled={askPending}>
              Send request
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {hiding && (
        <form action={hideAct} className={styles.form} aria-label={`Not for me: ${p.name}`}>
          <input type="hidden" name="pod" value={p.podId} />
          <SelectField label="Why not? (optional)" name="reason" defaultValue="">
            <option value="">Rather not say</option>
            {HIDE_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </SelectField>
          <div className={styles.saveRow}>
            <Button type="submit" disabled={hidePending}>
              Hide this Pod
            </Button>
            <Button type="button" variant="secondary" onClick={() => setHiding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

/** "Suggested Pods" in My Pods (PE-15): up to 3, with reasons; nothing about other members, no scores or ranks. */
export function SuggestedPods({ suggestions }: { suggestions: Suggestion[] }) {
  return (
    <section className={styles.panel} aria-labelledby="suggested-title" data-suggested-pods>
      <h2 id="suggested-title" className={styles.panelTitle}>
        Suggested Pods
      </h2>
      <p className={styles.muted}>
        Based only on what you share with all members. Shown first: Pods that fit more of what you shared. The Pod’s
        Founder still decides who joins.
      </p>
      {suggestions.length === 0 ? (
        <p className={styles.muted} data-no-suggestions>
          No Pods to suggest right now. Suggestions use the skills, interests and availability you share with all
          members, and only Pods whose Founder is open to suggested members.
        </p>
      ) : (
        <ul className={styles.log}>
          {suggestions.map((s) => (
            <SuggestionCard key={s.pod.podId} s={s} />
          ))}
        </ul>
      )}
    </section>
  );
}
