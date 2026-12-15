'use client';

import { DAY_LABEL, DAY_SHORT, WEEKDAYS, type Activity, type ActivityType } from '@/app/prototipos/vida/v4/model';
import {
  excessMinutes,
  formatMinutes,
  parseClock,
  remainingMinutes,
  scheduleContribution,
  WEEK_MINUTES,
  weekLoadMinutes,
  type TimeReport,
} from '@/app/prototipos/vida/v4/time';
import { TYPE_LABEL } from '@/app/prototipos/vida/v4/catalog';
import { typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { AnimatedMinutes } from '@/components/motion/MkMotion';
import { SegmentedDonut, type DonutSegment } from '@/components/motion/SegmentedDonut';
import { presentActivityName, restRangeTitle } from '../experience-model';
import { compareReports, deltaCopy } from '../week-compare';
import styles from './FoundationTokens.module.css';

export function WeeklyTimeBudget({
  before,
  after,
  compact = false,
  activitySummary,
  activityDetail,
}: {
  before: TimeReport;
  after: TimeReport;
  compact?: boolean;
  activitySummary?: string | null;
  activityDetail?: string | null;
}) {
  const delta = compareReports(before, after);
  const confirmedLoad = weekLoadMinutes(before);
  const afterLoad = weekLoadMinutes(after);
  const excess = excessMinutes(after);
  const quiet = remainingMinutes(after);

  // Separate confirmed vs pending addition on the bar
  const baseClock = Math.min(before.occupiedMinutes, after.occupiedMinutes);
  const baseFlex = Math.min(before.estimatedMinutes, after.estimatedMinutes);
  const addedLoad = Math.max(0, afterLoad - confirmedLoad);
  const denom = Math.max(WEEK_MINUTES, afterLoad, 1);

  const pct = (minutes: number) => `${Math.max(0, Math.min(100, (minutes / denom) * 100))}%`;

  const deltaLabel =
    excess > 0
      ? `Sobrecarga: +${formatMinutes(excess)}`
      : delta.described > 0
        ? `+${formatMinutes(delta.described)} por confirmar`
        : delta.described < 0
          ? `−${formatMinutes(Math.abs(delta.described))} al guardar`
          : delta.clocked !== 0 || delta.flexible !== 0
            ? 'Cambia el reparto'
            : 'Sin cambios pendientes';

  const deltaClass =
    excess > 0
      ? styles.budgetDeltaOver
      : delta.described > 0
        ? styles.budgetDeltaAdd
        : delta.described < 0
          ? styles.budgetDeltaSub
          : styles.budgetConfirmed;

  return (
    <section className={styles.budgetWidget} aria-label="Tu semana va tomando forma">
      {activitySummary ? (
        <div className={styles.budgetActivityTop}>
          <strong>{activitySummary}</strong>
          {activityDetail ? <span>{activityDetail}</span> : null}
        </div>
      ) : null}
      <div className={styles.budgetTopRow}>
        <div>
          <p className={styles.kicker}>Tu semana va tomando forma</p>
          <p className={styles.budgetHeadline}>
            <strong className={styles.budgetValue}>
              <AnimatedMinutes minutes={afterLoad} durationMs={380} />
            </strong>
            <span className={styles.budgetDenom}>de 168 h</span>
          </p>
        </div>
        <span className={deltaClass}>{deltaLabel}</span>
      </div>

      <div
        className={styles.budgetBar}
        role="img"
        aria-label={`${formatMinutes(after.occupiedMinutes)} con horario, ${formatMinutes(after.estimatedMinutes)} sin horario fijo, ${formatMinutes(quiet)} sin describir`}
      >
        {baseClock > 0 ? <i className={styles.budgetSeg} data-part="clock" style={{ width: pct(baseClock) }} /> : null}
        {baseFlex > 0 ? <i className={styles.budgetSeg} data-part="flex" style={{ width: pct(baseFlex) }} /> : null}
        {addedLoad > 0 ? (
          <i
            className={styles.budgetSeg}
            data-part={excess > 0 ? 'preview-over' : 'preview-add'}
            style={{ width: pct(addedLoad) }}
          />
        ) : null}
      </div>

      <div className={styles.budgetMetaRow}>
        <span className={styles.budgetConfirmed}>{formatMinutes(confirmedLoad)} confirmadas</span>
        <span className={styles.budgetConfirmed}>
          {excess > 0 ? `Exceso ${formatMinutes(excess)}` : `${formatMinutes(quiet)} sin describir`}
        </span>
      </div>

      {!compact ? (
        <>
          <div className={styles.budgetDivider} />
          <ul className={styles.budgetLegend}>
            <li>
              <span><i className={styles.dot} style={{ background: 'var(--v3-ink)' }} />Con horario</span>
              <b>{formatMinutes(after.occupiedMinutes)}</b>
            </li>
            <li>
              <span><i className={styles.dot} style={{ background: 'var(--v3-gold)' }} />Sin horario fijo</span>
              <b>{formatMinutes(after.estimatedMinutes)}</b>
            </li>
            <li>
              <span><i className={styles.dot} style={{ background: 'var(--v3-track)' }} />{excess > 0 ? 'Exceso sobre 168 h' : 'Sin describir'}</span>
              <b>{excess > 0 ? `+${formatMinutes(excess)}` : formatMinutes(quiet)}</b>
            </li>
          </ul>
          <p className={styles.note}>
            {delta.described === 0 && delta.clocked === 0 && delta.flexible === 0 && delta.declaredGap <= 0
              ? 'Tu respuesta actualiza la representación de tu semana.'
              : deltaCopy(delta)}
          </p>
        </>
      ) : delta.declaredGap > 0 || delta.conflict > 0 || excess > 0 ? (
        <p className={styles.note}>{deltaCopy(delta)}</p>
      ) : null}
    </section>
  );
}

export function TimeDistributionChart({
  occupied,
  estimated,
  load,
  undescribed,
  excess,
  segments,
  activeId,
  onSelect,
  eyebrow = 'Tiempo descrito',
  centerMinutes,
}: {
  occupied: number;
  estimated: number;
  load: number;
  undescribed: number;
  excess: number;
  segments?: DonutSegment[];
  activeId?: string | null;
  onSelect?: (id: string | null) => void;
  eyebrow?: string;
  centerMinutes?: number;
}) {
  const defaultSegments: DonutSegment[] = [
    { id: 'clock', label: 'Con horario', minutes: occupied, color: '#ebe6dc' },
    { id: 'flex', label: 'Sin horario fijo', minutes: estimated, color: '#ddb878' },
  ];
  if (excess > 0) {
    defaultSegments.push({ id: 'excess', label: 'Exceso sobre la semana', minutes: excess, color: '#c4252e' });
  }
  const hasCustomSegments = Boolean(segments && segments.length > 0);
  const shownSegments = hasCustomSegments ? segments! : defaultSegments;

  return (
    <div className={styles.donutCard}>
      <SegmentedDonut
        segments={shownSegments}
        totalDescribedMinutes={centerMinutes ?? load}
        denomMinutes={Math.max(load, WEEK_MINUTES)}
        activeId={activeId ?? null}
        onSelect={onSelect}
        size={220}
        strokeWidth={20}
        eyebrow={eyebrow}
        subtitle={excess > 0 ? `Supera 168 h en ${formatMinutes(excess)}` : 'de 168 horas'}
      />

      <ul className={styles.budgetLegend}>
        {shownSegments.map((seg) => {
          const isFocused = activeId === seg.id;
          return (
            <li
              key={seg.id}
              onMouseEnter={() => onSelect?.(seg.id)}
              onMouseLeave={() => onSelect?.(null)}
              style={isFocused ? { color: 'var(--v3-ink)', fontWeight: 600 } : undefined}
            >
              <span>
                <i className={styles.dot} style={{ background: seg.color }} />
                {seg.label}
              </span>
              <b>{formatMinutes(seg.minutes)}</b>
            </li>
          );
        })}
        {excess <= 0 && undescribed > 0 ? (
          <li>
            <span>
              <i className={styles.dot} style={{ background: '#3a404d' }} />
              Sin describir
            </span>
            <b>{formatMinutes(undescribed)}</b>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

type PositionedBlock = {
  id: string;
  activityId: string;
  name: string;
  type: ActivityType;
  start: number;
  end: number;
  lane: number;
  lanes: number;
};

function blockLabelForSpan(item: Activity, start: number, end: number): string {
  if (item.role === 'rest' && item.schedule.kind === 'clock' && item.schedule.ranges.length > 1) {
    const idx = item.schedule.ranges.findIndex((r) => {
      const rs = parseClock(r.start);
      const re = parseClock(r.end);
      if (rs === null || re === null) return false;
      const overnight = r.spansNextDay || re <= rs;
      if (!overnight) return start >= rs && end <= re;
      return (start >= rs && end <= 1440) || (start >= 0 && end <= re);
    });
    if (idx >= 0) {
      return restRangeTitle(item.schedule.ranges[idx]!, idx, item.schedule.ranges.length);
    }
  }
  return presentActivityName(item);
}

function layoutDayBlocks(activities: Activity[], day: number): PositionedBlock[] {
  const raw = activities
    .filter((item) => item.incorporation === 'INCORPORATED' && item.configured)
    .flatMap((item) =>
      scheduleContribution(item).spans
        .filter((span) => span.day === day && span.end > span.start)
        .map((span) => ({
          id: `${item.id}-${day}-${span.start}-${span.end}`,
          activityId: item.id,
          name: blockLabelForSpan(item, span.start, span.end),
          type: item.type,
          start: span.start,
          end: span.end,
        })),
    )
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const placed: PositionedBlock[] = [];
  for (const block of raw) {
    const overlapping = placed.filter((item) => item.start < block.end && item.end > block.start);
    const used = new Set(overlapping.map((item) => item.lane));
    let lane = 0;
    while (used.has(lane)) lane += 1;
    placed.push({ ...block, lane, lanes: 1 });
  }
  for (const block of placed) {
    const group = placed.filter((item) => item.start < block.end && item.end > block.start);
    const maxLane = Math.max(...group.map((item) => item.lane), 0);
    block.lanes = maxLane + 1;
  }
  return placed;
}

export function WeeklyTimeline({
  activities,
  activeDay,
  onSelectDay,
  onSelectActivity,
  interactionMode = 'preview',
  compact = false,
}: {
  activities: Activity[];
  activeDay?: number;
  onSelectDay?: (day: number) => void;
  onSelectActivity?: (activityId: string) => void;
  interactionMode?: 'preview' | 'editable';
  compact?: boolean;
}) {
  const activeTypes = new Map<ActivityType, string>();
  for (const item of activities) {
    if (item.incorporation === 'INCORPORATED' && item.configured && scheduleContribution(item).spans.length > 0) {
      if (!activeTypes.has(item.type)) activeTypes.set(item.type, TYPE_LABEL[item.type] ?? item.name);
    }
  }

  const height = compact ? 184 : 248;

  return (
    <div className={styles.timelineCard}>
      <div className={styles.timelineGrid}>
        <div className={styles.timelineAxis} style={{ height }} aria-hidden="true">
          {[0, 6, 12, 18, 24].map((hour) => (
            <span key={hour} style={{ top: `${(hour / 24) * 100}%` }}>
              {String(hour).padStart(2, '0')}
            </span>
          ))}
        </div>
        {WEEKDAYS.map((day) => {
          const blocks = layoutDayBlocks(activities, day);
          const selected = activeDay === day;
          return (
            <div key={day} className={styles.timelineDayCol}>
              <button
                type="button"
                className={styles.timelineDayBtn}
                aria-pressed={selected}
                aria-label={DAY_LABEL[day]}
                onClick={() => onSelectDay?.(day)}
              >
                {DAY_SHORT[day]}
              </button>
              <div className={styles.timelineTrack} style={{ height }} data-active={selected ? '1' : undefined}>
                {blocks.map((block) => {
                  const top = (block.start / 1440) * 100;
                  const h = Math.max(2.6, ((block.end - block.start) / 1440) * 100);
                  const w = 100 / block.lanes;
                  const left = block.lane * w;
                  const showLabel = !compact && h >= 11 && block.lanes === 1;
                  return (
                    <button
                      key={block.id}
                      type="button"
                      className={styles.timelineBlock}
                      title={`${block.name}, ${DAY_LABEL[day]}`}
                      style={{
                        top: `${top}%`,
                        height: `${h}%`,
                        left: `calc(${left}% + 2px)`,
                        width: `calc(${w}% - 4px)`,
                        background: typeColor(block.type),
                      }}
                      onClick={() => {
                        onSelectDay?.(day);
                        if (interactionMode === 'editable') {
                          onSelectActivity?.(block.activityId);
                        }
                      }}
                    >
                      {showLabel ? <span className={styles.timelineBlockLabel}>{block.name}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {activeTypes.size > 0 ? (
        <ul className={styles.welcomeLegendRow} aria-label="Leyenda de actividades">
          {[...activeTypes.entries()].map(([type, label]) => (
            <li key={type}>
              <i className={styles.dot} style={{ background: typeColor(type), marginRight: 0 }} />
              {label}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.note}>Todavía no hay bloques con horario fijo. Las actividades flexibles siguen formando parte de tu semana.</p>
      )}
    </div>
  );
}
