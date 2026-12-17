'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  fetchInterventionPlan,
  fetchMenA1WeekPrep,
  newCommandKey,
  saveMenA1WeekPrepReview,
  type InterventionPlanView,
  type MenA1WeekPrepView,
} from '@/lib/intervention-api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { InterventionReviewDecision } from './InterventionReviewDecision';
import { PlanOutcomeReview } from './PlanOutcomeReview';
import styles from './WeekReview.module.css';

const PREP_LABEL: Record<string, string> = {
  EMPTY: 'Sin preparar',
  DRAFT: 'Borrador guardado',
  CONFIRMED: 'Preparación confirmada',
  FROZEN: 'Semana cerrada',
};

export function MenA1PlanPanel({
  territory,
  planId,
  weekStart,
  planTitle,
  onActivity,
}: {
  territory: string;
  planId: string;
  weekStart: string;
  planTitle?: string;
  onActivity?: () => void;
}) {
  const [plan, setPlan] = useState<InterventionPlanView | null>(null);
  const [prep, setPrep] = useState<MenA1WeekPrepView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const latest = useRef(0);
  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    const request = latest.current + 1;
    latest.current = request;
    const [planView, prepView] = await Promise.all([
      fetchInterventionPlan(token, territory, planId, weekStart),
      fetchMenA1WeekPrep(token, territory, planId, weekStart),
    ]);
    if (request !== latest.current) return;
    setPlan(planView);
    setPrep(prepView);
  }, [territory, planId, weekStart]);

  useEffect(() => { void load().catch((err: Error) => setError(err.message)); }, [load]);

  async function savePriorityOutcome(priorityId: string, outcome: 'ACHIEVED' | 'NOT_ACHIEVED' | 'UNKNOWN') {
    if (!prep?.editable || prep.status === 'FROZEN') return;
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const active = prep.prep.priorities.filter((row) => row.advance.trim());
      const next = {
        priorities: active.map((row) => ({
          id: row.id,
          outcome: row.id === priorityId
            ? outcome
            : (prep.reviewOutcomes?.priorities.find((item) => item.id === row.id)?.outcome ?? 'UNKNOWN'),
        })),
      };
      await saveMenA1WeekPrepReview(token, territory, planId, {
        weekStart: prep.weekStart,
        outcomes: next,
        commandKey: newCommandKey(`prep-review-${planId}`),
      });
      await load();
      onActivity?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  if (!plan || !prep) return null;

  const prepHref = `/planes/${planId}/preparar?territorio=${territory}&weekStart=${encodeURIComponent(weekStart)}`;
  const prepAction = prep.status === 'EMPTY' || prep.status === 'DRAFT'
    ? (prep.status === 'DRAFT' ? 'Continuar borrador' : 'Preparar mis prioridades')
    : 'Ver preparación';

  const priorities = prep.prep.priorities.filter((row) => row.advance.trim());

  return (
    <section className={styles.panel} aria-label={planTitle ?? plan.template.title}>
      <header className={styles.head}>
        <h2 className={styles.planTitle}>{planTitle ?? plan.template.title}</h2>
        <p className={styles.meta}>
          Preparación: {PREP_LABEL[prep.status] ?? prep.status}.
          {prep.weekClosed ? ' Esta semana ya se cerró.' : null}
        </p>
        {prep.weekClosed ? null : (
          <ButtonLink variant="ghost" className={styles.alignStart} href={prepHref}>{prepAction}</ButtonLink>
        )}
      </header>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Qué ocurrió</h3>
        {(prep.status === 'CONFIRMED' || prep.status === 'FROZEN') && priorities.length > 0 ? (
          <ul className={styles.prepList}>
            {priorities.map((row) => {
              const outcome = prep.reviewOutcomes?.priorities.find((item) => item.id === row.id)?.outcome;
              return (
              <li key={row.id} className={styles.prepItem}>
                <p className={styles.body}>
                  {row.advance}
                  {prep.prep.primaryId === row.id ? ' (principal)' : ''}
                </p>
                {prep.status === 'FROZEN' ? (
                  <p className={styles.meta}>
                    {outcome === 'ACHIEVED'
                      ? 'Avanzó.'
                      : outcome === 'NOT_ACHIEVED'
                        ? 'No avanzó.'
                        : outcome === 'UNKNOWN'
                          ? 'Todavía no lo sé.'
                          : 'Sin anotar.'}
                  </p>
                ) : (
                  <div className={styles.choices} role="group" aria-label={`Avance de ${row.advance}`}>
                    {(['ACHIEVED', 'NOT_ACHIEVED', 'UNKNOWN'] as const).map((outcome) => (
                      <Button
                        key={outcome}
                        disabled={busy}
                        aria-pressed={prep.reviewOutcomes?.priorities.find((item) => item.id === row.id)?.outcome === outcome}
                        onClick={() => void savePriorityOutcome(row.id, outcome)}
                      >
                        {outcome === 'ACHIEVED' ? 'Avanzó' : outcome === 'NOT_ACHIEVED' ? 'No avanzó' : 'Todavía no lo sé'}
                      </Button>
                    ))}
                  </div>
                )}
              </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.prose}>Confirma tus prioridades para revisar el avance.</p>
        )}
        <PlanOutcomeReview
          territory={territory}
          planId={planId}
          view={plan}
          weekStart={weekStart}
          onSaved={() => { void load(); onActivity?.(); }}
        />
        {prep.indicatorPreview?.complete && prep.indicatorPreview.value != null ? (
          <p className={styles.prose}>
            Resultado de la semana: {prep.indicatorPreview.value}
            {prep.minimum ? ' (prioridad principal lograda)' : ` de ${priorities.length} prioridades`}.
          </p>
        ) : null}
      </div>

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Qué conviene hacer</h3>
        <InterventionReviewDecision
          territory={territory}
          planId={planId}
          view={plan}
          weekStart={weekStart}
          hideWeekApply
          onSaved={() => { void load(); onActivity?.(); }}
        />
      </div>
    </section>
  );
}
