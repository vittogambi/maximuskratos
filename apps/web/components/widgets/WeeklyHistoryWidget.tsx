'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { OccasionSummaryPayload } from '@/lib/journey-api';
import { Button } from '@/components/ui/Button';
import styles from './WeeklyHistoryWidget.module.css';

export type ClosedWeekInput = {
  id: string;
  weekStart: string;
  note: string | null;
  snapshot: unknown;
  /** Official backend `conteo-semanal@1` summary from `/journey/calendar/occasion-summary`. */
  summary?: OccasionSummaryPayload | null;
};

export type ClosedWeekSummary = {
  id: string;
  weekStart: string;
  rangeLabel: string;
  shortLabel: string;
  done: number;
  counted: number;
  skipped: number;
  noInformation: number;
  notApplicable: number;
  pct: number | null;
  countingVersion: string;
  note: string | null;
};

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

function parseCivil(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatWeekShort(weekStart: string): { rangeLabel: string; shortLabel: string } {
  const start = parseCivil(weekStart);
  if (!start) return { rangeLabel: weekStart, shortLabel: weekStart };
  const end = new Date(start.getTime());
  end.setUTCDate(end.getUTCDate() + 6);
  const sDay = start.getUTCDate();
  const eDay = end.getUTCDate();
  const sMon = MONTHS[start.getUTCMonth()];
  const eMon = MONTHS[end.getUTCMonth()];
  const rangeLabel = sMon === eMon ? `${sDay} al ${eDay} ${sMon}` : `${sDay} ${sMon} al ${eDay} ${eMon}`;
  const shortLabel = `${sDay} ${sMon}`;
  return { rangeLabel, shortLabel };
}

/**
 * Summarizes closed weeks reusing the official `conteo-semanal@1` summary when available.
 * Fallback from frozen `WeekReview.snapshot` counts scheduled fixed occasions without records
 * as `noInformation` (matching `week-count.ts`) rather than silently dropping them from the denominator.
 * Never fabricates denominators or fills missing weeks with zero.
 */
export function summarizeClosedWeeks(rows: ClosedWeekInput[]): ClosedWeekSummary[] {
  const sorted = [...rows].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  return sorted.map((row) => {
    const { rangeLabel, shortLabel } = formatWeekShort(row.weekStart);
    const note = row.note?.trim() ? row.note.trim() : null;

    if (row.summary && typeof row.summary.totalCounted === 'number') {
      const counted = row.summary.totalCounted;
      const done = row.summary.done;
      const pct = counted > 0 ? Math.round((done / counted) * 100) : null;
      return {
        id: row.id,
        weekStart: row.weekStart,
        rangeLabel,
        shortLabel,
        done,
        counted,
        skipped: row.summary.skipped,
        noInformation: row.summary.noInformation,
        notApplicable: row.summary.notApplicable,
        pct,
        countingVersion: row.summary.countingVersion || 'conteo-semanal@1',
        note,
      };
    }

    const snap = row.snapshot as {
      plans?: Array<{
        actions?: Array<{
          weekday?: number | null;
          intervalDays?: number | null;
          records?: Array<{ status?: string }>;
        }>;
      }>;
    } | null;

    let done = 0;
    let skipped = 0;
    let notApplicable = 0;
    let noInformation = 0;

    for (const plan of snap?.plans ?? []) {
      for (const action of plan.actions ?? []) {
        const recs = action.records ?? [];
        let actionCounted = 0;
        for (const rec of recs) {
          if (rec.status === 'DONE') {
            done += 1;
            actionCounted += 1;
          } else if (rec.status === 'SKIPPED') {
            skipped += 1;
            actionCounted += 1;
          } else if (rec.status === 'NOT_APPLICABLE') {
            notApplicable += 1;
            actionCounted += 1;
          } else if (rec.status === 'PENDING') {
            noInformation += 1;
            actionCounted += 1;
          }
        }
        // In a closed week, a fixed weekly action with zero records counts as 1 unrecorded occasion (NO_INFORMATION)
        if (actionCounted === 0 && typeof action.weekday === 'number') {
          noInformation += 1;
        }
      }
    }

    const counted = done + skipped + noInformation;
    const pct = counted > 0 ? Math.round((done / counted) * 100) : null;
    return {
      id: row.id,
      weekStart: row.weekStart,
      rangeLabel,
      shortLabel,
      done,
      counted,
      skipped,
      noInformation,
      notApplicable,
      pct,
      countingVersion: 'snapshot-fallback',
      note,
    };
  });
}

export type WeeklyHistoryWidgetProps = {
  weeks: ClosedWeekInput[];
  /** Maximum number of recent closed weeks shown in the chart (default 8). */
  maxWeeks?: number;
};

/**
 * Longitudinal execution widget backed strictly by closed WeekReview records
 * and official `conteo-semanal@1` summaries.
 * - 0 closed weeks: honest insufficient-data state.
 * - 1 comparable week: single period summary without drawing a comparative series.
 * - 2 comparable weeks: side-by-side comparison without claiming a consolidated trend.
 * - >=3 comparable weeks: accessible bar series with real denominators and evidence links.
 * The decorative bar chart (`role="img"`) is strictly separated from the interactive links list.
 */
export function WeeklyHistoryWidget({ weeks, maxWeeks = 8 }: WeeklyHistoryWidgetProps) {
  const [showAll, setShowAll] = useState(false);
  const summaries = summarizeClosedWeeks(weeks);
  const visible = summaries.slice(-maxWeeks);
  const comparable = visible.filter((w) => w.pct !== null);

  // Detect explicit temporal gaps (>7 days between consecutive closed weeks)
  const gapNotes: string[] = [];
  for (let i = 1; i < visible.length; i += 1) {
    const prev = parseCivil(visible[i - 1]!.weekStart);
    const curr = parseCivil(visible[i]!.weekStart);
    if (prev && curr) {
      const diffWeeks = Math.round((curr.getTime() - prev.getTime()) / (7 * 86_400_000)) - 1;
      if (diffWeeks > 0) {
        gapNotes.push(
          diffWeeks === 1
            ? `1 semana sin cierre entre ${visible[i - 1]!.shortLabel} y ${visible[i]!.shortLabel}`
            : `${diffWeeks} semanas sin cierre entre ${visible[i - 1]!.shortLabel} y ${visible[i]!.shortLabel}`,
        );
      }
    }
  }

  const orderedDesc = [...summaries].reverse();
  const shownRows = showAll ? orderedDesc : orderedDesc.slice(0, 3);
  const hasMore = orderedDesc.length > 3;

  if (visible.length === 0) {
    return (
      <section className={styles.card} aria-labelledby="evolution-weeks-heading">
        <div className={styles.header}>
          <p className={styles.kicker}>Tu recorrido semanal</p>
          <h2 id="evolution-weeks-heading" className={styles.title}>
            Semanas cerradas
          </h2>
        </div>
        <p className={styles.emptyText}>
          Todavía no hay semanas cerradas para comparar. Cuando cierres tu primera revisión en Semana, quedará registrada aquí.
        </p>
        <Link href="/semana" className={styles.link}>
          Ir a tu semana
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const latest = visible[visible.length - 1]!;
  const prevComparable = comparable.length >= 2 ? comparable[comparable.length - 2]! : null;
  const latestComparable = comparable.length >= 2 ? comparable[comparable.length - 1]! : null;

  return (
    <section className={styles.card} aria-labelledby="evolution-weeks-heading">
      <div className={styles.header}>
        <p className={styles.kicker}>Tu recorrido semanal</p>
        <h2 id="evolution-weeks-heading" className={styles.title}>
          {visible.length === 1
            ? 'Primera semana cerrada'
            : `${visible.length} semanas cerradas`}
        </h2>
        <p className={styles.subtitle}>
          Muestra solo semanas cerradas con su denominador real. No incluye la semana abierta actual ni mide el logro del resultado.
        </p>
      </div>

      {comparable.length >= 2 ? (
        <div className={styles.chartWrap}>
          <div
            className={styles.bars}
            role="img"
            aria-label={`Ejecución de ${comparable.length} semanas cerradas. Última semana del ${latestComparable!.rangeLabel}: ${latestComparable!.done} de ${latestComparable!.counted} hechas (${latestComparable!.pct}%).`}
          >
            {visible.map((week) => {
              const hasDenom = week.pct !== null;
              const barHeight = hasDenom ? Math.max(week.pct!, 6) : 0;
              const isFull = hasDenom && week.pct === 100;
              return (
                <div key={week.id} className={styles.barCol}>
                  <span className={styles.barValue} aria-hidden="true">
                    {hasDenom ? `${week.done}/${week.counted}` : 's/d'}
                  </span>
                  <div className={styles.barTrack} aria-hidden="true">
                    {hasDenom ? (
                      <div
                        className={`${styles.barFill} ${isFull ? styles.barFillFull : ''}`}
                        style={{ height: `${barHeight}%` }}
                      />
                    ) : (
                      <div className={styles.barNoData} />
                    )}
                  </div>
                  <span className={styles.barLabel} aria-hidden="true">
                    {week.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
          {prevComparable && latestComparable ? (
            <p className={styles.comparisonNote}>
              {comparable.length === 2
                ? `Comparación inicial de dos semanas cerradas (aún sin tendencia consolidada). ${latestComparable.rangeLabel}: ${latestComparable.done} de ${latestComparable.counted} hechas (${latestComparable.pct}%). ${prevComparable.rangeLabel}: ${prevComparable.done} de ${prevComparable.counted} (${prevComparable.pct}%).`
                : `Última semana cerrada (${latestComparable.rangeLabel}): ${latestComparable.done} de ${latestComparable.counted} hechas (${latestComparable.pct}%). Semana comparable anterior (${prevComparable.rangeLabel}): ${prevComparable.done} de ${prevComparable.counted} (${prevComparable.pct}%).`}
            </p>
          ) : null}
          {gapNotes.length > 0 ? (
            <p className={styles.comparisonNote}>
              Huecos temporales (no se cuentan como cero): {gapNotes.join('; ')}.
            </p>
          ) : null}
        </div>
      ) : (
        <div className={styles.singlePeriod}>
          <p className={styles.singleMetric}>
            {latest.pct !== null
              ? `${latest.done} de ${latest.counted} acciones realizadas (${latest.pct}%)`
              : 'Sin acciones contables en esta semana'}
          </p>
          <p className={styles.singleHint}>
            Con menos de dos semanas comparables todavía no se dibuja una serie temporal. Al cerrar otra semana con registros podrás compararlas aquí.
          </p>
        </div>
      )}

      <ul className={styles.evidenceList} aria-label="Detalle de semanas cerradas">
        {shownRows.map((week) => (
          <li key={week.id} className={styles.evidenceRow}>
            <Link href={`/semana?semana=${week.weekStart}`} className={styles.evidenceLink}>
              <div className={styles.evidenceMain}>
                <span className={styles.evidenceRange}>Semana del {week.rangeLabel}</span>
                <span className={styles.evidenceCount}>
                  {week.pct !== null
                    ? `${week.done} de ${week.counted} hechas (${week.pct}%)${week.noInformation > 0 ? `, ${week.noInformation} sin registro` : ''}`
                    : 'Sin acciones contables'}
                </span>
                {week.note ? <p className={styles.evidenceNote}>{week.note}</p> : null}
              </div>
              <ChevronRight size={16} className={styles.evidenceChevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {hasMore ? (
        <Button variant="ghost" onClick={() => setShowAll((prev) => !prev)}>
          {showAll ? 'Mostrar solo las 3 recientes' : `Ver historial completo (${orderedDesc.length})`}
        </Button>
      ) : null}
    </section>
  );
}
