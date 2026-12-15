'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Plus, SlidersHorizontal } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { WeekPlanPanel } from './WeekPlanPanel';
import { WeekLivedView } from './WeekLivedView';
import { LivingDateStrip } from '@/components/calendar/LivingDateStrip';
import {
  fetchCalendarSummary,
  monthGridBoundsFor,
  weekBoundsFor,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import { getAccessToken } from '@/lib/auth-storage';
import type { AgendaProjection, AgendaRow } from '@/app/prototipos/vida/v4/agenda';
import { blocksOnDay } from '@/app/prototipos/vida/v4/blocks';
import { TYPE_LABEL } from '@/app/prototipos/vida/v4/catalog';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ActivityType } from '@/app/prototipos/vida/v4/model';
import { formatMinutes, scheduleContribution } from '@/app/prototipos/vida/v4/time';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { isoFromWeekday, longCivilDay } from '@/lib/life-week';
import styles from './WeekLive.module.css';

export type Period = 'day' | 'span' | 'week';
export type Presentation = 'list' | 'grid' | 'summary';

const WEEK_MINUTES = 7 * 24 * 60;
const PRESENT_NAME: Record<string, string> = {
  Dormir: 'Descanso',
  Trabajar: 'Trabajo',
  Estudiar: 'Estudios',
  Alimentarme: 'Comidas',
  Trasladarme: 'Traslados',
  'Mantener mi hogar': 'Hogar',
  'Tiempo en familia': 'Familia',
  Ocio: 'Tiempo personal',
};

function labelOf(name: string): string {
  return PRESENT_NAME[name] ?? name;
}
const MONTHS_FULL = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function surrounding(day: number): number[] {
  return [day === 1 ? 7 : day - 1, day, day === 7 ? 1 : day + 1];
}

function rowText(row: AgendaRow): { start: string; end: string; title: string; detail: string; badge: string } {
  const title = labelOf(row.name);
  if (row.piece === 'until') {
    const from = DAY_LABEL[row.day === 1 ? 7 : (row.day ?? 1) - 1]?.toLowerCase() ?? '';
    return {
      start: '00:00',
      end: row.label,
      title,
      detail: `Desde la noche del ${from}`,
      badge: formatMinutes(row.minutes),
    };
  }
  if (row.piece === 'from') {
    const next = DAY_LABEL[row.day === 7 ? 1 : (row.day ?? 1) + 1]?.toLowerCase() ?? '';
    return {
      start: row.label,
      end: '24:00',
      title,
      detail: `Continúa el ${next}`,
      badge: formatMinutes(row.minutes),
    };
  }
  const [from, to] = row.label.split(' a ');
  return {
    start: from ?? row.label,
    end: to ?? '',
    title,
    detail: row.bucket === 'clock' ? formatMinutes(row.minutes) : row.detail,
    badge: formatMinutes(row.minutes),
  };
}

function clockText(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function monthYearLabel(weekStart: string): string {
  if (!weekStart) return 'Tu agenda';
  const year = weekStart.slice(0, 4);
  const monthIdx = Number(weekStart.slice(5, 7)) - 1;
  return `${MONTHS_FULL[monthIdx] ?? ''} ${year}`.trim();
}

function weekRangeHeadline(weekStart: string): string {
  if (!weekStart) return 'Esta semana';
  const end = isoFromWeekday(weekStart, 7);
  const startDay = Number(weekStart.slice(8));
  const endDay = Number(end.slice(8));
  return `Semana del ${startDay} al ${endDay}`;
}

export type DragMoveProposal = {
  sourceId: string;
  fromDay: number;
  fromStart: string;
  toDay: number;
  toStart: string;
};

export function WeekSurface({
  scope,
  absent,
  readOnly,
  weekStart,
  today,
  nowMinutes,
  focusDay,
  period,
  presentation,
  activities,
  projection,
  pendingControl,
  weekError,
  summaryBump = 0,
  onPeriod,
  onPresentation,
  onFocusDay,
  onScope,
  onPrepare,
  onRetryWeek,
  onRow,
  onProposeMove,
  onAdd,
  onGap,
  onShiftWeek,
  freeSessions,
}: {
  scope: 'habitual' | 'dated';
  absent: boolean;
  readOnly: boolean;
  weekStart: string;
  today: string;
  nowMinutes?: number;
  focusDay: number;
  period: Period;
  presentation: Presentation;
  activities: Activity[];
  projection: AgendaProjection;
  pendingControl: string | null;
  weekError: string | null;
  summaryBump?: number;
  onPeriod: (period: Period) => void;
  onPresentation: (presentation: Presentation) => void;
  onFocusDay: (day: number) => void;
  onScope: (scope: 'habitual' | 'dated') => void;
  onPrepare?: () => void;
  onRetryWeek?: () => void;
  onRow: (row: AgendaRow) => void;
  onProposeMove?: (proposal: DragMoveProposal) => void;
  onAdd: () => void;
  onGap?: (day: number, minute: number) => void;
  onShiftWeek?: (delta: number) => void;
  freeSessions: { id: string; name: string; minutes: number; type: ActivityType }[];
}) {
  const [now, setNow] = useState<number | null>(null);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [weekMode, setWeekMode] = useState<'organized' | 'lived'>('organized');

  useEffect(() => {
    if (scope === 'habitual') setWeekMode('organized');
  }, [scope]);
  const days = period === 'week' ? [...WEEKDAYS] : period === 'span' ? surrounding(focusDay) : [focusDay];
  const focusIso = weekStart ? isoFromWeekday(weekStart, focusDay) : '';
  const showNow = Boolean(focusIso && focusIso === today);

  useEffect(() => {
    if (!showNow) {
      setNow(null);
      return;
    }
    if (typeof nowMinutes === 'number') {
      setNow(nowMinutes);
      return;
    }
    const read = () => {
      const clock = new Date();
      setNow(clock.getHours() * 60 + clock.getMinutes());
    };
    read();
    const timer = window.setInterval(read, 60000);
    return () => window.clearInterval(timer);
  }, [showNow, nowMinutes]);

  const title =
    presentation === 'summary' || period === 'week'
      ? weekRangeHeadline(weekStart)
      : period === 'span'
        ? 'Tres días'
        : longCivilDay(focusIso);

  const presentLabel = presentation === 'list' ? 'Lista' : presentation === 'grid' ? 'Cuadrícula' : 'Resumen';

  const [calView, setCalView] = useState<'week' | 'month'>('week');
  const [calSummaries, setCalSummaries] = useState<Record<string, DayActivitySummaryDto>>({});
  const selectedIso = weekStart ? isoFromWeekday(weekStart, focusDay) : today;

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !selectedIso) return;
    let cancelled = false;
    const bounds = calView === 'month' ? monthGridBoundsFor(selectedIso) : weekBoundsFor(selectedIso);
    void fetchCalendarSummary(token, { from: bounds.from, to: bounds.to }).then((res) => {
      if (cancelled || !res) return;
      setCalSummaries((prev) => {
        const next = { ...prev };
        for (const row of res.days) next[row.date] = row;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedIso, calView, weekStart, summaryBump]);

  const handleSelectCalendarIso = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
    if (weekStart && onShiftWeek) {
      const targetMon = weekBoundsFor(iso).weekStart;
      if (targetMon !== weekStart) {
        const [wy, wm, wd] = weekStart.split('-').map(Number);
        const [ty, tm, td] = targetMon.split('-').map(Number);
        const deltaWeeks = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(wy, wm - 1, wd)) / (7 * 86_400_000));
        if (deltaWeeks !== 0) onShiftWeek(deltaWeeks);
      }
    }
    onFocusDay(dow);
  };

  return (
    <div className={styles.frame}>
      <header className={styles.head}>
        <div className={styles.topRow}>
          <div className={styles.titleBlock}>
            <p className={styles.monthKicker}>{monthYearLabel(weekStart)}</p>
            <h1 className={styles.title}>{title}</h1>
            <p className={`${styles.sub} ${styles.subDesktopOnly}`}>
              {scope === 'habitual'
                ? 'Rutina habitual. Los cambios aquí actualizan lo que se repite cada semana.'
                : weekMode === 'lived'
                  ? 'Lo que registraste y reflexionaste en estas fechas.'
                  : absent
                    ? 'Vista previa de tu rutina para estas fechas.'
                    : 'Semana concreta. Editar aquí no modifica tu rutina habitual.'}
            </p>
          </div>
          <div className={styles.headActions}>
            {scope === 'habitual' && onShiftWeek ? (
              <>
                <button
                  type="button"
                  className={styles.navBtn}
                  aria-label="Semana anterior"
                  onClick={() => onShiftWeek(-1)}
                >
                  <ChevronLeft size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.navBtn}
                  aria-label="Semana siguiente"
                  onClick={() => onShiftWeek(1)}
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              className={styles.addPrimaryBtn}
              aria-label={scope === 'habitual' ? 'Editar rutina' : 'Añadir'}
              onClick={onAdd}
            >
              <Plus size={16} aria-hidden="true" />
              <span className={styles.addLabel}>{scope === 'habitual' ? 'Editar rutina' : 'Añadir'}</span>
            </button>
          </div>
        </div>

        <div className={styles.controlsRow}>
          <div className={styles.scope} role="tablist" aria-label="Alcance">
            <button type="button" role="tab" aria-selected={scope === 'habitual'} onClick={() => onScope('habitual')}>
              Rutina habitual
            </button>
            <button type="button" role="tab" aria-selected={scope === 'dated'} onClick={() => onScope('dated')}>
              Esta semana
            </button>
          </div>

          <div className={styles.switchers}>
            {scope === 'dated' ? (
              <div className={styles.scope} role="tablist" aria-label="Perspectiva de la semana">
                <button
                  type="button"
                  role="tab"
                  aria-selected={weekMode === 'organized'}
                  onClick={() => setWeekMode('organized')}
                >
                  Organizada
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={weekMode === 'lived'}
                  onClick={() => setWeekMode('lived')}
                >
                  Vivida
                </button>
              </div>
            ) : null}

            {!(scope === 'dated' && weekMode === 'lived') ? (
              <div className={styles.viewMenuWrap}>
                <button
                  type="button"
                  className={`${styles.viewMenuToggle} ${viewMenuOpen ? styles.viewMenuToggleOpen : ''}`}
                  aria-expanded={viewMenuOpen}
                  aria-haspopup="true"
                  aria-label={`Vista: ${period === 'day' ? 'Día' : period === 'span' ? '3 días' : 'Semana'}, ${presentLabel}`}
                  onClick={() => setViewMenuOpen((v) => !v)}
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>{`Vista · ${period === 'day' ? 'Día' : period === 'span' ? '3 días' : 'Semana'} / ${presentLabel}`}</span>
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {viewMenuOpen && !(scope === 'dated' && weekMode === 'lived') ? (
          <div className={styles.viewPopover} role="region" aria-label="Opciones de vista">
            <div className={styles.viewPopoverGroup}>
              <span className={styles.viewPopoverLabel}>Periodo</span>
              <div className={styles.segGroup} role="group" aria-label="Periodo">
                {(
                  [
                    ['day', 'Día'],
                    ['span', '3 días'],
                    ['week', 'Semana'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={period === id}
                    onClick={() => {
                      onPeriod(id);
                      setViewMenuOpen(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.viewPopoverGroup}>
              <span className={styles.viewPopoverLabel}>Presentación</span>
              <div className={styles.segGroup} role="group" aria-label="Presentación">
                {(
                  [
                    ['list', 'Lista'],
                    ['grid', 'Cuadrícula'],
                    ['summary', 'Resumen'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={presentation === id}
                    onClick={() => {
                      onPresentation(id);
                      setViewMenuOpen(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {scope === 'dated' ? (
          <div style={{ marginTop: 4 }}>
            <LivingDateStrip
              todayIso={today}
              selectedDate={selectedIso}
              onSelectDate={handleSelectCalendarIso}
              summaries={calSummaries}
              layoutContext="week-surface"
              viewMode={calView}
              onViewModeChange={setCalView}
            />
          </div>
        ) : period !== 'week' && presentation !== 'summary' ? (
          <div className={styles.days} role="group" aria-label="Día">
            {WEEKDAYS.map((day) => (
              <button
                key={day}
                type="button"
                className={styles.day}
                aria-pressed={day === focusDay}
                aria-label={DAY_LABEL[day]}
                onClick={() => onFocusDay(day)}
              >
                <small>{DAY_SHORT[day]}</small>
                <span>{weekStart ? isoFromWeekday(weekStart, day).slice(8) : day}</span>
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <div className={styles.agenda}>
        {weekError ? (
          <div className={styles.banner} role="alert">
            <p>{weekError}</p>
            {onRetryWeek ? (
              <Button variant="secondary" onClick={onRetryWeek}>
                Reintentar esta semana
              </Button>
            ) : null}
          </div>
        ) : null}

        {absent && scope === 'dated' && weekMode !== 'lived' ? (
          <div className={styles.banner}>
            <p className={styles.kicker}>Vista previa</p>
            <p>Prepara estas fechas para ubicar sesiones o hacer cambios puntuales sin alterar tu rutina habitual.</p>
            {onPrepare ? (
              <Button
                variant="primary"
                loading={pendingControl === 'open'}
                disabled={pendingControl !== null && pendingControl !== 'open'}
                onClick={onPrepare}
              >
                {`Usar mi rutina del ${shortTitle(weekStart)}`}
              </Button>
            ) : null}
          </div>
        ) : null}

        {readOnly && !absent ? <p className={styles.sub}>Vista de consulta. Para ajustar sesiones, cambia a Esta semana.</p> : null}

        <div key={`${period}-${presentation}-${focusDay}-${weekMode}`}>
          {scope === 'dated' && weekMode === 'lived' ? (
            <WeekLivedView weekStart={weekStart} focusDay={focusDay} period={period} />
          ) : presentation === 'summary' ? (
            <WeekSummaryView activities={activities} projection={projection} scope={scope} />
          ) : presentation === 'grid' ? (
            <>
              <TimeGrid
                days={days}
                weekStart={weekStart}
                focusDay={focusDay}
                activities={activities}
                projection={projection}
                now={showNow ? now : null}
                canDrag={Boolean(scope === 'dated' && weekMode === 'organized' && !readOnly && !absent && onProposeMove)}
                onFocus={onFocusDay}
                onRow={onRow}
                onProposeMove={onProposeMove}
              />
              <div className={styles.gridFallback}>
                <DayList
                  day={focusDay}
                  weekStart={weekStart}
                  projection={projection}
                  activities={activities}
                  now={showNow ? now : null}
                  onRow={onRow}
                />
              </div>
            </>
          ) : (
            <div className={period === 'span' ? styles.columns : undefined} data-count={days.length}>
              {days.map((day) => (
                <DayList
                  key={day}
                  day={day}
                  weekStart={weekStart}
                  projection={projection}
                  activities={activities}
                  now={showNow && day === focusDay ? now : null}
                  showHeading={period !== 'day'}
                  onRow={onRow}
                  onGap={readOnly || absent ? undefined : onGap}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <aside className={styles.context}>
        {!(scope === 'dated' && weekMode === 'lived') ? (
          <PendingList
            projection={projection}
            freeSessions={freeSessions}
            onRow={onRow}
            onAdd={onAdd}
            dated={scope === 'dated' && !absent && !readOnly}
          />
        ) : null}
        <WeekPlanPanel
          selectedDayIso={weekStart ? isoFromWeekday(weekStart, focusDay) : ''}
          timeAnalysisNode={<WeekFigures projection={projection} />}
        />
        {!(period === 'week' && presentation === 'grid') && !(scope === 'dated' && weekMode === 'lived') ? (
          <HourMap activities={activities} projection={projection} focusDay={focusDay} onFocus={onFocusDay} />
        ) : null}
      </aside>
    </div>
  );
}

function shortTitle(weekStart: string): string {
  if (!weekStart) return 'esta semana';
  const end = isoFromWeekday(weekStart, 7);
  const startDay = Number(weekStart.slice(8));
  const endDay = Number(end.slice(8));
  const month = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][
    Number(weekStart.slice(5, 7)) - 1
  ];
  return `${startDay} al ${endDay} de ${month}`;
}

function activityOwner(activities: Activity[], id: string): Activity | undefined {
  return activities.find((row) => row.id === id);
}

function DayList({
  day,
  weekStart,
  projection,
  activities,
  now,
  showHeading = false,
  onRow,
  onGap,
}: {
  day: number;
  weekStart: string;
  projection: AgendaProjection;
  activities: Activity[];
  now: number | null;
  showHeading?: boolean;
  onRow: (row: AgendaRow) => void;
  onGap?: (day: number, minute: number) => void;
}) {
  const slice = projection.days[day - 1];
  if (!slice) return null;
  const clock = slice.clock;
  const open = slice.open;
  let marked = false;

  return (
    <section aria-label={DAY_LABEL[day]}>
      {showHeading ? (
        <h3 className={styles.dayHeading}>
          {DAY_LABEL[day]} {weekStart ? isoFromWeekday(weekStart, day).slice(8) : ''}
        </h3>
      ) : null}

      {clock.length > 0 ? (
        <ul className={styles.list}>
          {clock.map((row, index) => {
            const text = rowText(row);
            const owner = activityOwner(activities, row.activityId);
            const type = owner?.type ?? 'other';
            const color = typeColor(type);
            const next = clock[index + 1];
            const gap = next && row.piece === 'whole' && next.piece === 'whole' ? next.order - (row.order + row.minutes) : 0;
            const showNowLine = now !== null && !marked && now < row.order && row.order > 0;
            if (showNowLine) marked = true;

            return (
              <li key={row.key} style={{ display: 'grid', gap: '8px' }}>
                {showNowLine ? <Now /> : null}
                <div className={styles.rowWrap}>
                  <div className={styles.whenCol} aria-hidden="true">
                    <span className={styles.whenStart}>{text.start}</span>
                    <span>{text.end}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.row}
                    onClick={() => onRow(row)}
                    aria-label={`${text.title}, ${text.start} a ${text.end}, ${text.detail}`}
                  >
                    <i className={styles.rail} style={{ background: color }} />
                    <span
                      className={styles.iconBadge}
                      style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                    >
                      <TypeMark type={type} catalogKey={owner?.catalogKey} size={16} />
                    </span>
                    <span className={styles.rowCopy}>
                      <span className={styles.rowTitle}>{text.title}</span>
                      <span className={styles.rowDetail}>{text.detail}</span>
                    </span>
                    <span className={styles.meta}>{text.badge}</span>
                  </button>
                </div>
                {onGap && gap >= 60 ? (
                  <div className={styles.gap}>
                    <button type="button" onClick={() => onGap(day, row.order + row.minutes)}>
                      <span>{clockText(row.order + row.minutes)}</span>
                      <span>Ubicar sesión en esta franja</span>
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
          {now !== null && !marked ? <li><Now /></li> : null}
        </ul>
      ) : (
        <div className={styles.banner}>
          <p>Sin bloques con horario fijo para el {DAY_LABEL[day].toLowerCase()}.</p>
        </div>
      )}

      {open.length > 0 ? (
        <div style={{ marginTop: '14px' }}>
          <div className={styles.sectionLabel}>
            <h2>Sin hora fija del {DAY_LABEL[day].toLowerCase()}</h2>
            <b>{formatMinutes(slice.openMinutes)}</b>
          </div>
          <ul className={styles.openList}>
            {open.map((row) => {
              const owner = activityOwner(activities, row.activityId);
              const color = typeColor(owner?.type ?? 'other');
              return (
                <li key={row.key}>
                  <button type="button" onClick={() => onRow(row)}>
                    <span style={{ color, display: 'inline-flex' }}>
                      <TypeMark type={owner?.type ?? 'other'} catalogKey={owner?.catalogKey} size={17} />
                    </span>
                    <span className={styles.name}>{labelOf(row.name)}</span>
                    <span className={styles.meta}>{formatMinutes(row.minutes)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function Now() {
  return (
    <div className={styles.now} aria-hidden="true">
      <span>Ahora</span>
      <i />
    </div>
  );
}

function TimeGrid({
  days,
  weekStart,
  focusDay,
  activities,
  projection,
  now,
  canDrag = false,
  onFocus,
  onRow,
  onProposeMove,
}: {
  days: number[];
  weekStart: string;
  focusDay: number;
  activities: Activity[];
  projection: AgendaProjection;
  now: number | null;
  canDrag?: boolean;
  onFocus: (day: number) => void;
  onRow: (row: AgendaRow) => void;
  onProposeMove?: (proposal: DragMoveProposal) => void;
}) {
  const reduced = useReducedMotion();
  const trackRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const suppressNextClickRef = useRef(false);
  const [dragState, setDragState] = useState<{
    sourceId: string;
    label: string;
    fromDay: number;
    fromStart: number;
    minutes: number;
    toDay: number;
    toStart: number;
  } | null>(null);

  const pendingDragRef = useRef<{
    pointerId: number;
    pointerType: string;
    el: HTMLButtonElement;
    startX: number;
    startY: number;
    sourceId: string;
    label: string;
    fromDay: number;
    fromStart: number;
    minutes: number;
    active: boolean;
    timer: number | null;
    suppressClick: boolean;
  } | null>(null);

  const cancelDrag = () => {
    const cur = pendingDragRef.current;
    if (cur?.timer) window.clearTimeout(cur.timer);
    if (cur?.active) {
      try {
        cur.el.releasePointerCapture(cur.pointerId);
      } catch {
        /* ignore */
      }
    }
    pendingDragRef.current = null;
    setDragState(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (pendingDragRef.current || dragState)) {
        cancelDrag();
      }
    };
    const onBlur = () => {
      if (pendingDragRef.current || dragState) cancelDrag();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [dragState]);

  const computeTarget = (clientX: number, clientY: number, minutes: number, fallbackDay: number) => {
    let bestDay = fallbackDay;
    let bestDist = Infinity;
    let targetRect: DOMRect | null = null;
    for (const day of days) {
      const el = trackRefs.current.get(day);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        bestDay = day;
        targetRect = rect;
        break;
      }
      const center = (rect.left + rect.right) / 2;
      const dist = Math.abs(clientX - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestDay = day;
        targetRect = rect;
      }
    }
    if (!targetRect) return { toDay: fallbackDay, toStart: 0 };
    const ratio = Math.max(0, Math.min(1, (clientY - targetRect.top) / Math.max(1, targetRect.height)));
    const rawMin = ratio * 1440;
    const snapped = Math.round(rawMin / 15) * 15;
    const clamped = Math.max(0, Math.min(Math.max(0, 1440 - minutes), snapped));
    return { toDay: bestDay, toStart: clamped };
  };

  const legendTypes = new Map<ActivityType, string>();
  for (const day of days) {
    for (const block of blocksOnDay(activities, day)) {
      if (!legendTypes.has(block.activity.type)) {
        legendTypes.set(block.activity.type, TYPE_LABEL[block.activity.type] ?? block.activity.name);
      }
    }
  }

  return (
    <div className={styles.gridCard}>
      <div className={styles.grid} style={{ ['--days' as string]: String(days.length) }}>
        <div className={styles.gutter} aria-hidden="true">
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((hour) => (
            <span key={hour} className={styles.hour} style={{ top: `${(hour / 24) * 100}%` }}>
              {String(hour).padStart(2, '0')}:00
            </span>
          ))}
        </div>

        {days.map((day) => {
          const dayBlocks = blocksOnDay(activities, day);
          // Compute side-by-side overlap lanes
          const laidOut: { block: (typeof dayBlocks)[number]; lane: number; lanes: number }[] = [];
          for (const block of dayBlocks) {
            const overlapping = laidOut.filter(
              (item) => item.block.span.start < block.span.end && item.block.span.end > block.span.start,
            );
            const used = new Set(overlapping.map((item) => item.lane));
            let lane = 0;
            while (used.has(lane)) lane += 1;
            laidOut.push({ block, lane, lanes: 1 });
          }
          for (const entry of laidOut) {
            const group = laidOut.filter(
              (item) =>
                item.block.span.start < entry.block.span.end && item.block.span.end > entry.block.span.start,
            );
            entry.lanes = Math.max(...group.map((item) => item.lane), 0) + 1;
          }

          return (
            <div key={day} className={styles.gridCol}>
              <button
                type="button"
                className={styles.gridDayBtn}
                aria-pressed={day === focusDay}
                aria-label={DAY_LABEL[day]}
                onClick={() => onFocus(day)}
              >
                <span>{DAY_SHORT[day]}</span>
                <span>{weekStart ? isoFromWeekday(weekStart, day).slice(8) : ''}</span>
              </button>
              <div
                className={styles.track}
                data-day-col={day}
                ref={(el) => {
                  if (el) trackRefs.current.set(day, el);
                  else trackRefs.current.delete(day);
                }}
              >
                {now !== null && day === focusDay ? (
                  <i
                    style={{
                      position: 'absolute',
                      top: `${(now / 1440) * 100}%`,
                      left: 0,
                      right: 0,
                      height: '2px',
                      background: 'var(--color-action, #be202d)',
                      zIndex: 2,
                    }}
                  />
                ) : null}

                {/* Ghost drop preview on target column */}
                {dragState && dragState.toDay === day ? (
                  <div
                    className={`${styles.dragGhost} ${reduced ? styles.dragGhostReduced : ''}`}
                    style={{
                      top: `${(dragState.toStart / 1440) * 100}%`,
                      height: `${Math.max(2.6, (dragState.minutes / 1440) * 100)}%`,
                    }}
                    aria-live="polite"
                  >
                    <span className={styles.dragGhostLabel}>
                      {`${DAY_SHORT[day]} ${weekStart ? Number(isoFromWeekday(weekStart, day).slice(8)) : ''} · ${clockText(dragState.toStart)}`}
                    </span>
                  </div>
                ) : null}

                {laidOut.map(({ block, lane, lanes }) => {
                  const width = 100 / lanes;
                  const left = lane * width;
                  const color = typeColor(block.activity.type);
                  const match = projection.days[day - 1]?.clock.find(
                    (row) => row.activityId === block.activity.id && row.order === block.span.start,
                  );
                  const draggable = Boolean(canDrag && match && match.sourceId && match.piece === 'whole');
                  const isBeingDragged = Boolean(dragState && match && dragState.sourceId === match.sourceId);

                  return (
                    <button
                      key={`${block.activity.id}-${block.span.start}-${block.span.end}`}
                      type="button"
                      className={`${styles.block} ${draggable ? styles.blockDraggable : ''} ${isBeingDragged ? styles.blockDragging : ''}`}
                      data-on={day === focusDay ? 'true' : 'false'}
                      data-session-id={match?.sourceId ?? undefined}
                      style={{
                        top: `${block.top}%`,
                        height: `${block.height}%`,
                        left: `calc(${left}% + 2px)`,
                        width: `calc(${width}% - 4px)`,
                        background: color,
                      }}
                      title={`${labelOf(block.activity.name)}, ${clockText(block.span.start)} a ${clockText(block.span.end)}${draggable ? ' · Arrastra o pulsa para mover' : ''}`}
                      onPointerDown={(e) => {
                        if (!draggable || !match || e.button !== 0) return;
                        const el = e.currentTarget;
                        const info = {
                          pointerId: e.pointerId,
                          pointerType: e.pointerType,
                          el,
                          startX: e.clientX,
                          startY: e.clientY,
                          sourceId: match.sourceId,
                          label: labelOf(block.activity.name),
                          fromDay: day,
                          fromStart: block.span.start,
                          minutes: match.minutes,
                          active: false,
                          timer: null as number | null,
                          suppressClick: false,
                        };
                        if (e.pointerType === 'touch') {
                          info.timer = window.setTimeout(() => {
                            if (pendingDragRef.current !== info) return;
                            info.active = true;
                            info.suppressClick = true;
                            try {
                              el.setPointerCapture(info.pointerId);
                            } catch {
                              /* ignore */
                            }
                            setDragState({
                              sourceId: info.sourceId,
                              label: info.label,
                              fromDay: info.fromDay,
                              fromStart: info.fromStart,
                              minutes: info.minutes,
                              toDay: info.fromDay,
                              toStart: info.fromStart,
                            });
                          }, 300);
                        }
                        pendingDragRef.current = info;
                      }}
                      onPointerMove={(e) => {
                        const info = pendingDragRef.current;
                        if (!info || info.pointerId !== e.pointerId) return;
                        const dx = e.clientX - info.startX;
                        const dy = e.clientY - info.startY;
                        const dist = Math.hypot(dx, dy);
                        if (!info.active) {
                          if (info.pointerType === 'touch') {
                            // Respect native scroll: cancel long-press if finger moves > 9px before activation
                            if (dist > 9) cancelDrag();
                            return;
                          }
                          if (dist < 6) return;
                          info.active = true;
                          info.suppressClick = true;
                          try {
                            info.el.setPointerCapture(info.pointerId);
                          } catch {
                            /* ignore */
                          }
                        }
                        const target = computeTarget(e.clientX, e.clientY, info.minutes, info.fromDay);
                        setDragState({
                          sourceId: info.sourceId,
                          label: info.label,
                          fromDay: info.fromDay,
                          fromStart: info.fromStart,
                          minutes: info.minutes,
                          toDay: target.toDay,
                          toStart: target.toStart,
                        });
                      }}
                      onPointerUp={(e) => {
                        const info = pendingDragRef.current;
                        if (!info || info.pointerId !== e.pointerId) return;
                        if (info.timer) window.clearTimeout(info.timer);
                        const wasActive = info.active;
                        if (wasActive) {
                          suppressNextClickRef.current = true;
                          window.setTimeout(() => {
                            suppressNextClickRef.current = false;
                          }, 80);
                          try {
                            info.el.releasePointerCapture(info.pointerId);
                          } catch {
                            /* ignore */
                          }
                          const target = computeTarget(e.clientX, e.clientY, info.minutes, info.fromDay);
                          setDragState(null);
                          pendingDragRef.current = null;
                          if (
                            onProposeMove &&
                            (target.toDay !== info.fromDay || target.toStart !== info.fromStart)
                          ) {
                            onProposeMove({
                              sourceId: info.sourceId,
                              fromDay: info.fromDay,
                              fromStart: clockText(info.fromStart),
                              toDay: target.toDay,
                              toStart: clockText(target.toStart),
                            });
                          }
                          return;
                        }
                        pendingDragRef.current = null;
                      }}
                      onPointerCancel={() => cancelDrag()}
                      onClick={(e) => {
                        if (suppressNextClickRef.current) {
                          suppressNextClickRef.current = false;
                          e.preventDefault();
                          return;
                        }
                        if (match) onRow(match);
                      }}
                    >
                      {block.height >= 3.8 ? <span className={styles.blockName}>{labelOf(block.activity.name)}</span> : null}
                      {block.height >= 9 && lanes === 1 ? (
                        <span className={styles.blockTime}>
                          {clockText(block.span.start)}–{clockText(block.span.end)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {canDrag ? (
        <p className={styles.dragHint}>
          Arrastra una sesión para proponer un nuevo horario, o selecciónala para moverla con precisión. Nada se guarda hasta confirmar.
        </p>
      ) : null}

      {/* Direct access to day-without-hour (open) activities from the weekly grid */}
      {days.some((day) => (projection.days[day - 1]?.open.length ?? 0) > 0) ? (
        <div className={styles.gridOpenStrip} style={{ ['--days' as string]: String(days.length) }}>
          <span className={styles.gridOpenLabel}>Sin hora</span>
          {days.map((day) => {
            const openRows = projection.days[day - 1]?.open ?? [];
            return (
              <div key={`open-${day}`} className={styles.gridOpenCell}>
                {openRows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={styles.gridOpenPill}
                    title={`${labelOf(row.name)}, ${formatMinutes(row.minutes)} sin hora fija`}
                    onClick={() => onRow(row)}
                  >
                    {labelOf(row.name)} ({formatMinutes(row.minutes)})
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : null}

      {legendTypes.size > 0 ? (
        <ul className={styles.gridLegend} aria-label="Leyenda del calendario">
          {[...legendTypes.entries()].map(([type, label]) => (
            <li key={type}>
              <i className={styles.dot} style={{ background: typeColor(type), marginRight: 0 }} />
              {label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function WeekSummaryView({
  activities,
  projection,
  scope,
}: {
  activities: Activity[];
  projection: AgendaProjection;
  scope: 'habitual' | 'dated';
}) {
  const rows = activities
    .filter((item) => item.configured && item.role !== 'metric' && item.incorporation === 'INCORPORATED')
    .map((item) => {
      const part = scheduleContribution(item);
      return { item, total: part.reserved + part.estimated };
    })
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <section className={styles.widget} aria-label="Resumen de distribución">
      <p className={styles.kicker}>{scope === 'habitual' ? 'Plantilla habitual' : 'Planificación de esta semana'}</p>
      <p className={styles.sub} style={{ marginTop: 0 }}>
        Distribución declarada por actividad. {formatMinutes(projection.clockedMinutes)} con horario, {formatMinutes(projection.unscheduledMinutes)} flexibles y {formatMinutes(projection.undescribedMinutes)} sin describir.
      </p>
      <ul className={styles.summaryBars}>
        {rows.map(({ item, total }) => (
          <li key={item.id} className={styles.summaryBarItem}>
            <div className={styles.summaryBarRow}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: typeColor(item.type), display: 'inline-flex' }}>
                  <TypeMark type={item.type} catalogKey={item.catalogKey} size={16} />
                </span>
                <strong>{labelOf(item.name)}</strong>
              </span>
              <b>{formatMinutes(total)}</b>
            </div>
            <div className={styles.summaryBarTrack}>
              <i
                style={{
                  width: `${Math.min(100, (total / WEEK_MINUTES) * 100)}%`,
                  background: typeColor(item.type),
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WeekFigures({ projection }: { projection: AgendaProjection }) {
  const clocked = projection.clockedMinutes;
  const open = projection.unscheduledMinutes;
  const quiet = projection.undescribedMinutes;
  const described = projection.describedMinutes;
  const base = Math.max(described, WEEK_MINUTES, 1);
  const r = 62;
  const circ = 2 * Math.PI * r;
  const clockedLen = (Math.min(clocked, base) / base) * circ;
  const openLen = (Math.min(open, Math.max(0, base - clocked)) / base) * circ;
  const labelText = formatMinutes(described);

  return (
    <section className={styles.widget} aria-label="Distribución de la semana">
      <h2 className={styles.widgetHead}>Esta semana</h2>
      <div className={styles.donutRow}>
        <div className={styles.donutSmall}>
          <svg viewBox="0 0 156 156" role="img" aria-label={`${labelText} de 168 horas descritas`}>
            <circle cx="78" cy="78" r={r} fill="none" stroke="#2c313b" strokeWidth="14" />
            {clockedLen > 0 ? (
              <circle
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke="#ebe6dc"
                strokeWidth="14"
                strokeDasharray={`${clockedLen} ${circ - clockedLen}`}
                transform="rotate(-90 78 78)"
              />
            ) : null}
            {openLen > 0 ? (
              <circle
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke="#ddb878"
                strokeWidth="14"
                strokeDasharray={`${openLen} ${circ - openLen}`}
                strokeDashoffset={-clockedLen}
                transform="rotate(-90 78 78)"
              />
            ) : null}
          </svg>
          <div className={styles.donutSmallCenter}>
            <strong data-compact={labelText.length > 6 ? '1' : undefined}>{labelText}</strong>
            <span>de 168 h</span>
          </div>
        </div>
      </div>

      <div className={styles.legend}>
        <div>
          <span><i className={styles.dot} style={{ background: '#ebe6dc' }} />Con horario</span>
          <b data-minutes={clocked}>{formatMinutes(clocked)}</b>
        </div>
        <div>
          <span><i className={styles.dot} style={{ background: '#ddb878' }} />Flexible</span>
          <b data-minutes={open}>{formatMinutes(open)}</b>
        </div>
        <div>
          <span><i className={styles.dot} style={{ background: '#3a404d' }} />Sin describir</span>
          <b data-minutes={quiet}>{formatMinutes(quiet)}</b>
        </div>
      </div>
    </section>
  );
}

function HourMap({
  activities,
  projection,
  focusDay,
  onFocus,
}: {
  activities: Activity[];
  projection: AgendaProjection;
  focusDay: number;
  onFocus: (day: number) => void;
}) {
  return (
    <section className={styles.widget} aria-label="Mapa horario">
      <h2 className={styles.widgetHead}>Mapa horario</h2>
      <div className={styles.map}>
        {projection.days.map((day) => (
          <button
            key={day.day}
            type="button"
            aria-pressed={day.day === focusDay}
            aria-label={DAY_LABEL[day.day]}
            onClick={() => onFocus(day.day)}
          >
            <b>{DAY_SHORT[day.day]}</b>
            {day.clock.map((row) => {
              const owner = activityOwner(activities, row.activityId);
              return (
                <i
                  key={row.key}
                  style={{
                    top: `${18 + (row.order / 1440) * 78}%`,
                    height: `${Math.max(3, (row.minutes / 1440) * 78)}%`,
                    background: typeColor(owner?.type ?? 'other'),
                  }}
                />
              );
            })}
          </button>
        ))}
      </div>
    </section>
  );
}

function PendingList({
  projection,
  freeSessions,
  onRow,
  onAdd,
  dated,
}: {
  projection: AgendaProjection;
  freeSessions: { id: string; name: string; minutes: number; type: ActivityType }[];
  onRow: (row: AgendaRow) => void;
  onAdd: () => void;
  dated: boolean;
}) {
  const count = projection.pendingCounts.reduce((sum, row) => sum + (row.sessionCount ?? 0), 0);
  if (count === 0 && projection.weeklyHours.length === 0) return null;

  // Group pending sessions by activity name+minutes so 2 Gimnasio sessions read cleanly as one item
  const groupedFree = new Map<
    string,
    { first: { id: string; name: string; minutes: number; type: ActivityType }; count: number }
  >();
  for (const session of freeSessions) {
    const key = `${session.name}:${session.minutes}:${session.type}`;
    const existing = groupedFree.get(key);
    if (existing) existing.count += 1;
    else groupedFree.set(key, { first: session, count: 1 });
  }

  return (
    <section className={styles.widget} aria-label="Por organizar">
      <div className={styles.sectionLabel} style={{ margin: 0 }}>
        <h2>Por organizar</h2>
        <b>{count > 0 ? (count === 1 ? '1 sesión' : `${count} sesiones`) : `${projection.weeklyHours.length} flexibles`}</b>
      </div>

      {count > 0 ? (
        <ul className={styles.pending}>
          {(dated ? [...groupedFree.values()] : []).map(({ first, count: groupCount }) => (
            <li key={first.id}>
              <button
                type="button"
                onClick={() =>
                  onRow({
                    key: first.id,
                    activityId: first.id,
                    name: first.name,
                    sourceId: first.id,
                    bucket: 'week-count',
                    minutes: first.minutes,
                    label: formatMinutes(first.minutes),
                    detail: 'Sin día',
                    day: null,
                    piece: 'whole',
                    order: 0,
                    canSetClock: true,
                  })
                }
              >
                <span style={{ color: typeColor(first.type), display: 'inline-flex' }}>
                  <TypeMark type={first.type} size={17} />
                </span>
                <span className={styles.name}>
                  {first.name}
                  <small style={{ display: 'block', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    {groupCount === 1
                      ? `1 sesión de ${formatMinutes(first.minutes)}`
                      : `${groupCount} sesiones de ${formatMinutes(first.minutes)}`}
                  </small>
                </span>
                <span className={styles.meta} style={{ color: 'var(--mk-gold)' }}>
                  Organizar
                </span>
              </button>
            </li>
          ))}
          {!dated
            ? projection.pendingCounts.map((row) => (
                <li key={row.key}>
                  <button type="button" onClick={() => onRow(row)}>
                    <span />
                    <span className={styles.name}>{labelOf(row.name)}</span>
                    <span className={styles.meta}>{row.label}</span>
                  </button>
                </li>
              ))
            : null}
        </ul>
      ) : null}

      {projection.weeklyHours.length > 0 ? (
        <>
          {count > 0 ? <p className={styles.pendingDivider}>Duración semanal</p> : null}
          <ul className={styles.pending}>
            {projection.weeklyHours.map((row) => (
              <li key={row.key}>
                <button type="button" onClick={() => onRow(row)}>
                  <span />
                  <span className={styles.name}>{row.name}</span>
                  <span className={styles.meta}>{formatMinutes(row.minutes)} semanales</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Button variant="secondary" block onClick={onAdd}>
        Añadir actividad
      </Button>
    </section>
  );
}

export function WeekSkeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Cargando tu semana">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
