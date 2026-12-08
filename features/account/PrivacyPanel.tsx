'use client';

import { startTransition, useActionState, type ReactNode } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/Display';
import { SelectField } from '@/components/ui/Field';
import { FEATURED_TIME_ZONES, formatInZone, type Option } from '@/lib/onboarding';
import {
  PROFILE_ROWS,
  audienceLabel,
  rowLabel,
  savedMessage,
  type Audience,
  type OwnProfile,
  type RowId,
} from '@/lib/profile';
import {
  makeAllPrivateAction,
  saveTimeZoneAction,
  setVisibilityAction,
  type ProfileState,
  type VisibilityState,
} from './profile-actions';
import { AudiencesNote, VisibilityControl } from './VisibilityControl';
import styles from './settings.module.css';

const IDLE_V: VisibilityState = { status: 'idle' };
const IDLE_P: ProfileState = { status: 'idle' };

/**
 * Privacy settings (/settings/privacy, C3): who can see each of the eight profile rows (R-08), saved to the
 * account and audited by the database. Widening asks first (R-10); narrowing and "Make everything private"
 * apply at once (P-5). Also the member's time zone, which nobody else sees (P-11), and the last five
 * visibility changes (P-14; the full access log is C4). `suggestions` is the Pod suggestions setting (E3a), shown
 * after the profile rows.
 */
export function PrivacyPanel({ own, zones, suggestions }: { own: OwnProfile; zones: Option[]; suggestions?: ReactNode }) {
  const [vState, setVisibility, vPending] = useActionState(setVisibilityAction, IDLE_V);
  const [allState, makeAllPrivate, allPending] = useActionState(makeAllPrivateAction, IDLE_V);
  const [tzState, saveTimeZone, tzPending] = useActionState(saveTimeZoneAction, IDLE_P);
  const shared = PROFILE_ROWS.filter((r) => own.visibility[r.id] !== 'only_me');
  const busy = vPending || allPending;

  const change = (row: RowId, to: Audience) => {
    const fd = new FormData();
    fd.set('row', row);
    fd.set('audience', to);
    startTransition(() => setVisibility(fd));
  };

  // The newest result between a single change and "make everything private".
  const latest = [vState, allState]
    .filter((s) => s.status !== 'idle')
    .sort((a, b) => ('at' in b ? b.at : 0) - ('at' in a ? a.at : 0))[0];
  const zone = own.timeZone || 'UTC';
  const zoneOptions = zones.some((z) => z.value === zone) ? zones : [{ value: zone, label: zone }, ...zones];

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Privacy settings</h1>
        <p className={styles.lead}>
          Choose who can see each part of your profile. Sharing more asks you to confirm first.
        </p>
      </header>

      <section className={styles.panel} aria-labelledby="privacy-fields">
        <h2 id="privacy-fields" className={styles.panelTitle}>
          Your profile
        </h2>
        <AudiencesNote />
        <p className={styles.muted}>
          Reviewers can always see work you submit to them for review. The Guild sees only what you share
          with All members.
        </p>
        <div aria-live="polite">
          {latest?.status === 'saved' && (
            <p className={styles.notice} role="status" data-saved>
              <AppIcon name="check" size={18} />
              <span>{savedMessage(latest.row, latest.to)}</span>
            </p>
          )}
          {latest?.status === 'all-private' && (
            <p className={styles.notice} role="status" data-saved>
              <AppIcon name="check" size={18} />
              <span>Saved. Every part of your profile is now visible to: Only me.</span>
            </p>
          )}
          {latest?.status === 'error' && (
            <p className={styles.formError} role="alert">
              <AppIcon name="alert" size={16} />
              <span>{latest.message}</span>
            </p>
          )}
        </div>
        <p className={styles.muted}>
          {shared.length === 0
            ? 'Everything is private: only you can see your profile.'
            : `${shared.length} of ${PROFILE_ROWS.length} parts are shared.`}
        </p>
        <ul className={styles.privacyList}>
          {PROFILE_ROWS.map((r) => (
            <li key={r.id} className={styles.privacyRow} data-row={r.id}>
              <div>
                <p className={styles.rowTitle}>{r.label}</p>
                <StatusChip
                  tone={own.visibility[r.id] === 'only_me' ? 'neutral' : 'info'}
                  icon={own.visibility[r.id] === 'only_me' ? 'lock' : null}
                >
                  {audienceLabel(own.visibility[r.id])}
                </StatusChip>
              </div>
              <VisibilityControl
                row={r.id}
                label={r.label}
                value={own.visibility[r.id]}
                disabled={busy}
                onChange={(to) => change(r.id, to)}
              />
            </li>
          ))}
        </ul>
        {shared.length > 0 && (
          <form action={makeAllPrivate}>
            <Button type="submit" variant="secondary" disabled={busy}>
              Make everything private
            </Button>
          </form>
        )}
        <ButtonLink href="/profile" variant="ghost">
          Edit your profile
        </ButtonLink>
      </section>

      {suggestions}

      <section className={styles.panel} aria-labelledby="privacy-history">
        <h2 id="privacy-history" className={styles.panelTitle}>
          Recent changes
        </h2>
        {own.recentChanges.length === 0 ? (
          <p className={styles.muted}>You have not changed who can see your profile yet.</p>
        ) : (
          <ul className={styles.log}>
            {own.recentChanges.map((c, i) => (
              <li key={`${c.at}-${i}`} className={styles.logRow}>
                <span>
                  {rowLabel(c.row)}: {audienceLabel(c.from)} to {audienceLabel(c.to)}
                </span>
                <span className={styles.muted}>{formatInZone(c.at, own.timeZone)}</span>
              </li>
            ))}
          </ul>
        )}
        <ButtonLink href="/settings/access-log" variant="ghost">
          See your full access log
        </ButtonLink>
      </section>

      <section className={styles.panel} aria-labelledby="privacy-zone">
        <h2 id="privacy-zone" className={styles.panelTitle}>
          Time zone
        </h2>
        <p className={styles.muted}>Times on Ceempod are shown in this zone. Nobody else can see it.</p>
        <form action={saveTimeZone} className={styles.form}>
          <SelectField label="Time zone" name="timeZone" required defaultValue={zone}>
            <optgroup label="Common">
              {zoneOptions
                .filter((z) => (FEATURED_TIME_ZONES as readonly string[]).includes(z.value))
                .map((z) => (
                  <option key={z.value} value={z.value}>
                    {z.label}
                  </option>
                ))}
            </optgroup>
            <optgroup label="All time zones">
              {zoneOptions
                .filter((z) => !(FEATURED_TIME_ZONES as readonly string[]).includes(z.value))
                .map((z) => (
                  <option key={z.value} value={z.value}>
                    {z.label}
                  </option>
                ))}
            </optgroup>
          </SelectField>
          <div className={styles.saveRow}>
            <Button type="submit" disabled={tzPending}>
              {tzPending ? 'Saving…' : 'Save time zone'}
            </Button>
            {tzState.status === 'saved' && (
              <p className={styles.notice} role="status">
                <AppIcon name="check" size={18} />
                <span>{tzState.changed.length ? 'Saved.' : 'No change: this is already your time zone.'}</span>
              </p>
            )}
            {tzState.status === 'error' && (
              <p className={styles.formError} role="alert">
                <AppIcon name="alert" size={16} />
                <span>{tzState.message}</span>
              </p>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
