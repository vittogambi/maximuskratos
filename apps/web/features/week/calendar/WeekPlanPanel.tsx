'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Check, ChevronDown, ChevronRight, Link2, Target } from 'lucide-react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { journeyCalendar, type CalendarPayload } from '@/lib/journey-api';
import { fetchActionLinks, type PlanActionActivityLinkDto } from '@/lib/life/life-records-api';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { formatMinutes } from '@/lib/life/time';
import { ButtonLink } from '@/components/ui/Button';
import { CollapseMotion } from '@/components/motion/MkMotion';
import { ActionRecordSheet, type RecordTargetAction } from '@/features/week/records/ActionRecordSheet';
import styles from './WeekPlanPanel.module.css';

export function WeekPlanPanel({
  selectedDayIso,
  timeAnalysisNode,
}: {
  selectedDayIso: string;
  timeAnalysisNode: React.ReactNode;
}) {
  const [calendar, setCalendar] = useState<CalendarPayload | null>(null);
  const [links, setLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [showTimeAnalysis, setShowTimeAnalysis] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.all([
      journeyCalendar(token).catch(() => null),
      fetchActionLinks(token).catch(() => [] as PlanActionActivityLinkDto[]),
    ]).then(([cal, actionLinks]) => {
      setCalendar(cal);
      setLinks(actionLinks);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activePlans = useMemo(
    () =>
      (calendar?.plans ?? []).filter((p) => {
        const s = p.stage ?? p.status;
        return s === 'ACTIVE' || s === 'MAINTENANCE';
      }),
    [calendar?.plans],
  );

  const activeActions = useMemo(
    () =>
      activePlans.flatMap((plan) =>
        (plan.actions ?? [])
          .filter((a) => a.active)
          .map((action) => ({
            ...action,
            planId: plan.id,
            planTitle: plan.title,
          })),
      ),
    [activePlans],
  );

  const linkByActionId = useMemo(() => {
    const map = new Map<string, PlanActionActivityLinkDto>();
    for (const row of links) map.set(row.planActionId, row);
    return map;
  }, [links]);

  const dayToRecord = selectedDayIso || calendar?.today || '';

  return (
    <div className={styles.stack}>
      {activeActions.length > 0 ? (
        <section className={styles.card} aria-label="Acciones de tus planes">
          <div className={styles.head}>
            <span className={styles.headTitle}>
              <Target size={15} color="#7ac99c" aria-hidden="true" />
              <h2>Acciones de tus planes</h2>
            </span>
            <Link href="/planes" className={styles.goldLink}>
              Planes
            </Link>
          </div>
          <ul className={styles.list}>
            {activeActions.map((action) => {
              const link = linkByActionId.get(action.id);
              const rec = (calendar?.records ?? []).find(
                (r) => r.actionId === action.id && r.day === dayToRecord,
              );
              const isDone = rec?.status === 'DONE';
              const isPartial = rec?.status === 'PARTIAL';
              const isSkipped = rec?.status === 'SKIPPED';
              const mins = (action as { minutesPerOccasion?: number | null }).minutesPerOccasion ?? null;
              return (
                <li key={action.id} className={styles.row}>
                  <div className={styles.rowBody}>
                    <strong className={styles.title}>{briefActionTitle(action.title)}</strong>
                    <span className={styles.meta}>
                      {link ? (
                        <span className={styles.linkTag}>
                          <Link2 size={12} aria-hidden="true" />
                          Vinculada con {link.lifeActivityTitle}
                        </span>
                      ) : mins ? (
                        `${formatMinutes(mins)} · Acción de plan`
                      ) : (
                        'Acción flexible de tu plan'
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={isDone ? styles.doneBtn : styles.recBtn}
                    onClick={() =>
                      setRecordTarget({
                        actionId: action.id,
                        planId: action.planId,
                        title: briefActionTitle(action.title),
                        day: dayToRecord,
                        doneWhen: action.doneWhen,
                        currentStatus: rec?.status,
                        currentNote: rec?.note,
                        currentRevision: typeof rec?.revision === 'number' ? rec.revision : null,
                      })
                    }
                  >
                    {isDone ? (
                      <>
                        <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                        Hecha
                      </>
                    ) : isPartial ? (
                      'Parcial'
                    ) : isSkipped ? (
                      'No hecha'
                    ) : (
                      'Registrar'
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* On-demand 168h time analysis (preserved with full precision, secondary by default) */}
      <section className={styles.card} aria-label="Comprender mi tiempo">
        <button
          type="button"
          className={styles.disclosureBtn}
          aria-expanded={showTimeAnalysis}
          onClick={() => setShowTimeAnalysis((open) => !open)}
        >
          <span className={styles.disclosureLeft}>
            <span className={styles.iconBox} aria-hidden="true">
              <BarChart3 size={16} />
            </span>
            <span>
              <strong className={styles.title}>Comprender mi tiempo</strong>
              <span className={styles.meta}>Análisis opcional de tu distribución</span>
            </span>
          </span>
          {showTimeAnalysis ? (
            <ChevronDown size={16} color="var(--color-text-secondary)" aria-hidden="true" />
          ) : (
            <ChevronRight size={16} color="var(--color-text-secondary)" aria-hidden="true" />
          )}
        </button>
        <CollapseMotion open={showTimeAnalysis}>
          <div className={styles.analysisInner}>{timeAnalysisNode}</div>
        </CollapseMotion>
      </section>

      <ButtonLink variant="secondary" block href="/semana/revision">
        Revisar esta semana
      </ButtonLink>

      <ActionRecordSheet
        open={Boolean(recordTarget)}
        target={recordTarget}
        onClose={() => setRecordTarget(null)}
        onSaved={() => load()}
      />
    </div>
  );
}
