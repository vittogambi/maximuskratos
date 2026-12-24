'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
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
import { isoToCivilDay } from '@/features/memory/memory-events';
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

function reviewCivilDay(reviewAt: string | null | undefined): string | null {
  return isoToCivilDay(reviewAt ?? null);
}

function recordStatusLabel(status?: string | null): string {
  if (status === 'DONE') return 'Realizada';
  if (status === 'PARTIAL') return 'Parcial';
  if (status === 'SKIPPED') return 'No realizada';
  if (status === 'NOT_APPLICABLE') return 'No correspondía';
  return 'Sin registro';
}

function primaryAction(summary: PlanSummary, todayIso: string) {
  const stage = summary.stage;
  if (stage === 'PREPARING') return { label: 'Continuar diseño', href: `/disenar/${summary.id}` };
  if (stage === 'PAUSED') return { label: 'Retomar el plan', action: 'resume' as const };
  if (stage === 'CLOSED') return { label: 'Ver historial', href: '/memoria' };
  if (stage === 'ACTIVE' || stage === 'MAINTENANCE') {
    const reviewDay = reviewCivilDay(summary.reviewAt);
    const reviewDue = Boolean(reviewDay && todayIso >= reviewDay);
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const [actionLinks, setActionLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [planReflections, setPlanReflections] = useState<DailyReflectionDto[]>([]);
  const [reflectionsState, setReflectionsState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => santiagoToday());
  const [calView, setCalView] = useState<'week' | 'month'>('week');
  const [planSummaries, setPlanSummaries] = useState<Record<string, DayActivitySummaryDto>>({});
  const [summaryBump, setSummaryBump] = useState(0);
  const todayIso = calendar?.today ?? santiagoToday();
  const initializedDateRef = useRef(false);
  const calendarReq = useRef(0);
  const summaryDaysReq = useRef(0);
  const reflectionsReq = useRef(0);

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
    const request = ++calendarReq.current;
    setCalendarError(null);
    void journeyCalendar(token, undefined, activeWeekStart)
      .then((cal) => {
        if (request !== calendarReq.current) return;
        setCalendar(cal);
      })
      .catch(() => {
        if (request !== calendarReq.current) return;
        setCalendarError('No pudimos cargar la agenda de esta semana.');
      });
  }, [activeWeekStart, summaryBump, planId]);

  const summaryBoundsKey = calView === 'month'
    ? `${monthGridBoundsFor(selectedDate).from}:${monthGridBoundsFor(selectedDate).to}`
    : `${weekBoundsFor(selectedDate).weekStart}`;

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    const request = ++summaryDaysReq.current;
    const bounds = calView === 'month' ? monthGridBoundsFor(selectedDate) : weekBoundsFor(selectedDate);
    void fetchCalendarSummary(token, { from: bounds.from, to: bounds.to, planId })
      .then((res) => {
        if (request !== summaryDaysReq.current || !res) return;
        setSummaryError(null);
        setPlanSummaries((prev) => {
          const next = { ...prev };
          for (const row of res.days) next[row.date] = row;
          return next;
        });
      })
      .catch(() => {
        if (request !== summaryDaysReq.current) return;
        setSummaryError('No pudimos cargar el resumen de estos días.');
      });
  }, [summaryBoundsKey, calView, planId, summaryBump]);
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

  const reload = useCallback((opts?: { keepVisible?: boolean }) => {
    const token = getAccessToken();
    if (!token) {
      setError('Inicia sesión para ver este plan.');
      setSummary(null);
      return;
    }
    setError(null);
    const request = latest.current + 1;
    latest.current = request;
    void fetchPlanSummary(token, planId)
      .then((row) => {
        if (request !== latest.current) return;
        setSummary(row);
      })
      .catch(() => {
        if (request !== latest.current) return;
        if (!opts?.keepVisible) setSummary(null);
        setError('No pudimos cargar este plan. Inténtalo nuevamente.');
      });
  }, [planId]);

  const loadReflections = useCallback(() => {
    const token = getAccessToken();
    if (!token) return;
    const request = ++reflectionsReq.current;
    setReflectionsState((current) => (current === 'ok' ? 'ok' : 'loading'));
    void fetchDailyReflections(token)
      .then((rows) => {
        if (request !== reflectionsReq.current) return;
        setPlanReflections(rows);
        setReflectionsState('ok');
      })
      .catch(() => {
        if (request !== reflectionsReq.current) return;
        setReflectionsState('error');
      });
  }, []);

  useEffect(() => {
    setSummary(null);
    setCalendar(null);
    setError(null);
    setCalendarError(null);
    setSummaryError(null);
    setPlanReflections([]);
    setReflectionsState('loading');
    setActionLinks([]);
    setRecordTarget(null);
    setReflectionOpen(false);
    setEditorOpen(false);
    setPauseOpen(false);
    setCloseOpen(false);
    setCloseNote('');
    setMessage(null);
    setPlanSummaries({});
    setSelectedDate(santiagoToday());
    initializedDateRef.current = false;
    reload();
    loadReflections();
  }, [reload, loadReflections, planId]);

  if (error && !summary) {
    return (
      <div className="mk-plans-wrap">
        <Link href="/planes" className="mk-mx__textlink mk-plans-back">Tus planes</Link>
        <MemberNote
          tone="error"
          actions={(
            <Button variant="primary" onClick={() => reload()}>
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
  const canRecordSelectedDay = selectedDate <= todayIso;
  const recordDay = canRecordSelectedDay ? selectedDate : null;
  const showLogro =
    (stage === 'ACTIVE' || stage === 'MAINTENANCE')
    && !exploring
    && Boolean(summary.outcomeContractComplete && summary.outcomeCriterion?.trim());
  const checkDay = isoToCivilDay(summary.outcomeContract?.checkAt ?? null);
  const checkLabel = checkDay ? civilDayLabel(checkDay) : null;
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
      <Link href="/planes" className="mk-mx__textlink mk-plans-back">Mis planes</Link>
      <header className="mk-plans-detail__head">
        <p className="mk-plans-card__top">
          <span className="mk-plans-card__eyebrow">{territoryDisplayLabel(summary.territory)}</span>
          <span className={styles.badges}>
            <span className="mk-mx__state" data-tone={planStageTone(stage ?? '')}>{planStageLabel(stage)}</span>
          </span>
        </p>
        <h1 className="mk-plans-detail__title">{summary.title}</h1>
        {summary.load ? <p className="mk-plans-meta-label">{dedicationLine(summary.load)}</p> : null}
        {summary.reviewAt && !closed ? (
          <p className="mk-plans-meta-label">
            Próxima revisión: {civilDayLabel(reviewCivilDay(summary.reviewAt) ?? '') || reviewCivilDay(summary.reviewAt)}
          </p>
        ) : null}
        {summary.whyItMatters ? (
          <details className="mk-plans-fold">
            <summary className="mk-plans-fold__summary">Por qué importa</summary>
            <p className="mk-plans-body">{summary.whyItMatters}</p>
          </details>
        ) : null}
        {error && summary ? (
          <MemberNote tone="error" actions={<Button onClick={() => reload({ keepVisible: true })}>Reintentar</Button>}>
            <p>{error}</p>
          </MemberNote>
        ) : null}
        {calendarError ? (
          <MemberNote tone="warning" actions={<Button onClick={() => setSummaryBump((n) => n + 1)}>Reintentar agenda</Button>}>
            <p>{calendarError}</p>
          </MemberNote>
        ) : null}
        {summaryError ? (
          <MemberNote tone="warning">
            <p>{summaryError}</p>
          </MemberNote>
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
                  reload({ keepVisible: true });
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
          <ul className={styles.actionList}>
            {designedActions.map((act) => {
              const recs = weekRecordsFor(act.id);
              const dayRecs = recs.filter((row) => row.day === selectedDate);
              const planned = Math.max(1, act.occasionsPerWeek ?? 1);
              const doneCount = recs.filter((row) => row.status === 'DONE').length;
              const partialCount = recs.filter((row) => row.status === 'PARTIAL').length;
              const linked = actionLinks.find((link) => link.planActionId === act.id);
              return (
                <li key={act.id} className={styles.actionItem}>
                  <div className={styles.actionHead}>
                    <p className={styles.weekActionTitle}>{briefActionTitle(act.title)}</p>
                    <p className={styles.weekSummaryLine}>
                      {[
                        `${planned} ${planned === 1 ? 'vez' : 'veces'} por semana`,
                        act.minutesPerOccasion ? `${act.minutesPerOccasion} min` : null,
                        `${doneCount} ${doneCount === 1 ? 'realizada' : 'realizadas'}`,
                        partialCount ? `${partialCount} ${partialCount === 1 ? 'parcial' : 'parciales'}` : null,
                        linked ? `Vinculada con ${linked.lifeActivityTitle}` : null,
                      ].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  {dayRecs.length > 0 ? (
                    <ul className={styles.dayRecords}>
                      {dayRecs.map((rec) => (
                        <li key={rec.id}>
                          <button
                            type="button"
                            className={styles.sessionCard}
                            disabled={!canRecordSelectedDay}
                            aria-label={`${briefActionTitle(act.title)}, ${longCivilDay(rec.day)}, ${recordStatusLabel(rec.status)}`}
                            onClick={() => {
                              if (!canRecordSelectedDay) return;
                              setRecordTarget({
                                actionId: act.id,
                                planId,
                                title: briefActionTitle(act.title),
                                territoryLabel: summary.territory ? territoryDisplayLabel(summary.territory) : null,
                                day: rec.day,
                                occurrenceKey: (rec as { occurrenceKey?: string }).occurrenceKey,
                                doneWhen: act.doneWhen,
                                currentStatus: rec.status,
                                currentNote: rec.note,
                                currentRevision: typeof rec.revision === 'number' ? rec.revision : null,
                              });
                            }}
                          >
                            <span className={styles.sessionState}>{recordStatusLabel(rec.status)}</span>
                            <span>{longCivilDay(rec.day)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.weekSummaryLine}>
                      {canRecordSelectedDay
                        ? `Sin registro el ${longCivilDay(selectedDate)}.`
                        : 'Este día todavía no se puede registrar.'}
                    </p>
                  )}
                  {canRecordSelectedDay && dayRecs.length < planned ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        if (!recordDay) return;
                        setRecordTarget({
                          actionId: act.id,
                          planId,
                          title: briefActionTitle(act.title),
                          territoryLabel: summary.territory ? territoryDisplayLabel(summary.territory) : null,
                          day: recordDay,
                          doneWhen: act.doneWhen,
                        });
                      }}
                    >
                      {selectedDate === todayIso ? 'Registrar hoy' : 'Registrar en el día seleccionado'}
                    </Button>
                  ) : null}
                  <details className="mk-plans-criterion">
                    <summary>Cómo sabrás que la has completado</summary>
                    {act.cue ? <p className="mk-plans-body">Cuándo realizarla: {act.cue}</p> : null}
                    <p className="mk-plans-body">{act.doneWhen}</p>
                    {act.minimum ? <p className="mk-plans-body">Si tienes menos tiempo: {act.minimum}</p> : null}
                  </details>
                </li>
              );
            })}
          </ul>
          <ButtonLink variant="secondary" href={`/semana?planId=${planId}`}>
            Ir a Semana
          </ButtonLink>
        </section>
      ) : null}

      {!(open && designedActions.length > 0) ? (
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
              const todayRec = actWeekRecs.find((r) => r.day === selectedDate) ?? null;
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
                    {null}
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
      ) : null}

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
            {reflectionsState === 'loading' ? (
              <p className="mk-plans-body" style={{ margin: 0 }}>Cargando reflexiones…</p>
            ) : reflectionsState === 'error' ? (
              <div>
                <p className="mk-plans-body" style={{ margin: 0 }}>No pudimos cargar las reflexiones de este plan.</p>
                <Button variant="secondary" onClick={loadReflections}>Reintentar</Button>
              </div>
            ) : linkedRefs.length > 0 ? (() => {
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
        </div>

        <div className={styles.sideCol}>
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
              : 'Pendiente de comprobar. Registrar acciones no confirma el resultado.'}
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
            reload({ keepVisible: true });
          }}
        />
      ) : null}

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
            {isoToCivilDay(summary.origin.capturedAt)
              ? `, ${longCivilDay(isoToCivilDay(summary.origin.capturedAt)!)}`
              : ''}
          </p>
          <details className={styles.originDetails}>
            <summary className={styles.originSummary}>Consultar referencia original</summary>
            <p className={styles.originHelp}>
              {summary.origin.kind === 'IKIGAI_SESSION'
                ? 'El origen acreditado es la exploración de IKIGAI. La conclusión exacta usada al diseñar no queda identificada en este contrato.'
                : summary.origin.sourceStillCurrent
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
          <p className="mk-plans-meta-label">Próxima revisión del plan: {civilDayLabel(reviewCivilDay(summary.reviewAt) ?? '') || reviewCivilDay(summary.reviewAt)}</p>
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
                    reload({ keepVisible: true });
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
                    reload({ keepVisible: true });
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
      </div>

      <ActionRecordSheet
        open={Boolean(recordTarget)}
        target={recordTarget}
        todayIso={todayIso}
        onClose={() => setRecordTarget(null)}
        onSaved={() => {
          invalidatePlansListCache();
          setSummaryBump((n) => n + 1);
          reload({ keepVisible: true });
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
