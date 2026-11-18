'use client';

import { useState } from 'react';
import { PolicyPlaceholder } from '@/components/patterns/PolicyPlaceholder';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusChip } from '@/components/ui/Display';
import { Checkbox } from '@/components/ui/Field';
import {
  DEFAULT_PREFERENCES,
  NOTIFICATION_CATEGORIES,
  setPreference,
  type Preferences,
} from '@/lib/communication';
import {
  EMPTY_PROFILE,
  PRIVATE_VISIBILITY,
  PROFILE_FIELDS,
  audienceLabel,
  setVisibility,
} from '@/lib/profile';
import { useProfileDraft, usePreferencesDraft } from './drafts';
import { AudiencesNote, VisibilityControl } from './VisibilityControl';
import styles from './settings.module.css';

/** Privacy settings (/settings/privacy): who can see each part of the profile, shared with /profile. */
export function PrivacySettings() {
  const [profile, save] = useProfileDraft(EMPTY_PROFILE);
  const [confirmAll, setConfirmAll] = useState(false);
  const shared = PROFILE_FIELDS.filter((f) => profile.visibility[f.id] !== 'private');
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Privacy settings</h1>
        <p className={styles.lead}>
          Choose who can see each part of your profile. Every change asks you to confirm first.
        </p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Profiles cannot be shared yet. These settings are kept in this browser tab only. When
            accounts open, each change will also be recorded in your access log.
          </span>
        </p>
      </header>
      <AudiencesNote />
      <section className={styles.panel} aria-labelledby="privacy-fields">
        <h2 id="privacy-fields" className={styles.panelTitle}>
          Your profile
        </h2>
        <p className={styles.muted}>
          {shared.length === 0
            ? 'Everything is private: only you can see your profile.'
            : `${shared.length} of ${PROFILE_FIELDS.length} parts are shared.`}
        </p>
        <ul className={styles.privacyList}>
          {PROFILE_FIELDS.map((f) => (
            <li key={f.id} className={styles.privacyRow}>
              <div>
                <p className={styles.rowTitle}>{f.label}</p>
                <StatusChip
                  tone={profile.visibility[f.id] === 'private' ? 'neutral' : 'info'}
                  icon={profile.visibility[f.id] === 'private' ? 'lock' : null}
                >
                  {audienceLabel(profile.visibility[f.id])}
                </StatusChip>
              </div>
              <VisibilityControl
                field={f.label}
                value={profile.visibility[f.id]}
                onConfirm={(a) => save(setVisibility(profile, f.id, a))}
              />
            </li>
          ))}
        </ul>
        {shared.length > 0 && (
          <Button variant="secondary" onClick={() => setConfirmAll(true)}>
            Make everything private
          </Button>
        )}
        <ButtonLink href="/profile" variant="ghost">
          Edit your profile
        </ButtonLink>
      </section>
      <ConfirmDialog
        open={confirmAll}
        title="Make everything private?"
        confirmLabel="Make everything private"
        onCancel={() => setConfirmAll(false)}
        onConfirm={() => {
          save({ ...profile, visibility: PRIVATE_VISIBILITY });
          setConfirmAll(false);
        }}
      >
        Only you will be able to see any part of your profile. You can share parts again at any
        time.
      </ConfirmDialog>
    </div>
  );
}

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
