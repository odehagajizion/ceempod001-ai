'use client';

import { useState } from 'react';
import { PolicyPlaceholder } from '@/components/patterns/PolicyPlaceholder';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Field';
import {
  DEFAULT_PREFERENCES,
  NOTIFICATION_CATEGORIES,
  setPreference,
  type Preferences,
} from '@/lib/communication';
import { usePreferencesDraft } from './drafts';
import styles from './settings.module.css';

/** Notification preferences (/settings/notifications): in-app only; email waits for GAP-26. */
export function NotificationSettings() {
  const [stored, save] = usePreferencesDraft(DEFAULT_PREFERENCES);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [saved, setSaved] = useState(false);
  const current = prefs ?? stored;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Notifications</h1>
        <p className={styles.lead}>Choose what Ceempod tells you about in the app.</p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Notifications are not connected yet. Your choices are kept in this browser tab only.
          </span>
        </p>
      </header>
      <form
        className={styles.panel}
        aria-labelledby="inapp-title"
        onSubmit={(e) => {
          e.preventDefault();
          save(current);
          setSaved(true);
        }}
      >
        <h2 id="inapp-title" className={styles.panelTitle}>
          In the app
        </h2>
        {NOTIFICATION_CATEGORIES.map((c) => (
          <Checkbox
            key={c.id}
            label={c.label}
            hint={c.hint}
            checked={current[c.id]}
            disabled={'locked' in c && c.locked}
            onChange={(e) => {
              setPrefs(setPreference(current, c.id, e.target.checked));
              setSaved(false);
            }}
          />
        ))}
        <div className={styles.saveRow}>
          <Button type="submit">Save preferences</Button>
          {saved && (
            <p className={styles.notice} role="status">
              <AppIcon name="check" size={18} />
              <span>Saved in this browser tab.</span>
            </p>
          )}
        </div>
      </form>
      <section className={styles.panel} aria-labelledby="email-title">
        <h2 id="email-title" className={styles.panelTitle}>
          By email
        </h2>
        <PolicyPlaceholder
          kind="operations"
          topic="Email notifications"
          reference="Phase 2B readiness plan, GAP-26"
        >
          <p>
            The sender, provider and domain for email have not been decided, so email notifications
            cannot be set yet.
          </p>
        </PolicyPlaceholder>
      </section>
    </div>
  );
}
