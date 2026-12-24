'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Circle, Contrast, Minus } from 'lucide-react';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { civilDayLabel } from '@/lib/dashboard-next';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { invalidatePlansListCache } from '@/lib/plans-cache';
import {
  fetchPlanSummary,
  journeyCalendar,
  transitionPlanStage,
  type CalendarPayload,
  type PlanSummary,
} from '@/lib/journey-api';
import { addIsoDays, longCivilDay, santiagoToday, shortWeekRange } from '@/lib/life/life-week';
import { LINK_OPTIONS } from '@/lib/plan-design';
import { briefActionTitle } from '@/lib/catalog-presentation';
import { planStageLabel, territoryDisplayLabel } from '@/lib/territory-ui-copy';
import { planStageTone } from '@/components/member/plan-stage-tone';
import { PlanOutcomeContractEditor } from './PlanOutcomeContractEditor';
import { PlanLifeBridge } from './PlanLifeBridge';
import { ActionRecordSheet, type RecordTargetAction } from '@/features/week/records/ActionRecordSheet';
import { DailyReflectionSheet } from '@/features/week/records/DailyReflectionSheet';
import { LivingDateStrip } from '@/features/week/calendar/LivingDateStrip';
import {
  fetchCalendarSummary,
  monthGridBoundsFor,
  weekBoundsFor,
  type DayActivitySummaryDto,
} from '@/lib/calendar-summary-api';
import {
  fetchDailyReflections,
  type DailyReflectionDto,
  type PlanActionActivityLinkDto,
} from '@/lib/life/life-records-api';
import styles from './PlanDetailScreen.module.css';

const LINK_LABELS: Record<string, string> = Object.fromEntries(
  LINK_OPTIONS.map((row) => [row.value, row.label.replace(/\.$/, '')]),
);

const PENDING_FIELD_COPY: Record<string, string> = {
  CRITERION: 'Falta concretar cómo reconocerás el resultado',
  CRITERION_CONFIRM: 'Falta confirmar el criterio',
  EVIDENCE: 'Falta definir qué evidencia usarás',
  CHECK_AT: 'Falta fijar la fecha de comprobación',
};

function pendingFieldMessages(fields: string[] | undefined): string[] {
  if (!fields?.length) return [];
  return fields.map((field) => PENDING_FIELD_COPY[field] ?? 'Falta completar un dato del resultado');
}

function dedicationLine(load: { weeklyMinutes: number; occasionsPerWeek?: number | null }): string {
  const n = load.occasionsPerWeek ?? 1;
  const sessions = n === 1 ? '1 sesión prevista' : `${n} sesiones previstas`;
  return `Tiempo estimado: ${load.weeklyMinutes} min por semana, ${sessions}.`;
}

function RowChevron() {
  return <ChevronRight size={20} className={styles.chevron} aria-hidden="true" />;
}

function primaryAction(summary: PlanSummary, todayIso: string) {
  const stage = summary.stage;
  if (stage === 'PREPARING') return { label: 'Continuar diseño', href: `/disenar/${summary.id}` };
  if (stage === 'PAUSED') return { label: 'Retomar el plan', action: 'resume' as const };
  if (stage === 'CLOSED') return { label: 'Ver historial', href: '/memoria' };
  if (stage === 'ACTIVE' || stage === 'MAINTENANCE') {
    const reviewDue = Boolean(summary.reviewAt && todayIso >= summary.reviewAt.slice(0, 10));
    return reviewDue
      ? { label: 'Revisar mi avance', href: `/semana/revision?planId=${summary.id}` }
      : { label: 'Organizar mis acciones', href: `/semana?planId=${summary.id}` };
  }
  return null;
}

export function PlanDetailScreen({ planId }: { planId: string }) {
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [calendar, setCalendar] = useState<CalendarPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorFocus, setEditorFocus] = useState<'evidence' | 'general'>('general');
  const [toolsOpen, setToolsOpen] = useState(true);
  const [actionLinks, setActionLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [planReflections, setPlanReflections] = useState<DailyReflectionDto[]>([]);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => santiagoToday());
  const [calView, setCalView] = useState<'week' | 'month'>('week');
  const [planSummaries, setPlanSummaries] = useState<Record<string, DayActivitySummaryDto>>({});
  const [summaryBump, setSummaryBump] = useState(0);
  const todayIso = calendar?.today ?? santiagoToday();
  const initializedDateRef = useRef(false);

  useEffect(() => {
    if (calendar?.today && !initializedDateRef.current) {
      initializedDateRef.current = true;
      setSelectedDate(calendar.today);
    }
  }, [calendar?.today]);

  const activeWeekStart = weekBoundsFor(selectedDate).weekStart;
  const currentWeekStart = calendar?.currentWeekStart ?? weekBoundsFor(todayIso).weekStart;

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    void journeyCalendar(token, undefined, activeWeekStart)
      .then((cal) => {
        if (!cancelled) setCalendar(cal);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeWeekStart, summaryBump]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    const bounds = calView === 'month' ? monthGridBoundsFor(selectedDate) : weekBoundsFor(selectedDate);
    void fetchCalendarSummary(token, { from: bounds.from, to: bounds.to, planId }).then((res) => {
      if (cancelled || !res) return;
      setPlanSummaries((prev) => {
        const next = { ...prev };
        for (const row of res.days) next[row.date] = row;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, calView, planId, summaryBump]);
  const toolsPanelId = useId();
  const [resuming, setResuming] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const pauseTriggerRef = useRef<HTMLButtonElement>(null);
  const [closing, setClosing] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeNote, setCloseNote] = useState('');
  const closeTriggerRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(() => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver este plan.');
      setSummary(null);
      return;
    }
    setError(null);
    const request = latest.current + 1;
    latest.current = request;
    void Promise.all([
      fetchPlanSummary(token, planId),
      journeyCalendar(token).catch(() => null),
    ])
      .then(([row, cal]) => {
        if (request !== latest.current) return;
        setSummary(row);
        if (cal) setCalendar(cal);
      })
      .catch(() => {
        if (request !== latest.current) return;
        setSummary(null);
        setError('No pudimos cargar este plan. Inténtalo nuevamente.');
      });
  }, [planId]);

  useEffect(() => {
    setSummary(null);
    setError(null);
    reload();
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    void fetchDailyReflections(token)
      .then((rows) => {
        if (cancelled) return;
        setPlanReflections(rows);
      })
      .catch(() => {
        if (!cancelled) setPlanReflections([]);
      });
    return () => {
      cancelled = true;
    };
  }, [reload, planId]);

  if (error && !summary) {
    return (
      <div className="mk-plans-wrap">
        <Link href="/planes" className="mk-mx__textlink mk-plans-back">Tus planes</Link>
        <MemberNote
          tone="error"
          actions={(
            <Button variant="primary" onClick={reload}>
              Reintentar
            </Button>
          )}
        >
          <p>{error}</p>
        </MemberNote>
      </div>
    );
  }

  if (!summary) {
    return <MemberLoading label="Cargando el plan" lines={2} />;
  }

  const stage = summary.stage;
  const closed = stage === 'CLOSED';
  const paused = stage === 'PAUSED';
  const active = stage === 'ACTIVE';
  const open = stage === 'ACTIVE' || stage === 'MAINTENANCE';
  const preparing = stage === 'PREPARING';
  const contractMeta = summary.outcomeContractMeta ?? { complete: true, pendingFields: [], recoveredFromLegacy: false };
  const contractIncomplete = Boolean(contractMeta && !contractMeta.complete);
  const primary = primaryAction(summary, todayIso);
  const exploring = summary.resultMode === 'EXPLORATION';
  const designedActions = summary.actions ?? [];
  const weekStart = activeWeekStart;
  const weekEnd = addIsoDays(weekStart, 6);
  const isFuturePreview = selectedDate > todayIso;
  const isPastWeek = weekStart < currentWeekStart;
  const calendarPlanActions =
    (calendar?.plans ?? []).find((p) => p.id === planId)?.actions ?? [];
  const lineageIdsFor = (actionId: string) => {
    const ids = new Set<string>([actionId]);
    let cursor: string | null | undefined = actionId;
    while (cursor) {
      const node = calendarPlanActions.find((a) => a.id === cursor) as { replacesActionId?: string | null } | undefined;
      const prev = node?.replacesActionId ?? null;
      if (!prev || ids.has(prev)) break;
      ids.add(prev);
      cursor = prev;
    }
    return ids;
  };
  const weekRecordsFor = (actionId: string) => {
    const ids = lineageIdsFor(actionId);
    return (calendar?.records ?? [])
      .filter((r) => ids.has(r.actionId) && r.day >= weekStart && r.day <= weekEnd && r.status !== 'PENDING')
      .sort((a, b) => a.day.localeCompare(b.day));
  };
  const leadRecurringAction =
    [...designedActions].sort((a, b) => (b.occasionsPerWeek ?? 1) - (a.occasionsPerWeek ?? 1))[0] ?? null;
  const secondaryWeekActions = leadRecurringAction
    ? designedActions.filter((a) => a.id !== leadRecurringAction.id)
    : [];
  const showLogro =
    (stage === 'ACTIVE' || stage === 'MAINTENANCE')
    && !exploring
    && Boolean(summary.outcomeContractComplete && summary.outcomeCriterion?.trim());
  const checkLabel = summary.outcomeContract?.checkAt
    ? civilDayLabel(summary.outcomeContract.checkAt)
    : null;
  const pendingFields = contractMeta.pendingFields ?? [];
  const onlyEvidencePending =
    contractIncomplete && pendingFields.length === 1 && pendingFields[0] === 'EVIDENCE';
  const pendingNotes =
    contractIncomplete && !onlyEvidencePending ? pendingFieldMessages(pendingFields) : [];
  const canEditOutcome = Boolean(summary.territory && summary.hasInterventionProposal) && !closed;
  const showMenPrep = summary.territory === 'MENTALIDAD' && !closed && (open || preparing);
  const hasDirectionStatement = Boolean(summary.directionAtCreation?.statement?.trim());
  const hasHistorialContent = Boolean(
    summary.observedEvidence?.trim()
    || summary.learningNote?.trim()
    || closed,
  );
  const manageTitle = hasHistorialContent ? 'Opciones e historial' : 'Opciones del plan';
  const showManage = open || paused || hasHistorialContent || Boolean(summary.reviewAt && !closed);
  const showToolsToggle = Boolean(summary.strategyTitle || summary.protectNote?.trim());

  function openOutcomeEditor(focus: 'evidence' | 'general') {
    setEditorFocus(focus);
    setEditorOpen(true);
  }

  return (
    <div className="mk-plans-wrap mk-plans-detail">
      <Link href="/planes" className="mk-mx__textlink mk-plans-back">Tus planes</Link>
      <header className="mk-plans-detail__head">
        <p className="mk-plans-card__top">
          <span className="mk-plans-card__eyebrow">{territoryDisplayLabel(summary.territory)}</span>
          <span className={styles.badges}>
            <span className={exploring ? styles.modeExplore : styles.modeResult}>
              {exploring ? 'Exploración' : 'Resultado'}
            </span>
            <span className="mk-mx__state" data-tone={planStageTone(stage ?? '')}>{planStageLabel(stage)}</span>
          </span>
        </p>
        <h1 className="mk-plans-detail__title">{summary.title}</h1>
        {summary.whyItMatters ? (
          <div className="mk-plans-motivo">
            <p className="mk-plans-meta-label">Por qué te importa</p>
            <p className="mk-plans-body">{summary.whyItMatters}</p>
          </div>
        ) : null}
        {primary?.href ? (
          <ButtonLink variant="primary" href={primary.href}>
            {primary.label}
          </ButtonLink>
        ) : primary?.action === 'resume' ? (
          <Button
            variant="primary"
            loading={resuming}
            loadingLabel="Retomando…"
            onClick={() => {
              const token = getAccessToken();
              if (!token) return;
              setResuming(true);
              void transitionPlanStage(token, planId, { toStage: 'ACTIVE', reason: 'RETURN' })
                .then(() => {
                  invalidatePlansListCache();
                  reload();
                })
                .catch(() => setMessage('No pudimos retomar el plan. Inténtalo nuevamente.'))
                .finally(() => setResuming(false));
            }}
          >
            {primary.label}
          </Button>
        ) : null}
        {message && !pauseOpen ? <p className="mk-m-error" role="alert">{message}</p> : null}
      </header>

      <div className={styles.workspaceGrid}>
        <div className={styles.strategicCol}>
      {open && designedActions.length > 0 ? (
        <section className={`mk-mx-surface mk-plans-block ${styles.weekCard}`} aria-label="Esta semana">
          <div className={styles.weekHead}>
            <span className={styles.weekEyebrow}>
              {weekStart === currentWeekStart ? 'Esta semana' : isPastWeek ? 'Semana anterior' : 'Próxima semana'}
            </span>
            <span className={styles.weekRange}>{shortWeekRange(weekStart)}</span>
          </div>
          <div className={styles.weekStrip}>
          <LivingDateStrip
            todayIso={todayIso}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            summaries={planSummaries}
            layoutContext={`plan-${planId}`}
            viewMode={calView}
            onViewModeChange={setCalView}
          />
          </div>
          {isFuturePreview ? (
            <p className={styles.weekSummaryLine} role="status">
              Puedes organizar fechas futuras, pero podrás registrar lo ocurrido cuando llegue este día.
            </p>
          ) : isPastWeek && calendar?.hasHistoricalPlanData === false ? (
            <p className={styles.weekSummaryLine}>
              No disponemos de planificación histórica para esa semana.
            </p>
          ) : null}
          {leadRecurringAction ? (() => {
            const recs = weekRecordsFor(leadRecurringAction.id);
            const planned = Math.max(1, leadRecurringAction.occasionsPerWeek ?? 1);
            const doneCount = recs.filter((r) => r.status === 'DONE').length;
            const partialCount = recs.filter((r) => r.status === 'PARTIAL').length;
            const skippedCount = recs.filter((r) => r.status === 'SKIPPED').length;
            return (
              <div className={styles.weekActionBlock}>
                <p className={styles.weekActionTitle}>{leadRecurringAction.title}</p>
                {planned === 1 ? (() => {
                  const rec = recs[0];
                  const occKey = (rec as { occurrenceKey?: string } | undefined)?.occurrenceKey;
                  const st = rec?.status;
                  const label =
                    st === 'DONE'
                      ? 'Realizada'
                      : st === 'PARTIAL'
                        ? 'Parcial'
                        : st === 'SKIPPED'
                          ? 'No realizada'
                          : st === 'NOT_APPLICABLE'
                            ? 'No correspondía'
                            : 'Sin registro';
                  return (
                    <button
                      type="button"
                      disabled={isFuturePreview}
                      className={`${styles.sessionCard} ${st === 'DONE' ? styles.sessionDone : ''} ${st === 'PARTIAL' ? styles.sessionPartial : ''}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        width: '100%',
                        padding: '12px 14px',
                        minHeight: 52,
                        textAlign: 'left',
                      }}
                      onClick={() => {
                        if (isFuturePreview) return;
                        setRecordTarget({
                          actionId: leadRecurringAction.id,
                          planId,
                          title: leadRecurringAction.title,
                          territoryLabel: summary.territory ? territoryDisplayLabel(summary.territory) : null,
                          day: rec?.day ?? (selectedDate <= todayIso ? selectedDate : todayIso),
                          occurrenceKey: occKey,
                          doneWhen: leadRecurringAction.doneWhen,
                          currentStatus: rec?.status,
                          currentNote: rec?.note,
                          currentRevision: typeof rec?.revision === 'number' ? rec.revision : null,
                        });
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <span className={styles.sessionIcon} aria-hidden="true">
                          {st === 'DONE' ? (
                            <Check size={16} strokeWidth={2.5} />
                          ) : st === 'PARTIAL' ? (
                            <Contrast size={16} />
                          ) : st === 'SKIPPED' || st === 'NOT_APPLICABLE' ? (
                            <Minus size={15} />
                          ) : (
                            <Circle size={15} />
                          )}
                        </span>
                        <span>
                          <strong className={styles.sessionNum} style={{ display: 'block' }}>
                            {rec?.day ? `${longCivilDay(rec.day)}` : 'Sesión de la semana'}
                          </strong>
                          <span className={styles.sessionState}>{label}</span>
                        </span>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  );
                })() : planned <= 4 ? (
                  <div className={styles.sessionGrid} role="group" aria-label={`Sesiones de ${leadRecurringAction.title}`}>
                    {Array.from({ length: planned }, (_, idx) => {
                      const rec = recs[idx];
                      const occKey = (rec as { occurrenceKey?: string } | undefined)?.occurrenceKey;
                      const st = rec?.status;
                      const label =
                        st === 'DONE'
                          ? 'Realizada'
                          : st === 'PARTIAL'
                            ? 'Parcial'
                            : st === 'SKIPPED'
                              ? 'No realizada'
                              : st === 'NOT_APPLICABLE'
                                ? 'No correspondía'
                                : 'Sin registro';
                      const targetDay = rec?.day ?? (selectedDate <= todayIso ? selectedDate : todayIso);
                      const usedKeysOnTargetDay = new Set(
                        recs
                          .filter((r) => r.day === targetDay)
                          .map((r) => (r as { occurrenceKey?: string }).occurrenceKey || 'default'),
                      );
                      const nextFreeKey = (() => {
                        if (!usedKeysOnTargetDay.has('default')) return 'default';
                        for (let slot = 2; slot <= Math.max(planned + 2, 10); slot += 1) {
                          const candidate = `slot-${slot}`;
                          if (!usedKeysOnTargetDay.has(candidate)) return candidate;
                        }
                        return `slot-${idx + 1}`;
                      })();
                      const shortDayText = rec?.day
                        ? `${longCivilDay(rec.day).slice(0, 3)} ${Number(rec.day.slice(8))}`
                        : null;
                      return (
                        <button
                          key={rec?.id ?? `slot-${idx}`}
                          type="button"
                          disabled={isFuturePreview}
                          aria-label={`Sesión ${idx + 1}${rec?.day ? `, ${longCivilDay(rec.day)}` : ''}, ${label}`}
                          className={`${styles.sessionCard} ${st === 'DONE' ? styles.sessionDone : ''} ${st === 'PARTIAL' ? styles.sessionPartial : ''}`}
                          onClick={() => {
                            if (isFuturePreview) return;
                            setRecordTarget({
                              actionId: leadRecurringAction.id,
                              planId,
                              title: leadRecurringAction.title,
                              territoryLabel: summary.territory ? territoryDisplayLabel(summary.territory) : null,
                              day: targetDay,
                              occurrenceKey: occKey ?? nextFreeKey,
                              doneWhen: leadRecurringAction.doneWhen,
                              currentStatus: rec?.status,
                              currentNote: rec?.note,
                              currentRevision: typeof rec?.revision === 'number' ? rec.revision : null,
                            });
                          }}
                        >
                          <span className={styles.sessionIcon} aria-hidden="true">
                            {st === 'DONE' ? (
                              <Check size={16} strokeWidth={2.5} />
                            ) : st === 'PARTIAL' ? (
                              <Contrast size={16} />
                            ) : st === 'SKIPPED' || st === 'NOT_APPLICABLE' ? (
                              <Minus size={15} />
                            ) : (
                              <Circle size={15} />
                            )}
                          </span>
                          <strong className={styles.sessionNum}>{`Sesión ${idx + 1}`}</strong>
                          {shortDayText ? (
                            <span style={{ fontSize: '11.5px', color: 'var(--color-text-secondary)', lineHeight: 1.1 }}>
                              {shortDayText}
                            </span>
                          ) : null}
                          <span className={styles.sessionState}>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <details className={styles.manySessions}>
                    <summary className={styles.manySummary}>
                      {`${doneCount} realizadas, ${partialCount} parciales, ${Math.max(0, planned - recs.length)} sin registro de ${planned} previstas`}
                    </summary>
                    <ul className={styles.manyList}>
                      {recs.map((rec, i) => (
                        <li key={`${rec.id}-${i}`} className={styles.manyItem}>
                          <span>{longCivilDay(rec.day)}</span>
                          <span>
                            {rec.status === 'DONE'
                              ? 'Realizada'
                              : rec.status === 'PARTIAL'
                                ? 'Parcial'
                                : rec.status === 'SKIPPED'
                                  ? 'No realizada'
                                  : 'No correspondía'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <p className={styles.weekSummaryLine}>
                  {doneCount + partialCount + skippedCount > 0
                    ? [
                        doneCount > 0 ? `${doneCount} ${doneCount === 1 ? 'realizada' : 'realizadas'}` : null,
                        partialCount > 0 ? `${partialCount} ${partialCount === 1 ? 'parcial' : 'parciales'}` : null,
                        skippedCount > 0 ? `${skippedCount} ${skippedCount === 1 ? 'no realizada' : 'no realizadas'}` : null,
                      ]
                        .filter(Boolean)
                        .join(', ')
                    : 'Sin registros todavía esta semana.'}
                </p>
              </div>
            );
          })() : null}

          {secondaryWeekActions.length > 0 ? (
            <ul className={styles.secondaryActions}>
              {secondaryWeekActions.map((act) => {
                const recs = weekRecordsFor(act.id);
                const latestRec = recs[recs.length - 1];
                return (
                  <li key={act.id} className={styles.secondaryRow}>
                    <div className={styles.secondaryMeta}>
                      <span className={styles.secondaryTitle}>{`También: ${act.title}`}</span>
                      <span className={styles.secondaryState}>
                        {latestRec?.status === 'DONE'
                          ? 'Realizada'
                          : latestRec?.status === 'PARTIAL'
                            ? 'Parcial'
                            : latestRec?.status === 'SKIPPED'
                              ? 'No realizada'
                              : 'Sin registro esta semana'}
                      </span>
                    </div>
                    <span className={styles.secondaryAction}>
                      <Button
                        variant="ghost"
                        disabled={isFuturePreview}
                        onClick={() => {
                          if (isFuturePreview) return;
                          setRecordTarget({
                            actionId: act.id,
                            planId,
                            title: act.title,
                            territoryLabel: summary.territory ? territoryDisplayLabel(summary.territory) : null,
                            day: latestRec?.day ?? (selectedDate <= todayIso ? selectedDate : todayIso),
                            occurrenceKey: (latestRec as { occurrenceKey?: string } | undefined)?.occurrenceKey,
                            doneWhen: act.doneWhen,
                            currentStatus: latestRec?.status,
                            currentNote: latestRec?.note,
                            currentRevision: typeof latestRec?.revision === 'number' ? latestRec.revision : null,
                          });
                        }}
                      >
                        Registrar
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="mk-mx-surface mk-plans-block mk-plans-block--summary">
        <h2 className="mk-plans-section-title">{exploring ? 'Lo que exploras' : 'Mi resultado'}</h2>
        <p className="mk-plans-lead">{summary.outcome}</p>
        {summary.outcomeCriterion && summary.outcomeCriterion.trim().toLowerCase() !== summary.outcome.trim().toLowerCase() ? (
          <p className="mk-plans-body">{exploring ? 'Quieres saber: ' : 'Lo reconocerás cuando: '}{summary.outcomeCriterion}</p>
        ) : null}
        {(checkLabel || summary.evidenceHint?.trim()) ? (
          <p className="mk-plans-meta-label">
            {[checkLabel ? `Comprobación: ${checkLabel}` : null, summary.evidenceHint?.trim() ? `Evidencia: ${summary.evidenceHint.trim()}` : null].filter(Boolean).join('. ')}
          </p>
        ) : null}
        {!exploring ? (
          <p className={styles.evidenceDistinction}>
            {summary.stage === 'CLOSED' && summary.observedEvidence?.trim()
              ? 'Resultado cerrado con tu evidencia registrada.'
              : 'Resultado aún sin comprobar. La ejecución de acciones no confirma por sí sola el resultado.'}
          </p>
        ) : null}
        {canEditOutcome && !editorOpen ? (
          contractIncomplete ? (
            <div className={styles.inlineAction}>
              <Button
                variant="secondary"
                block
                onClick={() => openOutcomeEditor(onlyEvidencePending ? 'evidence' : 'general')}
              >
                Definir cómo reconoceré mi avance
              </Button>
            </div>
          ) : (
            <div className={styles.inlineAction}>
              <Button
                variant="ghost"
                onClick={() => openOutcomeEditor('general')}
              >
                Editar resultado
              </Button>
            </div>
          )
        ) : null}
      </section>

      {canEditOutcome ? (
        <PlanOutcomeContractEditor
          territory={summary.territory!.toLowerCase()}
          planId={planId}
          contract={summary.outcomeContract ?? null}
          meta={contractMeta}
          fallbackOutcome={summary.outcome}
          open={editorOpen}
          initialFocus={editorFocus === 'evidence' ? 'evidence' : null}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            invalidatePlansListCache();
            reload();
          }}
        />
      ) : null}

      <section className="mk-mx-surface mk-plans-block">
        <h2 className="mk-plans-section-title">
          {stage === 'PREPARING'
            ? 'Lo que quieres hacer'
            : stage === 'CLOSED'
              ? 'Lo que trabajaste'
              : 'Tus acciones'}
        </h2>
        {designedActions.length > 0 ? (
          <ol className="mk-plans-actions-list">
            {designedActions.map((row) => {
              const loadBits = [
                row.occasionsPerWeek ? `${row.occasionsPerWeek} por semana` : null,
                row.minutesPerOccasion ? `${row.minutesPerOccasion} min` : null,
              ].filter(Boolean);
              const linked = actionLinks.find((l) => l.planActionId === row.id);
              const actWeekRecs = weekRecordsFor(row.id);
              const todayRec = actWeekRecs.find((r) => r.day === todayIso) ?? actWeekRecs[actWeekRecs.length - 1];
              const actDone = actWeekRecs.filter((r) => r.status === 'DONE').length;
              const actPartial = actWeekRecs.filter((r) => r.status === 'PARTIAL').length;
              const weekNote =
                actDone > 0 || actPartial > 0
                  ? [
                      actDone > 0 ? `${actDone} ${actDone === 1 ? 'realizada' : 'realizadas'}` : null,
                      actPartial > 0 ? `${actPartial} ${actPartial === 1 ? 'parcial' : 'parciales'}` : null,
                    ]
                      .filter(Boolean)
                      .join(', ')
                  : null;
              return (
                <li key={row.id}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <p className="mk-plans-lead" style={{ margin: 0 }}>{briefActionTitle(row.title)}</p>
                    {active ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            setRecordTarget({
                              actionId: row.id,
                              planId,
                              title: briefActionTitle(row.title),
                              territoryLabel: summary.territory ? territoryDisplayLabel(summary.territory) : null,
                              day: todayIso,
                              occurrenceKey:
                                todayRec?.day === todayIso
                                  ? (todayRec as { occurrenceKey?: string }).occurrenceKey
                                  : undefined,
                              doneWhen: row.doneWhen,
                              currentStatus: todayRec?.day === todayIso ? todayRec.status : undefined,
                              currentNote: todayRec?.day === todayIso ? todayRec.note : null,
                              currentRevision:
                                todayRec?.day === todayIso && typeof todayRec.revision === 'number'
                                  ? todayRec.revision
                                  : null,
                            })
                          }
                        >
                          {todayRec?.day === todayIso ? 'Actualizar registro' : 'Registrar hoy'}
                        </Button>
                      </span>
                    ) : null}
                  </div>
                  {loadBits.length || linked || weekNote ? (
                    <p className="mk-plans-meta-label">
                      {[
                        ...loadBits,
                        linked ? `Vinculada con ${linked.lifeActivityTitle}` : null,
                        weekNote ? `Esta semana: ${weekNote}` : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  ) : null}
                  <details className="mk-plans-criterion">
                    <summary>Cómo sabrás que la has completado</summary>
                    {row.cue ? <p className="mk-plans-body">Cuándo realizarla: {row.cue}</p> : null}
                    <p className="mk-plans-body">{row.doneWhen}</p>
                    {row.minimum ? <p className="mk-plans-body">Si tienes menos tiempo: {row.minimum}</p> : null}
                  </details>
                </li>
              );
            })}
          </ol>
        ) : summary.actionTitle ? (
          <p className="mk-plans-lead">{summary.actionTitle}</p>
        ) : null}
        {summary.obstacles?.length ? (
          <>
            <p className="mk-plans-meta-label">Si algo se interpone</p>
            {summary.obstacles.map((row) => <p key={row.obstacle} className="mk-plans-body">Si {row.obstacle}, entonces {row.response}</p>)}
          </>
        ) : null}
        {summary.load ? (
          <p className="mk-plans-body mk-plans-load">{dedicationLine(summary.load)}</p>
        ) : null}
        {showMenPrep ? (
          <Link
            href={`/planes/${planId}/preparar?territorio=mentalidad`}
            className="mk-mx__textlink"
          >
            Preparar prioridades
          </Link>
        ) : null}
        {showToolsToggle ? (
          <div className={styles.disclosure}>
            <div className={styles.bleed}>
              <Button
                variant="ghost"
                block
                aria-expanded={toolsOpen}
                aria-controls={toolsPanelId}
                onClick={() => setToolsOpen((v) => !v)}
              >
                <span className={styles.disclosureLabel}>Estrategia y precauciones</span>
                <ChevronDown size={20} className={toolsOpen ? `${styles.chevron} ${styles.open}` : styles.chevron} aria-hidden="true" />
              </Button>
            </div>
            {toolsOpen ? (
              <div id={toolsPanelId} className="mk-plans-disclosure__panel">
                {summary.strategyTitle ? (
                  <p className="mk-plans-body">{summary.strategyTitle}</p>
                ) : null}
                {summary.protectNote?.trim() ? (
                  <p className="mk-plans-body">{summary.protectNote}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Lo que estás aprendiendo: ONLY reflections explicitly linked to this plan or its actions */}
      {(() => {
        const planActionIdSet = new Set(designedActions.map((a) => a.id));
        const linkedRefs = planReflections.filter(
          (r) => r.linkedPlanId === planId || (r.linkedActionId && planActionIdSet.has(r.linkedActionId)),
        );
        return (
          <section
            aria-label="Lo que estás aprendiendo"
            style={{
              display: 'grid',
              gap: '10px',
              padding: '16px',
              borderRadius: '16px',
              border: '1px solid rgba(221, 184, 120, 0.24)',
              background: 'linear-gradient(135deg, rgba(221, 184, 120, 0.08), #14161a 82%)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, color: '#ddb878' }}>
                Lo que estás aprendiendo
              </span>
              <button
                type="button"
                className="mk-mx__textlink"
                style={{ fontSize: '12.5px', background: 'none', border: 0, cursor: 'pointer' }}
                onClick={() => setReflectionOpen(true)}
              >
                Escribir una reflexión
              </button>
            </div>
            {linkedRefs.length > 0 ? (() => {
              const sortedRefs = [...linkedRefs].sort((a, b) => b.day.localeCompare(a.day) || b.updatedAt.localeCompare(a.updatedAt));
              const [leadRef, ...restRefs] = sortedRefs;
              return (
                <div style={{ display: 'grid', gap: '10px' }}>
                  <div style={{ display: 'grid', gap: '4px' }}>
                    {leadRef.note ? (
                      <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: '17px', lineHeight: 1.45, color: '#f4f1ea' }}>
                        «{leadRef.note}»
                      </p>
                    ) : null}
                    <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                      Reflexión vinculada por ti, {longCivilDay(leadRef.day)}
                    </span>
                  </div>
                  {restRefs.length > 0 ? (
                    <details className={styles.moreRefs}>
                      <summary className={styles.moreRefsSummary}>
                        {restRefs.length === 1 ? 'Ver 1 reflexión anterior' : `Ver ${restRefs.length} reflexiones anteriores`}
                      </summary>
                      <div style={{ display: 'grid', gap: '10px', paddingTop: '8px' }}>
                        {restRefs.map((ref) => (
                          <div key={ref.id} style={{ display: 'grid', gap: '3px' }}>
                            {ref.note ? (
                              <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: '15.5px', lineHeight: 1.45, color: '#f4f1ea' }}>
                                «{ref.note}»
                              </p>
                            ) : null}
                            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                              {longCivilDay(ref.day)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </div>
              );
            })() : (
              <p className="mk-plans-body" style={{ margin: 0 }}>
                Todavía no hay reflexiones vinculadas a este cambio. Cuando quieras, puedes anotar qué te ayuda o qué te cuesta.
              </p>
            )}
          </section>
        );
      })()}

      {summary.origin ? (
        <section className={`mk-mx-surface mk-plans-block ${styles.originCard}`} aria-label="De dónde nació este cambio">
          <span className={styles.originEyebrow}>De dónde nació este cambio</span>
          {summary.origin.kind === 'IKIGAI_SESSION' ? (
            <p className={styles.originQuote}>Diseñado desde tu exploración de IKIGAI.</p>
          ) : (
            <p className={styles.originQuote}>«{summary.origin.capturedText}»</p>
          )}
          <p className={styles.originMeta}>
            {summary.origin.kind === 'IKIGAI_SESSION' ? 'Mi IKIGAI' : summary.origin.label}
            {summary.origin.capturedAt
              ? `, ${new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(summary.origin.capturedAt))}`
              : ''}
          </p>
          <details className={styles.originDetails}>
            <summary className={styles.originSummary}>Consultar referencia original</summary>
            <p className={styles.originHelp}>
              {summary.origin.sourceStillCurrent
                ? 'Esta es la referencia verificada con la que diseñaste el cambio.'
                : 'Esta es la referencia con la que diseñaste el cambio. La fuente vigente pudo haber evolucionado después.'}
            </p>
            {summary.origin.sourceAccessible && summary.origin.href ? (
              <Link href={summary.origin.href} className={styles.originLink}>
                Abrir origen actual
              </Link>
            ) : (
              <p className={styles.originHelp}>
                El enlace directo al origen ya no está disponible. Tu referencia histórica se conserva aquí.
              </p>
            )}
          </details>
        </section>
      ) : hasDirectionStatement ? (
        <details className="mk-plans-fold mk-mx-surface">
          <summary className="mk-plans-fold__summary">Tu dirección al crear el plan</summary>
          <div className="mk-plans-fold__panel">
            <p className="mk-plans-body">{summary.directionAtCreation?.statement}</p>
            {summary.linkKind ? (
              <p className="mk-plans-meta-label">{LINK_LABELS[summary.linkKind] ?? summary.linkKind}</p>
            ) : null}
            <Link href="/proposito" className="mk-plans-action-row mk-plans-action-row--link">
              <span>Revisar dirección</span>
              <RowChevron />
            </Link>
          </div>
        </details>
      ) : (
        <div className="mk-plans-direction-row">
          <div className="mk-plans-direction-row__text">
            <p className="mk-plans-section-title mk-plans-section-title--inline">Tu dirección</p>
            <p className="mk-plans-meta-label">Opcional</p>
          </div>
          <Link href="/proposito" className="mk-mx__textlink">
            Añadir dirección
          </Link>
        </div>
      )}

      {showManage ? (
      <details className="mk-plans-fold mk-mx-surface" open={paused || closed}>
        <summary className="mk-plans-fold__summary">{manageTitle}</summary>
        <div className="mk-plans-fold__panel">
        {summary.reviewAt && !closed ? (
          <p className="mk-plans-meta-label">Próxima revisión del plan: {civilDayLabel(summary.reviewAt) ?? summary.reviewAt}</p>
        ) : null}
        {summary.observedEvidence ? (
          <>
            <p className="mk-plans-meta-label">Evidencia registrada</p>
            <p className="mk-plans-body">{summary.observedEvidence}</p>
          </>
        ) : null}
        {summary.learningNote ? (
          <>
            <p className="mk-plans-meta-label">Aprendizaje</p>
            <p className="mk-plans-body">{summary.learningNote}</p>
          </>
        ) : null}
        {closed ? <p className="mk-plans-body">Este plan está cerrado. El historial conserva lo que registraste.</p> : null}
        {paused ? <p className="mk-plans-body">El plan está en pausa y sigue así hasta que lo retomes.</p> : null}

        {closed || open ? (
        <div className="mk-plans-actions">
          {closed ? (
            <Link
              href={summary.territory ? `/disenar?territorio=${summary.territory}` : '/disenar'}
              className="mk-plans-action-row mk-plans-action-row--link"
            >
              <span>Elegir otro cambio</span>
              <RowChevron />
            </Link>
          ) : null}
          {open ? (
            <>
              <Link href={`/semana/revision?planId=${planId}`} className="mk-plans-action-row mk-plans-action-row--link">
                <span>Ajustar en la revisión semanal</span>
                <RowChevron />
              </Link>
              {showLogro ? (
                <Link href={`/planes/${planId}/logro`} className="mk-plans-action-row mk-plans-action-row--link">
                  <span>Registrar un logro</span>
                  <RowChevron />
                </Link>
              ) : null}
              {active ? (
                <Link href={`/planes/${planId}/mantener`} className="mk-plans-action-row mk-plans-action-row--link">
                  <span>Pasar a mantenimiento</span>
                  <RowChevron />
                </Link>
              ) : null}
            </>
          ) : null}
        </div>
        ) : null}
        {open || paused ? (
          <div className={styles.pauseRow} style={{ display: 'grid', gap: '8px' }}>
            {open ? (
              <Button
                ref={pauseTriggerRef}
                block
                onClick={() => { setMessage(null); setPauseOpen(true); }}
              >
                Pausar el plan
              </Button>
            ) : null}
            <Button
              ref={closeTriggerRef}
              variant="ghost"
              block
              onClick={() => { setMessage(null); setCloseNote(''); setCloseOpen(true); }}
            >
              Cerrar el plan
            </Button>
          </div>
        ) : null}
        </div>
      </details>
      ) : null}

      <BottomSheet
        open={pauseOpen}
        onOpenChange={(next) => {
          if (next || pausing) return;
          setPauseOpen(false);
          setMessage(null);
        }}
        finalFocus={pauseTriggerRef}
        title="¿Pausar el plan?"
        description="Mientras esté en pausa no tendrás acciones programadas. Lo que registraste se conserva y puedes retomarlo cuando quieras."
        actions={(
          <>
            <Button
              variant="primary"
              block
              loading={pausing}
              loadingLabel="Pausando…"
              onClick={() => {
                const token = getAccessToken();
                if (!token) return;
                setPausing(true);
                void transitionPlanStage(token, planId, { toStage: 'PAUSED' })
                  .then(() => {
                    setPauseOpen(false);
                    invalidatePlansListCache();
                    reload();
                  })
                  .catch(() => setMessage('No pudimos pausar el plan. Inténtalo nuevamente.'))
                  .finally(() => setPausing(false));
              }}
            >
              Pausar el plan
            </Button>
            <Button block disabled={pausing} onClick={() => { setPauseOpen(false); setMessage(null); }}>
              Cancelar
            </Button>
          </>
        )}
      >
        {message ? <p className="mk-m-error" role="alert">{message}</p> : null}
      </BottomSheet>

      <BottomSheet
        open={closeOpen}
        onOpenChange={(next) => {
          if (next || closing) return;
          setCloseOpen(false);
          setMessage(null);
        }}
        finalFocus={closeTriggerRef}
        title="¿Cerrar este plan?"
        description="El historial, el origen y todos tus registros se conservan. Cerrar el plan no implica haber comprobado su resultado."
        actions={(
          <>
            <Button
              variant="primary"
              block
              loading={closing}
              loadingLabel="Cerrando…"
              onClick={() => {
                const token = getAccessToken();
                if (!token) return;
                setClosing(true);
                void transitionPlanStage(token, planId, {
                  toStage: 'CLOSED',
                  reason: 'OTHER',
                  learningNote: closeNote.trim() || null,
                })
                  .then(() => {
                    setCloseOpen(false);
                    invalidatePlansListCache();
                    reload();
                  })
                  .catch(() => setMessage('No pudimos cerrar el plan. Inténtalo nuevamente.'))
                  .finally(() => setClosing(false));
              }}
            >
              Confirmar cierre
            </Button>
            <Button block disabled={closing} onClick={() => { setCloseOpen(false); setMessage(null); }}>
              Cancelar
            </Button>
          </>
        )}
      >
        <div style={{ display: 'grid', gap: '8px' }}>
          <label htmlFor="mk-close-plan-note" style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
            Qué te llevas de este ciclo (opcional)
          </label>
          <textarea
            id="mk-close-plan-note"
            rows={3}
            value={closeNote}
            onChange={(e) => setCloseNote(e.target.value)}
            placeholder="Un aprendizaje o motivo de cierre…"
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(244, 240, 232, 0.14)',
              background: '#111214',
              color: 'var(--color-text)',
              fontSize: '16px',
              fontFamily: 'inherit',
            }}
          />
          {message ? <p className="mk-m-error" role="alert">{message}</p> : null}
        </div>
      </BottomSheet>
        </div>

        {!closed ? (
          <PlanLifeBridge
            planId={summary.id}
            territory={summary.territory}
            actions={designedActions}
            designedWeeklyMinutes={summary.load?.weeklyMinutes ?? null}
            onLinksChanged={setActionLinks}
          />
        ) : null}
      </div>

      <ActionRecordSheet
        open={Boolean(recordTarget)}
        target={recordTarget}
        todayIso={todayIso}
        onClose={() => setRecordTarget(null)}
        onSaved={() => {
          invalidatePlansListCache();
          setSummaryBump((n) => n + 1);
          reload();
        }}
      />

      <DailyReflectionSheet
        open={reflectionOpen}
        day={todayIso}
        today={todayIso}
        initial={{
          id: '',
          day: todayIso,
          feeling: null,
          note: null,
          followUp: null,
          linkedPlanId: planId,
          createdAt: '',
          updatedAt: '',
        }}
        plans={[{ id: summary.id, label: summary.title }]}
        onClose={() => setReflectionOpen(false)}
        onSaved={(saved) => {
          if (!saved) return;
          setPlanReflections((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
        }}
      />
    </div>
  );
}
