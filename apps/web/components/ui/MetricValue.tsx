import styles from './MetricValue.module.css';

export interface MetricValueProps {
  label?: string;
  value: number | string;
  denominator?: number | string | null;
  unit?: string;
  context?: string | null;
  size?: 'regular' | 'compact';
}

/**
 * Barlow Condensed hero figure paired with WCAG AA verified denominator and plain-language context.
 */
export function MetricValue({ label, value, denominator, unit, context, size = 'regular' }: MetricValueProps) {
  return (
    <div className={`${styles.block} ${size === 'compact' ? styles.compact : ''}`}>
      {label ? <p className={styles.label}>{label}</p> : null}
      <div className={styles.row}>
        <span className={styles.value}>{value}</span>
        {denominator != null ? <span className={styles.denom}>/ {denominator}</span> : null}
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </div>
      {context ? <p className={styles.context}>{context}</p> : null}
    </div>
  );
}
