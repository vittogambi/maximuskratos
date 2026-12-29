'use client';

import { useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { Activity } from '@/lib/life/model';
import { formatMinutes } from '@/lib/life/time';
import {
  clockToMin,
  computeDaySlotAvailability,
  detectSlotConflict,
  formatSlotSummaryDate,
  minToClock,
  type ExistingSlotBlock,
  type SlotPeriod,
} from '@/features/plans/plan-slot-suggestions';
import styles from './ActionSlotPicker.module.css';

export type SlotSelection = { day: number; start: string } | null;

const PERIOD_LABEL: Record<SlotPeriod, string> = {
  morning: 'Mañana',
  afternoon: 'Tarde',
  evening: 'Noche',
};

const INITIAL_SLOTS_PER_PERIOD = 6;

function santiagoNowMinutes(): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    if (Number.isFinite(hh) && Number.isFinite(mm)) return hh * 60 + mm;
  } catch {
    // Fallback to local clock if Intl timezone fails
  }
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

export function ActionSlotPicker({
  activityName,
  durationMinutes,
  activities,
  weekStart,
  todayIso,
  existingPlacements,
  value,
  onChange,
  allowFlexible = true,
}: {
  activityName: string;
  durationMinutes: number | null;
  activities: Activity[];
  weekStart: string;
  todayIso: string;
  existingPlacements?: ExistingSlotBlock[];
  value: SlotSelection;
  onChange: (next: SlotSelection) => void;
  allowFlexible?: boolean;
}) {
  const duration = durationMinutes != null && Number.isFinite(durationMinutes) && durationMinutes >= 1
    ? Math.max(5, Math.round(durationMinutes))
    : 0;
  const nowMin = useMemo(() => santiagoNowMinutes(), []);

  const days = useMemo(
    () =>
      computeDaySlotAvailability({
        activities,
        weekStart,
        todayIso,
        nowMinutes: nowMin,
        durationMinutes: duration,
        existingPlacements,
      }),
    [activities, weekStart, todayIso, nowMin, duration, existingPlacements],
  );

  const initialDay = useMemo(() => {
    if (value?.day) return value.day;
    const withSlots = days.find((d) => !d.isPast && d.slots.length > 0);
    if (withSlots) return withSlots.day;
    const firstFuture = days.find((d) => !d.isPast);
    return firstFuture?.day ?? 1;
  }, [value?.day, days]);

  const [selectedDay, setSelectedDay] = useState<number>(initialDay);
  const [showCustomTime, setShowCustomTime] = useState(false);
  const [expandedPeriods, setExpandedPeriods] = useState<Record<SlotPeriod, boolean>>({
    morning: false,
    afternoon: false,
    evening: false,
  });

  const activeDay = days.find((d) => d.day === selectedDay) ?? days[0];

  const groupedSlots = useMemo(() => {
    const groups: Record<SlotPeriod, typeof activeDay.slots> = {
      morning: [],
      afternoon: [],
      evening: [],
    };
    if (!activeDay) return groups;
    for (const slot of activeDay.slots) {
      groups[slot.period].push(slot);
    }
    return groups;
  }, [activeDay]);

  const selectedEnd = useMemo(() => {
    if (!value) return null;
    const startMin = clockToMin(value.start);
    if (startMin === null) return null;
    return minToClock(startMin + duration);
  }, [value, duration]);

  const selectedDayMeta = value ? days.find((d) => d.day === value.day) ?? null : null;
  const conflict = useMemo(() => {
    if (!value || !selectedDayMeta) return null;
    return detectSlotConflict(selectedDayMeta.busyBlocks, value.start, duration);
  }, [value, selectedDayMeta, duration]);

  function handleDaySelect(day: number) {
    setSelectedDay(day);
    setExpandedPeriods({ morning: false, afternoon: false, evening: false });
    if (value && value.day !== day) {
      const target = days.find((d) => d.day === day);
      if (target && target.slots.length > 0) {
        onChange({ day, start: target.slots[0].start });
      } else {
        onChange({ day, start: value.start });
      }
    }
  }

  if (duration < 1) {
    return (
      <div className={styles.root}>
        <p className={styles.activityName}>{activityName}</p>
        <p className={styles.meta}>Esta acción no tiene una duración definida. Indícala en el plan antes de elegir un horario.</p>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <p className={styles.activityName}>{activityName}</p>
        <p className={styles.meta}>{formatMinutes(duration)}</p>
      </div>

      <div className={styles.dayStrip} role="radiogroup" aria-label="Elegir día de la semana">
        {days.map((d) => {
          const isSelected = activeDay?.day === d.day;
          return (
            <button
              key={d.dayIso}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={d.isPast}
              className={`${styles.dayChip} ${isSelected ? styles.dayChipSelected : ''}`}
              onClick={() => handleDaySelect(d.day)}
            >
              <span className={styles.dayAbbr}>{d.shortLabel}</span>
              <span className={styles.dayNum}>{d.dayNumber}</span>
              <span
                className={`${styles.availDot} ${d.slots.length === 0 ? styles.availDotEmpty : ''}`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {activeDay && activeDay.slots.length > 0 ? (
        <div className={styles.periodStack}>
          {(['morning', 'afternoon', 'evening'] as SlotPeriod[]).map((period) => {
            const list = groupedSlots[period];
            if (list.length === 0) return null;
            const expanded = expandedPeriods[period];
            const visible = expanded ? list : list.slice(0, INITIAL_SLOTS_PER_PERIOD);
            const hasMore = list.length > INITIAL_SLOTS_PER_PERIOD;
            return (
              <section key={period} className={styles.periodSection} aria-label={PERIOD_LABEL[period]}>
                <p className={styles.periodLabel}>{PERIOD_LABEL[period]}</p>
                <div className={styles.slotGrid}>
                  {visible.map((slot) => {
                    const isPicked = value?.day === activeDay.day && value?.start === slot.start;
                    return (
                      <button
                        key={slot.start}
                        type="button"
                        aria-pressed={isPicked}
                        className={`${styles.slotBtn} ${isPicked ? styles.slotBtnSelected : ''}`}
                        onClick={() =>
                          onChange(isPicked && allowFlexible ? null : { day: activeDay.day, start: slot.start })
                        }
                      >
                        {slot.start}
                      </button>
                    );
                  })}
                </div>
                {hasMore ? (
                  <button
                    type="button"
                    className={styles.moreBtn}
                    onClick={() => setExpandedPeriods((prev) => ({ ...prev, [period]: !prev[period] }))}
                  >
                    {expanded ? 'Ver menos horarios' : `Ver más horarios (${list.length - INITIAL_SLOTS_PER_PERIOD})`}
                  </button>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : (
        <div className={styles.emptyDay}>
          No encontramos espacios sin bloques conocidos para {activeDay?.dayLabel ?? 'este día'}. Puedes elegir otra hora abajo o dejar la acción flexible.
        </div>
      )}

      <div className={styles.extrasRow}>
        <Button variant="ghost" onClick={() => setShowCustomTime((v) => !v)}>
          <Clock size={15} aria-hidden="true" />
          <span>{showCustomTime ? 'Ocultar hora manual' : 'Elegir otra hora'}</span>
        </Button>
        {allowFlexible ? (
          <Button variant="ghost" onClick={() => onChange(null)}>
            Dejar sin horario fijo
          </Button>
        ) : null}
      </div>

      {showCustomTime && activeDay ? (
        <div className={styles.customRow}>
          <div className={styles.customControls}>
            <label htmlFor="mk-slot-custom-time" className={styles.meta}>
              Hora para {activeDay.dayLabel}:
            </label>
            <input
              id="mk-slot-custom-time"
              type="time"
              className={styles.timeInput}
              value={value?.day === activeDay.day ? value.start : '18:30'}
              onChange={(e) => {
                const nextStart = e.target.value;
                if (!nextStart) return;
                onChange({ day: activeDay.day, start: nextStart });
              }}
            />
          </div>
          {conflict ? (
            <p className={styles.warning} role="status">
              Coincide con {conflict.label} ({minToClock(conflict.start)}–{minToClock(conflict.end)}). Puedes guardarlo igual si lo prefieres.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className={styles.summaryBar} aria-live="polite">
        {value && selectedDayMeta && selectedEnd ? (
          <>
            <p className={styles.summaryTitle}>{formatSlotSummaryDate(selectedDayMeta.dayIso)}</p>
            <p className={styles.summaryDetail}>
              {value.start}–{selectedEnd} · {formatMinutes(duration)}
            </p>
          </>
        ) : (
          <>
            <p className={styles.summaryTitle}>Sin horario fijo</p>
            <p className={styles.summaryDetail}>Podrás registrarla cuando la hagas o ubicarla más adelante en Semana.</p>
          </>
        )}
      </div>
    </div>
  );
}
