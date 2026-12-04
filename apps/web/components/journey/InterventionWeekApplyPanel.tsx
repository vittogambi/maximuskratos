'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { weekPeriodLabel } from '@/lib/dashboard-next';
import { weekLabel } from '@/lib/action-review';
import { getAccessToken } from '@/lib/auth-storage';
import {
  applyInterventionWeekReview,
  fetchPendingInterventionWeek,
  newCommandKey,
} from '@/lib/intervention-api';
import { Button, ButtonLink } from '@/components/ui/Button';
import styles from './WeekReview.module.css';

function effectLine(action: {
  summary: string;
  actionDigest?: string;
  revision?: { occasionsPerWeek?: number; minutesPerOccasion?: number };
}): string {
  if (!action.actionDigest) return action.summary;
  let before: { occasionsPerWeek?: number | null; minutesPerOccasion?: number | null };
  try {
    before = JSON.parse(action.actionDigest) as typeof before;
  } catch {
    return action.summary;
  }
  const beforeTimes = before.occasionsPerWeek;
  const afterTimes = action.revision?.occasionsPerWeek ?? beforeTimes;
  if (beforeTimes == null || afterTimes == null) return action.summary;
  const times = beforeTimes === afterTimes
    ? `${afterTimes} ${afterTimes === 1 ? 'vez' : 'veces'} por semana`
    : `${beforeTimes} → ${afterTimes} veces por semana`;
  const beforeMinutes = before.minutesPerOccasion;
  const afterMinutes = action.revision?.minutesPerOccasion ?? beforeMinutes;
  if (beforeMinutes == null || afterMinutes == null) return times;
  const minutes = beforeMinutes === afterMinutes
    ? `${afterMinutes} min cada vez`
    : `${beforeMinutes} → ${afterMinutes} min cada vez`;
  return `${times} · ${minutes}`;
}

function hasRealChanges(pending: { pending: { choice?: string; actions?: { op: string }[]; additions?: unknown[] }[] } | null): boolean {
  return Boolean(pending?.pending.some((row) =>
    (row.additions?.length ?? 0) > 0
    || (row.actions ?? []).some((item) => item.op !== 'KEEP')
    || (!row.actions?.length && row.choice && row.choice !== 'KEEP'),
  ));
}

export function InterventionWeekApplyPanel({ weekStart, onApplied, refreshToken = 0, openOccasions = 0 }: { weekStart: string; onApplied?: () => void; refreshToken?: number; openOccasions?: number }) {
  const [pending, setPending] = useState<Awaited<ReturnType<typeof fetchPendingInterventionWeek>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [closedWithChanges, setClosedWithChanges] = useState(false);
  const applyKeyRef = useRef<string | null>(null);

  const load = useCallback(async (options?: { keepDone?: boolean }) => {
    const token = getAccessToken();
    if (!token || !weekStart) return;
    setPending(await fetchPendingInterventionWeek(token, weekStart));
    if (!options?.keepDone) setDone(false);
  }, [weekStart]);

  useEffect(() => { void load().catch(() => undefined); }, [load, refreshToken]);

  async function apply() {
    const token = getAccessToken();
    if (!token || !pending?.pending.length) return;
    applyKeyRef.current = applyKeyRef.current ?? newCommandKey('week-apply');
    setBusy(true);
    setError(null);
    try {
      await applyInterventionWeekReview(token, { weekStart: pending.weekStart, commandKey: applyKeyRef.current });
      setClosedWithChanges(hasRealChanges(pending));
      setDone(true);
      onApplied?.();
      await load({ keepDone: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos aplicar los cambios. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  if (pending?.weekClosed && !done) return null;
  if (!pending?.pending.length && !done) return null;

  const appliesFromIso = pending?.appliesFrom ?? null;
  const fromWeekLabel = appliesFromIso ? weekLabel(appliesFromIso) : 'próximo lunes';
  const laterClose = pending?.laterCloseWeek ? weekPeriodLabel(pending.laterCloseWeek) : null;

  return (
    <section className={styles.section} aria-label="Revisar y aplicar">
      <h3 className={styles.sectionTitle}>Revisar mi semana</h3>
      {done ? (
        <>
          <p className={styles.prose} role="status">
            {closedWithChanges
              ? `Ajustes aplicados. Empiezan la ${fromWeekLabel}. La semana quedó cerrada.`
              : 'Semana cerrada. Tus acciones se mantienen.'}
          </p>
          <ButtonLink className={styles.alignStart} href="/semana">
            Ir a la semana siguiente
          </ButtonLink>
        </>
      ) : laterClose ? (
        <>
          <p className={styles.prose}>
            Cerraste la semana del {laterClose}, posterior a esta. Estas decisiones ya no cambian el plan. Si quieres cambiarlo, revísalo en la semana actual.
          </p>
          <ButtonLink className={styles.alignStart} href="/semana/revision">
            Revisar la semana actual
          </ButtonLink>
        </>
      ) : (
        <>
          {hasRealChanges(pending) ? (
            <>
              <ul className={styles.applyList}>
                {pending?.pending.map((row) => (
                  <li key={row.planId}>
                    <strong>{row.planTitle}</strong>
                    {row.actions?.filter((item) => item.op !== 'KEEP').map((item) => <p key={item.actionId}>{effectLine(item)}</p>)}
                    {(row.additions ?? []).map((item) => <p key={item.summary}>{item.summary}</p>)}
                    {!row.actions?.some((item) => item.op !== 'KEEP') && row.choice && row.choice !== 'KEEP' && row.previewSummary ? <p>{row.previewSummary}</p> : null}
                  </li>
                ))}
              </ul>
              <p className={styles.prose}>Los ajustes empiezan la {fromWeekLabel}. Al confirmar también se cierra esta semana.</p>
            </>
          ) : (
            <p className={styles.prose}>Tus acciones se mantienen.</p>
          )}
          {openOccasions > 0 ? (
            <>
              <p className={styles.meta}>
                {openOccasions === 1
                  ? 'Todavía puedes registrar 1 ocasión. Si cierras ahora, queda sin registro y ya no podrás anotarla en esta semana.'
                  : `Todavía puedes registrar ${openOccasions} ${openOccasions === 1 ? 'acción' : 'acciones'}. Si cierras ahora, quedan sin registro y ya no podrás anotarlas en esta semana.`}
              </p>
              <ButtonLink variant="ghost" className={styles.alignStart} href={`/semana?semana=${weekStart}`}>
                Registrar antes de cerrar
              </ButtonLink>
            </>
          ) : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <Button variant="primary" className={styles.alignStart} loading={busy} loadingLabel="Cerrando…" onClick={() => void apply()}>
            {hasRealChanges(pending) ? 'Aplicar ajustes y cerrar semana' : 'Cerrar semana'}
          </Button>
        </>
      )}
    </section>
  );
}
