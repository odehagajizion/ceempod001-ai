'use client';

import { AppIcon } from '@/components/ui/AppIcon';
import { Checkbox, RadioGroup, TextField } from '@/components/ui/Field';
import {
  MAX_SKILL_LINKS,
  SKILL_CATALOGUE,
  SELF_LEVELS,
  skillField,
  type MemberSkill,
  type SelfLevel,
  type SkillErrors,
} from '@/lib/skills';
import styles from './skills.module.css';

const NOT_SAYING = '';

/**
 * C2.1: one row per skill in the catalogue. Two independent boxes ("I want to learn this", "I can contribute this");
 * once either is ticked, an optional SELF-ASSESSED level, and with a self-assessed Demonstrated up to three optional
 * evidence links. Nothing here is required. Controlled: the parent keeps the list; the fields are also posted with the
 * form (skillField names) so the server reads exactly what is shown.
 */
export function SkillsEditor({
  value,
  onChange,
  errors = {},
}: {
  value: readonly MemberSkill[];
  onChange: (next: MemberSkill[]) => void;
  errors?: SkillErrors;
}) {
  const find = (skill: string) => value.find((s) => s.skill === skill);
  const set = (skill: string, patch: Partial<MemberSkill>) => {
    const cur = find(skill) ?? { skill, learn: false, contribute: false, level: null, links: [] };
    const next = { ...cur, ...patch };
    if (next.level !== 'demonstrated') next.links = [];
    const rest = value.filter((s) => s.skill !== skill);
    // Neither box ticked: the skill is not listed (its level and links go with it).
    onChange(next.learn || next.contribute ? [...rest, next] : rest);
  };

  return (
    <div className={styles.editor}>
      <p className={styles.note}>
        <AppIcon name="info" size={18} />
        <span>
          Levels here are <strong>your own view</strong> and are always shown as self-assessed. A reviewed level comes
          only from someone reviewing your work. Your skills are private unless you share the Skills row on your
          profile.
        </span>
      </p>
      <ul className={styles.list}>
        {SKILL_CATALOGUE.map(({ value: skill, label }) => {
          const s = find(skill);
          const listed = Boolean(s);
          const error = errors[skill];
          return (
            <li key={skill} className={styles.skill} data-skill={skill} data-listed={listed || undefined}>
              <fieldset className={styles.fieldset} aria-invalid={error ? true : undefined}>
                <legend className={styles.legend}>{label}</legend>
                <div className={styles.boxes}>
                  <Checkbox
                    name={skillField(skill, 'learn')}
                    value="yes"
                    label="I want to learn this"
                    checked={s?.learn ?? false}
                    onChange={(e) => set(skill, { learn: e.target.checked })}
                  />
                  <Checkbox
                    name={skillField(skill, 'contribute')}
                    value="yes"
                    label="I can contribute this"
                    checked={s?.contribute ?? false}
                    onChange={(e) => set(skill, { contribute: e.target.checked })}
                  />
                </div>
                {s && (
                  <div className={styles.detail}>
                    <RadioGroup
                      legend={`Your level in ${label} (self-assessed, optional)`}
                      name={skillField(skill, 'level')}
                      options={[
                        { value: NOT_SAYING, label: 'Not saying' },
                        ...SELF_LEVELS.map((l) => ({ value: l.value, label: l.label, hint: l.hint })),
                      ]}
                      value={s.level ?? NOT_SAYING}
                      onChange={(v) => set(skill, { level: v === NOT_SAYING ? null : (v as SelfLevel) })}
                    />
                    {s.level === 'demonstrated' && (
                      <div className={styles.links}>
                        <p className={styles.hint}>
                          Optional: up to {MAX_SKILL_LINKS} links to work that shows this (https:// addresses). Links
                          are never required, and they are not a review.
                        </p>
                        {Array.from({ length: MAX_SKILL_LINKS }, (_, i) => (
                          <TextField
                            key={i}
                            label={`${label} link ${i + 1} (optional)`}
                            name={skillField(skill, `link${i as 0 | 1 | 2}`)}
                            type="url"
                            inputMode="url"
                            maxLength={500}
                            placeholder="https://"
                            value={s.links[i] ?? ''}
                            onChange={(e) => {
                              const links = Array.from({ length: MAX_SKILL_LINKS }, (_, j) => s.links[j] ?? '');
                              links[i] = e.target.value;
                              set(skill, { links });
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {error && (
                  <p className={styles.fieldError}>
                    <AppIcon name="alert" size={16} />
                    <span>{error}</span>
                  </p>
                )}
              </fieldset>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** For checks in the browser before posting: the editor's list, with empty link boxes left out. */
export const editorSkills = (list: readonly MemberSkill[]): MemberSkill[] =>
  list.map((s) => ({ ...s, links: s.links.map((l) => l.trim()).filter(Boolean) }));
