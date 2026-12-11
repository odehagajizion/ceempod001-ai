'use client';

import { useActionState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import type { DeclarationItem } from '@/lib/legal/declarations';
import { acceptPoliciesAction, type AcceptState } from './accept-actions';
import { DeclarationFields } from './DeclarationFields';
import styles from './legal.module.css';

const IDLE: AcceptState = { status: 'idle' };

/** L2: the declarations form for an existing member. Every box unticked; the server records them. */
export function AcceptForm({ items, next }: { items: readonly DeclarationItem[]; next: string }) {
  const [state, action, pending] = useActionState(acceptPoliciesAction, IDLE);
  return (
    <form action={action} noValidate className={styles.acceptForm} data-accept-form>
      {state.status === 'error' && (
        <p className={styles.notice} role="alert">
          <AppIcon name="alert" size={18} />
          <span>{state.message}</span>
        </p>
      )}
      <input type="hidden" name="next" value={next} />
      <DeclarationFields
        items={items}
        errors={state.status === 'error' ? (state.errors ?? {}) : {}}
        ticked={state.status === 'error' ? (state.ticked ?? []) : []}
        legend="Your declarations"
      />
      <Button type="submit" disabled={pending}>
        {pending ? 'Recording…' : 'Confirm and continue'}
      </Button>
    </form>
  );
}
