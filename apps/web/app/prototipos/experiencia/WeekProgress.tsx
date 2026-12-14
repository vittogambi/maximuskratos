import {
  excessMinutes,
  formatMinutes,
  remainingMinutes,
  WEEK_MINUTES,
  weekLoadMinutes,
  type TimeReport,
} from '@/app/prototipos/vida/v4/time';
import { compareReports, deltaCopy } from './week-compare';
import styles from './Experience.module.css';

export function WeekProgress({ before, after }: { before: TimeReport; after: TimeReport }) {
  const delta = compareReports(before, after);
  const occupied = Math.max(0, after.occupiedMinutes);
  const flexible = Math.max(0, after.estimatedMinutes);
  const quiet = remainingMinutes(after);
  const excess = excessMinutes(after);
  const width = (minutes: number) => `${Math.min(100, (minutes / WEEK_MINUTES) * 100)}%`;
  return (
    <section className={styles.widget} aria-label="Tu semana va tomando forma">
      <p className={styles.kicker}>Tu semana va tomando forma</p>
      <p className={styles.progressTotal}>
        <strong>{formatMinutes(Math.min(weekLoadMinutes(after), WEEK_MINUTES))}</strong>
        <span>de 168 horas</span>
      </p>
      <div
        className={styles.progressBar}
        role="img"
        aria-label={`${formatMinutes(occupied)} con horario, ${formatMinutes(flexible)} sin horario fijo, ${formatMinutes(quiet)} sin describir`}
      >
        <i style={{ width: width(occupied) }} data-part="clock" />
        <i style={{ width: width(flexible) }} data-part="flex" />
        <i style={{ width: width(quiet) }} data-part="open" />
      </div>
      <ul className={styles.legend}>
        <li><span><i className={styles.swatch} data-part="clock" />Ya con horario</span><b>{formatMinutes(occupied)}</b></li>
        <li><span><i className={styles.swatch} data-part="flex" />Sin horario fijo</span><b>{formatMinutes(flexible)}</b></li>
        <li><span><i className={styles.swatch} data-part="open" />Sin describir</span><b>{formatMinutes(quiet)}</b></li>
      </ul>
      <p>{formatMinutes(weekLoadMinutes(before))} ya descritas. {deltaCopy(delta)}</p>
      {excess > 0 ? <p className={styles.alert}>Sobrecarga: {formatMinutes(excess)} por encima de las 168 h. No es tiempo libre.</p> : null}
    </section>
  );
}
