import styles from './QuestionnaireLoad.module.css';

export function QuestionnaireLoad({ label = 'Cargando' }: { label?: string }) {
  return (
    <div className={styles.load} role="status" aria-live="polite">
      <span className={styles.mark} aria-hidden="true" />
      <p className={styles.label}>{label}</p>
    </div>
  );
}
