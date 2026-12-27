'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Checkbox, SelectField, TextField, TextareaField } from '@/components/ui/Field';
import { keepFields } from '@/features/pods/keep-fields';
import { DURATIONS, LIMITS, type Person } from '@/lib/calls';
import { LIMITS as TASK_LIMITS, type Workspace } from '@/lib/workspace';
import accountStyles from '../account/settings.module.css';
import { addFollowUpAction, meetingStepAction, planMeetingAction, type MeetingState } from './actions';

const IDLE: MeetingState = { status: 'idle' };

function Outcome({ state }: { state: MeetingState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p className={ok ? accountStyles.notice : accountStyles.formError} role={ok ? 'status' : 'alert'} data-meeting-result>
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

export function PlanMeeting({ ws, timeZone }: { ws: Workspace; timeZone?: string }) {
  const [state, act, pending] = useActionState(planMeetingAction, IDLE);
  // Open since `openedAt`; a save after that closes the form again.
  const [openedAt, setOpenedAt] = useState(0);
  const open = openedAt > 0 && !(state.status === 'done' && state.at > openedAt);
  const errors = state.status === 'error' ? (state.errors ?? {}) : {};
  const others = ws.members.filter((m) => !m.isMe);
  if (!open)
    return (
      <div className={accountStyles.fieldset}>
        <Outcome state={state} />
        <Button variant="secondary" onClick={() => setOpenedAt(Date.now())}><AppIcon name="calendar" /> Plan a meeting</Button>
      </div>
    );
  return (
    <form action={act} onSubmit={keepFields(act)} className={accountStyles.form} aria-label="Plan a meeting" data-plan-meeting>
      <input type="hidden" name="pod" value={ws.podId} />
      <Outcome state={state} />
      <TextField label="Title" name="title" maxLength={LIMITS.title} required error={errors.title} />
      <TextareaField label="What it is about" name="description" rows={2} maxLength={LIMITS.description} error={errors.description} />
      <TextField label="Date" name="date" type="date" required error={errors.date} hint={`In your time zone: ${timeZone ?? 'UTC'}`} />
      <TextField label="Time" name="time" type="time" required />
      <SelectField label="Length" name="minutes" defaultValue="30" hideRequirement error={errors.minutes}>
        {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
      </SelectField>
      <SelectField label="Kind" name="media" defaultValue="video" hideRequirement error={errors.media}>
        <option value="video">Video (cameras can stay off)</option>
        <option value="audio">Audio only</option>
      </SelectField>
      {others.length > 0 && (
        <fieldset className={accountStyles.fieldset}>
          <legend className={accountStyles.legend}>Invite</legend>
          <div className={accountStyles.choices}>
            {others.map((m) => <Checkbox key={m.memberId} label={m.name} name="invite" value={m.memberId} defaultChecked />)}
          </div>
          <p className={accountStyles.muted}>Any member of the Pod can join, but only the people you invite are told.</p>
        </fieldset>
      )}
      <div className={accountStyles.saveRow}>
        <Button type="submit" disabled={pending}>Plan the meeting</Button>
        <Button variant="secondary" onClick={() => setOpenedAt(0)}>Close</Button>
      </div>
    </form>
  );
}

function Step({ podId, meetingId, step, label, name, pending, variant = 'secondary' }: {
  podId: string; meetingId: string; step: string; label: string; name: string; pending: boolean; variant?: 'secondary' | 'ghost';
}) {
  return (
    <>
      <input type="hidden" name="pod" value={podId} />
      <input type="hidden" name="meeting" value={meetingId} />
      <Button type="submit" name="do" value={step} variant={variant} disabled={pending} aria-label={`${label}: ${name}`}>{label}</Button>
    </>
  );
}

export function AnswerInvitation({ podId, meetingId, title, response }: { podId: string; meetingId: string; title: string; response: Person['response'] }) {
  const [state, act, pending] = useActionState(meetingStepAction, IDLE);
  return (
    <div className={accountStyles.fieldset} data-invitation>
      <Outcome state={state} />
      <div className={accountStyles.saveRow}>
        {response !== 'accepted' && <form action={act}><Step podId={podId} meetingId={meetingId} step="accept" label="I’m coming" name={title} pending={pending} /></form>}
        {response !== 'declined' && <form action={act}><Step podId={podId} meetingId={meetingId} step="decline" label="I can’t come" name={title} pending={pending} variant="ghost" /></form>}
      </div>
    </div>
  );
}

export function CancelMeeting({ podId, meetingId, title }: { podId: string; meetingId: string; title: string }) {
  const [state, act, pending] = useActionState(meetingStepAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <div className={accountStyles.fieldset} data-cancel-meeting>
      <Outcome state={state} />
      <Button variant="ghost" onClick={() => setConfirming(true)} disabled={pending} aria-label={`Cancel meeting: ${title}`}>Cancel meeting</Button>
      <ConfirmDialog
        open={confirming}
        title={`Cancel “${title}”?`}
        confirmLabel="Cancel the meeting"
        cancelLabel="Keep it"
        tone="danger"
        busy={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          form.current?.requestSubmit();
        }}
      >
        <p>It moves to past meetings, marked as cancelled. People you invited see that when they next look here.</p>
      </ConfirmDialog>
      <form ref={form} action={act} hidden>
        <input type="hidden" name="pod" value={podId} />
        <input type="hidden" name="meeting" value={meetingId} />
        <input type="hidden" name="do" value="cancel" />
      </form>
    </div>
  );
}

/** What was decided, as work: an ordinary Pod task that remembers this meeting. */
export function AddFollowUp({ ws, meetingId, title }: { ws: Workspace; meetingId: string; title: string }) {
  const [state, act, pending] = useActionState(addFollowUpAction, IDLE);
  const [openedAt, setOpenedAt] = useState(0);
  const open = openedAt > 0 && !(state.status === 'done' && state.at > openedAt);
  const errors = state.status === 'error' ? (state.errors ?? {}) : {};
  if (!open)
    return (
      <div className={accountStyles.fieldset}>
        <Outcome state={state} />
        <Button variant="ghost" onClick={() => setOpenedAt(Date.now())} aria-label={`Add a follow-up task: ${title}`}>Add a follow-up task</Button>
      </div>
    );
  return (
    <form action={act} onSubmit={keepFields(act)} className={accountStyles.form} aria-label={`Follow-up task from ${title}`} data-follow-up>
      <input type="hidden" name="pod" value={ws.podId} />
      <input type="hidden" name="meeting" value={meetingId} />
      <Outcome state={state} />
      <TextField label="Task" name="title" maxLength={TASK_LIMITS.title} required error={errors.title} />
      <SelectField label="Who" name="assignee" defaultValue="" error={errors.assignee}>
        <option value="">Nobody yet</option>
        {ws.members.map((m) => <option key={m.memberId} value={m.memberId}>{m.name}{m.isMe ? ' (you)' : ''}</option>)}
      </SelectField>
      <TextField label="Due" name="due" type="date" error={errors.due} />
      <div className={accountStyles.saveRow}>
        <Button type="submit" disabled={pending}>Add task</Button>
        <Button variant="secondary" onClick={() => setOpenedAt(0)}>Close</Button>
      </div>
    </form>
  );
}
