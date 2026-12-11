'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SelectField, TextareaField } from '@/components/ui/Field';
import { keepFields } from '@/features/pods/keep-fields';
import { MESSAGE_MAX, type Person } from '@/lib/messaging';
import {
  blockAction,
  deleteDepartedAction,
  markReadAction,
  sendMessageAction,
  startDirectAction,
  type InboxState,
} from './actions';
import styles from '../account/settings.module.css';

const IDLE: InboxState = { status: 'idle' };

export function InboxOutcome({ state }: { state: InboxState }) {
  if (state.status === 'idle') return null;
  const ok = state.status === 'done';
  return (
    <p
      className={ok ? styles.notice : styles.formError}
      role={ok ? 'status' : 'alert'}
      data-inbox-result
    >
      <AppIcon name={ok ? 'check' : 'alert'} size={18} />
      <span>{state.message}</span>
    </p>
  );
}

/** The composer (M-3): plain text, up to 2,000 characters; it clears after a message is sent. */
export function Composer({ conversationId, title }: { conversationId: string; title: string }) {
  const [state, act, pending] = useActionState(sendMessageAction, IDLE);
  const key = state.status === 'done' ? state.at : 0;
  return (
    <form
      key={key}
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label={`Reply to ${title}`}
      data-composer
    >
      <input type="hidden" name="conversation" value={conversationId} />
      {state.status === 'error' && <InboxOutcome state={state} />}
      <TextareaField
        label="Message"
        name="body"
        rows={3}
        maxLength={MESSAGE_MAX}
        required
        hint="Plain text. Messages can’t be edited or deleted after you send them."
        error={state.status === 'error' ? state.field : undefined}
      />
      <Button type="submit" disabled={pending}>
        Send
      </Button>
    </form>
  );
}

/** M-7: start a direct conversation with someone the member shares a Pod with (R-21). */
export function NewMessage({ people }: { people: Person[] }) {
  const [state, act, pending] = useActionState(startDirectAction, IDLE);
  const open = people.filter((p) => !p.blockedByMe);
  if (open.length === 0)
    return (
      <p className={styles.muted}>
        You can send direct messages to people who share a Pod with you.
      </p>
    );
  return (
    <form
      action={act}
      onSubmit={keepFields(act)}
      className={styles.form}
      aria-label="New message"
      data-new-message
    >
      <InboxOutcome state={state} />
      <SelectField label="Message someone in your Pods" name="member" required defaultValue="">
        <option value="" disabled>
          Choose a person
        </option>
        {open.map((p) => (
          <option key={p.memberId} value={p.memberId}>
            {p.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" variant="secondary" disabled={pending}>
        Start conversation
      </Button>
    </form>
  );
}

/** M-6: block (after confirming) or unblock. The other member is not told. */
export function BlockControl({
  memberId,
  name,
  blocked,
  back,
}: {
  memberId: string;
  name: string;
  blocked: boolean;
  back?: string;
}) {
  const [state, act, pending] = useActionState(blockAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form action={act} ref={form} data-block>
      <input type="hidden" name="member" value={memberId} />
      <input type="hidden" name="do" value={blocked ? 'unblock' : 'block'} />
      {back && <input type="hidden" name="back" value={back} />}
      <InboxOutcome state={state} />
      {blocked ? (
        <Button type="submit" variant="secondary" disabled={pending}>
          Unblock {name}
        </Button>
      ) : (
        <>
          <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending}>
            Block {name}
          </Button>
          <ConfirmDialog
            open={confirming}
            title={`Block ${name}?`}
            confirmLabel="Block"
            tone="danger"
            busy={pending}
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              form.current?.requestSubmit();
            }}
          >
            <p>
              Neither of you can send direct messages to the other. You both stay in any Pod
              conversations you share. They are not told. You can unblock at any time.
            </p>
          </ConfirmDialog>
        </>
      )}
    </form>
  );
}

/** Marks the conversation read up to its newest message once it is shown (M-4). */
export function MarkRead({ conversationId, seq }: { conversationId: string; seq: number }) {
  useEffect(() => {
    if (seq > 0) void markReadAction(conversationId, seq);
  }, [conversationId, seq]);
  return null;
}

/** R-26b DC-4: delete a conversation with a member who left Ceempod, after confirming. It cannot be undone. */
export function DeleteDepartedConversation({ conversationId }: { conversationId: string }) {
  const [state, act, pending] = useActionState(deleteDepartedAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form action={act} ref={form} data-delete-departed>
      <input type="hidden" name="conversation" value={conversationId} />
      <InboxOutcome state={state} />
      <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending}>
        Delete conversation
      </Button>
      <ConfirmDialog
        open={confirming}
        title="Delete this conversation?"
        confirmLabel="Delete conversation"
        tone="danger"
        busy={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          form.current?.requestSubmit();
        }}
      >
        <p>Your messages in it are deleted too. This cannot be undone.</p>
      </ConfirmDialog>
    </form>
  );
}
