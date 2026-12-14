'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, ButtonLink } from '@/components/ui/Button';
import { civilDayLabel } from '@/lib/dashboard-next';
import { getAccessToken } from '@/lib/auth-storage';
import { invalidatePlansListCache } from '@/lib/plans-cache';
import { fetchPlanSummary, transitionPlanStage, type PlanSummary } from '@/lib/journey-api';
import { LINK_OPTIONS } from '@/lib/plan-design';
import { planStageLabel, territoryDisplayLabel } from '@/lib/territory-ui-copy';
import { planStageTone } from '@/components/member/plan-stage-tone';
import { PlanOutcomeContractEditor } from './PlanOutcomeContractEditor';
import { PlanLifeBridge } from './PlanLifeBridge';
import { ActionRecordSheet, type RecordTargetAction } from '@/components/life/ActionRecordSheet';
import { DailyReflectionSheet } from '@/components/life/DailyReflectionSheet';
import {
  fetchDailyReflections,
  type DailyReflectionDto,
  type PlanActionActivityLinkDto,
} from '@/lib/life-v7-api';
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
  const activities = n === 1 ? '1 acción programada' : `${n} acciones programadas`;
  return `Tiempo estimado: ${load.weeklyMinutes} min por semana, ${activities}.`;
}

function RowChevron() {
  return <ChevronRight size={20} className={styles.chevron} aria-hidden="true" />;
}

function primaryAction(summary: PlanSummary) {
  const stage = summary.stage;
  if (stage === 'PREPARING') return { label: 'Continuar diseño', href: `/disenar/${summary.id}` };
  if (stage === 'PAUSED') return { label: 'Retomar el plan', action: 'resume' as const };
  if (stage === 'CLOSED') return { label: 'Ver historial', href: '/memoria' };
  if (stage === 'ACTIVE' || stage === 'MAINTENANCE') return { label: 'Ir a mi semana', href: `/semana?planId=${summary.id}` };
  return null;
}

export function PlanDetailScreen({ planId }: { planId: string }) {
  const [summary, setSummary] = useState<PlanSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorFocus, setEditorFocus] = useState<'evidence' | 'general'>('general');
  const [toolsOpen, setToolsOpen] = useState(true);
  const [actionLinks, setActionLinks] = useState<PlanActionActivityLinkDto[]>([]);
  const [planReflections, setPlanReflections] = useState<DailyReflectionDto[]>([]);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [recordTarget, setRecordTarget] = useState<RecordTargetAction | null>(null);
  const todayIso = new Date().toISOString().slice(0, 10);
  const toolsPanelId = useId();
  const [resuming, setResuming] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const pauseTriggerRef = useRef<HTMLButtonElement>(null);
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
    void fetchPlanSummary(token, planId)
      .then((row) => {
        if (request !== latest.current) return;
        setSummary(row);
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
  const primary = primaryAction(summary);
  const exploring = summary.resultMode === 'EXPLORATION';
  const designedActions = summary.actions ?? [];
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
        {onlyEvidencePending ? (
          <p className="mk-plans-note mk-plans-note--pending">Falta definir qué evidencia usarás</p>
        ) : null}
        {pendingNotes.map((note) => (
          <p key={note} className="mk-plans-note mk-plans-note--pending">{note}</p>
        ))}
        {canEditOutcome && !editorOpen ? (
          <div className={styles.inlineAction}>
            <Button
              variant="ghost"
              onClick={() => openOutcomeEditor(onlyEvidencePending ? 'evidence' : 'general')}
            >
              {contractIncomplete
                ? (onlyEvidencePending ? 'Definir la evidencia' : 'Completar el resultado')
                : 'Editar resultado'}
            </Button>
          </div>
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
              return (
                <li key={row.id}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <p className="mk-plans-lead" style={{ margin: 0 }}>{row.title}</p>
                    {active ? (
                      <span style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            setRecordTarget({
                              actionId: row.id,
                              planId,
                              title: row.title,
                              day: todayIso,
                              doneWhen: row.doneWhen,
                            })
                          }
                        >
                          Registrar
                        </Button>
                      </span>
                    ) : null}
                  </div>
                  {loadBits.length ? (
                    <p className="mk-plans-meta-label">
                      {loadBits.join(', ')}
                      {linked ? ` · Vinculada con ${linked.lifeActivityTitle}` : ''}
                    </p>
                  ) : linked ? (
                    <p className="mk-plans-meta-label">Vinculada con {linked.lifeActivityTitle}</p>
                  ) : null}
                  <details className="mk-plans-criterion">
                    <summary>Cómo sabrás que la has completado</summary>
                    {row.cue ? <p className="mk-plans-body">Cuándo realizarla: {row.cue}</p> : null}
                    <p className="mk-plans-body">{row.doneWhen}</p>
                    {row.minimum ? <p className="mk-plans-body">El paso mínimo: {row.minimum}</p> : null}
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
            {linkedRefs.length > 0 ? (
              linkedRefs.slice(0, 3).map((ref) => (
                <div key={ref.id} style={{ display: 'grid', gap: '4px' }}>
                  {ref.note ? (
                    <p style={{ margin: 0, fontFamily: 'var(--font-editorial, Georgia, serif)', fontSize: '16.5px', lineHeight: 1.45, color: '#f4f1ea' }}>
                      “{ref.note}”
                    </p>
                  ) : null}
                  <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    Reflexión vinculada · {ref.day}
                  </span>
                </div>
              ))
            ) : (
              <p className="mk-plans-body" style={{ margin: 0 }}>
                Todavía no hay reflexiones vinculadas a este cambio. Cuando quieras, puedes anotar qué te ayuda o qué te cuesta.
              </p>
            )}
          </section>
        );
      })()}

      {hasDirectionStatement ? (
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
        {open ? (
          <div className={styles.pauseRow}>
            <Button
              ref={pauseTriggerRef}
              block
              onClick={() => { setMessage(null); setPauseOpen(true); }}
            >
              Pausar el plan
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
        onClose={() => setRecordTarget(null)}
        onSaved={() => {
          invalidatePlansListCache();
          reload();
        }}
      />

      <DailyReflectionSheet
        open={reflectionOpen}
        day={todayIso}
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
