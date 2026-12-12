'use client';

import { useMemo, useState } from 'react';
import { CheckboxField } from '@/components/ui/Checkbox';
import { TYPE_LABEL } from './catalog';
import { commitmentLabel, isPendingConfig } from './copy';
import { routineKind } from './progression';
import styles from './Fundacion.module.css';
import type { Activity, ActivityType, CommitmentLevel } from './model';
import { DAY_LABEL } from './model';
import { TYPE_COLOR } from './TypeMark';
import { WEEK_MINUTES, formatMinutes, overloadWarning, reservedMinutes, type Slice, type TimeReport } from './time';

type Dim = 'type' | 'commitment' | 'activity' | 'territory';
type Scope = 'week' | 'day';

export function InsightScreen({
  activities,
  report,
  focusDay,
  overloadAccepted,
  onAcceptOverload,
  onEdit,
}: {
  activities: Activity[];
  report: TimeReport;
  focusDay: number;
  overloadAccepted: boolean;
  onAcceptOverload: (accepted: boolean) => void;
  onEdit: (id: string) => void;
}) {
  const clocked = report.occupiedMinutes > 0;
  const [scope, setScope] = useState<Scope>('week');
  const [dim, setDim] = useState<Dim>('activity');
  const day = report.days.find((item) => item.day === focusDay);
  const figures = scope === 'day' && day
    ? {
        reserved: Math.max(0, day.summedMinutes - day.estimatedMinutes),
        occupied: day.occupiedMinutes,
        estimated: day.estimatedMinutes,
        shared: day.sharedMinutes,
        conflict: day.conflictMinutes,
        unassigned: day.unassignedMinutes,
        summed: day.summedMinutes,
        label: DAY_LABEL[focusDay],
        cap: 24 * 60,
      }
    : {
        reserved: reservedMinutes(report),
        occupied: report.occupiedMinutes,
        estimated: report.estimatedMinutes,
        shared: report.sharedMinutes,
        conflict: report.conflictMinutes,
        unassigned: report.unassignedMinutes,
        summed: report.summedMinutes,
        label: 'la semana',
        cap: WEEK_MINUTES,
      };
  const overload = overloadWarning(report);
  const rows = useMemo(() => dimensionRows(dim, report, activities), [dim, report, activities]);
  const max = Math.max(1, ...rows.map((row) => row.minutes));
  const load = figures.reserved + figures.estimated;
  const pending = activities.filter(isPendingConfig);
  const temporal = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric',
  );
  const configuredCount = temporal.length - pending.length;
  const contributors = activities
    .filter((activity) => activity.incorporation === 'INCORPORATED')
    .map((activity) => ({ activity, slice: report.byActivity[activity.id] }))
    .filter((row) => (row.slice?.reserved ?? 0) + (row.slice?.estimated ?? 0) > 0)
    .sort((a, b) => b.slice.reserved + b.slice.estimated - (a.slice.reserved + a.slice.estimated));

  const kind = routineKind(activities);
  const emptyAnalysis = load <= 0;

  return (
    <section data-analysis={kind}>
      <h1 className={styles.titleCompact}>Cómo usas tu tiempo</h1>
      <p className={styles.leadTight}>
        {emptyAnalysis
          ? 'Todavía no hay tiempo configurado para analizar.'
          : clocked
            ? 'El tiempo con horario y el estimado sin hora fija se leen por separado.'
            : 'Las duraciones y frecuencias ya describen tu semana, aunque no tengan una hora fija.'}
      </p>
      {kind === 'empty' || kind === 'incomplete' || pending.length > 0 ? (
        <div className={styles.recovery} role="status">
          <strong>Vista parcial</strong>
          <p>
            {kind === 'empty'
              ? 'Sin actividades de tiempo no hay un análisis útil. La duración desconocida no se cuenta como cero.'
              : `Has configurado ${configuredCount} de ${temporal.length} ${temporal.length === 1 ? 'actividad' : 'actividades'}. Completa lo que falta para ver cifras reales.`}
          </p>
          {pending.length > 0 ? (
            <ul className={styles.overloadList}>
              {pending.map((activity) => (
                <li key={activity.id}>
                  <button type="button" className={styles.overloadItem} onClick={() => onEdit(activity.id)}>
                    <span>{activity.name}</span>
                    <span>Configurar</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {clocked ? (
        <div className={styles.segment} role="tablist" aria-label="Alcance del análisis">
          <button type="button" className={scope === 'week' ? styles.segOn : styles.seg} onClick={() => setScope('week')}>
            Semana
          </button>
          <button type="button" className={scope === 'day' ? styles.segOn : styles.seg} onClick={() => setScope('day')}>
            {DAY_LABEL[focusDay]}
          </button>
        </div>
      ) : null}
      {!emptyAnalysis ? (
        <WeekLimit reserved={figures.reserved} estimated={figures.estimated} cap={figures.cap} overload={scope === 'week' && overload} />
      ) : null}
      {scope === 'week' && overload ? (
        <div className={styles.warnCard}>
          <strong>Tu estimación supera la semana en {formatMinutes(load - WEEK_MINUTES)}</strong>
          <p className={styles.muted}>Revisa la duración de las actividades o si algunas pueden realizarse simultáneamente.</p>
          <ul className={styles.overloadList}>
            {contributors.slice(0, 8).map(({ activity, slice }) => (
              <li key={activity.id}>
                <button type="button" className={styles.overloadItem} onClick={() => onEdit(activity.id)}>
                  <span>{activity.name}</span>
                  <span>{formatMinutes(slice.reserved + slice.estimated)}</span>
                </button>
              </li>
            ))}
          </ul>
          <CheckboxField
            checked={overloadAccepted}
            onCheckedChange={onAcceptOverload}
            label="Quiero mantener esta estimación, aunque supere la semana"
          />
        </div>
      ) : null}
      <details className={styles.details}>
        <summary>Detalle de las cifras</summary>
        <dl className={styles.statsList}>
          <div>
            <dt>Tiempo reservado</dt>
            <dd>{formatMinutes(figures.reserved)}</dd>
          </div>
          <div>
            <dt>Tiempo flexible estimado</dt>
            <dd>{formatMinutes(figures.estimated)}</dd>
          </div>
          <div>
            <dt>Tiempo ocupado</dt>
            <dd>{formatMinutes(figures.occupied)}</dd>
          </div>
          <div>
            <dt>Tiempo compartido</dt>
            <dd>{formatMinutes(figures.shared)}</dd>
          </div>
          <div>
            <dt>Tiempo en conflicto</dt>
            <dd>{formatMinutes(figures.conflict)}</dd>
          </div>
          <div>
            <dt>Sin horario definido</dt>
            <dd>{formatMinutes(figures.unassigned)}</dd>
          </div>
        </dl>
        <p className={styles.muted}>
          Este tiempo no tiene un horario asignado. Parte de él puede corresponder a actividades flexibles, descanso u otras necesidades de tu vida. No es tiempo libre.
        </p>
        <p className={styles.muted}>Duración sumada en {figures.label}: {formatMinutes(figures.summed)}.</p>
      </details>
      {rows.length > 0 ? (
        <>
      <h2 className={styles.sectionTitle}>¿En qué utilizas tu tiempo?</h2>
      <div className={styles.segment} role="tablist" aria-label="Dimensión">
        <button type="button" className={dim === 'activity' ? styles.segOn : styles.seg} onClick={() => setDim('activity')}>
          Actividad
        </button>
        <button type="button" className={dim === 'type' ? styles.segOn : styles.seg} onClick={() => setDim('type')}>
          Tipo
        </button>
        <button type="button" className={dim === 'commitment' ? styles.segOn : styles.seg} onClick={() => setDim('commitment')}>
          Compromiso
        </button>
        <button type="button" className={dim === 'territory' ? styles.segOn : styles.seg} onClick={() => setDim('territory')}>
          Ámbito
        </button>
      </div>
      {report.sharedMinutes > 0 ? (
        <p className={styles.muted}>
          Estas barras suman cada actividad por separado. Un solape compatible aparece en más de una barra, y no en el
          tiempo ocupado.
        </p>
      ) : null}
      <div className={styles.bars}>
        {rows.map((row) => (
          <div key={row.id} className={styles.barRow}>
            <div className={styles.barTop}>
              <span>{row.label}</span>
              <span>{formatMinutes(row.minutes)}</span>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: `${(row.minutes / max) * 100}%`, background: row.color }} />
            </div>
          </div>
        ))}
      </div>
      {dim === 'territory' ? (
        <p className={styles.muted}>
          El ámbito es opcional. Las actividades sin clasificar aparecen aparte. La categoría del inventario no asigna un ámbito.
        </p>
      ) : null}
        </>
      ) : null}
    </section>
  );
}

function WeekLimit({
  reserved,
  estimated,
  cap,
  overload,
}: {
  reserved: number;
  estimated: number;
  cap: number;
  overload: boolean;
}) {
  const load = reserved + estimated;
  const scale = Math.max(cap, load);
  const reservedPct = (reserved / scale) * 100;
  const estimatedPct = (estimated / scale) * 100;
  const markerPct = (cap / scale) * 100;
  return (
    <div className={styles.weekLimit}>
      <div className={styles.weekLimitHead}>
        <div>
          <b className={styles.meterValue}>{formatMinutes(load)}</b>
          <span className={styles.muted}>Tiempo total estimado</span>
        </div>
        <div className={styles.weekLimitCap}>
          <b>{formatMinutes(cap)}</b>
          <span className={styles.muted}>{cap === WEEK_MINUTES ? 'Tope de la plantilla habitual' : 'Tope del día'}</span>
        </div>
      </div>
      <div className={styles.weekLimitTrack} aria-hidden="true">
        <i className={styles.weekLimitClock} style={{ width: `${reservedPct}%` }} />
        <i className={styles.weekLimitFlex} style={{ width: `${estimatedPct}%` }} />
        <i className={styles.weekLimitMark} style={{ left: `${markerPct}%` }} />
      </div>
      <div className={styles.weekLimitScale}>
        <span>0 h</span>
        <span>{formatMinutes(cap)}</span>
      </div>
      {overload ? <p className={styles.overloadMark}>El exceso queda a la derecha de las 168 h.</p> : null}
      <dl className={styles.legendInline}>
        <div>
          <i className={styles.swatch} style={{ background: '#4f7a9a' }} />
          Reservado
          <span>{formatMinutes(reserved)}</span>
        </div>
        <div>
          <i className={styles.swatch} style={{ background: '#c4a574' }} />
          Flexible
          <span>{formatMinutes(estimated)}</span>
        </div>
      </dl>
    </div>
  );
}

function dimensionRows(dim: Dim, report: TimeReport, activities: Activity[]): { id: string; label: string; minutes: number; color: string }[] {
  if (dim === 'type') {
    return Object.entries(report.byType)
      .filter(([, slice]) => slice.reserved + slice.estimated > 0)
      .map(([type, slice]) => ({
        id: type,
        label: TYPE_LABEL[type as ActivityType] ?? type,
        minutes: slice.reserved + slice.estimated,
        color: TYPE_COLOR[type as ActivityType] ?? '#6d717c',
      }))
      .sort((a, b) => b.minutes - a.minutes);
  }
  if (dim === 'commitment') {
    return Object.entries(report.byCommitment)
      .filter(([, slice]) => slice.reserved + slice.estimated > 0)
      .map(([key, slice]) => ({
        id: key,
        label: commitmentLabel(key as CommitmentLevel),
        minutes: slice.reserved + slice.estimated,
        color: '#ddb878',
      }))
      .sort((a, b) => b.minutes - a.minutes);
  }
  if (dim === 'territory') {
    const labels: Record<string, string> = {
      MENTALIDAD: 'Mentalidad',
      FINANZAS: 'Finanzas',
      RELACIONES: 'Relaciones',
      SALUD_FISICA: 'Salud física',
      none: 'Sin ámbito',
    };
    const buckets = new Map<string, number>();
    for (const activity of activities) {
      if (activity.incorporation !== 'INCORPORATED' || activity.role === 'metric') continue;
      const slice = report.byActivity[activity.id];
      const minutes = (slice?.reserved ?? 0) + (slice?.estimated ?? 0);
      if (minutes <= 0) continue;
      const key = activity.territory ?? 'none';
      buckets.set(key, (buckets.get(key) ?? 0) + minutes);
    }
    return [...buckets.entries()]
      .map(([id, minutes]) => ({
        id,
        label: labels[id] ?? id,
        minutes,
        color: id === 'none' ? '#8b909c' : '#ddb878',
      }))
      .sort((a, b) => b.minutes - a.minutes);
  }
  return activities
    .filter((activity) => activity.incorporation === 'INCORPORATED')
    .map((activity) => {
      const slice: Slice = report.byActivity[activity.id] ?? { reserved: 0, estimated: 0, shared: 0 };
      return {
        id: activity.id,
        label: activity.name,
        minutes: slice.reserved + slice.estimated,
        color: TYPE_COLOR[activity.type] ?? '#6d717c',
      };
    })
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}
