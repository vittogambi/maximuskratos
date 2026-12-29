'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { weekPeriodLabel } from '@/lib/dashboard-next';
import {
  fetchInterventionPlan,
  newCommandKey,
  recordIndicator,
  type Indicator,
  type InterventionPlanView,
  type MeasurePoint,
} from '@/lib/intervention-api';
import { JourneyApiError } from '@/lib/journey-api';
import { weekLine } from '@/lib/action-review';
import type { ReviewActionRow } from '@/lib/intervention-api';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { InterventionReviewDecision } from './InterventionReviewDecision';
import { MenA1PlanPanel } from './MenA1PlanPanel';
import { OutcomeGap, PlanOutcomeReview } from './PlanOutcomeReview';
import styles from './WeekReview.module.css';

function display(indicator: Indicator, point: MeasurePoint | null): string {
  if (!point) return 'sin respuesta';
  if (point.notApplicable) return indicator.notApplicable ?? 'No aplica';
  if (indicator.kind === 'YES_NO') return point.value === 1 ? 'Sí' : 'No';
  if (indicator.kind === 'CHOICE') return indicator.options?.find((row) => row.value === point.text)?.label ?? point.text ?? '';
  if (indicator.kind === 'TEXT') return point.text ?? '';
  if (indicator.kind === 'SCALE_1_5') return point.value == null ? 'Sin dato' : `${point.value} de 5`;
  return String(point.value);
}

export function executionSummary(view: InterventionPlanView, weekStart?: string): string {
  const { execution } = view;
  if (execution.resolved === 0 && execution.noInformation > 0) {
    return 'Todavía no anotaste lo suficiente como para mirar cómo te fue.';
  }
  const parts: string[] = [];
  if (execution.done > 0) parts.push(execution.done === 1 ? '1 hecha' : `${execution.done} hechas`);
  if (execution.notDone > 0) parts.push(execution.notDone === 1 ? '1 no hecha' : `${execution.notDone} no hechas`);
  if (execution.noInformation > 0) {
    parts.push(execution.noInformation === 1 ? '1 sin anotar' : `${execution.noInformation} sin anotar`);
  }
  if (execution.resolved > 0 && parts.length) {
    const period = weekPeriodLabel(weekStart);
    return period ? `Semana del ${period}: ${parts.join(', ')}` : parts.join(', ');
  }
  return 'Todavía no hay acciones anotadas como hechas o no hechas.';
}

/** Occasions of the reviewed week, taken from each action's week counts. Not the plan's accumulated total. */
export function weekBalance(actions: ReviewActionRow[]): { done: number; notDone: number; missing: number; open: number; actions: number } {
  let done = 0;
  let notDone = 0;
  let missing = 0;
  let open = 0;
  for (const row of actions) {
    if (row.once) {
      if (row.once.status === 'DONE') done += 1;
      else if (row.once.status === 'NOT_DONE') notDone += 1;
      else if (row.once.status === 'NO_INFORMATION') missing += 1;
      else if (row.once.status === 'PENDING' || row.once.status === 'UPCOMING') open += 1;
      continue;
    }
    if (row.kind === 'TRIGGER') continue;
    done += row.week.done;
    notDone += row.week.notDone;
    missing += row.week.noInformation;
    open += row.week.dueUnmarked + row.week.upcoming;
  }
  return { done, notDone, missing, open, actions: actions.length };
}

function balanceColumns(balance: ReturnType<typeof weekBalance>): { count: number; label: string }[] {
  const columns: { count: number; label: string }[] = [];
  if (balance.done) columns.push({ count: balance.done, label: balance.done === 1 ? 'Hecha' : 'Hechas' });
  if (balance.notDone) columns.push({ count: balance.notDone, label: balance.notDone === 1 ? 'No hecha' : 'No hechas' });
  if (balance.open) columns.push({ count: balance.open, label: 'Por anotar' });
  if (balance.missing) columns.push({ count: balance.missing, label: 'Sin anotar' });
  return columns;
}

function perceptionName(question: string): string {
  if (/confiaste en terminar lo que empiezas/i.test(question)) return 'Confianza al terminar lo que empiezas';
  const stripped = question.replace(/^Esta semana,\s*/i, '').replace(/[¿?]/g, '').trim();
  return stripped ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : 'Percepción';
}

function periodAnswer(row: InterventionPlanView['indicators'][number], weekStart?: string): MeasurePoint | null {
  if (!weekStart) return null;
  return row.history.find((item) => item.periodStart === weekStart) ?? null;
}

function draftFrom(indicator: Indicator, point: MeasurePoint | null) {
  if (!point || point.notApplicable) {
    return { value: '', textOutcome: '' as '' | 'ACHIEVED' | 'NOT_ACHIEVED' | 'UNKNOWN', notApplicable: Boolean(point?.notApplicable) };
  }
  if (indicator.kind === 'YES_NO') {
    return { value: point.value === 1 ? '1' : '0', textOutcome: '' as const, notApplicable: false };
  }
  if (indicator.kind === 'SCALE_1_5' || indicator.kind === 'COUNT') {
    return { value: point.value == null ? '' : String(point.value), textOutcome: '' as const, notApplicable: false };
  }
  return { value: point.text ?? '', textOutcome: '' as const, notApplicable: false };
}

function answerProblem(indicator: Indicator, draft: ReturnType<typeof draftFrom>): string | null {
  const numeric = ['COUNT', 'SCALE_1_5', 'YES_NO'].includes(indicator.kind);
  if (indicator.kind === 'TEXT') {
    if (!draft.textOutcome) return 'Indica si fue conseguido, no conseguido o no se sabe.';
    if ((draft.textOutcome === 'ACHIEVED' || draft.textOutcome === 'NOT_ACHIEVED') && !draft.value.trim()) {
      return 'Escribe una nota breve sobre el resultado.';
    }
    return null;
  }
  if (!draft.notApplicable && !draft.value.trim()) return 'Elige o escribe una respuesta.';
  if (numeric && !draft.notApplicable && !/^\d+$/.test(draft.value.trim())) return 'Usa un número entero.';
  return null;
}

function IndicatorQuestion({
  territory,
  planId,
  row,
  weekStart,
  editable,
  hideQuestion,
  onSaved,
}: {
  territory: string;
  planId: string;
  row: InterventionPlanView['indicators'][number];
  weekStart?: string;
  editable: boolean;
  hideQuestion?: boolean;
  onSaved: () => void;
}) {
  const { indicator } = row;
  const savedPoint = periodAnswer(row, weekStart);
  const savedDraft = draftFrom(indicator, savedPoint);
  const [value, setValue] = useState(savedDraft.value);
  const [textOutcome, setTextOutcome] = useState(savedDraft.textOutcome);
  const [notApplicable, setNotApplicable] = useState(savedDraft.notApplicable);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const keyRef = useRef<{ content: string; key: string } | null>(null);
  const statusId = `mk-answer-${indicator.ref}`;
  const editId = `mk-edit-${indicator.ref}`;
  const draft = { value, textOutcome, notApplicable };
  const dirty = value !== savedDraft.value || textOutcome !== savedDraft.textOutcome || notApplicable !== savedDraft.notApplicable;
  const problem = answerProblem(indicator, draft);
  const canSave = dirty && !problem;
  const showEditor = editable && (!savedPoint || editing);

  useEffect(() => {
    const next = draftFrom(indicator, savedPoint);
    setValue(next.value);
    setTextOutcome(next.textOutcome);
    setNotApplicable(next.notApplicable);
    setEditing(false);
  }, [savedPoint?.periodStart, savedPoint?.value, savedPoint?.text, savedPoint?.notApplicable, indicator.kind, indicator.ref]);

  function focusId(id: string) {
    window.requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  function cancel() {
    const next = draftFrom(indicator, savedPoint);
    setValue(next.value);
    setTextOutcome(next.textOutcome);
    setNotApplicable(next.notApplicable);
    setError(null);
    setEditing(false);
    focusId(editId);
  }

  async function save() {
    const token = getAccessToken();
    if (!token || !canSave) return;
    const numeric = ['COUNT', 'SCALE_1_5', 'YES_NO'].includes(indicator.kind);
    const content = JSON.stringify([indicator.ref, value, notApplicable, textOutcome]);
    if (!keyRef.current || keyRef.current.content !== content) keyRef.current = { content, key: newCommandKey(`ind-${planId}`) };
    setBusy(true);
    setError(null);
    try {
      await recordIndicator(token, territory, planId, {
        indicatorRef: indicator.ref,
        commandKey: keyRef.current.key,
        ...(weekStart ? { periodStart: weekStart } : {}),
        ...(notApplicable
          ? { notApplicable: true }
          : indicator.kind === 'TEXT'
            ? { text: value.trim() || null, textOutcome: textOutcome as 'ACHIEVED' | 'NOT_ACHIEVED' | 'UNKNOWN' }
            : numeric
              ? { value: Number(value) }
              : { text: value.trim() }),
      });
      setAnnounce('Respuesta guardada.');
      setEditing(false);
      onSaved();
      focusId(statusId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar. Tu respuesta sigue aquí.');
    } finally {
      setBusy(false);
    }
  }

  const options = indicator.kind === 'YES_NO'
    ? [['1', 'Sí'], ['0', 'No']]
    : indicator.kind === 'SCALE_1_5'
      ? ['1', '2', '3', '4', '5'].map((item) => [item, item])
      : indicator.kind === 'CHOICE'
        ? (indicator.options ?? []).map((option) => [option.value, option.label])
        : indicator.kind === 'TEXT'
          ? [['ACHIEVED', 'Conseguido'], ['NOT_ACHIEVED', 'No conseguido'], ['UNKNOWN', 'No se sabe']]
          : [];

  return (
    <div className={indicator.role === 'RESULT' ? `${styles.block} ${styles.decision}` : styles.block}>
      {!hideQuestion ? <p className={styles.body}>{indicator.question}</p> : null}
      {row.baseline ? <p className={styles.meta}>Punto de partida: {display(indicator, row.baseline)}</p> : null}
      {savedPoint && !showEditor ? (
        <div className={styles.answerRow}>
          <p id={statusId} className={styles.answer} tabIndex={-1} role="status">
            {announce ? `${announce} ` : ''}Tu respuesta: {display(indicator, savedPoint)}
          </p>
          {editable ? (
            <Button id={editId} variant="secondary" onClick={() => {
              setEditing(true);
              window.requestAnimationFrame(() => {
                document.getElementById(`mk-choices-${indicator.ref}`)?.querySelector<HTMLElement>('[role="radio"], input, textarea')?.focus();
              });
            }}>
              Editar respuesta
            </Button>
          ) : null}
        </div>
      ) : null}
      {showEditor ? (
        <>
          {options.length ? (
            <div id={`mk-choices-${indicator.ref}`} className={options.length === 2 && options.every(([, label]) => label.length <= 16) ? styles.shortChoices : undefined}>
              <ChoiceGroup
                name={indicator.ref}
                aria-label={indicator.question}
                value={indicator.kind === 'TEXT' ? textOutcome : value}
                onValueChange={(next) => {
                  if (indicator.kind === 'TEXT') setTextOutcome(next as typeof textOutcome);
                  else setValue(next);
                }}
              >
                {options.map(([optionValue, label]) => (
                  <ChoiceOption key={optionValue} value={optionValue} title={label} />
                ))}
              </ChoiceGroup>
            </div>
          ) : (
            <TextField label={indicator.question} hideLabel inputMode="numeric" value={value} disabled={notApplicable} onChange={(event) => setValue(event.target.value)} />
          )}
          {indicator.kind === 'TEXT' ? (
            <TextAreaField label={indicator.question} hideLabel rows={2} value={value} onChange={(event) => setValue(event.target.value)} placeholder="Nota breve" />
          ) : null}
          {indicator.notApplicable ? (
            <CheckboxField label={indicator.notApplicable} checked={notApplicable} onCheckedChange={setNotApplicable} />
          ) : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.actions}>
            <Button variant={canSave ? 'primary' : 'secondary'} className={styles.alignStart} disabled={!canSave} loading={busy} loadingLabel="Guardando…" onClick={() => void save()}>
              Guardar respuesta
            </Button>
            {savedPoint ? (
              <Button variant="ghost" onClick={cancel}>Cancelar</Button>
            ) : null}
          </div>
        </>
      ) : null}
      {!savedPoint && !editable ? <p className={styles.meta}>Esta semana no tiene una respuesta.</p> : null}
    </div>
  );
}

export function IndicatorCheckin({
  territory,
  planId,
  weekStart,
  planTitle,
  showHeading = true,
  editable = true,
  surface = 'review',
  onActivity,
  onOpenOccasions,
}: {
  territory: string;
  planId: string;
  weekStart?: string;
  planTitle?: string;
  showHeading?: boolean;
  editable?: boolean;
  surface?: 'review';
  onActivity?: () => void;
  onOpenOccasions?: (count: number) => void;
}) {
  const [view, setView] = useState<InterventionPlanView | null>(null);
  const [loadError, setLoadError] = useState<'not_found' | 'failed' | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    const request = latest.current + 1;
    latest.current = request;
    setLoadError(null);
    try {
      const next = await fetchInterventionPlan(token, territory, planId, weekStart);
      if (request !== latest.current) return;
      setView(next);
    } catch (err) {
      if (request !== latest.current) return;
      if (err instanceof JourneyApiError && err.status === 404) {
        setLoadError('not_found');
        setView(null);
        return;
      }
      setLoadError('failed');
      setView(null);
    }
  }, [territory, planId, weekStart]);

  const afterWrite = useCallback(() => {
    void load();
    onActivity?.();
  }, [load, onActivity]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!view?.actions) return;
    onOpenOccasions?.(weekBalance(view.actions).open);
  }, [view, onOpenOccasions]);

  if (loadError === 'not_found' || surface !== 'review') return null;

  if (loadError === 'failed') {
    const label = planTitle ? `No pudimos cargar la revisión de «${planTitle}».` : 'No pudimos cargar la revisión de este plan.';
    return (
      <MemberNote
        tone="error"
        actions={(
          <Button variant="primary" onClick={() => void load()}>
            Reintentar
          </Button>
        )}
      >
        <p>{label}</p>
      </MemberNote>
    );
  }

  if (!view) {
    return <MemberLoading label="Cargando la revisión" lines={2} />;
  }

  if (view.template.id === 'MEN-A1' && weekStart) {
    return (
      <MenA1PlanPanel
        territory={territory}
        planId={planId}
        weekStart={weekStart}
        planTitle={planTitle}
        onActivity={onActivity}
      />
    );
  }

  const actions = view.actions ?? [];
  const balance = weekBalance(actions);
  const columns = balanceColumns(balance);
  const actionCount = balance.actions;
  const resultRows = view.indicators.filter((row) => row.indicator.role === 'RESULT' && !(view.toolIndicatorLinked && row.indicator.role === 'RESULT'));
  const perceptionRows = view.indicators.filter((row) => row.indicator.role !== 'RESULT');

  return (
    <section className={styles.plain} aria-label={planTitle ?? view.template.title}>
      {showHeading && planTitle ? <h2 className={styles.planTitle}>{planTitle}</h2> : null}

      <section className={styles.balance} aria-label="Acciones de la semana">
        <p className={styles.balanceTitle}>Acciones de la semana</p>
        {actions.length && columns.length ? (
          <div className={styles.balanceGrid} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
            {columns.map((column) => (
              <div key={column.label}>
                <p className={styles.balanceNum}>{column.count}</p>
                <p className={styles.balanceLabel}>{column.label}</p>
              </div>
            ))}
          </div>
        ) : actions.length ? (
          <p className={styles.prose}>Esta semana no tenía acciones programadas.</p>
        ) : (
          <p className={styles.prose}>{executionSummary(view, weekStart)}</p>
        )}
        {actions.length && balance.missing ? (
          <p className={styles.meta}>Si no está anotado, no cuenta como hecha ni como no hecha.</p>
        ) : null}
        {actions.length ? (
          <details className={styles.fold}>
            <summary className={styles.balanceLink}>{actionCount === 1 ? 'Ver la acción' : 'Ver las acciones'}</summary>
            <ul className={styles.happened} aria-label="Lo programado esta semana">
              {actions.map((row) => (
                <li key={row.id} className={row.needsDecision ? styles.pending : undefined}>
                  <strong>{row.title}</strong>
                  <span>{weekLine(row)}</span>
                </li>
              ))}
              {(view.endedActions ?? []).filter((row) => row.effectiveTo && weekStart && row.effectiveTo >= weekStart).map((row) => (
                <li key={row.id}>
                  <strong>{row.title}</strong>
                  <span>{row.replacedBy ? `Reemplazada por «${row.replacedBy.title}».` : row.endedReason ? `Retirada: ${row.endedReason}.` : 'Terminó esta semana.'} {weekLine(row)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      {resultRows.length || view.observableOutcome || view.outcomeContract ? (() => {
        const norm = (s?: string | null) => (s ?? '').trim().toLowerCase().replace(/[¿?¡!.,]+/g, '');
        const criterionNorm = norm(view.outcomeContract?.criterion);
        const seenRefs = new Set<string>();
        const uniqueResultRows = resultRows.filter((row) => {
          if (seenRefs.has(row.indicator.ref)) return false;
          seenRefs.add(row.indicator.ref);
          return true;
        });
        return (
          <section className={styles.section} aria-label="Resultado del plan">
            <h3 className={styles.sectionTitle}>Resultado del plan</h3>
            <PlanOutcomeReview territory={territory} planId={planId} view={view} weekStart={weekStart} onSaved={afterWrite} />
            {uniqueResultRows.map((row) => (
              <IndicatorQuestion
                key={row.indicator.ref}
                territory={territory}
                planId={planId}
                weekStart={weekStart}
                editable={editable}
                hideQuestion={Boolean(criterionNorm && norm(row.indicator.question) === criterionNorm)}
                row={row}
                onSaved={afterWrite}
              />
            ))}
            <OutcomeGap planId={planId} view={view} />
          </section>
        );
      })() : null}

      {perceptionRows.length ? (
        <section className={styles.section} aria-label="Qué observaste (opcional)">
          {perceptionRows.map((row) => {
            const saved = periodAnswer(row, weekStart);
            const name = perceptionName(row.indicator.question);
            if (saved) {
              return (
                <p key={row.indicator.ref} className={styles.optionalRow}>
                  <span className={styles.optionalName}>{name}</span>
                  <span className={styles.optionalMark}>Opcional</span>
                  <span className={styles.optionalValue}>{display(row.indicator, saved)}</span>
                </p>
              );
            }
            if (!editable) return null;
            return (
              <details key={row.indicator.ref} className={styles.fold}>
                <summary className={`${styles.optionalRow} ${styles.optionalExpandable}`}>
                  <span className={styles.optionalName}>{name}</span>
                  <span className={styles.optionalMark}>Opcional</span>
                  <span className={styles.optionalChevron} aria-hidden="true">›</span>
                </summary>
                <IndicatorQuestion
                  territory={territory}
                  planId={planId}
                  weekStart={weekStart}
                  editable={editable}
                  hideQuestion={name.trim().toLowerCase() === row.indicator.question.trim().toLowerCase()}
                  row={row}
                  onSaved={afterWrite}
                />
              </details>
            );
          })}
        </section>
      ) : null}

      <section className={styles.section} aria-label="Ajustes del plan">
        <h3 className={styles.sectionTitle}>Ajustes del plan</h3>
        <InterventionReviewDecision key={view.reviewWeek?.weekStart ?? weekStart} territory={territory} planId={planId} view={view} weekStart={weekStart} onSaved={afterWrite} />
      </section>
    </section>
  );
}
