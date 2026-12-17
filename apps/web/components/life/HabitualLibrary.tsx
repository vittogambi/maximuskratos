'use client';

import { useState } from 'react';
import { Moon, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { ScheduleLine, TemplateActivity, TemplateResponse } from '@/app/prototipos/vida/life-types';
import { DAY_SHORT, type ActivityType } from '@/app/prototipos/vida/v4/model';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { formatMinutes, WEEK_MINUTES, type TimeReport } from '@/app/prototipos/vida/v4/time';
import { lineHeadline } from '@/app/prototipos/vida/present';
import { HabitualWeek } from '@/app/prototipos/vida/HabitualWeek';
import styles from './HabitualLibrary.module.css';

function compactDays(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Todos los días';
  if (sorted.join(',') === '1,2,3,4,5') return 'L–V';
  if (sorted.join(',') === '6,7') return 'Fin de semana';
  return sorted.map((d) => DAY_SHORT[d]).join(', ');
}

function restTramoTitle(line: Extract<ScheduleLine, { kind: 'CLOCK' }>, index: number, total: number): string {
  if (line.label?.trim()) return line.label.trim();
  if (line.spansNextDay || line.start >= '20:00' || line.start < '05:00') return 'Descanso nocturno';
  if (total > 1) return `Tramo ${index + 1}`;
  return 'Descanso habitual';
}

function activitySummaryText(row: TemplateActivity): string {
  const lines = row.policy?.schedule.lines ?? [];
  if (lines.length === 0) return 'Sin horario ni duración indicada';
  if (lines.every((line) => line.kind === 'UNQUANTIFIED')) {
    return 'Sin horario ni duración indicada';
  }
  const bits = lines.map((line) => {
    if (line.kind === 'CLOCK') {
      return `${compactDays(line.days)} · ${line.start}–${line.end}`;
    }
    if (line.kind === 'COUNT') {
      const s = line.count === 1 ? '1 sesión' : `${line.count} sesiones`;
      return `${s} × ${formatMinutes(line.minutesEach)} · Flexible`;
    }
    if (line.kind === 'UNQUANTIFIED') {
      return 'Sin horario ni duración indicada';
    }
    return lineHeadline(line);
  });
  const total = row.figures.totalMinutes;
  const isOnlyClock = lines.every((line) => line.kind === 'CLOCK');
  if (isOnlyClock && total > 0) {
    return `${bits.join(' · ')} · ${formatMinutes(total)}`;
  }
  return bits.join(' · ');
}

export function HabitualLibrary({
  template,
  report,
  datedTabLabel,
  onSelectDated,
  onEdit,
  onAdd,
}: {
  template: TemplateResponse;
  report: TimeReport;
  datedTabLabel: string;
  onSelectDated: () => void;
  onEdit: (activityId: string) => void;
  onAdd: () => void;
}) {
  const [showSchedulePreview, setShowSchedulePreview] = useState(false);

  const live = template.activities.filter((row) => !row.archivedAt);
  const incorporated = live.filter((row) => row.policy?.incorporation === 'INCORPORATED');
  const wishes = live.filter((row) => row.policy?.incorporation === 'ASPIRATIONAL');
  const rest = incorporated.find((row) => row.catalogKey === 'sleep' || row.policy?.typeKey === 'sleep') ?? null;
  const others = incorporated.filter((row) => row.id !== rest?.id);

  // Union of clocked blocks (no double-counting overlaps), flexible minutes separately, unblocked != "tiempo libre"
  const clockedUnion = report.occupiedMinutes;
  const flexibleMinutes = report.estimatedMinutes;
  const hasUnquantified = incorporated.some(
    (row) => (row.policy?.schedule.lines.length ?? 0) > 0 && row.policy!.schedule.lines.every((l) => l.kind === 'UNQUANTIFIED'),
  );
  const unblockedMinutes = Math.max(0, WEEK_MINUTES - clockedUnion);
  const fillPct = Math.min(100, (clockedUnion / WEEK_MINUTES) * 100);

  const restLines = rest?.policy?.schedule.lines ?? [];
  const restClockLines = restLines.filter((l): l is Extract<ScheduleLine, { kind: 'CLOCK' }> => l.kind === 'CLOCK');

  return (
    <section className={styles.wrap} aria-label="Biblioteca de rutina habitual" data-testid="habitual-library">
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Semana</h1>
            <p className={styles.sub}>Tu organización habitual</p>
          </div>
        </div>

        <div className={styles.scopeBar} role="tablist" aria-label="Alcance">
          <button type="button" role="tab" aria-selected={false} onClick={onSelectDated}>
            {datedTabLabel}
          </button>
          <button type="button" role="tab" aria-selected={true}>
            Rutina habitual
          </button>
        </div>
      </header>

      <div className={styles.summaryCard} data-testid="habitual-summary-card">
        <p className={styles.summaryHint}>Con horario fijo, sin duplicar coincidencias</p>
        <p className={styles.bigMetric}>
          <strong data-testid="habitual-clocked-total">{formatMinutes(clockedUnion)}</strong>
          <span>de 168 h</span>
        </p>
        <div
          className={styles.barTrack}
          role="img"
          aria-label={`${formatMinutes(clockedUnion)} con horario fijo de 168 horas`}
        >
          <i className={styles.barFill} style={{ width: `${fillPct}%` }} />
        </div>
        <div className={styles.metaSplit}>
          <span>
            {flexibleMinutes > 0
              ? `${formatMinutes(flexibleMinutes)} flexibles`
              : hasUnquantified
                ? 'Sin duración flexible indicada'
                : 'Sin tiempo flexible'}
          </span>
          <span>{`${formatMinutes(unblockedMinutes)} sin bloques fijos`}</span>
        </div>
        {report.conflicts.length > 0 ? (
          <p className={styles.conflictNote} role="status">
            {report.conflicts.length === 1
              ? 'Hay 1 coincidencia horaria en tu rutina habitual. Edita el tramo implicado para resolverla.'
              : `Hay ${report.conflicts.length} coincidencias horarias en tu rutina habitual. Edita los tramos implicados para resolverlas.`}
          </p>
        ) : null}
      </div>

      <div className={styles.sectionHead}>
        <h2>Mis actividades</h2>
        <span className={styles.sectionCount}>
          {incorporated.length === 1 ? '1 actividad' : `${incorporated.length} actividades`}
        </span>
      </div>

      {incorporated.length === 0 ? (
        <div className={styles.emptyCard} data-testid="habitual-empty">
          <strong>Todavía no hay actividades en tu rutina habitual.</strong>
          <p>Añade tu descanso, trabajo o actividades flexibles para organizar tu semana.</p>
        </div>
      ) : (
        <div className={styles.list}>
          {rest ? (
            <article className={styles.card} data-testid="habitual-rest-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span
                  className={styles.iconTile}
                  style={{ background: 'rgba(110, 112, 184, 0.2)', color: '#bdbbe4' }}
                  aria-hidden="true"
                >
                  <Moon size={18} />
                </span>
                <div className={styles.rowCopy}>
                  <strong>{rest.policy?.title || 'Descanso'}</strong>
                  <small>
                    {restClockLines.length > 0
                      ? `${formatMinutes(rest.figures.totalMinutes)} · ${restClockLines.length === 1 ? '1 tramo' : `${restClockLines.length} tramos`}`
                      : activitySummaryText(rest)}
                  </small>
                </div>
                {restClockLines.length === 0 ? (
                  <button type="button" className={styles.editLink} onClick={() => onEdit(rest.id)}>
                    Editar
                  </button>
                ) : null}
              </div>

              {restClockLines.map((line, index) => (
                <div key={line.key} className={styles.tramoRow}>
                  <div className={styles.rowCopy}>
                    <strong>{restTramoTitle(line, index, restClockLines.length)}</strong>
                    <small>{`${line.start}–${line.end} · ${compactDays(line.days)}`}</small>
                  </div>
                  <button
                    type="button"
                    className={styles.editLink}
                    aria-label={`Editar ${restTramoTitle(line, index, restClockLines.length)}`}
                    onClick={() => onEdit(rest.id)}
                  >
                    Editar
                  </button>
                </div>
              ))}
            </article>
          ) : null}

          {others.map((row) => {
            const typeKey = (row.policy?.typeKey ?? 'other') as ActivityType;
            const accent = typeColor(typeKey);
            return (
              <button
                key={row.id}
                type="button"
                className={styles.rowCard}
                data-activity-id={row.id}
                onClick={() => onEdit(row.id)}
              >
                <span
                  className={styles.iconTile}
                  style={{ background: `color-mix(in srgb, ${accent} 20%, transparent)`, color: accent }}
                  aria-hidden="true"
                >
                  <TypeMark type={typeKey} catalogKey={row.catalogKey} size={18} />
                </span>
                <span className={styles.rowCopy}>
                  <strong>{row.policy?.title ?? 'Actividad'}</strong>
                  <small>{activitySummaryText(row)}</small>
                </span>
                <span className={styles.editLink} aria-hidden="true">
                  Editar
                </span>
              </button>
            );
          })}
        </div>
      )}

      {wishes.length > 0 ? (
        <div className={styles.list}>
          <div className={styles.sectionHead}>
            <h2>Deseos</h2>
            <span className={styles.sectionCount}>No ocupan tu plantilla</span>
          </div>
          {wishes.map((row) => {
            const typeKey = (row.policy?.typeKey ?? 'other') as ActivityType;
            const accent = typeColor(typeKey);
            return (
              <button
                key={row.id}
                type="button"
                className={styles.rowCard}
                onClick={() => onEdit(row.id)}
              >
                <span
                  className={styles.iconTile}
                  style={{ background: `color-mix(in srgb, ${accent} 16%, transparent)`, color: accent }}
                  aria-hidden="true"
                >
                  <TypeMark type={typeKey} catalogKey={row.catalogKey} size={18} />
                </span>
                <span className={styles.rowCopy}>
                  <strong>{row.policy?.title ?? 'Deseo'}</strong>
                  <small>Deseo por incorporar</small>
                </span>
                <span className={styles.editLink} aria-hidden="true">
                  Editar
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <Button variant="primary" size="lg" block onClick={onAdd} data-testid="habitual-add-activity">
        <Plus size={17} aria-hidden="true" />
        <span>Añadir actividad</span>
      </Button>

      <p className={styles.scopeFoot}>Cambiar la rutina no modifica días pasados.</p>

      {incorporated.length > 0 ? (
        <button
          type="button"
          className={styles.secondaryToggle}
          aria-expanded={showSchedulePreview}
          onClick={() => setShowSchedulePreview((v) => !v)}
        >
          {showSchedulePreview ? 'Ocultar vista de horarios de la plantilla' : 'Ver vista de horarios de la plantilla'}
        </button>
      ) : null}

      {showSchedulePreview ? <HabitualWeek template={template} onEdit={onEdit} /> : null}
    </section>
  );
}
