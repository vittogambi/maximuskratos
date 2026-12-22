import { describe, expect, it } from 'vitest';
import { compareCuts } from '../src/instrumentos/comparability';
import { matrixFromDocumentedRefs } from '../src/instrumentos/territory-map';
import { readProfile } from '../src/journey/profile-reading';
import { extractPendingDomainEvents, reevaluationCue, selectContinuityReading, type ContinuityFacts } from '../src/journey/continuity';
import { actionVisibleForWeek, closedSnapshotKeepsAction } from '../src/journey/action-window';
import type { HealthFact } from '../src/instrumentos/restrictions';

const HEALTH: HealthFact = {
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
    health: { ...HEALTH },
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

const identity = {
  methodVersion: 'territorio-revision@0.1',
  definitionSha: 'abc',
  catalogVersion: 'formulario-completo@6',
  scope: 'MENTALIDAD',
  signalIds: ['formulario-v1:E-AUD-001!R7', 'formulario-v1:E-AUD-001!R26'],
  capturedAt: '2026-08-01T00:00:00.000Z',
};

describe('comparabilidad de cortes', () => {
  it('describe una diferencia y no rellena con cero', () => {
    const result = compareCuts(
      { identity, signals: [{ id: identity.signalIds[0], value: 2 }, { id: identity.signalIds[1], value: null }] },
      {
        identity: { ...identity, capturedAt: '2026-10-01T00:00:00.000Z' },
        signals: [{ id: identity.signalIds[0], value: 4 }, { id: identity.signalIds[1], value: 5 }],
      },
    );
    expect(result.allowed).toBe(true);
    if (!result.allowed) return;
    expect(result.trend).toBe(false);
    expect(result.causality).toBe(false);
    expect(result.kind).toBe('difference');
    expect(result.signals).toEqual([{ id: identity.signalIds[0], from: 2, to: 4, delta: 2 }]);
    expect(result.omitted).toEqual([identity.signalIds[1]]);
  });

  it('rechaza catálogos o alcances distintos', () => {
    const next = { identity: { ...identity, catalogVersion: 'otra', capturedAt: '2026-10-01T00:00:00.000Z' }, signals: [] };
    expect(compareCuts({ identity, signals: [] }, next).allowed).toBe(false);
    expect(compareCuts(
      { identity, signals: [] },
      { identity: { ...identity, scope: 'FINANZAS', capturedAt: '2026-10-01T00:00:00.000Z' }, signals: [] },
    ).allowed).toBe(false);
  });
});

describe('matriz documentada', () => {
  it('no inventa una cifra y deja vacío un cruce sin referencia', () => {
    const cells = matrixFromDocumentedRefs([
      { sourceRef: 'formulario-v1:E-AUD-001!R7', note: 'Respuesta registrada en el instrumento.' },
      { sourceRef: 'formulario-v1:E-AUD-001!R99', note: 'No está en el mapa.' },
    ]);
    expect(cells).toHaveLength(12);
    expect(cells.every((cell) => cell.figure === null)).toBe(true);
    const home = cells.find((cell) => cell.territory === 'MENTALIDAD' && cell.pillar === 'MENTE');
    expect(home?.state).toBe('PARCIAL');
    expect(home?.evidence).toHaveLength(1);
    const empty = cells.find((cell) => cell.territory === 'RELACIONES' && cell.pillar === 'ESPIRITU');
    expect(empty?.state).toBe('SIN_INFORMACION');
  });
});

describe('estado del perfil', () => {
  const base = {
    today: '2026-11-01',
    alignmentEligible: 0,
    alignmentRequired: 20,
    alignmentGeneral: null as number | null,
    hasTerritoryAnswers: false,
    hasPurposeWork: false,
    hasPlans: false,
    hasClosedWeeks: false,
    hasOrganization: false,
    cutCount: 0,
    latestChangeOn: null as string | null,
  };

  it('distingue cuenta nueva, parcial, completa, reevaluada y cambio reciente', () => {
    expect(readProfile(base).state).toBe('NEW');
    expect(readProfile({ ...base, hasPlans: true }).state).toBe('PARTIAL');
    expect(readProfile({ ...base, hasPlans: true }).reason).toBe('Todavía no hay una exploración.');
    expect(readProfile({ ...base, alignmentEligible: 20, alignmentGeneral: 40 }).state).toBe('COMPLETE');
    expect(readProfile({ ...base, cutCount: 1, latestChangeOn: '2026-08-01' }).state).toBe('REEVALUATED');
    expect(readProfile({ ...base, cutCount: 2, latestChangeOn: '2026-10-25' }).state).toBe('RECENT_CHANGE');
  });
});

describe('sugerencia de reevaluación', () => {
  it('aparece solo con lectura completa y un corte de al menos 8 semanas', () => {
    expect(reevaluationCue({ today: '2026-11-01', lastCutOn: null, alignmentComplete: true })).toBeNull();
    expect(reevaluationCue({ today: '2026-11-01', lastCutOn: '2026-10-01', alignmentComplete: true })).toBeNull();
    expect(reevaluationCue({ today: '2026-11-26', lastCutOn: '2026-09-01', alignmentComplete: true })?.eligible).toBe(true);
  });

  it('no gana a una revisión debida, se puede rechazar y no vuelve si deja de aplicar', () => {
    const due = baseFacts({
      reevaluation: { eligible: true, weeksSince: 9, lastCutOn: '2026-09-01' },
      week: {
        weekStart: '2026-11-23',
        hasConfirmedOrganization: true,
        hasOpenDraft: false,
        reviewDueWeekStart: '2026-11-23',
        organizationPrepareNext: null,
        organizationReviewUpdatedAt: null,
        declaredCapacityMinutes: null,
        commitmentMinutes: null,
        restDays: [],
        organizationDigest: null,
      },
    });
    const reading = selectContinuityReading(due);
    expect(reading.primary?.type).not.toBe('REEVALUATION_ELIGIBLE');
    expect(reading.secondary.some((item) => item.type === 'REEVALUATION_ELIGIBLE')).toBe(true);

    const alone = selectContinuityReading(baseFacts({
      reevaluation: { eligible: true, weeksSince: 9, lastCutOn: '2026-09-01' },
    }));
    expect(alone.primary?.type).toBe('REEVALUATION_ELIGIBLE');
    expect(alone.primary?.writes).toEqual([]);
    const dismissed = selectContinuityReading(baseFacts({
      reevaluation: { eligible: true, weeksSince: 9, lastCutOn: '2026-09-01' },
      dismissals: [{ stableKey: alone.primary!.id, expiresDigest: 'reeval:2026-09-01', outcome: 'DISMISSED' }],
    }));
    expect(dismissed.primary).toBeNull();
    expect(extractPendingDomainEvents(baseFacts({
      reevaluation: { eligible: true, weeksSince: 9, lastCutOn: '2026-09-01' },
    }), dismissed).some((event) => event.kind === 'REEVALUATION_ELIGIBLE')).toBe(false);

    const propio = selectContinuityReading(baseFacts({
      helpPreference: 'PROPIO',
      reevaluation: { eligible: true, weeksSince: 9, lastCutOn: '2026-09-01' },
    }));
    expect(propio.primary).toBeNull();
  });
});

describe('corte de semana cerrada', () => {
  it('conserva un registro aunque la acción haya nacido después de esa semana', () => {
    const action = { id: 'a', active: true, effectiveFrom: '2026-10-12', pausedAt: null };
    expect(actionVisibleForWeek(action, [action], '2026-10-05', '2026-10-11')).toBe(false);
    expect(closedSnapshotKeepsAction(true, false)).toBe(true);
  });
});
