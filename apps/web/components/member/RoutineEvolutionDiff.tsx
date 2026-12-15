'use client';

import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Minus, Plus } from 'lucide-react';
import type { RoutineSnapshotActivityEntry, RoutineSnapshotDto } from '@/lib/life-v7-api';
import { formatMinutes } from '@/app/prototipos/vida/v4/time';
import styles from './RoutineEvolutionDiff.module.css';

type DiffKind = 'ADDED' | 'REMOVED' | 'CHANGED' | 'KEPT';

type DiffRow = {
  activityId: string;
  kind: DiffKind;
  title: string;
  detail: string;
};

function formatSnapshotLabel(snap: RoutineSnapshotDto, index: number): string {
  const dt = new Date(snap.capturedAt);
  const datePart = Number.isNaN(dt.getTime())
    ? snap.capturedAt.slice(0, 10)
    : new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
  const timePart = Number.isNaN(dt.getTime())
    ? ''
    : new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit' }).format(dt);
  const origin = snap.source === 'FOUNDATION_CONFIRMED' ? 'Fundación' : `Versión ${index + 1}`;
  return `${datePart}${timePart ? `, ${timePart}` : ''} (${origin})`;
}

function sameNumberList(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, idx) => v === b[idx]);
}

function entryChanged(before: RoutineSnapshotActivityEntry, after: RoutineSnapshotActivityEntry): boolean {
  return (
    before.title !== after.title ||
    before.scheduleKind !== after.scheduleKind ||
    before.weeklyCount !== after.weeklyCount ||
    before.weeklyMinutes !== after.weeklyMinutes ||
    before.unknownDuration !== after.unknownDuration ||
    !sameNumberList(before.days, after.days)
  );
}

/**
 * Compares two immutable routine snapshots strictly by stable `activityId`.
 * Renaming an activity is NEVER reported as removed + added.
 */
export function computeRoutineDiff(before: RoutineSnapshotDto, after: RoutineSnapshotDto): DiffRow[] {
  const beforeMap = new Map(before.payload.activities.map((a) => [a.activityId, a]));
  const afterMap = new Map(after.payload.activities.map((a) => [a.activityId, a]));

  const added: DiffRow[] = [];
  const changed: DiffRow[] = [];
  const removed: DiffRow[] = [];
  const kept: DiffRow[] = [];

  for (const [id, next] of afterMap) {
    const prev = beforeMap.get(id);
    if (!prev) {
      added.push({
        activityId: id,
        kind: 'ADDED',
        title: next.title,
        detail: `Incorporada. ${next.summary}`,
      });
    } else if (entryChanged(prev, next)) {
      const notes: string[] = [];
      if (prev.title !== next.title) notes.push(`Antes llamada «${prev.title}»`);
      if (prev.summary !== next.summary) notes.push(`Antes: ${prev.summary}. Ahora: ${next.summary}`);
      else notes.push(next.summary);
      changed.push({
        activityId: id,
        kind: 'CHANGED',
        title: next.title,
        detail: notes.join('. '),
      });
    } else {
      kept.push({
        activityId: id,
        kind: 'KEPT',
        title: next.title,
        detail: `${next.summary}. Se mantiene`,
      });
    }
  }

  for (const [id, prev] of beforeMap) {
    if (!afterMap.has(id)) {
      removed.push({
        activityId: id,
        kind: 'REMOVED',
        title: prev.title,
        detail: `Retirada de tu rutina habitual. Antes: ${prev.summary}`,
      });
    }
  }

  return [...added, ...changed, ...removed, ...kept];
}

export function RoutineEvolutionDiff({ snapshots }: { snapshots: RoutineSnapshotDto[] }) {
  // Snapshots come ordered newest-first from the API
  const chronological = useMemo(() => [...snapshots].reverse(), [snapshots]);
  const defaultAfterId = snapshots[0]?.id ?? '';
  const defaultBeforeId = snapshots[1]?.id ?? '';

  const [beforeId, setBeforeId] = useState<string>(defaultBeforeId);
  const [afterId, setAfterId] = useState<string>(defaultAfterId);

  const effectiveBefore = useMemo(
    () => snapshots.find((s) => s.id === beforeId) ?? snapshots[1] ?? null,
    [snapshots, beforeId],
  );
  const effectiveAfter = useMemo(
    () => snapshots.find((s) => s.id === afterId) ?? snapshots[0] ?? null,
    [snapshots, afterId],
  );

  const rows = useMemo(() => {
    if (!effectiveBefore || !effectiveAfter) return [];
    return computeRoutineDiff(effectiveBefore, effectiveAfter);
  }, [effectiveBefore, effectiveAfter]);

  if (snapshots.length === 0) return null;

  if (snapshots.length === 1) {
    const only = snapshots[0];
    const dt = new Date(only.capturedAt);
    const dateLabel = Number.isNaN(dt.getTime())
      ? only.capturedAt.slice(0, 10)
      : new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }).format(dt);
    return (
      <section className={styles.card} aria-label="Versión registrada de tu rutina">
        <p className={styles.eyebrow}>EVOLUCIÓN DE TU RUTINA</p>
        <h2 className={styles.title}>Rutina registrada el {dateLabel}</h2>
        <p className={styles.sub}>
          {only.activityCount === 1
            ? '1 actividad habitual registrada en esta versión.'
            : `${only.activityCount} actividades habituales registradas en esta versión.`}{' '}
          Cuando realices un cambio en tu rutina habitual podrás comparar aquí dos versiones reales.
        </p>
        <details className={styles.details}>
          <summary>
            <span>Consultar configuración registrada (solo lectura)</span>
            <Plus size={16} color="#ddb878" aria-hidden="true" />
          </summary>
          <ul className={styles.diffList} style={{ marginTop: 8 }}>
            {only.payload.activities.map((act) => (
              <li key={act.activityId} className={styles.diffRow}>
                <span className={styles.diffBadge} aria-hidden="true">
                  <Check size={15} />
                </span>
                <div>
                  <span className={styles.rowTitle}>{act.title}</span>
                  <span className={styles.rowMeta}>{act.summary}</span>
                </div>
              </li>
            ))}
          </ul>
        </details>
      </section>
    );
  }

  if (!effectiveBefore || !effectiveAfter) return null;

  const hasUnknown =
    effectiveBefore.unknownDurationCount > 0 || effectiveAfter.unknownDurationCount > 0;

  return (
    <section className={styles.card} aria-label="Cómo ha cambiado tu rutina">
      <p className={styles.eyebrow}>EVOLUCIÓN · CAMBIOS EN TU ORGANIZACIÓN</p>
      <h2 className={styles.title}>Cómo ha cambiado tu rutina.</h2>
      <p className={styles.sub}>Observa tu organización en dos momentos reales.</p>

      <div className={styles.selectors}>
        <label className={styles.field}>
          <span className={styles.label}>Antes</span>
          <select
            className={styles.select}
            value={effectiveBefore.id}
            onChange={(e) => setBeforeId(e.target.value)}
          >
            {chronological.map((snap, idx) => (
              <option key={snap.id} value={snap.id}>
                {formatSnapshotLabel(snap, idx)}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Después</span>
          <select
            className={styles.select}
            value={effectiveAfter.id}
            onChange={(e) => setAfterId(e.target.value)}
          >
            {chronological.map((snap, idx) => (
              <option key={snap.id} value={snap.id}>
                {formatSnapshotLabel(snap, idx)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.counts}>
        <div className={styles.countBox}>
          <span className={styles.countLabel}>Actividades habituales antes</span>
          <strong className={styles.countNum}>{effectiveBefore.activityCount}</strong>
        </div>
        <div className={styles.countBox}>
          <span className={styles.countLabel}>Actividades habituales después</span>
          <strong className={styles.countNum}>
            {effectiveAfter.activityCount}
          </strong>
        </div>
      </div>

      <div className={styles.bucketStrip} aria-label="Resumen de cambios en tu organización">
        {[
          { label: 'Incorporaste', count: rows.filter((r) => r.kind === 'ADDED').length },
          { label: 'Cambiaste', count: rows.filter((r) => r.kind === 'CHANGED').length },
          { label: 'Se mantiene', count: rows.filter((r) => r.kind === 'KEPT').length },
          { label: 'Retiraste', count: rows.filter((r) => r.kind === 'REMOVED').length },
        ].map((bucket) => (
          <div key={bucket.label} className={styles.bucketCell}>
            <strong className={styles.bucketNum}>{bucket.count}</strong>
            <span className={styles.bucketLabel}>{bucket.label}</span>
          </div>
        ))}
      </div>

      <h3 className={styles.diffTitle}>Lo que cambió</h3>
      <ul className={styles.diffList}>
        {rows.map((row) => (
          <li key={row.activityId} className={styles.diffRow}>
            <span
              className={`${styles.diffBadge} ${
                row.kind === 'ADDED'
                  ? styles.badgeAdded
                  : row.kind === 'REMOVED'
                    ? styles.badgeRemoved
                    : row.kind === 'CHANGED'
                      ? styles.badgeChanged
                      : ''
              }`}
              aria-hidden="true"
            >
              {row.kind === 'ADDED' ? (
                <Plus size={15} />
              ) : row.kind === 'REMOVED' ? (
                <Minus size={15} />
              ) : row.kind === 'CHANGED' ? (
                <ArrowLeftRight size={15} />
              ) : (
                <Check size={15} />
              )}
            </span>
            <div>
              <span className={styles.rowTitle}>{row.title}</span>
              <span className={styles.rowMeta}>{row.detail}</span>
            </div>
          </li>
        ))}
      </ul>

      <details className={styles.details}>
        <summary>
          <span>Consultar horas y modalidades</span>
          <Plus size={16} color="#ddb878" aria-hidden="true" />
        </summary>
        <div className={styles.hoursGrid}>
          <div className={styles.countBox}>
            <span className={styles.countLabel}>Tiempo cuantificado antes</span>
            <strong style={{ fontSize: 18, color: '#f4f1ea' }}>
              {effectiveBefore.quantifiedMinutes > 0
                ? formatMinutes(effectiveBefore.quantifiedMinutes)
                : 'Sin horas indicadas'}
            </strong>
            {effectiveBefore.unknownDurationCount > 0 ? (
              <span className={styles.rowMeta}>
                {effectiveBefore.unknownDurationCount}{' '}
                {effectiveBefore.unknownDurationCount === 1
                  ? 'actividad sin duración'
                  : 'actividades sin duración'}
              </span>
            ) : null}
          </div>
          <div className={styles.countBox}>
            <span className={styles.countLabel}>Tiempo cuantificado después</span>
            <strong style={{ fontSize: 18, color: '#f4f1ea' }}>
              {effectiveAfter.quantifiedMinutes > 0
                ? formatMinutes(effectiveAfter.quantifiedMinutes)
                : 'Sin horas indicadas'}
            </strong>
            {effectiveAfter.unknownDurationCount > 0 ? (
              <span className={styles.rowMeta}>
                {effectiveAfter.unknownDurationCount}{' '}
                {effectiveAfter.unknownDurationCount === 1
                  ? 'actividad sin duración'
                  : 'actividades sin duración'}
              </span>
            ) : null}
          </div>
        </div>
        {hasUnknown ? (
          <p className={styles.sub} style={{ marginTop: 8 }}>
            Al menos una versión incluye actividades sin duración indicada; las horas muestran solo lo cuantificado y no representan el total de tu semana.
          </p>
        ) : null}
      </details>

      <p className={styles.disclaimer}>
        Estos cambios describen tu organización. No determinan si tu vida mejoró o empeoró.
      </p>
    </section>
  );
}
