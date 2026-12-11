'use client';

import { useActionState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { RadioGroup, TextareaField } from '@/components/ui/Field';
import { formatInZone } from '@/lib/onboarding';
import { LEAD_COPY, type FounderlessPod, type LeadProposal } from '@/lib/leads';
import { proposeLeadAction, requestLeadAction, respondProposalAction, stepDownAction, type LeadState } from './lead-actions';
import styles from '@/features/account/settings.module.css';

const IDLE: LeadState = { status: 'idle' };

function Outcome({ state }: { state: LeadState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p className={ok ? styles.notice : styles.formError} role={ok ? 'status' : 'alert'} data-lead-result>
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** On a Pod without a lead (IL-4): members can ask the Guild once. */
export function AskForLead({ podId, asked }: { podId: string; asked: boolean }) {
  const [state, act, pending] = useActionState(requestLeadAction, IDLE);
  return (
    <section className={styles.panel} aria-labelledby="no-lead-title" data-no-lead>
      <h2 id="no-lead-title" className={styles.panelTitle}>
        No lead right now
      </h2>
      <p className={styles.muted}>{LEAD_COPY.noLead}</p>
      {asked || state.status === 'done' ? (
        <p className={styles.notice} role="status">
          <AppIcon name="check" size={18} />
          <span>{LEAD_COPY.asked}</span>
        </p>
      ) : (
        <form action={act}>
          <input type="hidden" name="pod" value={podId} />
          <Outcome state={state} />
          <Button type="submit" disabled={pending}>
            {LEAD_COPY.ask}
          </Button>
        </form>
      )}
    </section>
  );
}

/** For the interim lead (IL-6). */
export function StepDown({ podId }: { podId: string }) {
  const [state, act, pending] = useActionState(stepDownAction, IDLE);
  return (
    <form action={act} data-step-down>
      <input type="hidden" name="pod" value={podId} />
      <p className={styles.muted}>{LEAD_COPY.stepDownHint}</p>
      <Outcome state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {LEAD_COPY.stepDown}
      </Button>
    </form>
  );
}

/** In My Pods: a proposal to lead a Pod for now (IL-2). Nothing changes unless the member accepts. */
export function ProposalCard({ p, timeZone }: { p: LeadProposal; timeZone?: string }) {
  const [state, act, pending] = useActionState(respondProposalAction, IDLE);
  return (
    <li className={styles.logRow} data-lead-proposal>
      <p className={styles.rowTitle}>
        {LEAD_COPY.proposal}: {p.podName}
      </p>
      {p.note && <p>“{p.note}”</p>}
      <p className={styles.muted}>{LEAD_COPY.proposalHint}</p>
      {p.expiresAt && <p className={styles.muted}>Open until {formatInZone(p.expiresAt, timeZone, 'date')}.</p>}
      <form action={act} className={styles.saveRow} aria-label={`Answer the request to lead ${p.podName}`}>
        <input type="hidden" name="proposal" value={p.proposalId} />
        <Outcome state={state} />
        <Button type="submit" name="answer" value="accept" disabled={pending}>
          Accept
        </Button>
        <Button type="submit" name="answer" value="decline" variant="secondary" disabled={pending}>
          Decline
        </Button>
      </form>
    </li>
  );
}

/** Guild lead (IL-1, IL-5): ask one current member to lead the Pod for now. */
export function ProposeLead({ pod, timeZone }: { pod: FounderlessPod; timeZone?: string }) {
  const [state, act, pending] = useActionState(proposeLeadAction, IDLE);
  return (
    <li className={styles.logRow} data-founderless={pod.podId}>
      <h2 className={styles.rowTitle}>{pod.name}</h2>
      <p className={styles.muted}>
        {pod.members.length === 1 ? '1 member' : `${pod.members.length} members`}
        {pod.requests > 0 && ` · ${pod.requests === 1 ? '1 member asked' : `${pod.requests} members asked`} for an interim lead`}
      </p>
      {pod.proposal ? (
        <p className={styles.muted} data-open-proposal>
          Waiting for {pod.proposal.name} to answer
          {pod.proposal.expiresAt ? ` (open until ${formatInZone(pod.proposal.expiresAt, timeZone, 'date')})` : ''}.
        </p>
      ) : (
        <form action={act} className={styles.form} aria-label={`Propose an interim lead for ${pod.name}`}>
          <input type="hidden" name="pod" value={pod.podId} />
          <RadioGroup legend="Ask this member to lead the Pod for now" name="member" options={pod.members.map((m) => ({ value: m.memberId, label: m.name }))} />
          <TextareaField label="A note to them (optional)" name="note" rows={2} maxLength={500} />
          <p className={styles.muted}>They decide. Nothing changes unless they accept, and they never become the Founder.</p>
          <Outcome state={state} />
          <Button type="submit" disabled={pending}>
            Send proposal
          </Button>
        </form>
      )}
    </li>
  );
}
