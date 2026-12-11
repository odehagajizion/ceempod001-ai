'use client';

import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { formatInZone } from '@/lib/onboarding';
import {
  SOURCE_LABELS,
  describeChange,
  describeSkills,
  skillLabel,
  validateMemberSkills,
  type MemberSkill,
  type SkillChange,
  type SkillErrors,
} from '@/lib/skills';
import { saveSkillsAction, type SkillsState } from './actions';
import { SkillsEditor, editorSkills } from './SkillsEditor';
import styles from '../account/settings.module.css';

const IDLE: SkillsState = { status: 'idle' };

/**
 * C2.1: the member's own skills on /profile: what they are, editing, and every change (newest first). Self-assessed
 * levels always say so; reviewed levels (D3) are a separate row and are not edited here.
 */
export function SkillsPanel({
  skills,
  history,
  timeZone,
}: {
  skills: readonly MemberSkill[];
  history: readonly SkillChange[];
  timeZone: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MemberSkill[]>([...skills]);
  const [clientErrors, setClientErrors] = useState<SkillErrors>({});
  const [state, save, saving] = useActionState(saveSkillsAction, IDLE);

  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.status === 'saved') setEditing(false);
  }
  const errors: SkillErrors = { ...(state.status === 'error' ? (state.errors ?? {}) : {}), ...clientErrors };
  const errorList = Object.entries(errors).filter((x): x is [string, string] => Boolean(x[1]));
  const summary = describeSkills(skills);

  return (
    <section className={styles.panel} aria-labelledby="skills-title" data-skills-panel>
      <h2 id="skills-title" className={styles.panelTitle}>
        Your skills
      </h2>
      <div aria-live="polite">
        {state.status === 'saved' && (
          <p className={styles.notice} role="status" data-skills-saved>
            <AppIcon name="check" size={18} />
            <span>{state.changed ? 'Skills saved.' : 'Saved. Nothing had changed.'}</span>
          </p>
        )}
        {(state.status === 'error' || errorList.length > 0) && (
          <div className={styles.formError} role="alert" id="skills-errors" tabIndex={-1}>
            <AppIcon name="alert" size={16} />
            <span>
              {state.status === 'error' && !Object.keys(clientErrors).length ? state.message : 'Check these skills:'}{' '}
              {errorList.map(([k, v]) => `${skillLabel(k)}: ${v}`).join(' ')}
            </span>
          </div>
        )}
      </div>
      {!editing ? (
        <>
          <p data-skills-summary>{summary || <span className={styles.muted}>No skills added yet.</span>}</p>
          <p className={styles.muted}>
            Levels here are self-assessed: your own view, not a review. They are shown with the Skills row, which is
            private unless you share it.
          </p>
          <div className={styles.saveRow}>
            <Button
              onClick={() => {
                setDraft([...skills]);
                setClientErrors({});
                setEditing(true);
              }}
            >
              Edit skills
            </Button>
          </div>
        </>
      ) : (
        <form
          action={save}
          className={styles.form}
          aria-label="Edit skills"
          noValidate
          onSubmit={(e) => {
            const found = validateMemberSkills(editorSkills(draft));
            setClientErrors(found);
            if (Object.keys(found).length) {
              e.preventDefault();
              requestAnimationFrame(() => document.getElementById('skills-errors')?.focus());
            }
          }}
        >
          <SkillsEditor
            value={draft}
            onChange={(next) => {
              setDraft(next);
              if (Object.keys(clientErrors).length) setClientErrors(validateMemberSkills(editorSkills(next)));
            }}
            errors={errors}
          />
          <div className={styles.saveRow}>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save skills'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      <details data-skill-history>
        <summary>Change history ({history.length})</summary>
        {history.length ? (
          <ol className={styles.bullets}>
            {history.map((c, i) => (
              <li key={`${c.at}-${c.skill}-${i}`}>
                {describeChange(c)}{' '}
                <span className={styles.muted}>
                  ({SOURCE_LABELS[c.source]}, {formatInZone(c.at, timeZone)})
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.muted}>No changes yet.</p>
        )}
        <p className={styles.muted}>Only you can see this history. The last 50 changes are shown.</p>
      </details>
    </section>
  );
}
