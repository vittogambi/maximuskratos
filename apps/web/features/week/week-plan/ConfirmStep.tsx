'use client';

import { useMemo, type ReactNode } from 'react';
import type { ContentMark } from '@/lib/intervention-api';
import { MARK_LABELS } from '@/lib/plan-design';
import { addIsoDays, buildWeekAgenda } from '@/lib/life/week-agenda';
import { formatDurationLabel } from '@/lib/dates/calendar-clock';
import { computeWeekTimeDistribution } from '@/lib/dates/day-timeline';
import {
  formatFocusArea,
  type AvailableAction,
  type DraftReferenceView,
  type PlanTerritory,
  type WeekPlanDraftView,
  type WeekPlanPayload,
} from '@/lib/week-plan-api';
import { ContentClarification } from '@/features/week/review/ContentClarification';
import { JourneyApiError } from '@/lib/journey-api';
import { ButtonLink } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { ChoiceGroup, ChoiceOption } from '@/components/ui/ChoiceControl';
import { SelectField, TextField } from '@/components/ui/Field';
import { totalPlacedMinutes } from './week-plan-ui';
import styles from './WeekPlan.module.css';

const TERRITORY_LABELS: Record<PlanTerritory, string> = {
  MENTALIDAD: 'Mentalidad',
  FINANZAS: 'Finanzas',
  RELACIONES: 'Relaciones',
  SALUD_FISICA: 'Salud física',
};

const MARKS: ContentMark[] = [
  'PHYSICAL_EXERTION',
  'DIET',
  'SUPPLEMENT',
  'MEDICATION',
  'CONFRONTATION',
  'INVESTMENT',
  'DEBT',
];

export type ConfirmActionMarks = {
  key: string;
  contentTags: ContentMark[];
  healthLimit?: 'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT';
  conversation?: 'VIABLE' | 'UNSAFE';
};

type Props = {
  view: WeekPlanDraftView;
  payload: WeekPlanPayload;
  weekStart: string;
  catalogAvailable: AvailableAction[];
  draftReferences: DraftReferenceView[];
  referenceTitles: Map<string, string>;
  continuePlanId: string | null;
  newPriority: boolean;
  territory: PlanTerritory | null;
  reviewOn: string;
  reviewTime?: string;
  reviewDurationMin?: number;
  actionMarks: ConfirmActionMarks[];
  confirmError: string | null;
  clarifyScope: 'HEALTH' | 'CONVERSATION' | null;
  onContinuePlanId: (id: string | null) => void;
  onNewPriority: (value: boolean) => void;
  onTerritory: (value: PlanTerritory) => void;
  onReviewOn: (value: string) => void;
  onReviewTime?: (value: string) => void;
  onReviewDurationMin?: (value: number) => void;
  onActionMarks: (value: ConfirmActionMarks[]) => void;
  onClarify: (scope: 'HEALTH' | 'CONVERSATION' | null) => void;
};

export function ConfirmStep({
  view,
  payload,
  weekStart,
  catalogAvailable,
  draftReferences,
  referenceTitles,
  continuePlanId,
  newPriority,
  territory,
  reviewOn,
  reviewTime = '',
  reviewDurationMin = 15,
  actionMarks,
  confirmError,
  clarifyScope,
  onContinuePlanId,
  onNewPriority,
  onTerritory,
  onReviewOn,
  onReviewTime,
  onReviewDurationMin,
  onActionMarks,
  onClarify,
}: Props) {
  const creatingPlan = payload.newActions.length > 0 && !continuePlanId;
  const weekLabel = formatWeekRange(weekStart);
  const placedMinutes = totalPlacedMinutes(payload, catalogAvailable);
  const actionCount = payload.newActions.length + payload.references.length;
  const showContinueChoice =
    Boolean(view.continuablePlan) && payload.newActions.length === 0 && !newPriority;

  const effects = useMemo(() => describeEffects(payload, weekLabel, territory, referenceTitles, creatingPlan), [
    payload,
    weekLabel,
    territory,
    referenceTitles,
    creatingPlan,
  ]);

  const livableReading = useMemo(() => {
    const agenda = buildWeekAgenda(payload, weekStart, weekStart, {
      available: catalogAvailable,
      references: draftReferences,
    });
    const dist = computeWeekTimeDistribution(agenda);
    const commitmentsCount = payload.commitments?.length ?? 0;
    const hasRest = payload.rest?.status === 'ANSWERED' && payload.rest.windows.length > 0;
    const hasSpaces = Boolean(
      payload.spaces?.personal?.kind === 'RESERVED' || payload.spaces?.relationship?.kind === 'RESERVED',
    );
    const lines: string[] = [];
    if (dist && dist.occupiedMinutes > 0) {
      lines.push(`Tiempo programado: ${formatDurationLabel(dist.occupiedMinutes)}.`);
    }
    if (commitmentsCount > 0) {
      lines.push(`${commitmentsCount === 1 ? '1 compromiso fijo' : `${commitmentsCount} compromisos fijos`} registrados.`);
    }
    if (hasRest) {
      lines.push('Descanso reservado en la agenda.');
    }
    if (placedMinutes > 0) {
      lines.push(`Duración conocida en acciones: ${formatDurationLabel(placedMinutes)}.`);
    }
    if (hasSpaces) {
      lines.push('Incluye espacios personales o relacionales reservados.');
    }
    if (dist?.hasOverlaps) {
      lines.push(dist.overlapDaysCount === 1 ? 'Queda 1 día con un cruce.' : `Quedan ${dist.overlapDaysCount} días con un cruce.`);
    }
    if (dist && dist.untimedBlocksCount > 0) {
      lines.push(
        `${dist.untimedBlocksCount === 1 ? '1 bloque' : `${dist.untimedBlocksCount} bloques`} sin horario exacto.`,
      );
    }
    return lines.slice(0, 5);
  }, [payload, weekStart, catalogAvailable, draftReferences, placedMinutes]);

  const reviewMax = addIsoDays(weekStart, 6 + 28);
  const conflictRows = useMemo(() => {
    const agenda = buildWeekAgenda(payload, weekStart, weekStart, {
      available: catalogAvailable,
      references: draftReferences,
    });
    return agenda.flatMap((day) => day.overlaps.map((row) => ({ day: day.day, ...row })));
  }, [payload, weekStart, catalogAvailable, draftReferences]);

  return (
    <div className={styles.confirm}>
      <p>Confirmar organiza esta semana. No marca ninguna acción como hecha.</p>
      <p>{`Semana del ${weekLabel}.`}</p>
      {conflictRows.length ? (
        <section aria-label="Cruces pendientes">
          <h3 className={styles.sectionTitle}>Cruces pendientes</h3>
          <ul className={styles.confirmList}>
            {conflictRows.map((row) => (
              <li key={`${row.day}-${row.a}-${row.b}`} className={styles.confirmItem}>
                <strong>{row.kind === 'exact' ? 'Horario repetido' : 'Se cruzan'}</strong>
                <p>{`${row.a} y ${row.b}, ${row.day}.`}</p>
                <ButtonLink href="/semana/organizar?paso=1">Editar compromisos</ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {showContinueChoice && view.continuablePlan ? (
        <div className={styles.group}>
          <p id="mk-wp-continue-label" className={styles.legend}>¿Sigues con la misma prioridad?</p>
          <ChoiceGroup
            name="mk-wp-continue"
            aria-labelledby="mk-wp-continue-label"
            value={!newPriority && continuePlanId === view.continuablePlan.id ? 'CONTINUE' : 'NEW'}
            onValueChange={(next) => {
              if (next === 'CONTINUE') {
                onNewPriority(false);
                onContinuePlanId(view.continuablePlan!.id);
              } else {
                onNewPriority(true);
                onContinuePlanId(null);
              }
            }}
          >
            <ChoiceOption value="CONTINUE" title={`Seguir con «${view.continuablePlan.title}»`} />
            <ChoiceOption value="NEW" title="Es otra prioridad" />
          </ChoiceGroup>
        </div>
      ) : null}

      {payload.focus?.area ? <p>{`Prioridad: ${formatFocusArea(payload.focus.area)}`}</p> : null}
      {payload.focus?.note ? <p>{payload.focus.note}</p> : null}
      {payload.result?.outcome ? <p>{`Resultado: ${payload.result.outcome}`}</p> : null}

      {creatingPlan ? (
        <div className={styles.group}>
          <p id="mk-wp-territory-label" className={styles.legend}>Ámbito del plan</p>
          <p className={styles.hint}>
            {view.suggestedTerritory
              ? `Sugerimos ${TERRITORY_LABELS[view.suggestedTerritory]}. Puedes cambiarlo.`
              : 'Elige el ámbito donde vivirá este plan.'}
          </p>
          <ChoiceGroup
            name="mk-wp-territory"
            aria-labelledby="mk-wp-territory-label"
            value={territory}
            onValueChange={(next) => onTerritory(next as PlanTerritory)}
          >
            {(Object.keys(TERRITORY_LABELS) as PlanTerritory[]).map((key) => (
              <ChoiceOption key={key} value={key} title={TERRITORY_LABELS[key]} />
            ))}
          </ChoiceGroup>
        </div>
      ) : null}

      {payload.newActions.length > 0 ? (
        <section>
          <h3 className={styles.sectionTitle}>Acciones nuevas</h3>
          <ul className={styles.confirmList}>
            {payload.newActions.map((row) => (
              <li key={row.key} className={styles.confirmItem}>
                <strong>{row.title}</strong>
                {row.doneWhen ? <p>{`Hecho cuando: ${row.doneWhen}`}</p> : null}
                {formatFrequency(row)}
                {formatPlacements(row.placements)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {payload.references.length > 0 ? (
        <section>
          <h3 className={styles.sectionTitle}>Acciones de tus planes</h3>
          <ul className={styles.confirmList}>
            {payload.references.map((ref) => {
              const meta = draftReferences.find((r) => r.actionId === ref.actionId);
              const title = referenceTitles.get(ref.actionId) ?? meta?.title ?? 'Acción del plan';
              return (
                <li key={ref.actionId} className={styles.confirmItem}>
                  <strong>{title}</strong>
                  {meta?.planTitle ? <p>{`De tu plan «${meta.planTitle}»`}</p> : null}
                  {formatRefPlacements(ref.placements)}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {actionCount > 3 || placedMinutes > 300 ? (
        <p className={styles.hint} role="status">
          {placedMinutes > 300
            ? 'Hay más de 300 minutos ubicados con hora esta semana.'
            : 'Tienes más de tres acciones en la semana.'}
        </p>
      ) : null}

      {creatingPlan
        ? payload.newActions.map((row) => (
            <MarkBlock
              key={row.key}
              title={row.title}
              marks={actionMarks.find((m) => m.key === row.key)?.contentTags ?? []}
              onChange={(tags) => {
                const next = actionMarks.filter((m) => m.key !== row.key);
                const prev = actionMarks.find((m) => m.key === row.key);
                next.push({
                  key: row.key,
                  contentTags: tags,
                  healthLimit: prev?.healthLimit,
                  conversation: prev?.conversation,
                });
                onActionMarks(next);
              }}
            />
          ))
        : null}

      <TextField
        label="¿Cuándo quieres revisar tu semana?"
        id="mk-wp-review-on"
        type="date"
        value={reviewOn}
        min={weekStart}
        max={reviewMax}
        onChange={(e) => onReviewOn(e.target.value)}
      />

      {onReviewTime ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
          <TextField
            label="Hora de revisión (opcional)"
            id="mk-wp-review-time"
            type="time"
            value={reviewTime}
            onChange={(e) => onReviewTime(e.target.value)}
          />
          {reviewTime && onReviewDurationMin ? (
            <SelectField
              label="Duración"
              id="mk-wp-review-duration"
              value={String(reviewDurationMin)}
              onChange={(e) => onReviewDurationMin(Number(e.target.value))}
            >
              <option value="10">10 minutos</option>
              <option value="15">15 minutos</option>
              <option value="20">20 minutos</option>
              <option value="30">30 minutos</option>
            </SelectField>
          ) : null}
        </div>
      ) : null}

      {livableReading.length > 0 ? (
        <section className={styles.effects} aria-labelledby="mk-wp-livable">
          <h3 id="mk-wp-livable" className={styles.sectionTitle}>Resumen de tu semana</h3>
          <ul>
            {livableReading.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={styles.effects} aria-labelledby="mk-wp-effects">
        <h3 id="mk-wp-effects" className={styles.sectionTitle}>Qué pasa al confirmar</h3>
        <ul>
          {effects.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      {confirmError ? (
        <p className={styles.banner} role="alert">
          {confirmError}
        </p>
      ) : null}

      {clarifyScope ? (
        <ContentClarification
          scope={clarifyScope}
          onChoose={(value) => {
            onClarify(null);
            const next = actionMarks.map((row) => {
              if (clarifyScope === 'HEALTH') {
                return { ...row, healthLimit: value as 'NO_CURRENT_LIMIT' | 'CURRENT_LIMIT' };
              }
              return { ...row, conversation: value as 'VIABLE' | 'UNSAFE' };
            });
            onActionMarks(next);
          }}
        />
      ) : null}

      <nav className={styles.correct}>
        <p>¿Algo no cuadra?</p>
        <div className={styles.actions}>
          <ButtonLink variant="ghost" href="/semana/organizar?paso=1" replace scroll>Corregir compromisos</ButtonLink>
          <ButtonLink variant="ghost" href="/semana/organizar?paso=2" replace scroll>Corregir prioridad</ButtonLink>
          <ButtonLink variant="ghost" href="/semana/organizar?paso=3" replace scroll>Corregir acciones</ButtonLink>
        </div>
      </nav>
    </div>
  );
}

function MarkBlock({
  title,
  marks,
  onChange,
}: {
  title: string;
  marks: ContentMark[];
  onChange: (next: ContentMark[]) => void;
}) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>{`¿«${title}» implica algo de esto?`}</legend>
      {MARKS.map((mark) => (
        <CheckboxField
          key={mark}
          label={MARK_LABELS[mark]}
          checked={marks.includes(mark)}
          onCheckedChange={(checked) => {
            onChange(checked ? [...marks, mark] : marks.filter((t) => t !== mark));
          }}
        />
      ))}
    </fieldset>
  );
}

function formatWeekRange(weekStart: string): string {
  const start = new Date(`${weekStart}T12:00:00.000Z`);
  const end = new Date(`${addIsoDays(weekStart, 6)}T12:00:00.000Z`);
  const fmt = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long' });
  return `${fmt.format(start)} al ${fmt.format(end)}`;
}

function formatFrequency(row: WeekPlanPayload['newActions'][number]): ReactNode {
  if (!row.frequency) return null;
  if (row.frequency.kind === 'ONCE') return <p>Esta semana, una vez.</p>;
  const n = row.frequency.occasionsPerWeek;
  return <p>{`${n} ${n === 1 ? 'vez' : 'veces'} por semana`}</p>;
}

function formatPlacements(placements: WeekPlanPayload['newActions'][number]['placements']): ReactNode {
  if (!placements.length) return <p>Sin ubicación con hora aún.</p>;
  const names = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const bits = placements.map((p) => {
    if (p.time.kind === 'AT') return `${names[p.day]} ${p.time.start}`;
    if (p.time.kind === 'MOMENT') {
      const moments = { MORNING: 'mañana', AFTERNOON: 'tarde', EVENING: 'noche' } as const;
      return `${names[p.day]}, ${moments[p.time.moment]}`;
    }
    return names[p.day];
  });
  return <p>{bits.join('. ')}</p>;
}

function formatRefPlacements(placements: WeekPlanPayload['references'][number]['placements']): ReactNode {
  return formatPlacements(placements as WeekPlanPayload['newActions'][number]['placements']);
}

function describeEffects(
  payload: WeekPlanPayload,
  weekLabel: string,
  territory: PlanTerritory | null,
  referenceTitles: Map<string, string>,
  creatingPlan: boolean,
): string[] {
  const lines = [`Vas a dejar organizada la semana del ${weekLabel}.`];
  if (creatingPlan && territory) {
    const title = payload.focus?.note?.trim() || payload.newActions[0]?.title || 'tu prioridad';
    lines.push(`Se crea un plan en ${TERRITORY_LABELS[territory]} con «${title}».`);
    for (const row of payload.newActions) {
      lines.push(`«${row.title}» entra en ese plan y en tu semana desde hoy.`);
    }
  }
  for (const ref of payload.references) {
    const name = referenceTitles.get(ref.actionId) ?? 'Una acción del plan';
    lines.push(`«${name}» no cambia en su plan.`);
  }
  lines.push('Nada se registra como hecho.');
  return lines;
}

export function parseConfirmApiError(err: unknown): { message: string; clarify: 'HEALTH' | 'CONVERSATION' | null } {
  if (err instanceof JourneyApiError) {
    if (err.code === 'CLARIFICATION_REQUIRED' && err.scope) {
      if (err.scope === 'HEALTH' || err.scope === 'CONVERSATION') {
        return { message: err.message, clarify: err.scope };
      }
    }
    if (err.code === 'WEEK_PLAN_CONFIRMED') {
      return { message: 'La semana ya estaba confirmada.', clarify: null };
    }
    return { message: err.message, clarify: null };
  }
  return { message: 'No se pudo confirmar la semana.', clarify: null };
}
