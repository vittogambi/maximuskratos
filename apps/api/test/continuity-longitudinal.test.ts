import { describe, expect, it } from 'vitest';
import {
  CONTINUITY_VERSION,
  evaluateCrossLoad,
  selectContinuityReading,
  type ContinuityFacts,
  type ContinuityPlanFact,
} from '../src/journey/continuity';
import { summarizeClosedWeekSnapshot } from '../src/journey/calendar-occasion-summary';
import type { HealthFact } from '../src/instrumentos/restrictions';

const NEUTRAL_HEALTH: HealthFact = {
  illness: 'NO',
  injuryHistory: 'NO',
  injuryLimitsNow: null,
  medication: 'NO',
  pain: 'NO',
  medicalLimit: 'NO',
  conversationUnsafe: null,
};

function baseFacts(overrides: Partial<ContinuityFacts> = {}): ContinuityFacts {
  return {
    today: '2026-11-26',
    weekStart: '2026-11-23',
    urgencyDeclared: false,
    helpPreference: null,
    health: { ...NEUTRAL_HEALTH },
    plans: [],
    week: {
      weekStart: '2026-11-23',
      hasConfirmedOrganization: false,
      hasOpenDraft: false,
      reviewDueWeekStart: null,
      organizationPrepareNext: null,
      organizationReviewUpdatedAt: null,
      declaredCapacityMinutes: null,
      commitmentMinutes: null,
      restDays: [],
      organizationDigest: null,
    },
    currentPurpose: null,
    ikigai: null,
    daysSinceLastRecord: null,
    hadPlannedOccasions: false,
    recognizedReadings: [],
    dismissals: [],
    ...overrides,
  };
}

function makePlan(overrides: Partial<ContinuityPlanFact> = {}): ContinuityPlanFact {
  return {
    id: 'plan-1',
    title: 'Cerrar correo a las 20:00',
    territory: 'MENTALIDAD',
    stage: 'ACTIVE',
    isFocus: true,
    purposeRevisionId: 'purp-1',
    linkKind: 'DIRECT',
    createdAt: '2026-09-01T12:00:00.000Z',
    reviewAt: '2026-11-29',
    checkAt: '2026-12-15',
    outcomeKind: 'QUALITATIVE',
    criterionConfirmed: true,
    hasEvidence: false,
    hasNumericMeasure: false,
    weeklyMinutes: 60,
    actionTags: [],
    linkedInWeekPlanActionIds: [],
    fixedWeekdays: [1, 3, 5],
    hasFlexibleActions: false,
    weekCounts: {
      countingVersion: 'conteo-semanal@1',
      done: 2,
      notDone: 0,
      noInformation: 0,
      excepted: 0,
      dueUnmarked: 0,
      upcoming: 1,
      percent: null,
      percentReason: 'OPEN_WEEK',
    },
    pausedThisWeek: false,
    contextReadingIds: [],
    ...overrides,
  };
}

describe('continuidad@0.1 — Matriz longitudinal de 13 semanas (L1..L16) y casos de borde', () => {
  it('L1 (Solo semana, sin plan): informa revisión pendiente y luego no interviene', () => {
    const w3 = selectContinuityReading(
      baseFacts({
        week: {
          ...baseFacts().week,
          hasConfirmedOrganization: true,
          reviewDueWeekStart: '2026-11-16',
        },
      }),
    );
    expect(w3.version).toBe(CONTINUITY_VERSION);
    expect(w3.primary?.type).toBe('ORGANIZATION_REVIEW_DUE');
    expect(w3.primary?.level).toBe('INFORM');
    expect(w3.primary?.writes).toEqual([]);

    const w4AfterReview = selectContinuityReading(
      baseFacts({
        week: {
          ...baseFacts().week,
          hasConfirmedOrganization: true,
          reviewDueWeekStart: null,
        },
      }),
    );
    expect(w4AfterReview.primary).toBeNull();
  });

  it('L2 (Semana + plan que supera disponibilidad) y conflicto desaparece al ajustar semana', () => {
    const over = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ weeklyMinutes: 180 })],
        week: {
          ...baseFacts().week,
          hasConfirmedOrganization: true,
          declaredCapacityMinutes: 120,
          commitmentMinutes: null,
          organizationDigest: 'wp1:rev1',
        },
      }),
    );
    expect(over.primary?.type).toBe('CROSS_LOAD_CONFLICT');
    expect(over.primary?.level).toBe('ASK');
    expect(over.primary?.writes).toEqual([]);

    // Modificar la semana (sube capacidad declarada para planes) retira el conflicto
    const resolved = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ weeklyMinutes: 180 })],
        week: {
          ...baseFacts().week,
          hasConfirmedOrganization: true,
          declaredCapacityMinutes: 200,
          commitmentMinutes: null,
          organizationDigest: 'wp1:rev2',
        },
      }),
    );
    expect(resolved.primary).toBeNull();
  });

  it('L2b: sin minutos declarados no inventa incompatibilidad; acción flexible no choca con descanso', () => {
    const load = evaluateCrossLoad(
      [makePlan({ weeklyMinutes: null, fixedWeekdays: [], hasFlexibleActions: true })],
      { ...baseFacts().week, declaredCapacityMinutes: null, restDays: [7] },
    );
    expect(load.exceedsCapacity).toBe(false);
    expect(load.restDayCollision).toBeNull();

    // Acción fija en domingo (7) SÍ detecta colisión con descanso protegido
    const fixedRest = evaluateCrossLoad(
      [makePlan({ fixedWeekdays: [7] })],
      { ...baseFacts().week, restDays: [7] },
    );
    expect(fixedRest.restDayCollision).toBe(7);
  });

  it('L3 + C4 (Diagnóstico tardío con lectura reconocida): invita a reconsiderar sin mutar el plan', () => {
    const res = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ createdAt: '2026-09-01T12:00:00.000Z', contextReadingIds: [] })],
        recognizedReadings: [
          {
            id: 'postergacion',
            territory: 'MENTALIDAD',
            label: 'Postergación de decisiones clave',
            recognizedAt: '2026-10-15T10:00:00.000Z',
            signature: 'sig-1',
          },
        ],
      }),
    );
    expect(res.primary?.type).toBe('LATE_RECOGNIZED_READING');
    expect(res.primary?.level).toBe('ASK');
    expect(res.primary?.writes).toEqual([]);
  });

  it('L4 (Excepción en cuestionario): sin lectura reconocida no genera recomendación', () => {
    const res = selectContinuityReading(
      baseFacts({
        plans: [makePlan()],
        recognizedReadings: [],
      }),
    );
    expect(res.primary).toBeNull();
  });

  it('L5 (Ejecución sin registros y fecha de revisión vencida): NO_RECORDS pregunta sin culpar', () => {
    const res = selectContinuityReading(
      baseFacts({
        today: '2026-11-29',
        plans: [
          makePlan({
            reviewAt: '2026-11-29',
            weekCounts: {
              countingVersion: 'conteo-semanal@1',
              done: 0,
              notDone: 0,
              noInformation: 3,
              excepted: 0,
              dueUnmarked: 0,
              upcoming: 0,
              percent: null,
              percentReason: 'NO_INFORMATION',
            },
          }),
        ],
      }),
    );
    expect(res.primary?.type).toBe('NO_RECORDS_REVIEW');
    expect(res.primary?.rule).toBe('reviewProposal:NO_RECORDS');
    expect(res.primary?.level).toBe('ASK');
  });

  it('L6 + C10 (Resultado cualitativo vs cuantitativo): cualitativo confirmado con evidencia no exige medida numérica', () => {
    const qual = selectContinuityReading(
      baseFacts({
        today: '2026-12-16',
        plans: [
          makePlan({
            checkAt: '2026-12-15',
            outcomeKind: 'QUALITATIVE',
            criterionConfirmed: true,
            hasEvidence: true,
            hasNumericMeasure: false,
          }),
        ],
      }),
    );
    expect(qual.primary?.type).toBe('OUTCOME_CHECK_DUE');
    expect(qual.primary?.level).toBe('INFORM');
    expect(qual.primary?.missing).toEqual([]);
    expect(qual.primary?.because).toMatch(/sin exigir una medida numérica/i);

    const quantMissing = selectContinuityReading(
      baseFacts({
        today: '2026-12-16',
        plans: [
          makePlan({
            checkAt: '2026-12-15',
            outcomeKind: 'QUANTITATIVE',
            criterionConfirmed: true,
            hasEvidence: false,
            hasNumericMeasure: false,
          }),
        ],
      }),
    );
    expect(quantMissing.primary?.type).toBe('OUTCOME_CHECK_DUE');
    expect(quantMissing.primary?.level).toBe('ASK');
    expect(quantMissing.primary?.missing.length).toBe(1);
  });

  it('L7 (Pausa y retorno tras >=14 días): invita a retomar sin deuda ni fallo', () => {
    const paused = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ stage: 'PAUSED', pausedThisWeek: true })],
        daysSinceLastRecord: 21,
        hadPlannedOccasions: true,
      }),
    );
    expect(paused.primary?.type).toBe('RETURN_INVITATION');
    expect(paused.primary?.level).toBe('INFORM');
    expect(paused.primary?.because).toMatch(/no generan deuda/i);
  });

  it('L8 (Propósito tardío): informa cambio de dirección sin reescribir vínculo', () => {
    const res = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'Nueva dirección' },
      }),
    );
    expect(res.primary?.type).toBe('PURPOSE_CHANGED');
    expect(res.primary?.level).toBe('INFORM');
    expect(res.primary?.writes).toEqual([]);
  });

  it('L9 y L10 (IKIGAI en paralelo): no interviene si no pide experimento; pregunta si pide probar combinación', () => {
    const passive = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ territory: 'FINANZAS' })],
        ikigai: {
          hasCompletedResult: true,
          requestedExperiment: false,
          combinationId: 'comb-1',
          combinationLabel: 'Enseñar sistemas',
          hasActiveExperiment: false,
        },
      }),
    );
    expect(passive.primary).toBeNull();

    const requested = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ territory: 'MENTALIDAD' })],
        ikigai: {
          hasCompletedResult: true,
          requestedExperiment: true,
          combinationId: 'comb-1',
          combinationLabel: 'Enseñar sistemas',
          hasActiveExperiment: false,
        },
      }),
    );
    expect(requested.primary?.type).toBe('IKIGAI_EXPERIMENT_REQUESTED');
    expect(requested.primary?.level).toBe('ASK');
  });

  it('L11, L12 y L13 (Salud, Relaciones, Finanzas): advierte solo incompatibilidades reales y permite SAL-C1 / FIN-D1', () => {
    const healthBlocked = selectContinuityReading(
      baseFacts({
        health: { ...NEUTRAL_HEALTH, medicalLimit: 'YES' },
        plans: [
          makePlan({ id: 'sleep', territory: 'SALUD_FISICA', actionTags: [] }),
          makePlan({ id: 'train', territory: 'SALUD_FISICA', actionTags: ['PHYSICAL_EXERTION'], isFocus: false }),
        ],
      }),
    );
    expect(healthBlocked.primary?.type).toBe('OBJECTIVE_INCOMPATIBILITY');
    expect(healthBlocked.primary?.subjectId).toBe('train');
    expect(healthBlocked.primary?.level).toBe('WARN');

    const unsafeConv = selectContinuityReading(
      baseFacts({
        health: { ...NEUTRAL_HEALTH, conversationUnsafe: true },
        plans: [makePlan({ id: 'rel', territory: 'RELACIONES', actionTags: ['CONFRONTATION'] })],
      }),
    );
    expect(unsafeConv.primary?.type).toBe('OBJECTIVE_INCOMPATIBILITY');
    expect(unsafeConv.primary?.level).toBe('WARN');

    const finD1 = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ id: 'fin', territory: 'FINANZAS', actionTags: [] })],
      }),
    );
    expect(finD1.primary).toBeNull();
  });

  it('L14 + C12 (Dos revisiones simultáneas): entrega primaria y secundaria sin ocultar ninguna', () => {
    const both = selectContinuityReading(
      baseFacts({
        today: '2026-12-16',
        plans: [makePlan({ checkAt: '2026-12-15', outcomeKind: 'QUALITATIVE', criterionConfirmed: true, hasEvidence: true })],
        week: { ...baseFacts().week, hasConfirmedOrganization: true, reviewDueWeekStart: '2026-11-23' },
      }),
    );
    expect(both.primary?.type).toBe('OUTCOME_CHECK_DUE');
    expect(both.secondary.some((s) => s.type === 'ORGANIZATION_REVIEW_DUE')).toBe(true);
  });

  it('L15 (Preferencia PROPIO): oculta sugerencias opcionales pero preserva fechas e incompatibilidades', () => {
    const propioReading = selectContinuityReading(
      baseFacts({
        helpPreference: 'PROPIO',
        plans: [makePlan()],
        recognizedReadings: [
          { id: 'r1', territory: 'MENTALIDAD', label: 'Lectura', recognizedAt: '2026-11-20T00:00:00Z', signature: 's1' },
        ],
      }),
    );
    expect(propioReading.primary).toBeNull();

    const propioDue = selectContinuityReading(
      baseFacts({
        helpPreference: 'PROPIO',
        today: '2026-12-16',
        plans: [makePlan({ checkAt: '2026-12-15' })],
      }),
    );
    expect(propioDue.primary?.type).toBe('OUTCOME_CHECK_DUE');
  });

  it('L16 (Cambio de foco) + C3 (Nueva prioridad en organización): respeta isFocus y pregunta sin pausar solo', () => {
    const focusSwitched = selectContinuityReading(
      baseFacts({
        today: '2026-12-16',
        plans: [
          makePlan({ id: 'p-old', isFocus: false, checkAt: '2026-12-15' }),
          makePlan({ id: 'p-new', isFocus: true, checkAt: '2026-12-30' }),
        ],
        week: { ...baseFacts().week, hasConfirmedOrganization: true, organizationPrepareNext: 'NEW_PRIORITY' },
      }),
    );
    expect(focusSwitched.primary?.type).toBe('ORG_REVIEW_NEW_PRIORITY');
    expect(focusSwitched.primary?.refs).toContain('plan:p-new');
  });

  it('Rechazo persistido con expiresDigest: no reaparece al recargar hasta que cambian las circunstancias', () => {
    const initial = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'v2' },
      }),
    );
    expect(initial.primary?.type).toBe('PURPOSE_CHANGED');

    // Descartada con el mismo digest -> no reaparece
    const afterReload = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'v2' },
        dismissals: [
          { stableKey: initial.primary!.id, expiresDigest: initial.primary!.expiresDigest, outcome: 'DISMISSED' },
        ],
      }),
    );
    expect(afterReload.primary).toBeNull();

    // Cambia la dirección a purp-3 -> cambia expiresDigest -> reaparece vigente
    const afterNewChange = selectContinuityReading(
      baseFacts({
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-3', revision: 3, mode: 'CLEAR', statement: 'v3' },
        dismissals: [
          { stableKey: initial.primary!.id, expiresDigest: initial.primary!.expiresDigest, outcome: 'DISMISSED' },
        ],
      }),
    );
    expect(afterNewChange.primary?.type).toBe('PURPOSE_CHANGED');
  });

  it('Posponer (POSTPONED con postponedUntil) difiere de rechazar: reaparece al llegar la fecha solo si sigue vigente', () => {
    const initial = selectContinuityReading(
      baseFacts({
        today: '2026-11-26',
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'v2' },
      }),
    );
    const key = initial.primary!.id;
    const digest = initial.primary!.expiresDigest;

    // Antes de postponedUntil -> oculta
    const whilePostponed = selectContinuityReading(
      baseFacts({
        today: '2026-11-28',
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'v2' },
        dismissals: [{ stableKey: key, expiresDigest: digest, outcome: 'POSTPONED', postponedUntil: '2026-11-29' }],
      }),
    );
    expect(whilePostponed.primary).toBeNull();

    // Al llegar postponedUntil y seguir vigente -> reaparece
    const whenDue = selectContinuityReading(
      baseFacts({
        today: '2026-11-29',
        plans: [makePlan({ purposeRevisionId: 'purp-1' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'v2' },
        dismissals: [{ stableKey: key, expiresDigest: digest, outcome: 'POSTPONED', postponedUntil: '2026-11-29' }],
      }),
    );
    expect(whenDue.primary?.type).toBe('PURPOSE_CHANGED');

    // Al llegar postponedUntil pero el plan ya fue actualizado -> NO resucita obsoleta
    const obsolete = selectContinuityReading(
      baseFacts({
        today: '2026-11-29',
        plans: [makePlan({ purposeRevisionId: 'purp-2' })],
        currentPurpose: { id: 'purp-2', revision: 2, mode: 'CLEAR', statement: 'v2' },
        dismissals: [{ stableKey: key, expiresDigest: digest, outcome: 'POSTPONED', postponedUntil: '2026-11-29' }],
      }),
    );
    expect(obsolete.primary).toBeNull();
  });

  it('Invariante histórico: summarizeClosedWeekSnapshot calcula conteo-semanal@1 solo desde el snapshot congelado', () => {
    const snap = {
      plans: [
        {
          id: 'p1',
          actions: [
            { id: 'a1', weekday: 1, intervalDays: 7, records: [{ day: '2026-11-16', status: 'DONE' }] },
            { id: 'a2', weekday: 3, intervalDays: 7, records: [] },
            { id: 'a3', weekday: 5, intervalDays: 7, records: [{ day: '2026-11-20', status: 'SKIPPED' }] },
          ],
        },
      ],
    };
    const sum = summarizeClosedWeekSnapshot('2026-11-16', snap);
    expect(sum.countingVersion).toBe('conteo-semanal@1');
    expect(sum.done).toBe(1);
    expect(sum.skipped).toBe(1);
    expect(sum.noInformation).toBe(1);
    expect(sum.totalCounted).toBe(3);
  });
});
