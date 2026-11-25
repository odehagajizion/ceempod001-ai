'use client';

import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/Display';
import { Checkbox, RadioGroup, SelectField, TextField, TextareaField } from '@/components/ui/Field';
import {
  EXPERIENCE_OPTIONS,
  FREE_TIME_OPTIONS,
  HOURS_OPTIONS,
  INTENT_OPTIONS,
  INTEREST_OPTIONS,
  formatInZone,
  type Option,
} from '@/lib/onboarding';
import {
  CHANGED_FIELD_LABELS,
  PROFILE_LIMITS,
  PROFILE_ROWS,
  audienceLabel,
  optionLabel,
  rowValue,
  type OwnProfile,
  type ProfileForm,
  type ProfileView,
} from '@/lib/profile';
import type { SkillChange } from '@/lib/skills';
import { SkillsPanel } from '../skills/SkillsPanel';
import { saveProfileAction, type ProfileState } from './profile-actions';
import styles from './settings.module.css';

const IDLE: ProfileState = { status: 'idle' };
type Choice = 'intents' | 'skills' | 'learning' | 'interests' | 'freeTimes';

/** One rendering path for the owner view and both previews: only the rows given are shown (P-8, P-10). */
function ProfileRows({ view, ownerAudiences }: { view: ProfileView; ownerAudiences?: OwnProfile['visibility'] }) {
  // The owner sees every row (empty ones as "Not added"); others see only shared rows that have a value.
  const rows = PROFILE_ROWS.filter(
    (r) => view.visible.includes(r.id) && (ownerAudiences || rowValue(r.id, view, optionLabel)),
  );
  if (rows.length === 0)
    return (
      <p className={styles.muted}>
        <AppIcon name="lock" size={16} /> Nothing. Your profile is private to them.
      </p>
    );
  return (
    <dl className={styles.previewList}>
      {rows.map((r) => {
        const value = rowValue(r.id, view, optionLabel);
        return (
          <div key={r.id} data-row={r.id}>
            <dt>
              {r.label}
              {ownerAudiences && (
                <>
                  {' '}
                  <StatusChip
                    tone={ownerAudiences[r.id] === 'only_me' ? 'neutral' : 'info'}
                    icon={ownerAudiences[r.id] === 'only_me' ? 'lock' : null}
                  >
                    {audienceLabel(ownerAudiences[r.id])}
                  </StatusChip>
                </>
              )}
            </dt>
            <dd>
              {r.id === 'links' && view.values.links.length ? (
                <ul className={styles.bullets}>
                  {view.values.links.map((l) => (
                    <li key={l}>
                      <a href={l} rel="nofollow ugc noopener" target="_blank">
                        {l}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                value || <span className={styles.muted}>Not added</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** The profile page (/profile, C3): your profile, editing, and what others see. */
export function ProfileScreen({
  own,
  previews,
  conduct,
  countries,
  skillHistory = [],
}: {
  own: OwnProfile;
  previews: { all_members: ProfileView; my_pods: ProfileView };
  conduct: { version: string; acceptedAt: string } | null;
  countries: Option[];
  skillHistory?: readonly SkillChange[];
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(own.values);
  const [preview, setPreview] = useState<'all_members' | 'my_pods'>('all_members');
  const [state, save, saving] = useActionState(saveProfileAction, IDLE);

  // A successful save closes the form (adjusting state from the action's new result, during render).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.status === 'saved') setEditing(false);
  }
  const errors = state.status === 'error' ? (state.errors ?? {}) : {};
  const update = (patch: Partial<ProfileForm>) => setForm({ ...form, ...patch });
  const toggle = (k: Choice, v: string) =>
    update({ [k]: form[k].includes(v) ? form[k].filter((x) => x !== v) : [...form[k], v] });
  const choices = (k: Choice, legend: string, options: readonly Option[]) => (
    <fieldset className={styles.fieldset} aria-invalid={errors[k] ? true : undefined}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.choices}>
        {options.map((o) => (
          <Checkbox
            key={o.value}
            name={k}
            value={o.value}
            label={o.label}
            checked={form[k].includes(o.value)}
            onChange={() => toggle(k, o.value)}
          />
        ))}
      </div>
      {errors[k] && (
        <p className={styles.formError}>
          <AppIcon name="alert" size={16} />
          <span>{errors[k]}</span>
        </p>
      )}
    </fieldset>
  );
  const links = form.links.length ? form.links : [''];

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>{own.values.displayName || 'Your profile'}</h1>
        {own.values.headline && <p className={styles.lead}>{own.values.headline}</p>}
        {conduct && (
          <p className={styles.muted} data-conduct>
            <AppIcon name="check" size={16} /> Code of conduct accepted ({conduct.version}),{' '}
            {formatInZone(conduct.acceptedAt, own.timeZone, 'date')}. Only you see this.
          </p>
        )}
        <div aria-live="polite">
          {state.status === 'saved' && (
            <p className={styles.notice} role="status" data-saved>
              <AppIcon name="check" size={18} />
              <span>
                {state.changed.length
                  ? `Saved. Changed: ${state.changed.map((f) => CHANGED_FIELD_LABELS[f] ?? f).join(', ')}.`
                  : 'Saved. Nothing had changed.'}
              </span>
            </p>
          )}
          {state.status === 'error' && (
            <p className={styles.formError} role="alert">
              <AppIcon name="alert" size={16} />
              <span>{state.message}</span>
            </p>
          )}
        </div>
      </header>

      <div className={styles.split}>
        <section className={styles.panel} aria-labelledby="profile-overview">
          <h2 id="profile-overview" className={styles.panelTitle}>
            Overview
          </h2>
          {!editing ? (
            <>
              <ProfileRows view={own} ownerAudiences={own.visibility} />
              <p className={styles.muted}>
                Skill levels in the Skills row are self-assessed: your own view. Reviewed skill levels come only
                from someone reviewing your work, and are shown separately.
              </p>
              <div className={styles.saveRow}>
                <Button
                  onClick={() => {
                    setForm(own.values);
                    setEditing(true);
                  }}
                >
                  Edit profile
                </Button>
                <ButtonLink href="/settings/privacy" variant="secondary">
                  Choose who can see each part
                </ButtonLink>
              </div>
            </>
          ) : (
            <form action={save} className={styles.form} aria-label="Edit profile" noValidate>
              <TextField
                label="Name"
                name="displayName"
                required
                maxLength={PROFILE_LIMITS.name}
                value={form.displayName}
                onChange={(e) => update({ displayName: e.target.value })}
                error={errors.displayName}
              />
              <TextField
                label="Headline (optional)"
                name="headline"
                maxLength={PROFILE_LIMITS.headline}
                value={form.headline}
                onChange={(e) => update({ headline: e.target.value })}
                error={errors.headline}
              />
              <TextareaField
                label="About (optional)"
                name="about"
                rows={4}
                maxLength={PROFILE_LIMITS.about}
                value={form.about}
                onChange={(e) => update({ about: e.target.value })}
                error={errors.about}
              />
              <fieldset className={styles.fieldset}>
                <legend className={styles.legend}>Links (optional, up to {PROFILE_LIMITS.links})</legend>
                {links.map((l, i) => (
                  <TextField
                    key={i}
                    label={`Link ${i + 1}`}
                    name="links"
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    value={l}
                    onChange={(e) => update({ links: links.map((x, j) => (j === i ? e.target.value : x)) })}
                  />
                ))}
                {links.length < PROFILE_LIMITS.links && (
                  <Button type="button" variant="ghost" onClick={() => update({ links: [...links, ''] })}>
                    Add a link
                  </Button>
                )}
                {errors.links && (
                  <p className={styles.formError}>
                    <AppIcon name="alert" size={16} />
                    <span>{errors.links}</span>
                  </p>
                )}
              </fieldset>
              <SelectField
                label="Country (optional)"
                name="country"
                value={form.country}
                onChange={(e) => update({ country: e.target.value })}
                error={errors.country}
              >
                <option value="">Not given</option>
                {countries.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </SelectField>
              <TextField
                label="City (optional)"
                name="city"
                maxLength={PROFILE_LIMITS.city}
                value={form.city}
                onChange={(e) => update({ city: e.target.value })}
                error={errors.city}
              />
              <RadioGroup
                legend="Experience (optional)"
                hint="It is not a grade, and it is never shown as proof of competence."
                name="experience"
                options={[{ value: '', label: 'Not given' }, ...EXPERIENCE_OPTIONS]}
                value={form.experience}
                onChange={(v) => update({ experience: v })}
                error={errors.experience}
              />
              {choices('intents', 'How you want to take part', INTENT_OPTIONS)}
              {/* C2.1: skills are edited per skill in "Your skills"; the earlier answers are kept unchanged. */}
              {form.skills.map((v) => (
                <input key={`s-${v}`} type="hidden" name="skills" value={v} />
              ))}
              {form.learning.map((v) => (
                <input key={`l-${v}`} type="hidden" name="learning" value={v} />
              ))}
              {choices('interests', 'Interests', INTEREST_OPTIONS)}
              <RadioGroup
                legend="Hours a week (optional)"
                name="hours"
                options={[{ value: '', label: 'Not given' }, ...HOURS_OPTIONS]}
                value={form.hours}
                onChange={(v) => update({ hours: v })}
                error={errors.hours}
              />
              {choices('freeTimes', 'Usual free times', FREE_TIME_OPTIONS)}
              <div className={styles.saveRow}>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save profile'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </section>

        <aside className={styles.preview} aria-labelledby="preview-title">
          <h2 id="preview-title" className={styles.panelTitle}>
            Preview as others see it
          </h2>
          <RadioGroup
            legend="Preview as"
            name="viewpoint"
            options={[
              { value: 'all_members', label: 'A signed-in member' },
              { value: 'my_pods', label: 'A member of my Pods' },
            ]}
            value={preview}
            onChange={(v) => setPreview(v === 'my_pods' ? 'my_pods' : 'all_members')}
          />
          <p className={styles.rowTitle} data-preview-label>
            {previews[preview].displayLabel}
          </p>
          <div data-preview>
            <ProfileRows view={previews[preview]} />
          </div>
          {preview === 'my_pods' && (
            <p className={styles.muted}>Pods are not live yet, so for now nobody else sees this view.</p>
          )}
          <p className={styles.muted}>
            The Guild sees exactly what a signed-in member sees. Each Guild view appears in your access log.
          </p>
        </aside>
      </div>

      <SkillsPanel skills={own.selfAssessed} history={skillHistory} timeZone={own.timeZone} />
    </div>
  );
}
