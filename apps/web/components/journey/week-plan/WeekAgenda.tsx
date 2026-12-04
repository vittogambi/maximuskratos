'use client';

import { useMemo, useState } from 'react';
import { buildWeekAgenda, formatClockRange, type WeekAgendaCatalog } from '@/lib/week-agenda';
import type { WeekPlanPayload } from '@/lib/week-plan-api';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import styles from './WeekAgenda.module.css';

const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

type Props = {
  payload: WeekPlanPayload;
  weekStart: string;
  today: string;
  catalog?: WeekAgendaCatalog;
  mobileCollapsed?: boolean;
};

function dayLabel(day: string): string {
  const d = new Date(`${day}T12:00:00.000Z`);
  return WEEKDAY_SHORT[d.getUTCDay()];
}

function dayNumber(day: string): string {
  return String(Number(day.slice(8)));
}

export function WeekAgenda({ payload, weekStart, today, catalog, mobileCollapsed = false }: Props) {
  const cat = catalog ?? { available: [], references: [] };
  const days = useMemo(() => buildWeekAgenda(payload, weekStart, today, cat), [payload, weekStart, today, cat]);
  const [selected, setSelected] = useState(today >= weekStart && today <= days[6]?.day ? today : weekStart);
  const [mobileOpen, setMobileOpen] = useState(false);
  const active = days.find((d) => d.day === selected) ?? days[0];
  const forcedCollapsed = mobileCollapsed ? true : !mobileOpen;

  const oneLiner = active
    ? `${dayLabel(active.day)}: ${active.summary}`
    : '';

  return (
    <aside className={styles.agenda} aria-label="Agenda de la semana" data-collapsed={forcedCollapsed ? 'true' : 'false'}>
      <div className={styles.mobileHead}>
        <p className={styles.mobileLine}>{oneLiner}</p>
        <Button
          aria-expanded={!forcedCollapsed}
          onClick={() => setMobileOpen((v) => !v)}
        >
          Ver agenda
        </Button>
      </div>

      <div className={styles.desktop}>
        <p className={styles.title}>Agenda provisional</p>
        <div className={styles.days} role="tablist" aria-label="Días de la semana">
          {days.map((row) => (
            <button
              key={row.day}
              type="button"
              role="tab"
              className={cn(styles.day, row.isToday && styles.today, selected === row.day && styles.selected)}
              aria-selected={selected === row.day}
              aria-label={`${dayLabel(row.day)} ${row.day}`}
              onClick={() => setSelected(row.day)}
            >
              <span className={styles.letter}>{dayLabel(row.day)}</span>
              <span className={styles.num}>{dayNumber(row.day)}</span>
            </button>
          ))}
        </div>

        {active ? (
          <div role="tabpanel">
            {active.reviewNotes.length > 0 ? (
              <ul className={styles.review}>
                {active.reviewNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : null}
            <ul className={styles.timed}>
              {active.timed.map((row, index) => (
                <li key={`${row.sourceId}-${index}`}>
                  <span className={styles.time}>{formatClockRange(row.start, row.end)}</span>
                  <span>{row.label}</span>
                  {row.continuesMonday ? <span className={styles.mark}>Sigue el lunes</span> : null}
                  {row.fromSunday ? <span className={styles.mark}>Desde el domingo</span> : null}
                  {row.marks?.map((mark) => (
                    <span key={mark} className={styles.mark}>{mark}</span>
                  ))}
                  {row.overlapWith?.map((name) => (
                    <span key={name} className={styles.mark}>{`Se cruza con ${name}`}</span>
                  ))}
                </li>
              ))}
            </ul>

            {active.untimed.length > 0 ? (
              <div>
                <p className={styles.untimedTitle}>Sin hora exacta</p>
                <ul className={styles.plainList}>
                  {active.untimed.map((row, index) => (
                    <li key={`${row.label}-${index}`}>
                      {row.label}
                      {row.marks?.map((mark) => (
                        <span key={mark} className={styles.mark}> {mark}</span>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <p className={styles.unassigned}>{active.unassigned.text}</p>
            <p className={styles.help}>Es el tiempo que no tiene un bloque anotado. No significa que esté libre.</p>
          </div>
        ) : null}

        <ul className={styles.summaries}>
          {days.map((row) => (
            <li key={row.day}>
              <strong>{dayLabel(row.day)}:</strong> {row.summary}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
