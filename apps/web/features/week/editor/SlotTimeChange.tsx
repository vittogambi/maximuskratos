'use client';

import { ArrowRight } from 'lucide-react';
import { ClockField } from '@/components/time/ClockField';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from '@/lib/life/model';
import { addIsoDays, isoFromWeekday, longCivilDay } from '@/lib/life/life-week';
import { clockAfter } from '@/lib/life/life-overlay';
import styles from './SlotTimeChange.module.css';

const MONTH_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function weekIntervalLabel(weekStart: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return '';
  const endIso = addIsoDays(weekStart, 6);
  const startMonth = Number(weekStart.slice(5, 7));
  const endMonth = Number(endIso.slice(5, 7));
  const startDay = Number(weekStart.slice(8, 10));
  const endDay = Number(endIso.slice(8, 10));
  if (startMonth === endMonth) return `${startDay}–${endDay} de ${MONTH_LONG[startMonth - 1]}`;
  return `${startDay} de ${MONTH_LONG[startMonth - 1]}–${endDay} de ${MONTH_LONG[endMonth - 1]}`;
}

export function SlotTimeChange({
  weekStart,
  todayIso,
  day,
  start,
  durationMinutes,
  allowPastDays,
  allowFutureDays = true,
  onChange,
}: {
  weekStart: string;
  todayIso: string;
  day: number;
  start: string;
  durationMinutes: number;
  allowPastDays: boolean;
  allowFutureDays?: boolean;
  onChange: (next: { day: number; start: string }) => void;
}) {
  const clock = clockAfter(start, durationMinutes);
  const endLabel = clock ? `${clock.end}${clock.spansNextDay ? ' (+1 día)' : ''}` : '';
  const weekLabel = weekStart ? weekIntervalLabel(weekStart) : '';

  const moveDay = (from: number, delta: number) => {
    for (let step = 1; step <= 7; step += 1) {
      const next = ((from - 1 + delta * step + 70) % 7) + 1;
      const dayIso = weekStart ? isoFromWeekday(weekStart, next) : '';
      const past = Boolean(dayIso && todayIso && dayIso < todayIso);
      const future = Boolean(dayIso && todayIso && dayIso > todayIso);
      if ((past && !allowPastDays) || (future && !allowFutureDays)) continue;
      onChange({ day: next, start });
      return;
    }
  };

  return (
    <div className={styles.root}>
      {weekLabel ? <p className={styles.weekRange}>{weekLabel}</p> : null}

      <div className={styles.days} role="radiogroup" aria-label="Día">
        {WEEKDAYS.map((weekday) => {
          const dayIso = weekStart ? isoFromWeekday(weekStart, weekday) : '';
          const past = Boolean(dayIso && todayIso && dayIso < todayIso);
          const future = Boolean(dayIso && todayIso && dayIso > todayIso);
          const selected = weekday === day;
          const isToday = Boolean(dayIso && todayIso && dayIso === todayIso);
          const disabled = (past && !allowPastDays) || (future && !allowFutureDays);
          return (
            <button
              key={weekday}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={dayIso ? `${longCivilDay(dayIso)}${isToday ? ', hoy' : ''}` : DAY_LABEL[weekday]}
              disabled={disabled}
              className={`${styles.day} ${selected ? styles.dayOn : ''} ${isToday ? styles.dayToday : ''}`}
              onClick={() => onChange({ day: weekday, start })}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  moveDay(weekday, 1);
                }
                if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  moveDay(weekday, -1);
                }
              }}
            >
              <span className={styles.dayName}>{DAY_SHORT[weekday]}</span>
              <span className={styles.dayNum}>{dayIso ? Number(dayIso.slice(8, 10)) : weekday}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.clocks}>
        <div className={styles.startClock}>
          <ClockField
            label="Inicio"
            value={start}
            appearance="field"
            onChange={(next) => {
              if (!next) return;
              onChange({ day, start: next });
            }}
          />
        </div>
        <span className={styles.rangeArrow} aria-hidden="true">
          <ArrowRight size={16} />
        </span>
        <div className={styles.endClock}>
          <span className={styles.endLabel}>Fin</span>
          <span className={styles.endValue}>{endLabel || '—'}</span>
        </div>
      </div>
    </div>
  );
}
