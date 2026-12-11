import Link from 'next/link';
import { Checkbox } from '@/components/ui/Field';
import type { DeclarationErrors, DeclarationItem } from '@/lib/legal/declarations';
import styles from './legal.module.css';

/**
 * The three sign-up declarations (L2), as one group of separate, unticked boxes: the age declaration, the Terms
 * agreement and the Privacy acknowledgement. Each policy is linked, with the version in force; the links sit above
 * the boxes, not inside their labels, so following a link never ticks a box. The versions shown travel with the form
 * (hidden fields), so the server can refuse a submission made against a version that has since changed.
 */
export function DeclarationFields({
  items,
  errors = {},
  ticked = [],
  legend = 'Before you create your account',
}: {
  items: readonly DeclarationItem[];
  errors?: DeclarationErrors;
  ticked?: readonly string[];
  legend?: string;
}) {
  return (
    <fieldset className={styles.declarations} data-declarations>
      <legend className={styles.declarationsLegend}>{legend}</legend>
      <p className={styles.declarationsLead}>
        Please read:{' '}
        {items.map((item, i) => (
          <span key={item.field}>
            {i > 0 && (i === items.length - 1 ? ' and ' : ', ')}
            <Link href={item.href} target="_blank" rel="noopener">
              {item.title} (version {item.version})
            </Link>
          </span>
        ))}
        . Each box is separate, and none is ticked for you.
      </p>
      {errors.versions && (
        <p className={styles.declarationsError} role="alert" id="declarations-versions-error">
          {errors.versions}
        </p>
      )}
      {items.map((item) => {
        const error = errors[item.field];
        const errorId = `${item.field}-error`;
        return (
          <div key={item.field}>
            <input type="hidden" name={item.versionField} value={item.version} />
            <Checkbox
              name={item.field}
              value="yes"
              label={item.label}
              defaultChecked={ticked.includes(item.field)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            {error && (
              <p className={styles.declarationsError} id={errorId}>
                {error}
              </p>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
