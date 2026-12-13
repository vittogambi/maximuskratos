'use client';

import { useMemo, useState } from 'react';
import { CheckboxField } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { TYPE_LABEL } from './catalog';
import { commitmentLabel, isPendingConfig } from './copy';
import { routineKind } from './progression';
import styles from './Fundacion.module.css';
import type { Activity, ActivityType, CommitmentLevel } from './model';
import { DAY_LABEL } from './model';
import { TYPE_COLOR } from './TypeMark';
import {
  WEEK_MINUTES,
  excessMinutes,
  formatMinutes,
  type Slice,
  type TimeReport,
} from './time';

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
        occupied: day.occupiedMinutes,
        estimated: day.estimatedMinutes,
        shared: day.sharedMinutes,
        conflict: day.conflictMinutes,
        summed: day.summedMinutes,
        label: DAY_LABEL[focusDay],
        cap: 24 * 60,
      }
    : {
        occupied: report.occupiedMinutes,
        estimated: report.estimatedMinutes,
        shared: report.sharedMinutes,
        conflict: report.conflictMinutes,
        summed: report.summedMinutes,
        label: 'la semana',
        cap: WEEK_MINUTES,
      };
  const load = figures.occupied + figures.estimated;
  const remaining = Math.max(0, figures.cap - load);
  const excess = Math.max(0, load - figures.cap);
  const overload = scope === 'week' && excessMinutes(report) > 0;
  const rows = useMemo(() => dimensionRows(dim, report, activities), [dim, report, activities]);
  const max = Math.max(1, ...rows.map((row) => row.minutes));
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
  const top = contributors[0] ?? null;
  const kind = routineKind(activities);
  const emptyAnalysis = load <= 0;
  const finding = emptyAnalysis
    ? 'Todavía no hay tiempo configurado para analizar.'
    : overload
      ? `Tu estimación supera las 168 h en ${formatMinutes(excessMinutes(report))}.`
      : top
        ? `${top.activity.name} es lo que más tiempo describe: ${formatMinutes(top.slice.reserved + top.slice.estimated)}.`
        : 'Revisa las actividades para entender este reparto.';

  return (
    <section data-analysis={kind}>
      <h1 className={styles.titleCompact}>Así se reparte tu tiempo</h1>
      <p className={styles.leadTight}>
        {emptyAnalysis
          ? 'Cuando indiques duraciones u horarios, aquí verás cómo se reparte la semana.'
          : clocked
            ? 'El tiempo con horario se cuenta por la unión de intervalos. Lo que no tiene hora entra como estimación.'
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
        <WeekLimit occupied={figures.occupied} estimated={figures.estimated} cap={figures.cap} overload={overload} />
      ) : null}
      {!emptyAnalysis && remaining > 0 ? (
        <p className={styles.muted}>Tiempo sin describir según tu estimación: {formatMinutes(remaining)}.</p>
      ) : null}
      {figures.shared > 0 ? (
        <p className={styles.muted}>El tiempo que ocurre a la vez se cuenta una vez en el total. Cada actividad sigue mostrando su duración.</p>
      ) : null}
      {!emptyAnalysis ? (
        <div className={styles.recovery} role="status">
          <p>{finding}</p>
          {top ? (
            <Button variant="secondary" block onClick={() => onEdit(top.activity.id)}>
              Revisar esta actividad
            </Button>
          ) : null}
        </div>
      ) : null}
      {scope === 'week' && overload ? (
        <div className={styles.warnCard}>
          <strong>Tu estimación supera la semana en {formatMinutes(excess)}</strong>
          <p className={styles.muted}>Revisa la duración de las actividades. La aceptación no corrige un error ni un conflicto.</p>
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
        <summary>Ver cálculo</summary>
        <dl className={styles.statsList}>
          <div>
            <dt>Unión con horario</dt>
            <dd>{formatMinutes(figures.occupied)}</dd>
          </div>
          <div>
            <dt>Estimación sin hora fija</dt>
            <dd>{formatMinutes(figures.estimated)}</dd>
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
            <dt>Suma bruta de duraciones</dt>
            <dd>{formatMinutes(figures.summed)}</dd>
          </div>
        </dl>
        <p className={styles.muted}>
          La plantilla habitual son 168 h. No equivale a ocio ni a la semana civil de America/Santiago.
        </p>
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
  occupied,
  estimated,
  cap,
  overload,
}: {
  occupied: number;
  estimated: number;
  cap: number;
  overload: boolean;
}) {
  const load = occupied + estimated;
  const scale = Math.max(cap, load);
  const occupiedPct = (occupied / scale) * 100;
  const estimatedPct = (estimated / scale) * 100;
  const markerPct = (cap / scale) * 100;
  return (
    <div className={styles.weekLimit}>
      <div className={styles.weekLimitHead}>
        <div>
          <b className={styles.meterValue}>{formatMinutes(load)}</b>
          <span className={styles.muted}>Tiempo descrito</span>
        </div>
        <div className={styles.weekLimitCap}>
          <b>{formatMinutes(cap)}</b>
          <span className={styles.muted}>{cap === WEEK_MINUTES ? 'Tope de la plantilla habitual' : 'Tope del día'}</span>
        </div>
      </div>
      <div className={styles.weekLimitTrack} aria-hidden="true">
        <i className={styles.weekLimitClock} style={{ width: `${occupiedPct}%` }} />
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
          Con horario
          <span>{formatMinutes(occupied)}</span>
        </div>
        <div>
          <i className={styles.swatch} style={{ background: '#c4a574' }} />
          Sin hora fija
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
