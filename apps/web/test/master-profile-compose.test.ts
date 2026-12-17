import { describe, expect, it } from 'vitest';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { composeMasterProfile } from '@/features/profile/master-profile-compose';

function view(partial: Partial<MemberIntelligenceView> = {}): MemberIntelligenceView {
  return {
    alignment: {
      name: 'ia',
      methodVersion: 'ia-mk-cuest@0.1',
      definitionSha: 'sha',
      general: null,
      coverage: { eligible: 0, required: 20 },
      pillars: {},
    },
    depth: {
      name: 'profundidad',
      methodVersion: 'profundidad-mk@0.1',
      general: null,
      partial: null,
      coverage: { scored: 0, required: 9 },
      components: [],
    },
    pillars: [],
    territories: [
      { territory: 'MENTALIDAD', label: 'Mentalidad', coverage: { settled: 0, required: 11, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
      { territory: 'RELACIONES', label: 'Relaciones', coverage: { settled: 0, required: 17, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
      { territory: 'FINANZAS', label: 'Finanzas', coverage: { settled: 0, required: 19, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
      { territory: 'SALUD_FISICA', label: 'Salud física', coverage: { settled: 0, required: 54, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
    ],
    organizationHistory: [],
    reevaluation: {
      catalogVersion: '1',
      alignmentVersion: 'ia-mk-cuest@0.1',
      depthVersion: 'profundidad-mk@0.1',
      snapshotCount: 0,
      readyForComparison: false,
    },
    profile: {
      state: 'NEW',
      label: 'Cuenta nueva',
      reason: 'Todavía no hay material.',
      next: { action: 'START', label: 'Explorar un ámbito', href: '/diagnostico', reason: 'Es opcional.' },
    },
    ...partial,
  };
}

describe('composeMasterProfile (M10.2)', () => {
  it('A. cuenta nueva: una acción de organización, sin widget de exploración ni matriz vacía', () => {
    const composed = composeMasterProfile(view());
    expect(composed.headline).toBe('Tu punto de partida');
    expect(composed.headlineVariant).toBe('personal');
    expect(composed.primary).toMatchObject({ label: 'Planificar acciones', href: '/semana/organizar', kind: 'navigate' });
    expect(composed.secondary?.href).toBe('/diagnostico');
    expect(composed.showExplorationWidget).toBe(false);
    expect(composed.showKnowing).toBe(false);
    expect(composed.showMatrix).toBe(false);
    expect(composed.showEvolution).toBe(false);
  });

  it('B. diagnóstico parcial: titular personal, soporte dinámico y CTA integrado en el widget', () => {
    const composed = composeMasterProfile(view({
      alignment: {
        name: 'ia',
        methodVersion: 'ia-mk-cuest@0.1',
        definitionSha: 'sha',
        general: null,
        coverage: { eligible: 6, required: 20 },
        pillars: {},
      },
      territories: [
        { territory: 'MENTALIDAD', label: 'Mentalidad', coverage: { settled: 7, required: 11, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
        { territory: 'RELACIONES', label: 'Relaciones', coverage: { settled: 0, required: 17, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
        { territory: 'FINANZAS', label: 'Finanzas', coverage: { settled: 0, required: 19, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
        { territory: 'SALUD_FISICA', label: 'Salud física', coverage: { settled: 3, required: 54, exceptions: 0 }, activePlans: 0, closedPlans: 0 },
      ],
      profile: {
        state: 'PARTIAL',
        label: 'Exploración parcial',
        reason: 'Faltan respuestas.',
        next: { action: 'CONTINUE', label: 'Continuar la exploración', href: '/diagnostico', reason: 'Puedes seguir.' },
      },
    }));
    expect(composed.headline).toBe('Tu exploración está en marcha.');
    expect(composed.headlineVariant).toBe('personal');
    expect(composed.support).toBe('Has empezado a explorar Mentalidad y Salud física.');
    expect(composed.primary).toMatchObject({ label: 'Continuar mi exploración', href: '/diagnostico', kind: 'navigate' });
    expect(composed.primaryInExplorationWidget).toBe(true);
    expect(composed.showExplorationWidget).toBe(true);
    expect(composed.showKnowing).toBe(true);
  });

  it('C. semana sin diagnóstico: reconoce la prioridad y no muestra exploración', () => {
    const composed = composeMasterProfile(view({
      profile: {
        state: 'PARTIAL',
        label: 'Exploración parcial',
        reason: 'Hay organización.',
        next: { action: 'START', label: 'Explorar un ámbito cuando quieras', href: '/diagnostico', reason: 'No es un resultado bajo.' },
      },
      life: {
        direction: null,
        week: { weekStart: '2026-11-09', confirmed: true, focusArea: 'MONEY', focusNote: null, reviewed: false },
        activePlans: [],
        learnings: [],
        lastOrganizationNote: null,
        organizedWeekCount: 3,
        pause: null,
      },
    }));
    expect(composed.headline).toContain('Dinero');
    expect(composed.primary.href).toBe('/semana?semana=2026-11-09');
    expect(composed.showKnowing).toBe(false);
    expect(composed.showExplorationWidget).toBe(false);
  });

  it('D. plan activo sin lectura: el siguiente paso es el plan', () => {
    const composed = composeMasterProfile(view({
      profile: {
        state: 'PARTIAL',
        label: 'Exploración parcial',
        reason: 'Hay un plan.',
        next: { action: 'START', label: 'Explorar', href: '/diagnostico', reason: 'Opcional.' },
      },
      life: {
        direction: null,
        week: null,
        activePlans: [{ id: 'p1', title: 'Caminar', territory: 'SALUD_FISICA', stage: 'ACTIVE', isFocus: true }],
        learnings: [],
        lastOrganizationNote: null,
        organizedWeekCount: 0,
        pause: null,
      },
    }));
    expect(composed.headline).toContain('Caminar');
    expect(composed.primary.href).toBe('/planes/p1');
    expect(composed.showExplorationWidget).toBe(false);
  });

  it('E. dirección confirmada y propósito trabajado: usa variante editorial con las palabras de la persona', () => {
    const composed = composeMasterProfile(view({
      profile: {
        state: 'PARTIAL',
        label: 'Exploración parcial',
        reason: 'Hay propósito.',
        next: { action: 'START', label: 'Explorar', href: '/diagnostico', reason: 'Opcional.' },
      },
      life: {
        direction: { statement: 'Quiero vivir con más calma.', desiredChange: 'Cerrar el día a las 19h.', mode: 'CLEAR', revision: 2 },
        week: null,
        activePlans: [],
        learnings: [],
        lastOrganizationNote: null,
        organizedWeekCount: 0,
        pause: null,
      },
      purposeSheet: [{
        component: 'ORIGEN',
        label: 'Origen',
        stage: 'Reconocido',
        reason: 'Hay texto.',
        origin: 'escrito',
        answerCount: 0,
        meaning: 'Calma',
        matters: '',
        change: '',
        link: '',
        evidence: '',
        decision: null,
      }],
    }));
    expect(composed.headline).toBe('Quiero vivir con más calma.');
    expect(composed.headlineVariant).toBe('editorial');
    expect(composed.primary.href).toBe('/proposito/hoja');
    expect(composed.showPurposeWork).toBe(true);
    expect(composed.showKnowing).toBe(false);
  });

  it('F & J. lectura completa ofrece guardar la lectura, y solo lectura no escribe', () => {
    const complete = view({
      alignment: {
        name: 'ia',
        methodVersion: 'ia-mk-cuest@0.1',
        definitionSha: 'sha',
        general: 62,
        coverage: { eligible: 20, required: 20 },
        pillars: {},
      },
      profile: {
        state: 'COMPLETE',
        label: 'Lectura completa',
        reason: 'Cobertura suficiente.',
        next: { action: 'SAVE_GLOBAL_CUT', label: 'Guardar esta lectura', href: '/perfil', reason: 'Es global.' },
      },
    });
    expect(composeMasterProfile(complete).primary).toMatchObject({
      label: 'Guardar mi lectura actual',
      kind: 'save-cut',
    });

    const locked = composeMasterProfile({
      ...complete,
      access: { canWritePlansAndRecords: false, canReadOwnHistory: true, reason: 'La membresía permite consultar la historia.' },
    });
    expect(locked.primary).toMatchObject({ kind: 'navigate', href: '/memoria' });
    expect(locked.readOnlyNote).toContain('historia');
  });

  it('pausa y matriz con evidencia', () => {
    const paused = composeMasterProfile(view({
      profile: {
        state: 'PARTIAL',
        label: 'Exploración parcial',
        reason: 'Hubo semanas.',
        next: { action: 'START', label: 'Explorar', href: '/diagnostico', reason: 'Opcional.' },
      },
      life: {
        direction: null,
        week: null,
        activePlans: [],
        learnings: [],
        lastOrganizationNote: { weekStart: '2026-10-05', text: 'Ajusté el horario.' },
        organizedWeekCount: 6,
        pause: { days: 40, weekStart: '2026-10-05' },
      },
      organizationHistory: [{
        id: 'w',
        weekStart: '2026-10-05',
        reviewedAt: '2026-10-12T00:00:00.000Z',
        resultObservation: null,
        prepareNext: null,
        lived: 'Ajusté el horario.',
        improved: null,
        adjust: null,
      }],
    }));
    expect(paused.headline).toContain('historial');
    expect(paused.primary.href).toBe('/semana?semana=2026-10-05');
    expect(paused.showEvolution).toBe(true);

    const matrix = composeMasterProfile(view({
      matrix: [{
        pillar: 'MENTE',
        territory: 'MENTALIDAD',
        label: 'Mente × Mentalidad',
        state: 'PARCIAL',
        referenceCount: 2,
        figure: null,
        evidence: [],
        explanation: { represents: 'Un cruce.', exists: 'Hay referencia.', cannot: 'No concluye.', next: 'Puedes revisar.' },
      }],
    }));
    expect(matrix.showMatrix).toBe(true);
  });
});
