'use client';

import { useRef, useState } from 'react';
import { civilDayLabel } from '@/lib/dashboard-next';
import { getAccessToken } from '@/lib/auth-storage';
import {
  newCommandKey,
  recordOutcomeAssessment,
  type InterventionPlanView,
  type OutcomeAssessmentStatus,
} from '@/lib/intervention-api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Field';
import styles from './WeekReview.module.css';

const STATUS: { value: OutcomeAssessmentStatus; label: string }[] = [
  { value: 'ACHIEVED', label: 'Sí' },
  { value: 'NOT_YET', label: 'Todavía no' },
  { value: 'INSUFFICIENT', label: 'No tengo información suficiente' },
];

const EXPLORATION_STATUS: { value: OutcomeAssessmentStatus; label: string }[] = [
  { value: 'LEARNED', label: 'Aprendí algo que me sirve' },
  { value: 'NOT_YET', label: 'Todavía no lo tengo claro' },
  { value: 'INSUFFICIENT', label: 'No probé lo suficiente' },
];

type Props = {
  territory: string;
  planId: string;
  view: InterventionPlanView;
  weekStart?: string;
  onSaved: () => void;
};

function missingResultCopy(pending: Array<'CRITERION' | 'CRITERION_CONFIRM' | 'EVIDENCE' | 'CHECK_AT'>, criterion: string | null | undefined): string {
  const written = criterion?.trim() ?? '';
  const automatic = written.startsWith('Reconozco que ocurrió cuando:');
  if (pending.includes('CRITERION') || !written || automatic) {
    return 'Este plan aún no tiene un criterio para evaluar el resultado.';
  }
  if (pending.includes('CRITERION_CONFIRM') && pending.includes('EVIDENCE')) {
    return 'El criterio todavía es provisional y falta definir qué evidencia usarás.';
  }
  if (pending.includes('CRITERION_CONFIRM')) return 'El criterio todavía es provisional. Confírmalo antes de evaluar el resultado.';
  if (pending.includes('EVIDENCE')) return 'Falta definir qué evidencia usarás para evaluar el resultado.';
  if (pending.includes('CHECK_AT')) return 'Falta fijar cuándo vas a comprobar el resultado.';
  return 'Falta un dato del resultado antes de evaluarlo.';
}

export function OutcomeGap({ planId, view }: { planId: string; view: InterventionPlanView }) {
  const meta = view.outcomeContractMeta;
  if (!meta?.recoveredFromLegacy || meta.complete) return null;
  return (
    <p className={styles.meta}>
      {missingResultCopy(meta.pendingFields, view.outcomeContract?.criterion)}{' '}
      <ButtonLink variant="ghost" href={`/planes/${planId}`}>Ver ficha del plan</ButtonLink>
    </p>
  );
}

export function PlanOutcomeReview({ territory, planId, view, weekStart, onSaved }: Props) {
  const contract = view.outcomeContract;
  const [status, setStatus] = useState<OutcomeAssessmentStatus | ''>(view.outcomeAssessment?.status ?? '');
  const [text, setText] = useState(view.outcomeAssessment?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const keyRef = useRef<string | null>(null);

  if (!contract && !view.observableOutcome) return null;

  if (view.outcomeContractMeta?.recoveredFromLegacy && !view.outcomeContractMeta.complete) {
    return (
      <div className={styles.block} aria-label="Resultado propio del plan">
        <p className={styles.label}>Lo que querías lograr</p>
        <p className={styles.body}>{contract?.soughtOutcome ?? view.observableOutcome}</p>
      </div>
    );
  }

  const exploring = contract?.mode === 'EXPLORATION';
  const options = exploring ? EXPLORATION_STATUS : STATUS;
  const criterion = contract?.criterion ?? view.observableOutcome ?? '';
  const sought = contract?.soughtOutcome ?? view.observableOutcome ?? '';
  const checkDue = view.outcomeCheckDue;
  const linked = view.toolIndicatorLinked;
  const savedStatus = view.outcomeAssessment?.status;
  const checkLabel = contract?.checkAt ? civilDayLabel(contract.checkAt) : null;
  const notYet = checkDue === 'NOT_YET';
  const canAssess = !linked && (!notYet || expanded);
  const showSummaryOnly = notYet && !expanded && !savedStatus;

  return (
    <div className={styles.block} aria-label="Resultado propio del plan">
      <p className={styles.label}>Lo que querías lograr</p>
      <p className={styles.body}>{sought}</p>
      {criterion ? (
        <p className={styles.meta}>
          {exploring ? `Quieres saber: ${criterion}` : `Criterio: ${criterion}${contract?.criterionStatus === 'PROVISIONAL' ? ' (provisional)' : ''}`}
        </p>
      ) : null}
      {exploring ? <p className={styles.meta}>Lo que aprendas se registra como aprendizaje, no como resultado conseguido.</p> : null}
      {savedStatus ? (
        <p className={styles.muted}>
          {options.find((row) => row.value === savedStatus)?.label ?? savedStatus}
          {view.outcomeAssessment?.text ? `. ${view.outcomeAssessment.text}` : ''}
        </p>
      ) : showSummaryOnly ? (
        <>
          <p className={styles.muted}>Aún sin comprobar.</p>
          {checkLabel ? (
            <p className={styles.meta}>Comprobación prevista: {checkLabel}. Todavía no toca revisarlo con rigor.</p>
          ) : null}
          <Button variant="ghost" className={styles.alignStart} onClick={() => setExpanded(true)}>
            Registrar evidencia anticipada
          </Button>
        </>
      ) : null}
      {linked ? (
        <p className={styles.prose}>La herramienta ya recoge esta comprobación. No hace falta duplicarla.</p>
      ) : null}
      {!linked && canAssess ? (
        <>
          <p className={styles.question}>{exploring ? '¿Qué aprendiste hasta ahora?' : '¿Se consiguió el resultado que buscabas?'}</p>
          <div className={styles.choices} role="group" aria-label={exploring ? 'Lo que aprendiste' : 'Comprobación del resultado'}>
            {options.map((row) => (
              <Button
                key={row.value}
                aria-pressed={status === row.value}
                onClick={() => setStatus(row.value)}
              >
                {row.label}
              </Button>
            ))}
          </div>
          {status === 'ACHIEVED' || status === 'NOT_YET' || status === 'LEARNED' ? (
            <TextAreaField
              label={exploring ? 'Qué aprendiste, en tus palabras' : 'Evidencia en tus palabras'}
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          ) : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <Button
            variant="primary"
            className={styles.alignStart}
            disabled={!status}
            loading={busy}
            loadingLabel="Guardando"
            onClick={async () => {
              const token = getAccessToken();
              if (!token || !status) return;
              keyRef.current = keyRef.current ?? newCommandKey(`outcome-${planId}`);
              setBusy(true);
              setError(null);
              try {
                await recordOutcomeAssessment(token, territory, planId, {
                  status,
                  text: text.trim() || null,
                  weekStart,
                  commandKey: keyRef.current,
                });
                onSaved();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudo guardar.');
              } finally {
                setBusy(false);
              }
            }}
          >
            {exploring ? 'Guardar lo aprendido' : 'Guardar comprobación'}
          </Button>
        </>
      ) : null}
    </div>
  );
}
