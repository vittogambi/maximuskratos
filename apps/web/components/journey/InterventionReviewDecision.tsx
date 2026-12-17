'use client';

import { useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { JourneyApiError, transitionPlanStage } from '@/lib/journey-api';
import { civilDayLabel } from '@/lib/dashboard-next';
import { changeLine, nextWeekLoad, weekLabel } from '@/lib/action-review';
import {
  confirmInterventionReview,
  fetchPendingInterventionWeek,
  newCommandKey,
  type ActionAddition,
  type ActionChange,
  type InterventionPlanView,
  type ReviewMeaning,
} from '@/lib/intervention-api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextAreaField, TextField } from '@/components/ui/Field';
import { ActionReviewPanel } from './ActionReviewPanel';
import { ContentClarification } from './ContentClarification';
import styles from './WeekReview.module.css';

const LABELS: Record<string, string> = {
  KEEP: 'Mantener la estrategia',
  REDUCE: 'Reducir la carga',
  MODIFY: 'Modificar la estrategia',
  SUBSTITUTE: 'Sustituir por otra acción',
  NO_RECORDS: 'Dejar constancia de registros faltantes',
};

function lacksWrittenCriterion(view: InterventionPlanView): boolean {
  const meta = view.outcomeContractMeta;
  if (!meta || meta.complete) return false;
  const criterion = view.outcomeContract?.criterion?.trim() ?? '';
  return meta.pendingFields.includes('CRITERION')
    || meta.pendingFields.includes('CRITERION_CONFIRM')
    || !criterion
    || criterion.startsWith('Reconozco que ocurrió cuando:');
}

function ReviewLead({ view }: { view: InterventionPlanView }) {
  const result = view.indicators?.find((row) => row.indicator.role === 'RESULT');
  const noComparison = result?.progress === 'UNKNOWN';
  const missingCriterion = lacksWrittenCriterion(view);
  const withoutBasis = view.review.code === 'CHECK' && noComparison;

  // Compute exact counts for the reviewed week so we NEVER claim "Hiciste lo previsto" when sessions lack records or are still upcoming.
  const weekTotals = (view.actions ?? []).reduce(
    (acc, row) => {
      const w = row.week;
      if (!w) return acc;
      acc.done += w.done ?? 0;
      acc.notDone += w.notDone ?? 0;
      acc.unrecorded += (w.noInformation ?? 0) + (w.dueUnmarked ?? 0);
      acc.upcoming += w.upcoming ?? 0;
      acc.excepted += w.excepted ?? 0;
      acc.scheduled +=
        (w.done ?? 0) + (w.notDone ?? 0) + (w.noInformation ?? 0) + (w.dueUnmarked ?? 0) + (w.upcoming ?? 0);
      return acc;
    },
    { done: 0, notDone: 0, unrecorded: 0, upcoming: 0, excepted: 0, scheduled: 0 },
  );

  let text: string;
  if (weekTotals.scheduled > 0 && (weekTotals.unrecorded > 0 || weekTotals.upcoming > 0)) {
    const parts: string[] = [
      `Registraste ${weekTotals.done} de ${weekTotals.scheduled} sesiones previstas esta semana.`,
    ];
    if (weekTotals.unrecorded > 0) {
      parts.push(
        weekTotals.unrecorded === 1
          ? '1 sesión aún no tiene registro.'
          : `${weekTotals.unrecorded} sesiones aún no tienen registro.`,
      );
    }
    if (weekTotals.upcoming > 0) {
      parts.push(
        weekTotals.upcoming === 1
          ? '1 sesión todavía está por venir.'
          : `${weekTotals.upcoming} sesiones todavía están por venir.`,
      );
    }
    text = parts.join(' ');
  } else if (withoutBasis) {
    text = missingCriterion
      ? 'Completaste las sesiones previstas. Todavía falta comparar la pregunta semanal y definir un criterio para comprobar el resultado.'
      : 'Completaste las sesiones previstas. Todavía falta comparar la pregunta semanal para valorar el resultado.';
  } else {
    text = view.review.text;
  }

  const aside = !withoutBasis && missingCriterion && (view.review.code === 'CHECK' || view.review.code === 'EXPLORE')
    ? 'Esa lectura usa la pregunta semanal. El resultado del plan aún no tiene criterio escrito.'
    : null;
  return (
    <>
      <p className={styles.prose}>{text}</p>
      {aside ? <p className={styles.meta}>{aside}</p> : null}
    </>
  );
}

type DecisionProps = {
  territory: string;
  planId: string;
  view: InterventionPlanView;
  weekStart?: string;
  onSaved: () => void;
  hideWeekApply?: boolean;
};

export function InterventionReviewDecision(props: DecisionProps) {
  if (props.view.actions && props.view.reviewWeek) return <ActionReviewDecision {...props} />;
  return <PlanReviewDecision {...props} />;
}

const MEANINGS = [
  ['STILL', 'Sí, sigue importándome'],
  ['LESS', 'Importa, pero menos que antes'],
  ['NO_LONGER', 'Ya no es una prioridad'],
] as const;

function ClosePanel({ territory, busy, closeNote, onCloseNote, onClose }: { territory: string; busy: boolean; closeNote: string; onCloseNote: (value: string) => void; onClose: () => void }) {
  return (
    <div className={styles.callout}>
      <p>Tus prioridades pueden cambiar. Si decides cerrar este plan, puedes guardar lo que aprendiste y elegir otro cambio cuando quieras.</p>
      <TextAreaField label="¿Qué aprendiste de este ciclo? (opcional)" rows={2} value={closeNote} onChange={(e) => onCloseNote(e.target.value)} />
      <div className={styles.actions}>
        <Button loading={busy} onClick={onClose}>Guardar aprendizaje y cerrar el plan</Button>
        <ButtonLink href={`/disenar?territorio=${territory}`}>Elegir otro cambio</ButtonLink>
        <ButtonLink variant="ghost" href="/proposito">Revisar mi dirección</ButtonLink>
      </div>
    </div>
  );
}

/**
 * Review action by action. Before the review date only the actions can be adjusted; the question about the result
 * and closing the plan appear from that date on. Nothing changes until the week is applied.
 */
function ActionReviewDecision({ territory, planId, view, weekStart, onSaved }: DecisionProps) {
  const actions = view.actions ?? [];
  const nextWeek = view.reviewWeek!.nextWeek;
  const fromWeek = view.reviewWeek!.appliesFrom ?? nextWeek;
  const needs = actions.some((row) => row.needsDecision);
  const [meaning, setMeaning] = useState<ReviewMeaning | ''>('');
  const [changes, setChanges] = useState<Record<string, ActionChange>>({});
  const [additions, setAdditions] = useState<ActionAddition[]>([]);
  const [expanded, setExpanded] = useState(view.horizonReached || needs);
  const [note, setNote] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [indicatorAsk, setIndicatorAsk] = useState<string | null>(null);
  const [clarify, setClarify] = useState<'HEALTH' | 'CONVERSATION' | null>(null);
  const carryRef = useRef<{
    healthLimit?: 'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT';
    conversation?: 'VIABLE' | 'UNSAFE';
    indicatorChoice?: 'KEEP' | 'REVIEW';
  }>({});
  const [saved, setSaved] = useState<string | null>(view.review.pendingThisWeek?.previewSummary ?? null);
  const [followsProposal, setFollowsProposal] = useState<boolean | null>(null);
  const keyRef = useRef<{ content: string; key: string } | null>(null);
  const outcomeContext = view.observableOutcome ?? view.changeTitle ?? null;
  const showActions = view.horizonReached ? Boolean(meaning) && meaning !== 'NO_LONGER' : expanded;
  const touched = Object.values(changes).filter((row) => row.op !== 'KEEP');
  const load = nextWeekLoad(actions, changes, additions, fromWeek);

  async function save(extra?: { healthLimit?: 'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT'; conversation?: 'VIABLE' | 'UNSAFE'; indicatorChoice?: 'KEEP' | 'REVIEW' }) {
    const token = getAccessToken();
    if (!token) return;
    if (view.horizonReached && !meaning) {
      setError('Indica si este resultado sigue importándote.');
      return;
    }
    if (extra) carryRef.current = { ...carryRef.current, ...extra };
    const body = {
      weekStart,
      note: note.trim() || null,
      meaning: meaning || null,
      choice: (view.review.code === 'NO_RECORDS' && !touched.length && !additions.length ? 'NO_RECORDS' : 'KEEP') as 'KEEP' | 'NO_RECORDS',
      actions: Object.values(changes),
      additions,
      ...carryRef.current,
    };
    const content = JSON.stringify(body);
    if (!keyRef.current || keyRef.current.content !== content) keyRef.current = { content, key: newCommandKey(`review-${planId}`) };
    setBusy(true);
    setError(null);
    try {
      const result = await confirmInterventionReview(token, territory, planId, { ...body, commandKey: keyRef.current.key });
      setSaved(result.weekReview?.previewSummary ?? 'Decisión guardada.');
      setFollowsProposal(result.weekReview?.followsProposal ?? null);
      setClarify(null);
      setIndicatorAsk(null);
      onSaved();
    } catch (err) {
      if (err instanceof JourneyApiError && err.code === 'INDICATOR_COHERENCE') {
        setIndicatorAsk(err.message);
        setError(null);
      } else if (err instanceof JourneyApiError && err.code === 'CLARIFICATION_REQUIRED' && err.scope) {
        setClarify(err.scope as 'HEALTH' | 'CONVERSATION');
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'No pudimos guardar tu decisión. Tus ajustes siguen aquí. Puedes intentarlo de nuevo.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function closeWithLearning() {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await transitionPlanStage(token, planId, { toStage: 'CLOSED', reason: 'MEMBER_CHOICE', learningNote: closeNote.trim() || note.trim() || null });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cerrar el plan. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.block}>
      <ReviewLead view={view} />
      {view.horizonReached ? (
        <>
          <p className={styles.question}>¿Este resultado sigue siendo importante para ti?</p>
          {outcomeContext ? <p className={styles.muted}>{outcomeContext}</p> : null}
          <div className={`${styles.choices} ${styles.choiceRows}`} role="group" aria-label="Sentido del resultado">
            {MEANINGS.map(([id, label]) => (
              <Button key={id} aria-pressed={meaning === id} onClick={() => setMeaning(id)}>{label}</Button>
            ))}
          </div>
          {meaning === 'NO_LONGER' ? <ClosePanel territory={territory} busy={busy} closeNote={closeNote} onCloseNote={setCloseNote} onClose={() => void closeWithLearning()} /> : null}
        </>
      ) : (
        <>
          <p className={styles.prose}>
            La revisión de la estrategia está prevista para el {view.reviewAt ? civilDayLabel(view.reviewAt) ?? view.reviewAt : 'horizonte pactado'}. Mientras, puedes ajustar acciones sueltas.
          </p>
          {!expanded ? (
            <Button className={styles.alignStart} onClick={() => setExpanded(true)}>Ajustar acciones</Button>
          ) : null}
        </>
      )}
      {showActions ? (
        <>
          {fromWeek !== nextWeek ? (
            <p className={styles.muted}>Esta revisión se confirma tarde. Los cambios empiezan la {weekLabel(fromWeek)}. Las semanas de en medio conservan las acciones y los registros que ya tenían.</p>
          ) : null}
          <ActionReviewPanel
            actions={actions}
            nextWeek={fromWeek}
            marks={view.marks ?? []}
            alternate={view.review.alternateTemplate ? { action: view.review.alternateTemplate.action, doneWhen: view.review.alternateTemplate.doneWhen } : null}
            changes={changes}
            onChanges={setChanges}
            additions={additions}
            onAdditions={setAdditions}
          />
          <section className={styles.summaryBox} aria-label="Lo que cambiará">
            <h4 className={styles.summaryTitle}>{touched.length || additions.length ? 'Así quedarían tus acciones' : 'Tus acciones se mantienen'}</h4>
            {touched.length || additions.length ? (
              <ul className={styles.bulletList}>
                {actions.filter((row) => changes[row.id]).map((row) => <li key={row.id}>{changeLine(row, changes[row.id])}</li>)}
                {additions.map((row, index) => <li key={`a-${index}`}>Se agrega «{row.title}».</li>)}
              </ul>
            ) : null}
            {touched.length || additions.length ? (
              <p className={styles.muted}>Esa semana quedaría con {load} minutos. Ajustar acciones no cambia el resultado que buscas.</p>
            ) : null}
          </section>
          <TextAreaField label="Nota opcional" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          {clarify ? <ContentClarification scope={clarify} onChoose={(value) => void save(clarify === 'HEALTH' ? { healthLimit: value as 'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT' } : { conversation: value as 'VIABLE' | 'UNSAFE' })} /> : null}
          {indicatorAsk ? (
            <div className={styles.summaryBox} role="group" aria-label="Pregunta semanal">
              <p className={styles.error} role="alert">{indicatorAsk}</p>
              <p className={styles.muted}>Si la mantienes, el plan sigue con esa pregunta. Si dices que la revisarás, queda anotado. La pregunta no se modifica.</p>
              <div className={styles.actions}>
                <Button disabled={busy} onClick={() => void save({ indicatorChoice: 'KEEP' })}>La pregunta sigue sirviendo</Button>
                <Button disabled={busy} onClick={() => void save({ indicatorChoice: 'REVIEW' })}>La revisaré después</Button>
              </div>
            </div>
          ) : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {saved ? (
            <p className={styles.muted} role="status">
              {touched.length || additions.length
                ? 'Decisión guardada. Los ajustes todavía no se aplican. Confírmalos al cerrar la semana.'
                : 'Decisión guardada. Tus acciones se mantienen. Puedes cerrar la semana cuando termines.'}
              {followsProposal === false ? ' Elegiste una opción distinta de la sugerida. Puedes continuar con ella.' : ''}
            </p>
          ) : null}
          <div className={styles.actions}>
            <Button variant="secondary" loading={busy} loadingLabel="Guardando" onClick={() => void save()}>
              {view.horizonReached ? 'Guardar decisión' : 'Guardar ajustes'}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function PlanReviewDecision({
  territory,
  planId,
  view,
  weekStart,
  onSaved,
}: DecisionProps) {
  const [choice, setChoice] = useState<string>(view.review.lastChoice ?? '');
  const [meaning, setMeaning] = useState<ReviewMeaning | ''>('');
  const [title, setTitle] = useState(view.template.action);
  const [doneWhen, setDoneWhen] = useState(view.template.doneWhen);
  const [note, setNote] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<string | null>(view.review.pendingThisWeek?.previewSummary ?? null);
  const [pendingCount, setPendingCount] = useState(0);
  const keyRef = useRef<string | null>(null);
  const outcomeContext = view.observableOutcome ?? view.changeTitle ?? null;

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    const week = weekStart ?? '';
    void fetchPendingInterventionWeek(token, week).then((row) => setPendingCount(row.pending.length)).catch(() => undefined);
  }, [weekStart, view.review.pendingThisWeek, saved]);

  const modifyChanged = choice !== 'MODIFY'
    || title.trim() !== view.template.action.trim()
    || doneWhen.trim() !== view.template.doneWhen.trim();

  async function confirmPlan() {
    const token = getAccessToken();
    if (!token || !choice) {
      setError('Elige una decisión antes de confirmar.');
      return;
    }
    if (!meaning) {
      setError('Indica si este resultado sigue importándote.');
      return;
    }
    if (meaning === 'NO_LONGER') {
      setError('Si ya no te importa, cierra el plan o elige otro cambio abajo.');
      return;
    }
    if (choice === 'MODIFY' && !modifyChanged) {
      setError('Describe qué cambia en la acción o en el criterio de hecho.');
      return;
    }
    keyRef.current = keyRef.current ?? newCommandKey(`review-${planId}`);
    setBusy(true);
    setError(null);
    try {
      const result = await confirmInterventionReview(token, territory, planId, {
        choice: choice as 'KEEP' | 'REDUCE' | 'MODIFY' | 'SUBSTITUTE' | 'NO_RECORDS',
        weekStart,
        commandKey: keyRef.current,
        note: note.trim() || null,
        meaning,
        ...(choice === 'SUBSTITUTE' && view.review.alternateTemplate
          ? { alternateTemplateId: view.review.alternateTemplate.id }
          : {}),
        ...(choice === 'MODIFY' ? { revision: { title: title.trim(), doneWhen: doneWhen.trim() } } : {}),
      });
      setPreview(result.weekReview?.previewSummary ?? preview);
      setPendingCount(result.weekReview?.pendingCount ?? pendingCount);
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar tu decisión. Tu elección sigue aquí. Puedes intentarlo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function closeWithLearning() {
    const token = getAccessToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await transitionPlanStage(token, planId, {
        toStage: 'CLOSED',
        reason: 'MEMBER_CHOICE',
        learningNote: closeNote.trim() || note.trim() || null,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cerrar el plan. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }


  return (
    <div className={styles.block}>
      <ReviewLead view={view} />
      {view.horizonReached ? (
        <>
          <p className={styles.question}>¿Este resultado sigue siendo importante para ti?</p>
          {outcomeContext ? <p className={styles.muted}>{outcomeContext}</p> : null}
          <div className={`${styles.choices} ${styles.choiceRows}`} role="group" aria-label="Sentido del resultado">
            {([
              ['STILL', 'Sí, sigue importándome'],
              ['LESS', 'Importa, pero menos que antes'],
              ['NO_LONGER', 'Ya no es una prioridad'],
            ] as const).map(([id, label]) => (
              <Button key={id} aria-pressed={meaning === id} onClick={() => setMeaning(id)}>
                {label}
              </Button>
            ))}
          </div>
          {meaning === 'NO_LONGER' ? (
            <ClosePanel territory={territory} busy={busy} closeNote={closeNote} onCloseNote={setCloseNote} onClose={() => void closeWithLearning()} />
          ) : null}
          {meaning && meaning !== 'NO_LONGER' ? (
            <>
              <p className={styles.meta}>Opciones para la próxima semana</p>
              <div className={styles.choices} role="group" aria-label="Decisión de revisión">
                {view.review.choices.map((item) => (
                  <Button key={item} aria-pressed={choice === item} onClick={() => setChoice(item)}>
                    {LABELS[item] ?? item}
                  </Button>
                ))}
              </div>
              {choice === 'MODIFY' ? (
                <>
                  <p className={styles.muted}>Antes: {view.template.action}. Criterio: {view.template.doneWhen}.</p>
                  <TextField label="Acción desde la próxima semana" value={title} onChange={(event) => setTitle(event.target.value)} />
                  <TextAreaField label="Criterio de hecho" rows={2} value={doneWhen} onChange={(event) => setDoneWhen(event.target.value)} />
                </>
              ) : null}
              {choice === 'SUBSTITUTE' && view.review.alternateTemplate ? (
                <>
                  <p className={styles.muted}>Antes: {view.template.action}</p>
                  <p>Después: {view.review.alternateTemplate.action}</p>
                </>
              ) : null}
              {preview ? <p className={styles.muted}>{preview}</p> : null}
              <TextAreaField label="Nota opcional" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
              {error ? <p className={styles.error} role="alert">{error}</p> : null}
              {saved ? (
                <p className={styles.muted}>
                  {choice && choice !== 'KEEP'
                    ? 'Decisión guardada. Los ajustes todavía no se aplican. Confírmalos al cerrar la semana.'
                    : 'Decisión guardada. Tus acciones se mantienen. Puedes cerrar la semana cuando termines.'}
                  {pendingCount > 0 ? ` Hay ${pendingCount} ${pendingCount === 1 ? 'plan' : 'planes'} pendientes en el cierre de abajo.` : ''}
                </p>
              ) : null}
              <div className={styles.actions}>
                <Button variant="secondary" loading={busy} loadingLabel="Guardando" onClick={() => void confirmPlan()}>
                  Guardar decisión
                </Button>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <p className={styles.prose}>
          La revisión de estrategia está prevista para el {view.reviewAt ?? 'horizonte pactado'}. Hasta entonces puedes registrar ejecución y resultado.
        </p>
      )}
    </div>
  );
}
