'use client';

import type { AgendaDay } from '@/lib/life/week-agenda';
import { formatDurationLabel, parseClockToMinutes } from '@/lib/dates/calendar-clock';
import { categoryForKind, computeWeekTimeDistribution } from '@/lib/dates/day-timeline';
import styles from './MobileWeekOverview.module.css';

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const WEEKDAYS_SHORT = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];

function dayParts(iso: string): { weekday: string; short: string; num: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: WEEKDAYS[dt.getUTCDay()],
    short: WEEKDAYS_SHORT[dt.getUTCDay()],
    num: String(d),
  };
}

type Props = {
  days: string[];
  today: string;
  selectedDay?: string;
  organizedAgenda: AgendaDay[];
  planTitlesByDay: Record<string, string[]>;
  onSelectDay: (isoDay: string) => void;
};

/**
 * Mobile weekly overview (<960px):
 * 1. Compact 7-day aligned proportional band matrix on a shared 00–24 h scale.
 * 2. Honest weekly time distribution (union of intervals, never double-counting overlaps).
 * 3. Expandable day detail list below.
 */
export function MobileWeekOverview({
  days,
  today,
  selectedDay,
  organizedAgenda,
  planTitlesByDay,
  onSelectDay,
}: Props) {
  const weekDist = computeWeekTimeDistribution(organizedAgenda);
  const hasAnyTimed = organizedAgenda.some((d) => d.timed.length > 0);

  return (
    <div className={styles.wrap}>
      {hasAnyTimed ? (
        <section className={styles.matrixCard} aria-label="Bandas horarias de la semana en escala común de 24 horas">
          <div className={styles.matrixScale} aria-hidden="true">
            <span className={styles.matrixCorner} />
            <div className={styles.scaleTicks}>
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>24</span>
            </div>
          </div>

          <div className={styles.matrixRows}>
            {days.map((date) => {
              const parts = dayParts(date);
              const isToday = date === today;
              const isSelected = Boolean(selectedDay && date === selectedDay);
              const orgDay = organizedAgenda.find((row) => row.day === date);
              const timed = orgDay?.timed ?? [];
              const hasOverlaps = Boolean(orgDay && orgDay.overlaps.length > 0);
              return (
                <button
                  key={`band-${date}`}
                  type="button"
                  className={[
                    styles.matrixRow,
                    isToday ? styles.matrixRowToday : '',
                    isSelected && !isToday ? styles.matrixRowSelected : '',
                  ].filter(Boolean).join(' ')}
                  aria-label={`${parts.short} ${parts.num}, ${parts.weekday}${isToday ? ', hoy' : ''}, ${timed.length} bloques con hora${hasOverlaps ? ', con cruces' : ''}`}
                  onClick={() => onSelectDay(date)}
                >
                  <span className={styles.matrixDayLabel}>
                    <span>{parts.short}</span>{' '}
                    <strong className={isToday ? styles.matrixDayNumToday : undefined}>{parts.num}</strong>
                  </span>
                  <span className={styles.matrixTrack} aria-hidden="true">
                    {timed.map((frag, idx) => {
                      const s = parseClockToMinutes(frag.start) ?? 0;
                      const e = parseClockToMinutes(frag.end) ?? s;
                      if (e <= s) return null;
                      const cat = categoryForKind(frag.kind, frag.label, frag.marks);
                      const isOverlapping = Boolean(frag.overlapWith?.length);
                      return (
                        <span
                          key={`${frag.sourceId}-${idx}`}
                          className={`${styles.seg} ${styles[`seg_${cat}`]} ${isOverlapping ? styles.segOverlap : ''}`}
                          style={{
                            left: `${(s / 1440) * 100}%`,
                            width: `${Math.max(1.2, ((e - s) / 1440) * 100)}%`,
                          }}
                        />
                      );
                    })}
                  </span>
                </button>
              );
            })}
          </div>

          <ul className={styles.legend} aria-label="Leyenda de bandas horarias">
            <li><span className={`${styles.dot} ${styles.seg_commitment}`} aria-hidden="true" />Compromiso</li>
            <li><span className={`${styles.dot} ${styles.seg_rest}`} aria-hidden="true" />Descanso</li>
            <li><span className={`${styles.dot} ${styles.seg_space_personal}`} aria-hidden="true" />Personal</li>
            <li><span className={`${styles.dot} ${styles.seg_space_relational}`} aria-hidden="true" />Relaciones</li>
            <li><span className={`${styles.dot} ${styles.seg_action}`} aria-hidden="true" />Acción</li>
            <li><span className={`${styles.dot} ${styles.seg_review}`} aria-hidden="true" />Revisión</li>
          </ul>
        </section>
      ) : (
        <ul className={styles.legend} aria-label="Leyenda de bandas horarias">
          <li><span className={`${styles.dot} ${styles.seg_commitment}`} aria-hidden="true" />Compromiso</li>
          <li><span className={`${styles.dot} ${styles.seg_rest}`} aria-hidden="true" />Descanso</li>
          <li><span className={`${styles.dot} ${styles.seg_space_personal}`} aria-hidden="true" />Personal</li>
          <li><span className={`${styles.dot} ${styles.seg_space_relational}`} aria-hidden="true" />Relaciones</li>
          <li><span className={`${styles.dot} ${styles.seg_action}`} aria-hidden="true" />Acción</li>
          <li><span className={`${styles.dot} ${styles.seg_review}`} aria-hidden="true" />Revisión</li>
        </ul>
      )}

      {weekDist && weekDist.segments.length > 0 ? (
        <section className={styles.weekSummaryCard} aria-label="Resumen de tiempo anotado en la semana">
          <div className={styles.weekSummaryHead}>
            <span className={styles.weekSummaryTitle}>Tiempo anotado esta semana</span>
            <span className={styles.weekSummaryTotal}>
              {formatDurationLabel(weekDist.occupiedMinutes)}
            </span>
          </div>
          <ul className={styles.weekSummaryList}>
            {weekDist.segments.map((seg) => (
              <li key={seg.category}>
                <span className={`${styles.dot} ${styles[`seg_${seg.category}`]}`} aria-hidden="true" />
                <span>{seg.label}: {formatDurationLabel(seg.minutes)}</span>
              </li>
            ))}
          </ul>
          {weekDist.hasOverlaps ? (
            <p className={styles.weekSummaryNote}>
              {weekDist.overlapDaysCount === 1
                ? '1 día tiene bloques superpuestos. El total usa la unión real de intervalos y las categorías simultáneas se muestran por separado sin sumar doble.'
                : `${weekDist.overlapDaysCount} días tienen bloques superpuestos. El total usa la unión real de intervalos y las categorías simultáneas se muestran por separado sin sumar doble.`}
            </p>
          ) : (
            <p className={styles.weekSummaryNote}>
              Solo cuenta bloques con horario anotado; el resto del día no implica disponibilidad libre.
            </p>
          )}
          {weekDist.untimedBlocksCount > 0 ? (
            <p className={styles.weekSummaryNote}>
              Además hay {weekDist.untimedBlocksCount === 1 ? '1 bloque' : `${weekDist.untimedBlocksCount} bloques`} sin horario exacto.
            </p>
          ) : null}
        </section>
      ) : null}

      <ul className={styles.list} aria-label="Resumen semanal por día">
        {days.map((date) => {
          const parts = dayParts(date);
          const isToday = date === today;
          const isSelected = Boolean(selectedDay && date === selectedDay);
          const orgDay = organizedAgenda.find((row) => row.day === date);
          const planTitles = planTitlesByDay[date] ?? [];
          const timed = orgDay?.timed ?? [];
          const untimed = orgDay?.untimed ?? [];
          const hasOverlaps = Boolean(orgDay && orgDay.overlaps.length > 0);
          const totalItems = planTitles.length + timed.length + untimed.length;

          const visibleTimed = timed.slice(0, 3);
          const hiddenCount = Math.max(0, timed.length - visibleTimed.length);

          return (
            <li key={date}>
              <button
                type="button"
                className={[
                  styles.card,
                  isToday ? styles.cardToday : '',
                  isSelected && !isToday ? styles.cardSelected : '',
                ].filter(Boolean).join(' ')}
                aria-pressed={isSelected}
                onClick={() => onSelectDay(date)}
              >
                <div className={styles.head}>
                  <span className={styles.dayTitle}>
                    <span>{parts.weekday} {parts.num}</span>
                    {isToday ? <span className={styles.todayBadge}>Hoy</span> : null}
                    {isSelected && !isToday ? <span className={styles.selectedBadge}>Elegido</span> : null}
                    {hasOverlaps ? <span className={styles.overlapBadge}>Se cruza</span> : null}
                  </span>
                  <span className={styles.count}>
                    {totalItems === 0 ? 'Sin bloques' : totalItems === 1 ? '1 bloque' : `${totalItems} bloques`}
                  </span>
                </div>

                {timed.length > 0 ? (
                  <div className={styles.strip} aria-hidden="true">
                    {timed.map((frag, idx) => {
                      const s = parseClockToMinutes(frag.start) ?? 0;
                      const e = parseClockToMinutes(frag.end) ?? s;
                      if (e <= s) return null;
                      const cat = categoryForKind(frag.kind, frag.label, frag.marks);
                      const isOverlapping = Boolean(frag.overlapWith?.length);
                      return (
                        <span
                          key={`${frag.sourceId}-${idx}`}
                          className={`${styles.seg} ${styles[`seg_${cat}`]} ${isOverlapping ? styles.segOverlap : ''}`}
                          style={{
                            left: `${(s / 1440) * 100}%`,
                            width: `${Math.max(1.2, ((e - s) / 1440) * 100)}%`,
                          }}
                        />
                      );
                    })}
                  </div>
                ) : null}

                {totalItems > 0 ? (
                  <div className={styles.items}>
                    {planTitles.map((title, idx) => (
                      <span key={`plan-${idx}`} className={styles.itemRow}>
                        <span className={`${styles.itemTag} ${styles.itemTagAction}`}>Plan</span>
                        <span className={`${styles.itemLabel} ${styles.itemAction}`}>{title}</span>
                      </span>
                    ))}
                    {visibleTimed.map((frag, idx) => (
                      <span key={`timed-${idx}`} className={styles.itemRow}>
                        <span className={styles.itemTime}>{frag.start}–{frag.end}</span>
                        <span className={styles.itemLabel}>{frag.label}</span>
                      </span>
                    ))}
                    {untimed.slice(0, 2).map((frag, idx) => (
                      <span key={`untimed-${idx}`} className={styles.itemRow}>
                        <span className={styles.itemTag}>Flexible</span>
                        <span className={styles.itemLabel}>{frag.label}</span>
                      </span>
                    ))}
                    {hiddenCount > 0 ? (
                      <span className={styles.more}>+{hiddenCount} más</span>
                    ) : null}
                  </div>
                ) : (
                  <span className={styles.empty}>Sin bloques anotados</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
