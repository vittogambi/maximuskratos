'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AgendaDay } from '@/lib/life/week-agenda';
import { formatDurationLabel, formatMinutesAsClock } from '@/lib/dates/calendar-clock';
import { computeWeekTimeDistribution } from '@/lib/dates/day-timeline';
import { Button } from '@/components/ui/Button';
import styles from './WeekTimeGrid.module.css';

const SHORT_DAYS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'] as const;
const DEFAULT_HOUR_START = 6; // 06:00
const HOUR_END = 24; // 24:00
const PX_PER_HOUR = 44;

function clockMin(clock: string): number {
  if (clock === '24:00') return 1440;
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
}

function minToClock(min: number): string {
  const capped = Math.max(0, Math.min(1440, min));
  if (capped === 1440) return '24:00';
  const h = Math.floor(capped / 60);
  const m = capped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function dayHeaderInfo(iso: string): { short: string; num: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return { short: SHORT_DAYS[dt.getUTCDay()], num: String(d) };
}

type BlockTone = 'commitment' | 'rest' | 'space_personal' | 'space_relational' | 'review' | 'action';

function toneForKind(kind: string, label: string): BlockTone {
  const u = kind.toUpperCase();
  if (u === 'REST' || u === 'DESCANSO') return 'rest';
  if (u === 'REVIEW') return 'review';
  if (u === 'SPACE_RELATIONAL') return 'space_relational';
  if (u === 'SPACE_PERSONAL' || u === 'SPACE') {
    if (/familia|pareja|amigos|cena|vínculo/i.test(label)) return 'space_relational';
    return 'space_personal';
  }
  if (u === 'ACTION') return 'action';
  return 'commitment';
}

function toneLabel(tone: BlockTone): string {
  switch (tone) {
    case 'rest':
      return 'Descanso';
    case 'review':
      return 'Revisión';
    case 'space_personal':
      return 'Espacio personal';
    case 'space_relational':
      return 'Relaciones';
    case 'action':
      return 'Acción';
    default:
      return 'Compromiso';
  }
}

function compactRange(start: string, end: string): string {
  const sh = start.endsWith(':00') ? start.slice(0, 2) : start;
  const eh = end.endsWith(':00') ? end.slice(0, 2) : end;
  return `${sh}–${eh} h`;
}

export type GridLaidOutBlock = {
  id: string;
  sourceId: string;
  day: string;
  label: string;
  kind: string;
  start: string;
  end: string;
  durationMin: number;
  fromBeforeGrid: boolean;
  overlapWith?: string[];
  tone: BlockTone;
  topPct: number;
  heightPct: number;
  col: number;
  cols: number;
};

function layoutDayBlocks(day: AgendaDay, hourStart: number): GridLaidOutBlock[] {
  const totalMin = (HOUR_END - hourStart) * 60;
  const raw = day.timed
    .map((item, idx) => {
      const origS = clockMin(item.start);
      const origE = clockMin(item.end);
      const s = Math.max(origS, hourStart * 60);
      const e = Math.min(origE, HOUR_END * 60);
      if (e <= s) return null;
      return {
        id: `${day.day}-${item.sourceId}-${idx}`,
        sourceId: item.sourceId,
        day: day.day,
        label: item.label,
        kind: item.kind,
        start: item.start,
        end: item.end,
        durationMin: origE - origS,
        visibleMin: e - s,
        fromBeforeGrid: origS < hourStart * 60,
        overlapWith: item.overlapWith,
        tone: toneForKind(item.kind, item.label),
        s,
        e,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.s - b.s || a.e - b.e);

  const out: GridLaidOutBlock[] = [];
  let cluster: typeof raw = [];
  let clusterEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const colEnds: number[] = [];
    const assigned = cluster.map((item) => {
      let col = colEnds.findIndex((end) => end <= item.s);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.e);
      } else {
        colEnds[col] = item.e;
      }
      return { ...item, col };
    });
    const cols = Math.max(1, colEnds.length);
    for (const a of assigned) {
      out.push({
        id: a.id,
        sourceId: a.sourceId,
        day: a.day,
        label: a.label,
        kind: a.kind,
        start: a.start,
        end: a.end,
        durationMin: a.durationMin,
        fromBeforeGrid: a.fromBeforeGrid,
        overlapWith: a.overlapWith,
        tone: a.tone,
        topPct: ((a.s - hourStart * 60) / totalMin) * 100,
        heightPct: Math.max(((a.e - a.s) / totalMin) * 100, 1.15),
        col: a.col,
        cols,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of raw) {
    if (cluster.length > 0 && item.s >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.e);
  }
  flush();
  return out;
}

type DragState = {
  block: GridLaidOutBlock;
  originX: number;
  originY: number;
  active: boolean;
  targetDay: string;
  targetStartMin: number;
};

export type WeekTimeGridProps = {
  days: AgendaDay[];
  today: string;
  selectedDay: string;
  nowMin?: number | null;
  weekClosed?: boolean;
  planTitlesByDay: Record<string, string[]>;
  onSelectDay: (isoDay: string) => void;
  onInspectBlock?: (block: GridLaidOutBlock) => void;
  onCreateAtSlot?: (dayIso: string, start: string, end: string) => void;
  onMoveBlock?: (block: GridLaidOutBlock, targetDay: string, start: string, end: string) => Promise<void> | void;
};

export function WeekTimeGrid({
  days,
  today,
  selectedDay,
  nowMin = null,
  weekClosed = false,
  planTitlesByDay,
  onSelectDay,
  onInspectBlock,
  onCreateAtSlot,
  onMoveBlock,
}: WeekTimeGridProps) {
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const columnsRef = useRef<HTMLDivElement | null>(null);
  const initialScrolledRef = useRef(false);

  const hasEarlyNonRest = useMemo(
    () =>
      days.some((d) =>
        d.timed.some((t) => clockMin(t.start) < DEFAULT_HOUR_START * 60 && toneForKind(t.kind, t.label) !== 'rest'),
      ),
    [days],
  );
  const hasAnyEarly = useMemo(
    () => days.some((d) => d.timed.some((t) => clockMin(t.start) < DEFAULT_HOUR_START * 60)),
    [days],
  );

  const [showEarly, setShowEarly] = useState(hasEarlyNonRest);
  const [inspected, setInspected] = useState<GridLaidOutBlock | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [dragError, setDragError] = useState('');

  const hourStart = showEarly || hasEarlyNonRest ? 0 : DEFAULT_HOUR_START;
  const totalMin = (HOUR_END - hourStart) * 60;
  const gridHeight = (HOUR_END - hourStart) * PX_PER_HOUR;
  const hours = Array.from({ length: HOUR_END - hourStart }, (_, i) => hourStart + i);

  const weekDist = useMemo(() => computeWeekTimeDistribution(days), [days]);

  const hasAnyFlexible = days.some(
    (d) => d.untimed.length > 0 || (planTitlesByDay[d.day]?.length ?? 0) > 0,
  );

  const nowTopPct =
    nowMin !== null && nowMin >= hourStart * 60 && nowMin <= HOUR_END * 60
      ? ((nowMin - hourStart * 60) / totalMin) * 100
      : null;

  const brief = useMemo(
    () => days.flatMap((day) => layoutDayBlocks(day, hourStart).filter((block) => block.durationMin < 45)),
    [days, hourStart],
  );

  // Contextual initial scroll once on mount snapped to a whole hour boundary so no empty hour button is clipped under sticky headers
  useEffect(() => {
    if (initialScrolledRef.current || !scrollAreaRef.current) return;
    initialScrolledRef.current = true;
    const rawFocusMin = nowMin !== null ? Math.max(hourStart * 60, nowMin - 90) : 8 * 60;
    const snappedFocusMin = Math.floor(rawFocusMin / 60) * 60;
    const targetTop = ((snappedFocusMin - hourStart * 60) / 60) * PX_PER_HOUR;
    scrollAreaRef.current.scrollTop = Math.max(0, targetTop);
  }, [hourStart, nowMin]);

  // Escape cancels active drag without saving
  useEffect(() => {
    if (!drag) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrag(null);
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      const dx = event.clientX - drag.originX;
      const dy = event.clientY - drag.originY;
      if (!drag.active && Math.hypot(dx, dy) < 6) return;
      const colsEl = columnsRef.current;
      if (!colsEl) return;
      const rect = colsEl.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width - 1, event.clientX - rect.left));
      const colIdx = Math.min(days.length - 1, Math.max(0, Math.floor((relX / rect.width) * days.length)));
      const relY = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
      const rawMin = hourStart * 60 + (relY / rect.height) * totalMin;
      const snappedMin = Math.max(hourStart * 60, Math.min(HOUR_END * 60 - Math.max(15, drag.block.durationMin), Math.round(rawMin / 15) * 15));
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              active: true,
              targetDay: days[colIdx]?.day ?? prev.targetDay,
              targetStartMin: snappedMin,
            }
          : null,
      );
    };
    const onPointerUp = () => {
      const current = drag;
      setDrag(null);
      if (!current.active || !onMoveBlock) return;
      const newStart = minToClock(current.targetStartMin);
      const newEnd = minToClock(current.targetStartMin + current.block.durationMin);
      if (current.targetDay === current.block.day && newStart === current.block.start) return;
      setDragError('');
      Promise.resolve(onMoveBlock(current.block, current.targetDay, newStart, newEnd)).catch(() => {
        setDragError('No se pudo mover el bloque. Volvió a su horario confirmado.');
      });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [drag, days, hourStart, totalMin, onMoveBlock]);

  const canDragBlock = (block: GridLaidOutBlock): boolean =>
    Boolean(onMoveBlock && !weekClosed && block.tone === 'commitment' && !block.fromBeforeGrid);

  return (
    <div className={styles.layout}>
      <div className={styles.wrap} aria-label="Cuadrícula semanal con eje horario">
        {dragError ? <p className={styles.dragError} role="alert">{dragError}</p> : null}

        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            {hasAnyEarly && !hasEarlyNonRest ? (
              <Button variant="ghost" onClick={() => setShowEarly((prev) => !prev)}>
                {showEarly ? 'Ocultar 00:00–06:00' : 'Ver madrugada (00:00–06:00)'}
              </Button>
            ) : null}
            {weekDist && weekDist.occupiedMinutes > 0 ? (
              <span className={styles.toolbarMeta}>
                Anotado: {formatDurationLabel(weekDist.occupiedMinutes)}
                {weekDist.hasOverlaps ? ' · incluye cruces (sin doble conteo)' : ''}
              </span>
            ) : null}
          </div>
          {nowMin !== null ? (
            <Button
              variant="ghost"
              onClick={() => {
                if (!scrollAreaRef.current) return;
                const targetTop = ((Math.max(hourStart * 60, nowMin - 90) - hourStart * 60) / 60) * PX_PER_HOUR;
                const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                scrollAreaRef.current.scrollTo({ top: targetTop, behavior: reduced ? 'auto' : 'smooth' });
              }}
            >
              Ir a Ahora
            </Button>
          ) : null}
        </div>

        <div ref={scrollAreaRef} className={styles.scrollArea}>
          <div className={styles.headerRow}>
            <span className={styles.axisCorner} aria-hidden="true" />
            {days.map((day) => {
              const info = dayHeaderInfo(day.day);
              const isToday = day.day === today;
              const isSelected = day.day === selectedDay;
              return (
                <button
                  key={day.day}
                  type="button"
                  className={`${styles.dayHead} ${isToday ? styles.dayHeadToday : ''} ${isSelected ? styles.dayHeadSelected : ''}`}
                  onClick={() => onSelectDay(day.day)}
                  aria-pressed={isSelected}
                >
                  <span className={styles.dayShort}>{info.short}</span>
                  <span className={`${styles.dayNum} ${isToday ? styles.dayNumToday : ''}`}>{info.num}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.body} style={{ height: `${gridHeight}px` }}>
            <div className={styles.axis} aria-hidden="true">
              {hours.map((h) => (
                <span key={h} className={styles.hourLabel} style={{ height: `${PX_PER_HOUR}px` }}>
                  {`${String(h).padStart(2, '0')}:00`}
                </span>
              ))}
            </div>

            <div ref={columnsRef} className={styles.columns}>
              {days.map((day) => {
                const blocks = layoutDayBlocks(day, hourStart);
                const isToday = day.day === today;
                const info = dayHeaderInfo(day.day);
                const dragPreviewHere = drag?.active && drag.targetDay === day.day ? drag : null;

                return (
                  <div
                    key={day.day}
                    className={`${styles.dayCol} ${isToday ? styles.dayColToday : ''}`}
                  >
                    {hours.map((h) => {
                      const slotStart = `${String(h).padStart(2, '0')}:00`;
                      const slotEnd = h === 23 ? '23:55' : `${String(h + 1).padStart(2, '0')}:00`;
                      const slotStartMin = h * 60;
                      const slotEndMin = (h + 1) * 60;
                      const slotOccupied = day.timed.some((t) => {
                        const ts = clockMin(t.start);
                        const te = clockMin(t.end);
                        return ts < slotEndMin && te > slotStartMin;
                      });
                      return onCreateAtSlot && !weekClosed && !slotOccupied ? (
                        <button
                          key={h}
                          type="button"
                          className={styles.hourSlotBtn}
                          style={{ height: `${PX_PER_HOUR}px` }}
                          aria-label={`Añadir bloque el ${info.short} ${info.num} a las ${slotStart}`}
                          onClick={() => onCreateAtSlot(day.day, slotStart, slotEnd)}
                        />
                      ) : (
                        <span key={h} className={styles.hourLine} style={{ height: `${PX_PER_HOUR}px` }} aria-hidden="true" />
                      );
                    })}

                    {isToday && nowTopPct !== null && nowMin !== null ? (
                      <div
                        className={styles.nowLine}
                        role="status"
                        style={{ top: `${nowTopPct}%` }}
                        aria-label={`Hora actual, ${formatMinutesAsClock(nowMin)}`}
                      >
                        <span className={styles.nowDot} aria-hidden="true" />
                      </div>
                    ) : null}

                    {dragPreviewHere ? (
                      <div
                        className={styles.dragPreview}
                        style={{
                          top: `${((dragPreviewHere.targetStartMin - hourStart * 60) / totalMin) * 100}%`,
                          height: `${Math.max((dragPreviewHere.block.durationMin / totalMin) * 100, 1.5)}%`,
                        }}
                        aria-live="polite"
                      >
                        <span className={styles.dragPreviewTitle}>{dragPreviewHere.block.label}</span>
                        <span className={styles.dragPreviewMeta}>
                          {minToClock(dragPreviewHere.targetStartMin)}–{minToClock(dragPreviewHere.targetStartMin + dragPreviewHere.block.durationMin)} · Solo este día
                        </span>
                      </div>
                    ) : null}

                    {blocks.map((block) => {
                      const isVeryBrief = block.durationMin < 35;
                      const isShort = block.durationMin <= 45;
                      const isTall = block.durationMin >= 75;
                      const isInspected = inspected?.id === block.id;
                      const draggable = canDragBlock(block);
                      const isDraggingThis = drag?.active && drag.block.id === block.id;
                      const blockClass = [
                        styles.block,
                        styles[`block_${block.tone}`],
                        block.fromBeforeGrid ? styles.blockFromBefore : '',
                        isShort ? styles.blockShort : '',
                        isTall ? styles.blockTall : '',
                        isInspected ? styles.blockActive : '',
                        draggable ? styles.blockDraggable : '',
                        isDraggingThis ? styles.blockDragging : '',
                      ].filter(Boolean).join(' ');
                      const blockStyle = {
                        top: `${block.topPct}%`,
                        height: `${block.heightPct}%`,
                        left: `calc(${(block.col / block.cols) * 100}% + 2px)`,
                        width: `calc(${(1 / block.cols) * 100}% - 4px)`,
                      };
                      // Ultra-brief blocks (<35 min) keep honest proportional height as visual bars;
                      // keyboard & touch access uses the 44px "Bloques breves" controls below the grid.
                      if (isVeryBrief) {
                        return (
                          <div
                            key={block.id}
                            aria-hidden="true"
                            className={blockClass}
                            style={blockStyle}
                            onClick={() => setInspected(block)}
                          >
                            <span className={styles.blockInline}>
                              <span className={styles.blockLabel}>{block.label}</span>
                            </span>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={block.id}
                          type="button"
                          className={blockClass}
                          style={blockStyle}
                          onPointerDown={(event) => {
                            if (!draggable || event.button !== 0 || event.pointerType !== 'mouse') return;
                            setDrag({
                              block,
                              originX: event.clientX,
                              originY: event.clientY,
                              active: false,
                              targetDay: block.day,
                              targetStartMin: clockMin(block.start),
                            });
                          }}
                          onClick={() => setInspected(block)}
                        >
                          <span className={isTall ? styles.blockSticky : styles.blockInline}>
                            <span className={styles.blockLabel}>{block.label}</span>
                            {isTall ? (
                              <span className={styles.blockTime}>{compactRange(block.start, block.end)}</span>
                            ) : null}
                          </span>
                          <span className="mk-mx-sr-only">{`, ${block.start} a ${block.end}, ${toneLabel(block.tone)}`}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {hasAnyFlexible ? (
          <div className={styles.flexRow} aria-label="Acciones sin horario fijo y espacios flexibles">
            <span className={styles.flexCorner}>Sin hora</span>
            {days.map((day) => {
              const items = [
                ...(planTitlesByDay[day.day] ?? []).map((t) => ({ label: t, kind: 'action' as const })),
                ...day.untimed.map((u) => ({ label: u.label, kind: 'space' as const })),
              ];
              return (
                <div key={day.day} className={styles.flexCell}>
                  {items.map((item, idx) => (
                    <button
                      key={`${item.label}-${idx}`}
                      type="button"
                      className={`${styles.flexChip} ${item.kind === 'action' ? styles.flexChipAction : styles.flexChipSpace}`}
                      onClick={() => onSelectDay(day.day)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : null}

        {brief.length > 0 ? (
          <div className={styles.brief} aria-label="Bloques breves, con la misma duración de la cuadrícula">
            <p className={styles.briefTitle}>Bloques breves</p>
            <div className={styles.briefList}>
              {brief.map((block) => (
                <button
                  key={`brief-${block.id}`}
                  type="button"
                  className={styles.briefBtn}
                  onClick={() => setInspected(block)}
                >
                  {block.label}, {block.durationMin} min
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className={styles.legend} aria-label="Leyenda de categorías">
          <span><i className={`${styles.dot} ${styles.dot_commitment}`} aria-hidden="true" />Compromisos</span>
          <span><i className={`${styles.dot} ${styles.dot_rest}`} aria-hidden="true" />Descanso</span>
          <span><i className={`${styles.dot} ${styles.dot_space_personal}`} aria-hidden="true" />Espacio personal</span>
          <span><i className={`${styles.dot} ${styles.dot_space_relational}`} aria-hidden="true" />Relaciones</span>
          <span><i className={`${styles.dot} ${styles.dot_action}`} aria-hidden="true" />Acción</span>
        </div>
      </div>

      {inspected ? (
        <aside className={styles.sideInspector} role="region" aria-label="Detalle del bloque seleccionado">
          <div className={styles.inspectorMain}>
            <span className={styles.inspectorTag}>{toneLabel(inspected.tone)}</span>
            <strong className={styles.inspectorTitle}>{inspected.label}</strong>
            <span className={styles.inspectorTime}>
              {inspected.start} a {inspected.end} ({formatDurationLabel(inspected.durationMin)})
              {inspected.fromBeforeGrid ? ', continúa desde la madrugada' : ''}
            </span>
            {inspected.overlapWith?.length ? (
              <span className={styles.inspectorOverlap}>
                Se cruza con {inspected.overlapWith.join(', ')}.
              </span>
            ) : null}
          </div>
          <div className={styles.inspectorActions}>
            {onInspectBlock ? (
              <Button variant="primary" onClick={() => onInspectBlock(inspected)}>
                Editar o mover
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => onSelectDay(inspected.day)}>
              Abrir este día
            </Button>
            <Button variant="ghost" onClick={() => setInspected(null)}>
              Cerrar
            </Button>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
