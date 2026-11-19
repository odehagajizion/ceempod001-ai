'use client';

import { useState, type FormEvent } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { Checkbox, RadioGroup, TextField, TextareaField } from '@/components/ui/Field';
import { labelOf } from '@/lib/pods';
import { parseDraft } from '@/lib/legacy-setup';
import {
  EMPTY_PROFILE,
  PROFILE_AREA_OPTIONS,
  PROFILE_FIELDS,
  PROFILE_LIMITS,
  PROFILE_PARTICIPATION_OPTIONS,
  setVisibility,
  validateProfile,
  visibleTo,
  type Audience,
  type Profile,
  type ProfileErrors,
  type ProfileFieldId,
  type Viewpoint,
} from '@/lib/profile';
import { useProfileDraft } from './drafts';
import { AudiencesNote, VisibilityControl } from './VisibilityControl';
import styles from './settings.module.css';

const label = (id: ProfileFieldId) => PROFILE_FIELDS.find((f) => f.id === id)?.label ?? id;

function value(p: Profile, id: ProfileFieldId): string {
  if (id === 'areas') return p.areas.map((a) => labelOf(PROFILE_AREA_OPTIONS, a)).join(', ');
  if (id === 'participation') return labelOf(PROFILE_PARTICIPATION_OPTIONS, p.participation);
  if (id === 'links')
    return p.links
      .map((l) => l.trim())
      .filter(Boolean)
      .join(', ');
  return p[id].trim();
}

/** Profile editor (UI-1E). Private by default; edits and visibility live in this browser tab only. */
export function ProfileEditor() {
  const [stored, save] = useProfileDraft(EMPTY_PROFILE);
  // Unsaved text edits sit on top of the stored profile, so a stored draft that appears after
  // hydration, or a confirmed visibility change, never discards what is being typed.
  const [edits, setEdits] = useState<Partial<Profile>>({});
  const p: Profile = { ...stored, ...edits, visibility: stored.visibility };
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saved, setSaved] = useState(false);
  const [viewpoint, setViewpoint] = useState<Viewpoint>('pods');
  const [prefill, setPrefill] = useState('');

  const edit = (patch: Partial<Profile>) => {
    setEdits({ ...edits, ...patch });
    setSaved(false);
  };
  const changeVisibility = (id: ProfileFieldId, a: Audience) => {
    // Visibility applies on confirmation, separately from unsaved text edits.
    save(setVisibility(stored, id, a));
  };
  function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateProfile(p);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    save(p);
    setEdits({});
    setSaved(true);
  }
  function applySetupAnswers() {
    let draft = null;
    try {
      draft = parseDraft(window.sessionStorage.getItem('ceempod:onboarding-draft:v1'));
    } catch {
      draft = null;
    }
    if (!draft) {
      setPrefill('No setup answers were found in this browser tab.');
      return;
    }
    edit({
      displayName: draft.displayName || p.displayName,
      areas: draft.interests.length ? draft.interests : p.areas,
      participation: draft.participation || p.participation,
    });
    setPrefill(
      'Filled in your name, areas and how you take part from your setup answers. Save to keep them.',
    );
  }

  const shown = visibleTo(p, viewpoint);
  const vis = (id: ProfileFieldId) => (
    <VisibilityControl
      field={label(id)}
      value={stored.visibility[id]}
      onConfirm={(a) => changeVisibility(id, a)}
    />
  );

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Your profile</h1>
        <p className={styles.lead}>
          What you share is up to you. Every part of your profile is private until you choose
          otherwise.
        </p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Profiles cannot be shared yet. Your profile is kept in this browser tab only and is not
            sent anywhere.
          </span>
        </p>
        <div>
          <Button variant="secondary" onClick={applySetupAnswers}>
            Use my setup answers
          </Button>
          {prefill && (
            <p className={styles.muted} role="status">
              {prefill}
            </p>
          )}
        </div>
      </header>

      <div className={styles.split}>
        <form className={styles.form} onSubmit={submit} noValidate aria-label="Edit profile">
          <AudiencesNote />
          <div className={styles.fieldRow}>
            <TextField
              label="Name"
              required
              maxLength={PROFILE_LIMITS.name[1]}
              value={p.displayName}
              onChange={(e) => edit({ displayName: e.target.value })}
              error={errors.displayName}
            />
            {vis('displayName')}
          </div>
          <div className={styles.fieldRow}>
            <TextField
              label="Headline"
              hint="One line about what you are working on."
              maxLength={PROFILE_LIMITS.headline}
              value={p.headline}
              onChange={(e) => edit({ headline: e.target.value })}
              error={errors.headline}
            />
            {vis('headline')}
          </div>
          <div className={styles.fieldRow}>
            <TextareaField
              label="About"
              rows={4}
              maxLength={PROFILE_LIMITS.bio}
              value={p.bio}
              onChange={(e) => edit({ bio: e.target.value })}
              error={errors.bio}
            />
            {vis('bio')}
          </div>
          <div className={styles.fieldRow}>
            <fieldset className={styles.fieldset} aria-invalid={errors.areas ? true : undefined}>
              <legend className={styles.legend}>Areas</legend>
              <div className={styles.choices}>
                {PROFILE_AREA_OPTIONS.map((a) => {
                  const checked = p.areas.includes(a.value);
                  return (
                    <Checkbox
                      key={a.value}
                      label={a.label}
                      checked={checked}
                      disabled={!checked && p.areas.length >= PROFILE_LIMITS.areas}
                      onChange={() =>
                        edit({
                          areas: checked
                            ? p.areas.filter((x) => x !== a.value)
                            : [...p.areas, a.value],
                        })
                      }
                    />
                  );
                })}
              </div>
            </fieldset>
            {vis('areas')}
          </div>
          <div className={styles.fieldRow}>
            <RadioGroup
              legend="How you take part"
              hint="A description, not a separate account. You can change it any time."
              name="participation"
              options={PROFILE_PARTICIPATION_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
                hint: o.hint,
              }))}
              value={p.participation}
              onChange={(v) => edit({ participation: v })}
              error={errors.participation}
            />
            {vis('participation')}
          </div>
          <div className={styles.fieldRow}>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>Links</legend>
              {p.links.map((l, i) => (
                <TextField
                  key={i}
                  label={`Link ${i + 1}`}
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  value={l}
                  onChange={(e) =>
                    edit({ links: p.links.map((x, j) => (j === i ? e.target.value : x)) })
                  }
                />
              ))}
              {p.links.length < PROFILE_LIMITS.links && (
                <Button variant="ghost" onClick={() => edit({ links: [...p.links, ''] })}>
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
            {vis('links')}
          </div>
          <div className={styles.saveRow}>
            <Button type="submit">Save profile</Button>
            {saved && (
              <p className={styles.notice} role="status">
                <AppIcon name="check" size={18} />
                <span>
                  Saved in this browser tab. It will be saved to your account when accounts open.
                </span>
              </p>
            )}
          </div>
        </form>

        <aside className={styles.preview} aria-labelledby="preview-title">
          <h2 id="preview-title" className={styles.panelTitle}>
            What others see
          </h2>
          <RadioGroup
            legend="Preview as"
            name="viewpoint"
            options={[
              { value: 'pods', label: 'One of your Pod members' },
              { value: 'members', label: 'Any signed-in member' },
            ]}
            value={viewpoint}
            onChange={(v) => setViewpoint(v as Viewpoint)}
          />
          {shown.length === 0 ? (
            <p className={styles.muted}>
              <AppIcon name="lock" size={16} /> Nothing. Your profile is private to them.
            </p>
          ) : (
            <dl className={styles.previewList}>
              {shown.map((id) => (
                <div key={id}>
                  <dt>{label(id)}</dt>
                  <dd>{value(p, id)}</dd>
                </div>
              ))}
            </dl>
          )}
        </aside>
      </div>
    </div>
  );
}
