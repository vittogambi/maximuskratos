'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, PanelRight, Plus, SlidersHorizontal } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { WeekPlanPanel } from './WeekPlanPanel';
import { WeekLivedView } from './WeekLivedView';
import { LivingDateStrip } from '@/features/week/calendar/LivingDateStrip';
import {
  fetchCalendarSummary,
  monthGridBoundsFor,
  weekBoundsFor,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { freeGaps, type AgendaProjection, type AgendaRow } from '@/lib/life/agenda';
import { blocksOnDay } from '@/lib/life/blocks';
import { TYPE_LABEL } from '@/lib/life/catalog';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ActivityType } from '@/lib/life/model';
import { formatMinutes, scheduleContribution } from '@/lib/life/time';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { civilRangeLabel, isoFromWeekday, longCivilDay } from '@/lib/life/life-week';
import { emptyDayMessage, pastEmptyWeekNotice } from './plan-day';
import styles from './WeekLive.module.css';

function gridDotClass(category: string): string {
  switch (category) {
    case 'sport':
    case 'salud_fisica':
      return styles.hdrDotGreen;
    case 'sleep':
    case 'mentalidad':
      return styles.hdrDotViolet;
    case 'finanzas':
    case 'plan':
    case 'food':
      return styles.hdrDotGold;
    case 'social':
    case 'relaciones':
      return styles.hdrDotRose;
    default:
      return styles.hdrDotBlue;
  }
}

function buildGridDayAria(iso: string, todayIso: string, summary?: DayActivitySummaryDto): string {
  const base = longCivilDay(iso);
  const rel = iso === todayIso ? 'Hoy' : iso > todayIso ? 'Fecha futura' : 'Fecha pasada';
  if (!summary) return `${base}, ${rel}`;
  const parts: string[] = [base, rel];
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (summary.plannedCount > 0) parts.push(count(summary.plannedCount, 'prevista', 'previstas'));
  if (summary.canRecord) {
    if (summary.completedCount > 0) parts.push(count(summary.completedCount, 'realizada', 'realizadas'));
    if (summary.partialCount > 0) parts.push(count(summary.partialCount, 'parcial', 'parciales'));
    if (summary.skippedCount > 0) parts.push(count(summary.skippedCount, 'no realizada', 'no realizadas'));
    if (summary.notApplicableCount > 0) parts.push(count(summary.notApplicableCount, 'no correspondía', 'no correspondían'));
    if (summary.unrecordedCount > 0) parts.push(`${summary.unrecordedCount} sin registro`);
  }
  return parts.join(', ');
}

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
  if (day <= 1) return [1, 2, 3];
  if (day >= 7) return [5, 6, 7];
  return [day - 1, day, day + 1];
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
    detail:
      row.detail && row.detail !== 'Horario previsto' && row.detail !== formatMinutes(row.minutes)
        ? row.detail
        : '',
    badge: formatMinutes(row.minutes),
  };
}

function clockText(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function monthYearLabel(iso: string): string {
  if (!iso) return 'Tu agenda';
  const year = iso.slice(0, 4);
  const monthIdx = Number(iso.slice(5, 7)) - 1;
  return `${MONTHS_FULL[monthIdx] ?? ''} ${year}`.trim();
}

function weekRangeHeadline(weekStart: string, todayIso: string): string {
  if (!weekStart) return 'Esta semana';
  return civilRangeLabel(weekStart, isoFromWeekday(weekStart, 7), todayIso || weekStart);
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
  viewingCurrent = true,
  absent,
  readOnly,
  weekStart,
  today,
  routineEffectiveFrom = null,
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
  onPickEmptySlot,
  onShiftWeek,
  planPanelNode,
  freeSessions,
}: {
  scope: 'habitual' | 'dated';
  viewingCurrent?: boolean;
  absent: boolean;
  readOnly: boolean;
  weekStart: string;
  today: string;
  routineEffectiveFrom?: string | null;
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
  onGap?: (day: number, minute: number, gapMinutes: number) => void;
  onPickEmptySlot?: (day: number, minute: number) => void;
  onShiftWeek?: (delta: number) => void;
  planPanelNode?: React.ReactNode;
  freeSessions: { id: string; name: string; minutes: number; type: ActivityType }[];
}) {
  const [now, setNow] = useState<number | null>(typeof nowMinutes === 'number' ? nowMinutes : null);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [weekMode, setWeekMode] = useState<'organized' | 'lived'>('organized');
  const [panelOpen, setPanelOpen] = useState<boolean>(true);
  const [panelDrawerOpen, setPanelDrawerOpen] = useState<boolean>(false);
  const viewMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('mk_week_panel_open');
      if (saved === '1') setPanelOpen(true);
      else if (saved === '0') setPanelOpen(false);
      else setPanelOpen(window.innerWidth >= 1340);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const togglePanel = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1340) {
      setPanelDrawerOpen((v) => !v);
      return;
    }
    setPanelOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('mk_week_panel_open', next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const [legendOpen, setLegendOpen] = useState(false);

  useEffect(() => {
    if (scope === 'habitual') setWeekMode('organized');
  }, [scope]);
  const days = period === 'week' ? [...WEEKDAYS] : period === 'span' ? surrounding(focusDay) : [focusDay];
  const focusIso = weekStart ? isoFromWeekday(weekStart, focusDay) : '';
  const todayInView = scope === 'dated' && days.some((day) => weekStart && isoFromWeekday(weekStart, day) === today);
  const showNow = todayInView && typeof nowMinutes === 'number';

  useEffect(() => {
    setNow(showNow ? nowMinutes ?? null : null);
  }, [showNow, nowMinutes]);

  const spanStart = weekStart ? isoFromWeekday(weekStart, days[0] ?? focusDay) : '';
  const spanEnd = weekStart ? isoFromWeekday(weekStart, days[days.length - 1] ?? focusDay) : '';
  const title =
    presentation === 'summary' || period === 'week'
      ? weekRangeHeadline(weekStart, today)
      : period === 'span'
        ? civilRangeLabel(spanStart, spanEnd, today || weekStart)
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

  const unifiedGridMode = Boolean(
    scope === 'dated' && weekMode === 'organized' && presentation === 'grid' && period === 'week',
  );
  const showSidePanelInline = !unifiedGridMode || panelOpen;

  const contextContent = (
    <>
      {planPanelNode ? planPanelNode : null}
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
        weekStart={weekStart}
        selectedDayIso={weekStart ? isoFromWeekday(weekStart, focusDay) : ''}
        timeAnalysisNode={<WeekFigures projection={projection} />}
      />
      {!(period === 'week' && presentation === 'grid') && !(scope === 'dated' && weekMode === 'lived') ? (
        <HourMap activities={activities} projection={projection} focusDay={focusDay} onFocus={onFocusDay} />
      ) : null}
    </>
  );

  return (
    <div className={`${styles.frame} ${unifiedGridMode ? styles.frameWide : ''} ${unifiedGridMode && !showSidePanelInline ? styles.framePanelClosed : ''}`}>
      <header className={styles.head}>
        <div className={styles.topRow}>
          <div className={styles.titleBlock}>
            {period === 'week' ? null : <p className={styles.monthKicker}>{monthYearLabel(focusIso || weekStart)}</p>}
            <h1 className={styles.title}>{title}</h1>
            <p className={`${styles.sub} ${styles.subDesktopOnly}`}>
              {scope === 'habitual'
                ? 'Rutina habitual. Los cambios aquí actualizan lo que se repite cada semana.'
                : weekMode === 'lived'
                  ? 'Lo que registraste y reflexionaste en estas fechas.'
                  : absent
                    ? 'Los cambios se aplican solo a esta semana.'
                    : 'Organiza fechas concretas sin alterar tu rutina habitual.'}
            </p>
          </div>
          <div className={styles.headActions}>
            {scope === 'dated' && !unifiedGridMode && selectedIso !== today ? (
              <button
                type="button"
                className={styles.compactTodayBtn}
                onClick={() => handleSelectCalendarIso(today)}
              >
                Hoy
              </button>
            ) : null}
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
          <div className={styles.leftControls}>
            <div className={styles.scope} role="tablist" aria-label="Alcance">
              <button type="button" role="tab" aria-selected={scope === 'dated'} onClick={() => onScope('dated')}>
                Calendario
              </button>
              <button type="button" role="tab" aria-selected={scope === 'habitual'} onClick={() => onScope('habitual')}>
                Rutina habitual
              </button>
            </div>
          </div>

          <div className={styles.switchers}>
            {unifiedGridMode ? (
              <div className={styles.inlineNavGroup} aria-label="Navegación de semana">
                {onShiftWeek ? (
                  <button
                    type="button"
                    className={styles.compactNavBtn}
                    aria-label="Semana anterior"
                    onClick={() => onShiftWeek(-1)}
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`${styles.compactTodayBtn} ${selectedIso === today ? styles.compactTodayActive : ''}`}
                  onClick={() => handleSelectCalendarIso(today)}
                >
                  Hoy
                </button>
                {onShiftWeek ? (
                  <button
                    type="button"
                    className={styles.compactNavBtn}
                    aria-label="Semana siguiente"
                    onClick={() => onShiftWeek(1)}
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`${styles.compactMonthBtn} ${calView === 'month' ? styles.viewMenuToggleOpen : ''}`}
                  aria-pressed={calView === 'month'}
                  aria-label={calView === 'month' ? 'Ocultar mes' : 'Ver mes'}
                  onClick={() => setCalView((v) => (v === 'month' ? 'week' : 'month'))}
                >
                  <CalendarDays size={14} aria-hidden="true" />
                  <span>Mes</span>
                </button>
              </div>
            ) : null}

            <div className={styles.viewMenuWrap}>
              <button
                ref={viewMenuBtnRef}
                type="button"
                className={`${styles.viewMenuToggle} ${viewMenuOpen || weekMode === 'lived' ? styles.viewMenuToggleOpen : ''}`}
                aria-expanded={viewMenuOpen}
                aria-haspopup="dialog"
                aria-label={weekMode === 'lived' ? 'Mostrar: Registros y reflexiones' : 'Mostrar: Actividades'}
                onClick={() => setViewMenuOpen(true)}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>Mostrar</span>
              </button>
            </div>

            {unifiedGridMode ? (
              <>
                <button
                  type="button"
                  className={`${styles.panelToggleBtn} ${legendOpen ? styles.viewMenuToggleOpen : ''}`}
                  aria-expanded={legendOpen}
                  aria-label="Ver leyenda de marcadores del calendario"
                  onClick={() => setLegendOpen((v) => !v)}
                >
                  <span>Marcadores</span>
                </button>
                <button
                  ref={panelBtnRef}
                  type="button"
                  className={`${styles.panelToggleBtn} ${panelOpen || panelDrawerOpen ? styles.viewMenuToggleOpen : ''}`}
                  aria-expanded={panelOpen || panelDrawerOpen}
                  aria-label="Panel contextual de planes y tiempo"
                  onClick={togglePanel}
                >
                  <PanelRight size={14} aria-hidden="true" />
                  <span>Panel</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {scope === 'dated' && (!unifiedGridMode || calView === 'month') ? (
          <div className={styles.dateNav}>
            <LivingDateStrip
              todayIso={today}
              selectedDate={selectedIso}
              onSelectDate={(iso) => {
                handleSelectCalendarIso(iso);
                if (unifiedGridMode && calView === 'month') setCalView('week');
              }}
              summaries={calSummaries}
              layoutContext="week-surface"
              viewMode={calView}
              onViewModeChange={setCalView}
              showMonthToggle={false}
              showLegend={false}
              density="compact"
            />
          </div>
        ) : scope === 'habitual' && period !== 'week' && presentation !== 'summary' ? (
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

        {/* Stable 3-column primary view bar: Día (24h timeline) | Agenda (list) | Semana (7-day map / desktop grid) */}
        {!(scope === 'dated' && weekMode === 'lived') ? (
          <div className={styles.mobileViewBar} role="tablist" aria-label="Vista del calendario">
            <button
              type="button"
              role="tab"
              aria-selected={period === 'day' && presentation === 'grid'}
              onClick={() => {
                onPeriod('day');
                onPresentation('grid');
              }}
            >
              Día
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={period === 'day' && presentation === 'list'}
              onClick={() => {
                onPeriod('day');
                onPresentation('list');
              }}
            >
              Agenda
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={period === 'week'}
              onClick={() => {
                onPeriod('week');
                onPresentation('grid');
              }}
            >
              Semana
            </button>
          </div>
        ) : null}

        {unifiedGridMode && legendOpen ? (
          <div
            role="region"
            aria-label="Leyenda de marcadores del calendario"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '8px 14px',
              padding: '10px 14px',
              marginTop: 6,
              borderRadius: 12,
              border: '1px solid rgba(244, 240, 232, 0.09)',
              background: '#14161a',
              fontSize: 12.5,
              color: 'var(--color-text-secondary)',
            }}
          >
            <span><b style={{ color: '#83abc9' }} aria-hidden="true">●</b> Prevista</span>
            <span><b style={{ color: '#80c5a5' }} aria-hidden="true">✓</b> Realizada</span>
            <span><b style={{ color: '#d9b87b' }} aria-hidden="true">◐</b> Parcial</span>
            <span><b style={{ color: '#92959d' }} aria-hidden="true">◌</b> Sin registro</span>
            <span><b style={{ color: '#c59a81' }} aria-hidden="true">−</b> No realizada</span>
            <span><b style={{ color: '#92959d' }} aria-hidden="true">⊘</b> No correspondía</span>
            <span><b style={{ color: '#d9b87b' }} aria-hidden="true">✦</b> Reflexión</span>
          </div>
        ) : null}

        <BottomSheet
          open={viewMenuOpen}
          onOpenChange={setViewMenuOpen}
          finalFocus={viewMenuBtnRef}
          title="Qué mostrar"
        >
          <div style={{ display: 'grid', gap: 16 }}>
            {scope === 'dated' ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <span className={styles.viewPopoverLabel}>Contenido</span>
                <div className={styles.segGroup} role="group" aria-label="Contenido de la semana" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    aria-pressed={weekMode === 'organized'}
                    onClick={() => {
                      setWeekMode('organized');
                      setViewMenuOpen(false);
                    }}
                  >
                    Actividades
                  </button>
                  <button
                    type="button"
                    aria-pressed={weekMode === 'lived'}
                    onClick={() => {
                      setWeekMode('lived');
                      setViewMenuOpen(false);
                    }}
                  >
                    Registros y reflexiones
                  </button>
                </div>
              </div>
            ) : null}
            <div style={{ display: 'grid', gap: 8 }}>
              <span className={styles.viewPopoverLabel}>Otras vistas</span>
              <div className={styles.segGroup} role="group" aria-label="Otras vistas" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <button
                  type="button"
                  aria-pressed={period === 'span'}
                  onClick={() => {
                    setWeekMode('organized');
                    onPeriod('span');
                    onPresentation('list');
                    setViewMenuOpen(false);
                  }}
                >
                  Tres días
                </button>
                <button
                  type="button"
                  aria-pressed={presentation === 'summary'}
                  onClick={() => {
                    setWeekMode('organized');
                    onPeriod('week');
                    onPresentation('summary');
                    setViewMenuOpen(false);
                  }}
                >
                  Distribución del tiempo
                </button>
              </div>
            </div>
          </div>
        </BottomSheet>

        {absent && scope === 'dated' && weekMode !== 'lived' ? (
          <div className={styles.previewBar}>
            <div>
              <p className={styles.previewBarTitle}>Estás viendo tu rutina habitual</p>
              <p>Aplica tu rutina para organizar esta semana. Los cambios se aplican solo a estas fechas.</p>
            </div>
            {onPrepare ? (
              <Button
                className={styles.previewAction}
                variant="primary"
                loading={pendingControl === 'open'}
                disabled={pendingControl !== null && pendingControl !== 'open'}
                onClick={onPrepare}
              >
                Aplicar rutina
              </Button>
            ) : null}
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

        <div key={`${period}-${presentation}-${weekMode}`}>
          {scope === 'dated' && weekMode === 'lived' ? (
            <WeekLivedView weekStart={weekStart} focusDay={focusDay} period={period} />
          ) : presentation === 'summary' ? (
            <WeekSummaryView activities={activities} projection={projection} scope={scope} />
          ) : presentation === 'grid' ? (
            <>
              <TimeGrid
                days={days}
                weekStart={weekStart}
                todayIso={today}
                focusDay={focusDay}
                activities={activities}
                includeCarried={absent}
                projection={projection}
                summaries={scope === 'dated' ? calSummaries : undefined}
                now={showNow ? now : null}
                canDrag={Boolean(scope === 'dated' && weekMode === 'organized' && !readOnly && !absent && onProposeMove)}
                onFocus={onFocusDay}
                onRow={onRow}
                onProposeMove={onProposeMove}
                onPickEmptySlot={
                  scope === 'dated' && weekMode === 'organized' && !readOnly && !absent ? onPickEmptySlot : undefined
                }
              />
              {days.length > 1 ? (
                <div className={styles.gridFallback}>
                  <MobileWeekMap
                    weekStart={weekStart}
                    todayIso={today}
                    absent={absent}
                    routineEffectiveFrom={routineEffectiveFrom}
                    focusDay={focusDay}
                    activities={activities}
                    includeCarried={absent}
                    onPickDay={onFocusDay}
                  />
                  <DayList
                    day={focusDay}
                    weekStart={weekStart}
                    today={today}
                    absent={absent}
                    routineEffectiveFrom={routineEffectiveFrom}
                    projection={projection}
                    activities={activities}
                    now={weekStart && isoFromWeekday(weekStart, focusDay) === today ? now : null}
                    showHeading
                    onRow={onRow}
                    onGap={readOnly || absent ? undefined : onGap}
                  />
                  <Button
                    variant="secondary"
                    block
                    onClick={() => {
                      onPeriod('day');
                      onPresentation('grid');
                    }}
                  >
                    Ver por horas
                  </Button>
                  <FreeSessionList
                    sessions={freeSessions}
                    onOpen={(id) => {
                      const free = freeSessions.find((item) => item.id === id);
                      if (!free) return;
                      onRow({
                        key: free.id,
                        activityId: free.id,
                        name: free.name,
                        sourceId: free.id,
                        bucket: 'week-count',
                        minutes: free.minutes,
                        label: formatMinutes(free.minutes),
                        detail: 'Sin día',
                        day: null,
                        piece: 'whole',
                        order: 0,
                        canSetClock: true,
                      });
                    }}
                  />
                  <Link href={`/semana/revision?semana=${encodeURIComponent(weekStart)}`} className={styles.mobileReviewLink}>
                    <span>Revisar la semana</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              ) : null}
            </>
          ) : (
            <div className={period === 'span' ? styles.columns : undefined} data-count={days.length}>
              {days.map((day) => (
                <DayList
                  key={day}
                  day={day}
                  weekStart={weekStart}
                  today={today}
                  absent={absent}
                  routineEffectiveFrom={routineEffectiveFrom}
                  projection={projection}
                  activities={activities}
                  now={weekStart && isoFromWeekday(weekStart, day) === today ? now : null}
                  showHeading={period !== 'day'}
                  onRow={onRow}
                  onGap={readOnly || absent ? undefined : onGap}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {showSidePanelInline ? (
        <aside className={styles.context} aria-label="Contexto de la semana">
          {contextContent}
        </aside>
      ) : null}

      <BottomSheet
        open={panelDrawerOpen}
        onOpenChange={setPanelDrawerOpen}
        finalFocus={panelBtnRef}
        title="Contexto de tu semana"
        description="Acciones de tus planes, revisión y análisis opcional."
      >
        <div style={{ display: 'grid', gap: 14 }}>
          {contextContent}
        </div>
      </BottomSheet>
    </div>
  );
}

function activityOwner(activities: Activity[], id: string): Activity | undefined {
  return activities.find((row) => row.id === id);
}

function DayList({
  day,
  weekStart,
  today,
  absent = false,
  routineEffectiveFrom = null,
  projection,
  activities,
  now,
  showHeading = false,
  onRow,
  onGap,
}: {
  day: number;
  weekStart: string;
  today?: string;
  absent?: boolean;
  routineEffectiveFrom?: string | null;
  projection: AgendaProjection;
  activities: Activity[];
  now: number | null;
  showHeading?: boolean;
  onRow: (row: AgendaRow) => void;
  onGap?: (day: number, minute: number, gapMinutes: number) => void;
}) {
  const slice = projection.days[day - 1];
  if (!slice) return null;
  const clock = slice.clock;
  const open = slice.open;
  const dayIso = weekStart ? isoFromWeekday(weekStart, day) : '';
  const emptyDayNote = emptyDayMessage({
    dayIso,
    dayLabelLower: DAY_LABEL[day].toLowerCase(),
    todayIso: today,
    absent,
    routineEffectiveFrom,
  });
  let marked = false;

  return (
    <section aria-label={DAY_LABEL[day]}>
      {showHeading ? (
        <h3 className={styles.dayHeading}>
          {DAY_LABEL[day]} {weekStart ? isoFromWeekday(weekStart, day).slice(8) : ''}
        </h3>
      ) : null}

      {clock.length > 0 ? (() => {
        const activeKeys = new Set(
          now !== null
            ? clock.filter((r) => now >= r.order && now < r.order + r.minutes).map((r) => r.key)
            : [],
        );
        const hasActiveNow = activeKeys.size > 0;
        const gaps = freeGaps(clock);
        const dayOpen = !today || !dayIso || dayIso >= today;
        const ordered = [...clock].sort((a, b) => a.order - b.order || a.minutes - b.minutes);
        const timeline: Array<
          | { at: number; kind: 'row'; row: (typeof ordered)[number] }
          | { at: number; kind: 'gap'; start: number; minutes: number }
        > = [
          ...ordered.map((row) => ({ at: row.order, kind: 'row' as const, row })),
          ...gaps.map((gap) => ({ at: gap.start, kind: 'gap' as const, start: gap.start, minutes: gap.minutes })),
        ];
        timeline.sort((a, b) => a.at - b.at || (a.kind === 'row' ? -1 : 1));
        return (
          <ul className={styles.list}>
            {timeline.map((entry) => {
              if (entry.kind === 'gap') {
                if (!onGap || !dayOpen) return null;
                return (
                  <li key={`gap-${entry.start}`}>
                    <div className={styles.gap}>
                      <button type="button" onClick={() => onGap(day, entry.start, entry.minutes)}>
                        <span>{clockText(entry.start)}</span>
                        <span>Agendar sesión aquí</span>
                      </button>
                    </div>
                  </li>
                );
              }
              const row = entry.row;
              const text = rowText(row);
              const owner = activityOwner(activities, row.activityId);
              const type = owner?.type ?? 'other';
              const color = typeColor(type);
              const isInProgress = activeKeys.has(row.key);
              const showNowLine = !hasActiveNow && now !== null && !marked && now < row.order && row.order > 0;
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
                      className={`${styles.row} ${isInProgress ? styles.rowActiveNow : ''}`}
                      onClick={() => onRow(row)}
                      aria-label={`${text.title}, ${text.start} a ${text.end}, ${text.badge}${text.detail ? `, ${text.detail}` : ''}`}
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
                        {text.detail ? <span className={styles.rowDetail}>{text.detail}</span> : null}
                      </span>
                      <span className={styles.meta}>
                        {text.badge}
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
            {!hasActiveNow && now !== null && !marked ? <li><Now /></li> : null}
          </ul>
        );
      })() : (
        <div className={styles.banner}>
          <p>{emptyDayNote}</p>
        </div>
      )}

      {open.length > 0 ? (
        <div style={{ marginTop: '14px' }}>
          <div className={styles.sectionLabel}>
            <h2>Sin horario fijo</h2>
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
                    <span className={styles.meta}>{row.minutes > 0 ? formatMinutes(row.minutes) : 'Sin duración definida'}</span>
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
  todayIso,
  focusDay,
  activities,
  includeCarried = true,
  projection,
  summaries,
  now,
  canDrag = false,
  onFocus,
  onRow,
  onProposeMove,
  onPickEmptySlot,
}: {
  days: number[];
  weekStart: string;
  todayIso: string;
  focusDay: number;
  activities: Activity[];
  includeCarried?: boolean;
  projection: AgendaProjection;
  summaries?: Record<string, DayActivitySummaryDto>;
  now: number | null;
  canDrag?: boolean;
  onFocus: (day: number) => void;
  onRow: (row: AgendaRow) => void;
  onProposeMove?: (proposal: DragMoveProposal) => void;
  onPickEmptySlot?: (day: number, minute: number) => void;
}) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoScrolledWeekRef = useRef<string | null>(null);
  const trackRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const suppressNextClickRef = useRef(false);
  const autoscrollRafRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const slotPointerRef = useRef<{ x: number; y: number; day: number } | null>(null);
  const [hoverSlot, setHoverSlot] = useState<{ day: number; minute: number } | null>(null);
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

  const stopAutoscroll = () => {
    if (autoscrollRafRef.current !== null) {
      cancelAnimationFrame(autoscrollRafRef.current);
      autoscrollRafRef.current = null;
    }
  };

  const cancelDrag = () => {
    stopAutoscroll();
    lastPointerRef.current = null;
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

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const fit = () => {
      const tabs = document.querySelector('.mk-bottom-tabs');
      const tabbar = tabs instanceof HTMLElement && getComputedStyle(tabs).display !== 'none'
        ? Math.round(tabs.getBoundingClientRect().height)
        : 0;
      const viewH = Math.round(window.visualViewport?.height ?? window.innerHeight);
      const top = Math.max(0, scroller.getBoundingClientRect().top);
      const remaining = Math.round(viewH - top - tabbar - 12);
      const next = Math.max(240, remaining);
      const prev = parseInt(scroller.style.height || '0', 10);
      if (Math.abs(next - prev) >= 2) {
        scroller.style.height = `${next}px`;
      }
    };
    fit();
    let frame2 = 0;
    const frame1 = window.requestAnimationFrame(() => {
      fit();
      frame2 = window.requestAnimationFrame(fit);
    });
    const observer = new ResizeObserver(fit);
    observer.observe(document.documentElement);
    if (scroller.parentElement) observer.observe(scroller.parentElement);
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    return () => {
      window.cancelAnimationFrame(frame1);
      window.cancelAnimationFrame(frame2);
      observer.disconnect();
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
    };
  }, [weekStart, days]);

  // Smart one-shot initial scroll near first relevant daytime activity or current hour (all 24h remain consultable)
  useEffect(() => {
    const key = `${weekStart}:${days.join(',')}`;
    if (autoScrolledWeekRef.current === key) return;
    const scroller = scrollRef.current;
    const grid = scroller?.querySelector(`.${styles.grid24}`) as HTMLElement | null;
    if (!scroller || !grid) return;
    let cancelled = false;
    const stop = () => {
      cancelled = true;
      autoScrolledWeekRef.current = key;
    };
    scroller.addEventListener('wheel', stop, { passive: true });
    scroller.addEventListener('touchstart', stop, { passive: true });
    const place = () => {
      if (cancelled || autoScrolledWeekRef.current === key) return;
      if (scroller.clientHeight <= 0 || grid.clientHeight <= 0) return;
      const todayInView = days.some((day) => weekStart && isoFromWeekday(weekStart, day) === todayIso);
      if (todayInView && now === null) return;
      autoScrolledWeekRef.current = key;
      let firstDaytimeMin = Infinity;
      for (const day of days) {
        for (const block of blocksOnDay(activities, day)) {
          const kind = block.activity.type as string;
          if (kind === 'sleep' || kind === 'rest') continue;
          if (block.span.start >= 300 && block.span.start < firstDaytimeMin) firstDaytimeMin = block.span.start;
        }
      }
      const rawAnchor = todayInView && now !== null
        ? Math.max(0, now - 30)
        : Number.isFinite(firstDaytimeMin)
          ? firstDaytimeMin
          : 7 * 60;
      const anchorMin = Math.floor(rawAnchor / 60) * 60;
      const pxPerMin = grid.clientHeight / 1440;
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const hourTop = Math.round(anchorMin * pxPerMin);
      scroller.scrollTop = Math.min(max, Math.max(0, hourTop - 10));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(scroller);
    observer.observe(grid);
    return () => {
      observer.disconnect();
      scroller.removeEventListener('wheel', stop);
      scroller.removeEventListener('touchstart', stop);
    };
  }, [weekStart, days, activities, now, todayIso]);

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
      stopAutoscroll();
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

  const ensureAutoscroll = () => {
    if (autoscrollRafRef.current !== null) return;
    const step = () => {
      const info = pendingDragRef.current;
      const ptr = lastPointerRef.current;
      const scroller = scrollRef.current;
      if (!info || !info.active || !ptr || !scroller) {
        autoscrollRafRef.current = null;
        return;
      }
      const rect = scroller.getBoundingClientRect();
      const zone = 54;
      let delta = 0;
      if (ptr.y < rect.top + zone) {
        delta = -Math.max(3, Math.round(((rect.top + zone - ptr.y) / zone) * 10));
      } else if (ptr.y > rect.bottom - zone) {
        delta = Math.max(3, Math.round(((ptr.y - (rect.bottom - zone)) / zone) * 10));
      }
      if (delta !== 0) {
        const before = scroller.scrollTop;
        scroller.scrollTop += delta;
        if (scroller.scrollTop !== before) {
          const target = computeTarget(ptr.x, ptr.y, info.minutes, info.fromDay);
          setDragState({
            sourceId: info.sourceId,
            label: info.label,
            fromDay: info.fromDay,
            fromStart: info.fromStart,
            minutes: info.minutes,
            toDay: target.toDay,
            toStart: target.toStart,
          });
        }
      }
      autoscrollRafRef.current = requestAnimationFrame(step);
    };
    autoscrollRafRef.current = requestAnimationFrame(step);
  };

  const legendTypes = new Map<ActivityType, string>();
  for (const day of days) {
    for (const block of blocksOnDay(activities, day)) {
      if (!legendTypes.has(block.activity.type)) {
        legendTypes.set(block.activity.type, TYPE_LABEL[block.activity.type] ?? block.activity.name);
      }
    }
  }

  const hours24 = Array.from({ length: 24 }, (_, h) => h);

  return (
    <div className={styles.gridCard} data-cols={days.length}>
      {/* Unified Sticky Calendar Header Row (only in multi-day grid; 1-day view uses LivingDateStrip above) */}
      {days.length > 1 ? (
        <div className={styles.gridHeaderRow} style={{ ['--days' as string]: String(days.length) }}>
        <div className={styles.gridHeaderCorner} aria-hidden="true" />
        {days.map((day) => {
          const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
          const isToday = Boolean(iso && iso === todayIso);
          const isSelected = day === focusDay;
          const isFuture = Boolean(iso && iso > todayIso);
          const summary = iso && summaries ? summaries[iso] : undefined;
          const plannedDots = summary ? summary.plannedCategories.slice(0, 3) : [];
          const extraDots = summary ? Math.max(0, summary.plannedCategories.length - 3) : 0;
          const hasExecution =
            Boolean(summary && summary.canRecord && !isFuture) &&
            (summary!.completedCount > 0 ||
              summary!.partialCount > 0 ||
              summary!.skippedCount > 0 ||
              summary!.notApplicableCount > 0 ||
              summary!.unrecordedCount > 0 ||
              summary!.reflectionCount > 0);
          return (
            <button
              key={`hdr-${day}`}
              type="button"
              className={`${styles.gridDayHeaderBtn} ${isSelected ? styles.gridDayHeaderSelected : ''} ${isToday ? styles.gridDayHeaderToday : ''}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={iso ? buildGridDayAria(iso, todayIso, summary) : DAY_LABEL[day]}
              onClick={() => onFocus(day)}
            >
              <span className={styles.gridDayDow}>{DAY_SHORT[day]}</span>
              <strong className={styles.gridDayNum}>{iso ? Number(iso.slice(8)) : day}</strong>
              <span className={styles.gridDayMarks} aria-hidden="true">
                {plannedDots.map((cat, idx) => (
                  <i key={`${cat}-${idx}`} className={`${styles.hdrDot} ${gridDotClass(cat)}`} />
                ))}
                {extraDots > 0 ? <span className={styles.hdrExtra}>{`+${extraDots}`}</span> : null}
                {hasExecution && summary ? (
                  <>
                    {summary.completedCount > 0 ? <span className={styles.hdrDone}>✓</span> : null}
                    {summary.partialCount > 0 ? <span className={styles.hdrPartial}>◐</span> : null}
                    {summary.skippedCount > 0 ? <span className={styles.hdrMuted}>−</span> : null}
                    {summary.unrecordedCount > 0 ? <span className={styles.hdrMuted}>◌</span> : null}
                  </>
                ) : null}
              </span>
            </button>
          );
        })}
        </div>
      ) : null}

      {/* Scrollable 24-hour proportional canvas */}
      <div className={styles.gridScroll} ref={scrollRef} data-testid="week-time-grid">
        <div className={styles.grid24} style={{ ['--days' as string]: String(days.length) }}>
          <div className={styles.gutter24} aria-hidden="true">
            {hours24.map((hour) => (
              <span key={hour} className={styles.hour24} style={{ top: `${(hour / 24) * 100}%` }}>
                {String(hour).padStart(2, '0')}:00
              </span>
            ))}
          </div>

          {days.map((day) => {
            const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
            const dayBlocks = blocksOnDay(activities, day, { includeCarried });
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
              <div
                key={day}
                className={`${styles.track24} ${iso === todayIso ? styles.track24Today : ''} ${onPickEmptySlot ? styles.track24Interactive : ''}`}
                data-day-col={day}
                ref={(el) => {
                  if (el) trackRefs.current.set(day, el);
                  else trackRefs.current.delete(day);
                }}
                onPointerMove={
                  onPickEmptySlot
                    ? (e) => {
                        if (e.pointerType !== 'mouse' || dragState) return;
                        if ((e.target as HTMLElement).closest('button')) {
                          setHoverSlot((prev) => (prev ? null : prev));
                          return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height));
                        const minute = Math.min(23 * 60 + 30, Math.floor((ratio * 1440) / 30) * 30);
                        setHoverSlot((prev) =>
                          prev && prev.day === day && prev.minute === minute ? prev : { day, minute },
                        );
                      }
                    : undefined
                }
                onPointerLeave={
                  onPickEmptySlot
                    ? () => setHoverSlot((prev) => (prev?.day === day ? null : prev))
                    : undefined
                }
                onPointerDown={
                  onPickEmptySlot
                    ? (e) => {
                        if (e.button !== 0 && e.pointerType === 'mouse') return;
                        if ((e.target as HTMLElement).closest('button')) return;
                        slotPointerRef.current = { x: e.clientX, y: e.clientY, day };
                      }
                    : undefined
                }
                onPointerUp={
                  onPickEmptySlot
                    ? (e) => {
                        const start = slotPointerRef.current;
                        slotPointerRef.current = null;
                        if (!start || start.day !== day) return;
                        if ((e.target as HTMLElement).closest('button')) return;
                        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        if (rect.height <= 0) return;
                        const ratio = Math.min(0.999, Math.max(0, (e.clientY - rect.top) / rect.height));
                        const minute = Math.min(23 * 60 + 30, Math.floor((ratio * 1440) / 30) * 30);
                        onPickEmptySlot(day, minute);
                      }
                    : undefined
                }
              >
                {onPickEmptySlot && hoverSlot && hoverSlot.day === day && !dragState ? (
                  <div
                    className={styles.emptySlotHover}
                    style={{
                      top: `${(hoverSlot.minute / 1440) * 100}%`,
                      height: `${(30 / 1440) * 100}%`,
                    }}
                    aria-hidden="true"
                  >
                    <span className={styles.emptySlotHoverLabel}>{`${clockText(hoverSlot.minute)} · Agendar`}</span>
                  </div>
                ) : null}

                {now !== null && iso === todayIso ? (
                  <div
                    className={styles.nowBar24}
                    style={{ top: `${(now / 1440) * 100}%` }}
                    aria-hidden="true"
                  >
                    {days.length === 1 ? <span className={styles.nowPill24}>{clockText(now)}</span> : null}
                  </div>
                ) : null}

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
                      {`${DAY_SHORT[day]} ${iso ? Number(iso.slice(8)) : ''} · ${clockText(dragState.toStart)}`}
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
                      className={`${styles.block24} ${draggable ? styles.blockDraggable : ''} ${isBeingDragged ? styles.blockDragging : ''}`}
                      data-on={day === focusDay ? 'true' : 'false'}
                      data-session-id={match?.sourceId ?? undefined}
                      style={{
                        top: `${block.top}%`,
                        height: `${block.height}%`,
                        left: `calc(${left}% + 3px)`,
                        width: `calc(${width}% - 6px)`,
                        ['--block-accent' as string]: color,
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
                            lastPointerRef.current = { x: info.startX, y: info.startY };
                            ensureAutoscroll();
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
                        lastPointerRef.current = { x: e.clientX, y: e.clientY };
                        ensureAutoscroll();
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
                        stopAutoscroll();
                        lastPointerRef.current = null;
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
                      <span className={styles.block24Label} data-block-label="">
                        <span className={styles.block24Name}>{labelOf(match?.name ?? block.activity.name)}</span>
                        <span className={styles.block24Time}>
                          {block.span.end - block.span.start >= 120 ? (
                            <>
                              {clockText(block.span.start)}
                              <br />
                              {block.span.end >= 1440 ? '24:00' : clockText(block.span.end)}
                            </>
                          ) : (
                            `${clockText(block.span.start)}–${block.span.end >= 1440 ? '24:00' : clockText(block.span.end)}`
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.gridFooter}>
        <div className={styles.gridFooterLegend} role="group" aria-label="Leyenda de marcadores del calendario">
          <span><b style={{ color: '#83abc9' }} aria-hidden="true">●</b> Prevista</span>
          <span><b style={{ color: '#80c5a5' }} aria-hidden="true">✓</b> Realizada</span>
          <span><b style={{ color: '#d9b87b' }} aria-hidden="true">◐</b> Parcial</span>
          <span><b style={{ color: '#92959d' }} aria-hidden="true">◌</b> Sin registro</span>
          <details style={{ display: 'inline-block' }}>
            <summary style={{ cursor: 'pointer', color: '#ddb878', fontWeight: 600, listStyle: 'none' }}>
              Más marcadores
            </summary>
            <span style={{ display: 'inline-flex', gap: 10, marginLeft: 10, color: 'var(--color-text-secondary)' }}>
              <span><b style={{ color: '#c59a81' }} aria-hidden="true">−</b> No realizada</span>
              <span><b style={{ color: '#92959d' }} aria-hidden="true">⊘</b> No correspondía</span>
              <span><b style={{ color: '#d9b87b' }} aria-hidden="true">✦</b> Reflexión</span>
            </span>
          </details>
        </div>
        <span className={styles.gridFooterMeta}>
          {canDrag ? 'Arrastra o selecciona una sesión · ' : ''}24 horas consultables
        </span>
      </div>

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
        {formatMinutes(projection.clockedMinutes)} con horario fijo, {formatMinutes(projection.unscheduledMinutes)} sin hora fija y {formatMinutes(projection.undescribedMinutes)} sin información.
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

  return (
    <section className={styles.widget} aria-label="Distribución de la semana">
      <h2 className={styles.widgetHead}>Esta semana</h2>
      <div className={styles.donutRow}>
        <div className={styles.donutSmall}>
          <svg viewBox="0 0 156 156" role="img" aria-label={`${formatMinutes(clocked)} con horario fijo. ${formatMinutes(open)} sin hora fija. ${formatMinutes(quiet)} sin información.`}>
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
            <strong data-compact={formatMinutes(clocked).length > 6 ? '1' : undefined}>{formatMinutes(clocked)}</strong>
            <span>con horario fijo</span>
          </div>
        </div>
      </div>

      <div className={styles.legend}>
        <div>
          <span><i className={styles.dot} style={{ background: '#ebe6dc' }} />Con horario fijo</span>
          <b data-minutes={clocked}>{formatMinutes(clocked)}</b>
        </div>
        <div>
          <span><i className={styles.dot} style={{ background: '#ddb878' }} />Sin hora fija</span>
          <b data-minutes={open}>{formatMinutes(open)}</b>
        </div>
        <div>
          <span><i className={styles.dot} style={{ background: '#3a404d' }} />Sin información</span>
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

function MobileWeekMap({
  weekStart,
  todayIso,
  absent,
  routineEffectiveFrom,
  focusDay,
  activities,
  includeCarried,
  onPickDay,
}: {
  weekStart: string;
  todayIso: string;
  absent: boolean;
  routineEffectiveFrom: string | null;
  focusDay: number;
  activities: Activity[];
  includeCarried: boolean;
  onPickDay: (day: number) => void;
}) {
  const legendTypes = new Map<ActivityType, string>();
  const emptyDayIsos: string[] = [];
  for (const day of WEEKDAYS) {
    const dayBlocks = blocksOnDay(activities, day, { includeCarried });
    if (dayBlocks.length === 0 && weekStart) {
      emptyDayIsos.push(isoFromWeekday(weekStart, day));
    }
    for (const block of dayBlocks) {
      if (!legendTypes.has(block.activity.type)) legendTypes.set(block.activity.type, TYPE_LABEL[block.activity.type]);
    }
  }
  const pastNotice = pastEmptyWeekNotice({
    todayIso,
    absent,
    routineEffectiveFrom,
    emptyDayIsos,
  });
  return (
    <section className={styles.mobileWeekMap} aria-label="Mapa compacto de la semana" data-testid="mobile-week-map">
      <div className={styles.mobileMapCard}>
        <div className={styles.mobileMapHead}>
          <strong>Mapa de horarios</strong>
          <span>00 a 24 h</span>
        </div>
        <div className={styles.mobileMapCols}>
          <div className={`${styles.mobileMapColBtn} ${styles.mobileMapRail}`} aria-hidden="true">
            <span className={styles.mobileMapDow}>L</span>
            <span className={styles.mobileMapNum}>00</span>
            <span className={styles.mobileMapRailTrack}>
              <i style={{ top: '0%' }}>00</i>
              <i style={{ top: '25%' }}>06</i>
              <i style={{ top: '50%' }}>12</i>
              <i style={{ top: '75%' }}>18</i>
              <i style={{ top: '100%' }}>24</i>
            </span>
          </div>
          {WEEKDAYS.map((day) => {
            const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
            const dayBlocks = blocksOnDay(activities, day, { includeCarried });
            const isSelected = day === focusDay;
            const isToday = Boolean(iso && iso === todayIso);
            const pastEmpty = Boolean(iso && todayIso && iso < todayIso && dayBlocks.length === 0);
            const ariaSuffix =
              pastEmpty && pastNotice
                ? pastNotice.dayAriaSuffix
                : dayBlocks.length === 0
                  ? ', sin sesiones previstas'
                  : '';
            return (
              <button
                key={day}
                type="button"
                className={`${styles.mobileMapColBtn} ${isToday ? styles.mobileMapColToday : ''} ${isSelected ? styles.mobileMapColSelected : ''}`}
                aria-label={iso ? `${longCivilDay(iso)}${ariaSuffix}, ver detalle` : `${DAY_LABEL[day]}, ver detalle`}
                aria-current={isToday ? 'date' : undefined}
                onClick={() => onPickDay(day)}
              >
                <span className={styles.mobileMapDow}>{DAY_SHORT[day]}</span>
                <strong className={styles.mobileMapNum}>{iso ? Number(iso.slice(8)) : day}</strong>
                <span className={styles.mobileMapTrack} aria-hidden="true">
                  {dayBlocks.map((block, idx) => (
                    <i
                      key={`${block.activity.id}-${idx}`}
                      style={{
                        top: `${block.top}%`,
                        height: `${Math.max(2.2, block.height)}%`,
                        background: typeColor(block.activity.type),
                      }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <p className={styles.mobileMapHint}>Toca un día para ver su detalle.</p>
        {pastNotice ? (
          <p className={styles.mobileMapHint}>
            {pastNotice.message}
          </p>
        ) : null}
        {legendTypes.size > 0 ? (
          <ul className={styles.gridLegend} aria-label="Categorías del mapa">
            {[...legendTypes.entries()].map(([type, label]) => (
              <li key={type}>
                <i className={styles.dot} style={{ background: typeColor(type), marginRight: 0 }} />
                {label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

    </section>
  );
}

function FreeSessionList({
  sessions,
  onOpen,
}: {
  sessions: { id: string; name: string; minutes: number; type: ActivityType }[];
  onOpen: (id: string) => void;
}) {
  const [choices, setChoices] = useState<{ id: string; name: string; minutes: number }[] | null>(null);
  const groups = new Map<string, { id: string; name: string; minutes: number; type: ActivityType }[]>();
  for (const session of sessions) {
    const key = `${session.name}|${session.minutes}|${session.type}`;
    const list = groups.get(key) ?? [];
    list.push(session);
    groups.set(key, list);
  }
  if (sessions.length === 0) return null;
  return (
    <div className={styles.mobileMapCard}>
      <div className={styles.mobileMapHead}>
        <strong>{sessions.length === 1 ? '1 sesión sin agendar' : `${sessions.length} sesiones sin agendar`}</strong>
      </div>
      <ul className={styles.mobileMapFreeList}>
        {[...groups.values()].map((group) => {
          const first = group[0];
          const pending = group.length === 1 ? '1 pendiente' : `${group.length} pendientes`;
          return (
            <li key={first.id}>
              <button
                type="button"
                onClick={() => {
                  if (group.length === 1) onOpen(first.id);
                  else setChoices(group);
                }}
              >
                <span className={styles.name}>
                  {labelOf(first.name)}
                  <small style={{ display: 'block', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    {`${formatMinutes(first.minutes)} por sesión · ${pending}`}
                  </small>
                </span>
                <span className={styles.meta} style={{ color: 'var(--mk-gold)' }}>Organizar</span>
              </button>
            </li>
          );
        })}
      </ul>
      <BottomSheet
        open={choices !== null}
        onOpenChange={(open) => {
          if (!open) setChoices(null);
        }}
        title={choices ? labelOf(choices[0].name) : 'Elige la sesión'}
        description="Cada fila es una sesión distinta."
        actions={
          <Button variant="ghost" block onClick={() => setChoices(null)}>
            Cancelar
          </Button>
        }
      >
        <div style={{ display: 'grid', gap: 8 }}>
          {(choices ?? []).map((session, index) => (
            <Button
              key={session.id}
              variant="secondary"
              block
              onClick={() => {
                setChoices(null);
                onOpen(session.id);
              }}
            >
              {`Sesión ${index + 1}, ${formatMinutes(session.minutes)}`}
            </Button>
          ))}
        </div>
      </BottomSheet>
    </div>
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
