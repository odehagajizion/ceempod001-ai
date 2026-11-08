import type { Metadata } from 'next';
import { HistoryTimeline } from '@/components/patterns/HistoryTimeline';
import { PolicyPlaceholder, ReviewerOpsPlaceholder } from '@/components/patterns/PolicyPlaceholder';
import type { HistoryEntry } from '@/components/patterns/history-model';
import { Avatar, Button, Card, Checkbox, EmptyState, ErrorState, RadioGroup, SelectField, Skeleton, StatusChip, TextareaField, TextField } from '@/components/ui';
import { ConsequentialActionDemo, OverlayDemo, StatePanelDemo, TabsDemo } from '@/features/design-system/InteractiveDemos';
import styles from '@/features/design-system/design.module.css';

export const metadata: Metadata = { title: 'Design system', robots: { index: false, follow: false } };

const SWATCHES = [
  ['Indigo (primary)', '--cp-indigo'], ['Indigo dark', '--cp-indigo-dark'], ['Navy (text)', '--cp-navy'], ['Ink 2 (muted text)', '--cp-ink-2'],
  ['Soft (background)', '--cp-soft'], ['Tint', '--cp-tint'], ['Amber (accent)', '--cp-amber'], ['Line (border)', '--cp-line'],
  ['Success background', '--cp-success-bg'], ['Danger background', '--cp-danger-bg'], ['Warning background', '--cp-warning-bg'], ['Neutral background', '--cp-neutral-bg'],
] as const;

// Sample data, clearly labelled on the page. Not real people or decisions.
const SAMPLE_HISTORY: HistoryEntry[] = [
  // Handoff rev 3, journey 6 (approved): a Guild reviewer states a reason, a second Guild approver approves,
  // a new entry is added and the old entry is marked Superseded.
  { id: 'h1', at: '2026-11-01T09:12:00Z', actor: 'Sample Guild reviewer', title: 'Decision recorded', detail: 'Sample decision with its stated reason.' },
  { id: 'h2', at: '2026-11-03T14:30:00Z', actor: 'Sample Guild reviewer', title: 'Reversal requested', detail: 'Reason stated. Waiting for a second Guild approver.' },
  { id: 'h3', at: '2026-11-04T10:05:00Z', actor: 'Sample Guild lead (second approver)', title: 'Reversal approved', detail: 'New entry added. The original decision is kept and marked Superseded.', supersedes: 'h1' },
];

/**
 * Internal design-system reference (Phase 2, batches A1 and A3). Not linked from the site; noindex.
 * Every interactive demo is local: nothing is saved or sent.
 */
export default function DesignPage() {
  return (
    <main id="main" className={styles.page}>
      <header className={styles.intro}>
        <h1>Design system</h1>
        <p>Ceempod UI primitives and interaction patterns for the application. Internal reference: sample content only, nothing on this page saves or sends anything.</p>
      </header>

      <section className={styles.section} aria-labelledby="ds-colour">
        <h2 id="ds-colour">Colour tokens</h2>
        <p>Defined once in <code>styles/tokens.css</code>; the landing page reads the same values.</p>
        <ul className={styles.swatches}>
          {SWATCHES.map(([name, token]) => (
            <li key={token} className={styles.swatch}>
              <span className={styles.chipColour} style={{ background: `var(${token})` }} aria-hidden="true" />
              <span>{name}</span>
              <code>{token}</code>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="ds-buttons">
        <h2 id="ds-buttons">Buttons</h2>
        <p>At least 44 px tall. One primary action per card on mobile.</p>
        <div className={styles.row}>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button size="lg">Large primary</Button>
          <Button disabled>Disabled</Button>
          <Button loading>Saving</Button>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-fields">
        <h2 id="ds-fields">Form fields</h2>
        <p>Every field has a visible label, says whether it is required, and links hints and errors to the control.</p>
        <div className={styles.grid}>
          <TextField label="Display name" required hint="Shown only to people you choose." autoComplete="nickname" />
          <TextField label="Email" type="email" required error="Enter an email address, like name@example.com." defaultValue="name@" autoComplete="email" />
          <SelectField label="Time zone" defaultValue="Africa/Lagos" hint="Defaults to West Africa; any time zone is allowed.">
            <option value="Africa/Lagos">West Africa (Lagos)</option>
            <option value="Africa/Accra">Accra</option>
            <option value="Europe/London">London</option>
            <option value="America/New_York">New York</option>
          </SelectField>
          <TextareaField label="Written feedback" hint="Explain what was done well and what to try next." />
        </div>
        <div className={styles.grid}>
          <RadioGroup
            legend="Decision"
            name="ds-decision"
            required
            options={[
              { value: 'meets', label: 'Meets', hint: 'Can raise the skill level to Demonstrated.' },
              { value: 'not_yet', label: 'Not yet' },
              { value: 'more_info', label: 'More information needed' },
            ]}
          />
          <div>
            <Checkbox label="Sample option" hint="Demonstrates a checkbox with a hint. It does not represent a setting." />
            <Checkbox label="Sample option, checked" defaultChecked />
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-status">
        <h2 id="ds-status">Status</h2>
        <p>Text and an icon always carry the meaning; colour only supports it. Completed and Reviewed stay distinct.</p>
        <div className={styles.row}>
          <StatusChip>Completed</StatusChip>
          <StatusChip tone="success">Reviewed</StatusChip>
          <StatusChip tone="info">Under appeal</StatusChip>
          <StatusChip tone="warning">Review due</StatusChip>
          <StatusChip tone="danger">Could not send</StatusChip>
          <StatusChip tone="neutral" icon="history">Superseded</StatusChip>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-cards">
        <h2 id="ds-cards">Cards and avatars</h2>
        <div className={styles.grid}>
          <Card title="Your next step" headingLevel={3} actions={<StatusChip tone="info">New</StatusChip>}>
            <p style={{ margin: 0 }}>Submit evidence for your current goal. A reviewer will rate it against four criteria.</p>
            <div><Button>Add evidence</Button></div>
          </Card>
          <Card title="Pod members (sample)" headingLevel={3}>
            <div className={styles.row}>
              <Avatar name="Ada Obi" />
              <Avatar name="Kwame Mensah" />
              <Avatar name="Sample Member" size={32} />
            </div>
          </Card>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="ds-states">
        <h2 id="ds-states">Loading, empty and error states</h2>
        <div className={styles.grid}>
          <Skeleton label="Loading your goals" />
          <EmptyState headingLevel={3} icon="inbox" title="Welcome to your Inbox" action={<Button variant="secondary">Find a Pod</Button>}>
            <p>Messages from your Pods and from people you work with appear here.</p>
          </EmptyState>
          <ErrorState headingLevel={3} action={<Button variant="secondary">Try again</Button>}>
            <p>Your goals could not load. Nothing was lost.</p>
          </ErrorState>
        </div>
        <h3>State panel</h3>
        <StatePanelDemo />
      </section>

      <section className={styles.section} aria-labelledby="ds-tabs">
        <h2 id="ds-tabs">Tabs</h2>
        <TabsDemo />
      </section>

      <section className={styles.section} aria-labelledby="ds-overlays">
        <h2 id="ds-overlays">Dialogs, sheets and confirmation</h2>
        <p>Native modal dialogs: the page behind is inert, Escape closes, and focus returns to the opening button. Confirmation focuses Cancel first.</p>
        <OverlayDemo />
      </section>

      <section className={styles.section} aria-labelledby="ds-action">
        <h2 id="ds-action">Consequential action</h2>
        <p>Explanation before, explicit confirmation, a visible status after (also announced to screen readers), and a history entry.</p>
        <ConsequentialActionDemo />
      </section>

      <section className={styles.section} aria-labelledby="ds-history">
        <h2 id="ds-history">History</h2>
        <p>Append-only. An approved reversal is a new entry; the original stays, unchanged, marked Superseded (handoff journey 6). Sample data, shown in West Africa Time.</p>
        <HistoryTimeline entries={SAMPLE_HISTORY} timeZone="Africa/Lagos" title="Decision history (sample)" headingLevel={3} />
      </section>

      <section className={styles.section} aria-labelledby="ds-placeholders">
        <h2 id="ds-placeholders">Unresolved-policy placeholders</h2>
        <p>Used wherever behaviour depends on a decision that has not been made. They contain no controls.</p>
        <ReviewerOpsPlaceholder />
        <PolicyPlaceholder kind="unresolved" topic="Minimum age and under-18 handling" reference="Design handoff rev 3, §6 (unresolved policy requirements)" />
        <PolicyPlaceholder kind="legal" topic="Exceptional context access" reference="Design handoff rev 3, §6 (requires legal and safety review)" />
      </section>
    </main>
  );
}
