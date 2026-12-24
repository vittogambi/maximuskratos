import { AppIcon } from '@/components/app-icon';
import type { AppIconName } from '@/components/icons/registry';
import styles from './admin-dossier.module.css';

export type AdminKpiTone = 'neutral' | 'gold' | 'success' | 'alert';

type AdminKpiCardProps = {
  icon: AppIconName;
  label: string;
  value: number;
  context?: string;
  trend?: number;
  tone?: AdminKpiTone;
};

export function AdminKpiCard({
  icon,
  label,
  value,
  context,
  trend,
  tone = 'neutral',
}: AdminKpiCardProps) {
  return (
    <article className={styles.kpiCard} data-tone={tone}>
      <div className={styles.kpiTop}>
        <span className={styles.kpiLabel}>{label}</span>
        <span className={styles.kpiIcon} aria-hidden="true">
          <AppIcon name={icon} size={16} />
        </span>
      </div>
      <p className={styles.kpiValue}>{value.toLocaleString('es-CL')}</p>
      <p className={styles.kpiFoot}>
        {trend !== undefined && trend > 0 ? (
          <span className={styles.kpiTrend}>+{trend} últimos 7 días</span>
        ) : context ? (
          <span>{context}</span>
        ) : (
          <span>&nbsp;</span>
        )}
      </p>
    </article>
  );
}
