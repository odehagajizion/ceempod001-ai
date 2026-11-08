'use client';

import { useState } from 'react';
import { ConsequentialAction } from '@/components/patterns/ConsequentialAction';
import { StatePanel, type PanelState } from '@/components/patterns/StatePanel';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { RadioGroup, TextField } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import styles from './design.module.css';

/** Dialog, sheet and confirmation demos. Nothing is saved or sent. */
export function OverlayDemo() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState('');
  return (
    <div className={styles.row}>
      <Button variant="secondary" onClick={() => setDialog(true)}>Open dialog</Button>
      <Button variant="secondary" onClick={() => setSheet(true)}>Open filter sheet</Button>
      <Button variant="secondary" onClick={() => setConfirm(true)}>Open confirmation</Button>
      {result && <p className={styles.result} role="status">{result}</p>}

      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="Dialog title"
        description="A dialog explains one decision. Escape or the close button dismisses it, and focus returns to the button that opened it."
        footer={<Button onClick={() => setDialog(false)}>Done</Button>}
      >
        <TextField label="Example field" hint="Focus starts here." />
      </Dialog>

      <Dialog
        variant="sheet"
        dismissOnBackdrop
        open={sheet}
        onClose={() => setSheet(false)}
        title="Filters"
        description="On phones this opens from the bottom; on wider screens from the right (handoff §5)."
        footer={<><Button variant="secondary" onClick={() => setSheet(false)}>Cancel</Button><Button onClick={() => { setSheet(false); setResult('Filters applied (demo).'); }}>Apply filters</Button></>}
      >
        <RadioGroup legend="Period" name="demo-period" defaultValue="30" options={[{ value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }]} />
      </Dialog>

      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); setResult('Confirmed (demo).'); }}
        title="Send this review?"
        confirmLabel="Send review"
      >
        <p>The member will see it immediately. Corrections are added as new entries; this review cannot be edited.</p>
      </ConfirmDialog>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs
      label="Profile sections (demo)"
      items={[
        { id: 'about', label: 'About', content: <p>Tabs replace long pages on mobile. Use the arrow keys to move between tabs.</p> },
        { id: 'skills', label: 'Skills', content: <p>Second panel.</p> },
        { id: 'work', label: 'Work', content: <p>Third panel.</p> },
      ]}
    />
  );
}

/** The consequential-action pattern with a simulated result. */
export function ConsequentialActionDemo() {
  const [fail, setFail] = useState(false);
  return (
    <div className={styles.stack}>
      <ConsequentialAction
        explanation={<p>Demo only: nothing is sent. Sending a removal notice gives the member 7 days&apos; notice and a 14-day appeal (handoff §5). You can withdraw it until the effective date.</p>}
        triggerLabel="Send removal notice"
        confirmTitle="Send this removal notice?"
        confirmBody={<p>The member is told now and can accept or appeal. Completed work stays credited. This is recorded in the Pod&apos;s history.</p>}
        confirmLabel="Send notice"
        tone="danger"
        perform={async () => {
          await new Promise((r) => setTimeout(r, 600));
          if (fail) throw new Error('The notice could not be sent. Nothing was changed.');
          return 'Notice sent';
        }}
      />
      <label className={styles.toggle}>
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Simulate a failure
      </label>
    </div>
  );
}

const STATES: Record<string, PanelState> = {
  loading: { kind: 'loading', label: 'Loading Pod updates' },
  empty: { kind: 'empty', title: 'No Pod updates yet', body: <p>When your Pod posts a check-in or finishes a task, it appears here.</p>, icon: 'pods' },
  error: { kind: 'error', title: 'Pod updates could not load', body: <p>Your work is safe. Try again in a moment.</p>, action: <Button variant="secondary">Try again</Button> },
  ready: { kind: 'ready' },
};

export function StatePanelDemo() {
  const [kind, setKind] = useState('loading');
  return (
    <div className={styles.stack}>
      <RadioGroup legend="Show state" name="demo-state" value={kind} onChange={setKind} options={Object.keys(STATES).map((k) => ({ value: k, label: k[0]!.toUpperCase() + k.slice(1) }))} />
      <StatePanel state={STATES[kind]!} headingLevel={3}>
        <p className={styles.result}>Ready: the real content renders here.</p>
      </StatePanel>
    </div>
  );
}
