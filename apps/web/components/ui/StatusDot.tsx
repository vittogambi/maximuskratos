import styles from './StatusDot.module.css';

export type StatusDotTone = 'success' | 'gold' | 'muted';

export function StatusDot({ tone = 'muted' }: { tone?: StatusDotTone }) {
  return <span className={`${styles.dot} ${styles[tone]}`} aria-hidden="true" />;
}
