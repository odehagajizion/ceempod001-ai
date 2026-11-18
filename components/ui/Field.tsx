'use client';

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AppIcon } from './AppIcon';
import styles from './Field.module.css';

interface FieldFrame {
  label: string;
  /** Short help shown under the label and linked with aria-describedby. */
  hint?: ReactNode;
  /** Error message. Sets aria-invalid and is announced with the field. */
  error?: ReactNode;
  required?: boolean;
  /** Hide the (required)/(optional) marker, for controls that always have a value (for example a visibility choice). */
  hideRequirement?: boolean;
}

function useFieldIds(id?: string) {
  const auto = useId();
  const base = id ?? auto;
  return { id: base, hintId: `${base}-hint`, errorId: `${base}-error` };
}

function describedBy(ids: { hintId: string; errorId: string }, hint: unknown, error: unknown) {
  return [hint ? ids.hintId : '', error ? ids.errorId : ''].filter(Boolean).join(' ') || undefined;
}

function Frame({ ids, label, hint, error, required, hideRequirement, children }: FieldFrame & { ids: ReturnType<typeof useFieldIds>; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={ids.id}>
        {label}
        {hideRequirement ? null : required ? <span className={styles.req}> (required)</span> : <span className={styles.opt}> (optional)</span>}
      </label>
      {hint && <p id={ids.hintId} className={styles.hint}>{hint}</p>}
      {children}
      {error && (
        <p id={ids.errorId} className={styles.error}>
          <AppIcon name="alert" size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, required, id, className, ...rest }: FieldFrame & Omit<InputHTMLAttributes<HTMLInputElement>, 'required'>) {
  const ids = useFieldIds(id);
  return (
    <Frame ids={ids} label={label} hint={hint} error={error} required={required}>
      <input
        id={ids.id}
        className={[styles.control, className].filter(Boolean).join(' ')}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error)}
        {...rest}
      />
    </Frame>
  );
}

export function TextareaField({ label, hint, error, required, id, className, ...rest }: FieldFrame & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'required'>) {
  const ids = useFieldIds(id);
  return (
    <Frame ids={ids} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={ids.id}
        className={[styles.control, styles.textarea, className].filter(Boolean).join(' ')}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error)}
        {...rest}
      />
    </Frame>
  );
}

export function SelectField({ label, hint, error, required, hideRequirement, id, className, children, ...rest }: FieldFrame & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'required'>) {
  const ids = useFieldIds(id);
  return (
    <Frame ids={ids} label={label} hint={hint} error={error} required={required} hideRequirement={hideRequirement}>
      <div className={styles.selectWrap}>
        <select
          id={ids.id}
          className={[styles.control, styles.select, className].filter(Boolean).join(' ')}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(ids, hint, error)}
          {...rest}
        >
          {children}
        </select>
        <AppIcon name="chevronDown" size={18} className={styles.chev} />
      </div>
    </Frame>
  );
}

/** Single checkbox with a 44 px tall hit area (the whole row is the label). */
export function Checkbox({ label, hint, id, ...rest }: { label: ReactNode; hint?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const ids = useFieldIds(id);
  return (
    <div className={styles.choice}>
      <input id={ids.id} type="checkbox" className={styles.box} aria-describedby={hint ? ids.hintId : undefined} {...rest} />
      <label htmlFor={ids.id} className={styles.choiceLabel}>
        {label}
        {hint && <span id={ids.hintId} className={styles.choiceHint}>{hint}</span>}
      </label>
    </div>
  );
}

export interface RadioOption { value: string; label: ReactNode; hint?: ReactNode; disabled?: boolean }

/** Radio group in a fieldset with a legend. Native radios give arrow-key navigation for free. */
export function RadioGroup({
  legend, name, options, value, defaultValue, onChange, error, hint, required,
}: {
  legend: string; name: string; options: RadioOption[]; value?: string; defaultValue?: string;
  onChange?: (value: string) => void; error?: ReactNode; hint?: ReactNode; required?: boolean;
}) {
  const ids = useFieldIds();
  return (
    <fieldset className={styles.fieldset} aria-describedby={describedBy(ids, hint, error)} aria-invalid={error ? true : undefined}>
      <legend className={styles.label}>
        {legend}
        {required ? <span className={styles.req}> (required)</span> : null}
      </legend>
      {hint && <p id={ids.hintId} className={styles.hint}>{hint}</p>}
      {options.map((o) => {
        const oid = `${ids.id}-${o.value}`;
        return (
          <div key={o.value} className={styles.choice}>
            <input
              id={oid}
              type="radio"
              name={name}
              value={o.value}
              className={styles.radio}
              disabled={o.disabled}
              required={required}
              {...(value !== undefined ? { checked: value === o.value } : { defaultChecked: defaultValue === o.value })}
              {...(onChange ? { onChange: () => onChange(o.value) } : {})}
            />
            <label htmlFor={oid} className={styles.choiceLabel}>
              {o.label}
              {o.hint && <span className={styles.choiceHint}>{o.hint}</span>}
            </label>
          </div>
        );
      })}
      {error && (
        <p id={ids.errorId} className={styles.error}>
          <AppIcon name="alert" size={16} />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}
