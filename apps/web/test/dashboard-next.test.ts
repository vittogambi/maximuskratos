import { describe, expect, it } from 'vitest';
import { dashboardNextStep, weekPeriodLabel } from '@/lib/dashboard-next';
import type { MatrixRow } from '@/lib/journey-api';

function row(partial: Partial<MatrixRow> & Pick<MatrixRow, 'territory' | 'label'>): MatrixRow {
  return {
    discover: { state: 'NOT_STARTED', settled: 0, required: 10, exceptionCount: 0 },
    planCount: 0,
    plan: null,
    ...partial,
  };
}

const four = ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'].map((territory, index) =>
  row({ territory, label: territory, discover: { state: 'NOT_STARTED', settled: 0, required: 10 + index, exceptionCount: 0 } }),
);

describe('dashboard next step', () => {
  it('asks to choose a territory after four explored areas and no plans', () => {
    const rows = four.map((item) => ({ ...item, discover: { ...item.discover, state: 'EXPLORED' as const, settled: item.discover.required } }));
    const next = dashboardNextStep(rows, null);
    expect(next.title).toBe('¿Qué te gustaría cambiar?');
    expect(next.primaryAction).toBe('Crear un plan');
    expect(next.secondaryAction).toBe('Ver mis respuestas');
    expect(next.secondaryHref).toBe('/proposito/respuestas');
    expect(next.href).toBe('/disenar');
    expect(next.focusMatrix).toBe(false);
  });

  it('opens design when there is no plan yet', () => {
    const next = dashboardNextStep(four, null);
    expect(next.kind).toBe('empty');
    expect(next.title).toBe('¿Por dónde quieres empezar?');
    expect(next.description).toContain('organizar la semana');
    expect(next.primaryAction).toBe('Crear un plan');
    expect(next.secondaryAction).toBe('Explorar con preguntas');
    expect(next.secondaryHref).toBe('/diagnostico?alcance=general');
    expect(next.href).toBe('/disenar');
  });

  it('prefers review, focus, pause, draft before return, then a closed cycle', () => {
    const retorno = dashboardNextStep(four, { headline: 'Vuelves después de un tiempo', protectedNote: null, daysAway: 8 });
    expect(retorno.action).toBe('Crear un plan');
    expect(retorno.kind).toBe('empty');

    const retornoSolo = dashboardNextStep(
      four.map((item) => ({ ...item, discover: { ...item.discover, state: 'EXPLORED' as const, settled: item.discover.required } })),
      { headline: 'Vuelves después de un tiempo', protectedNote: null, daysAway: 8 },
    );
    expect(retornoSolo.kind).toBe('choose');
    expect(retornoSolo.primaryAction).toBe('Crear un plan');
    const paused = dashboardNextStep(four, { headline: 'Avancé el oficio', protectedNote: null, daysAway: 21, stage: 'PAUSED', planId: 'pausa-1' });
    expect(paused.resumePaused).toBe(true);
    expect(paused.primaryAction).toBe('Retomar el plan');
    expect(paused.secondaryHref).toBe('/planes/pausa-1');

    const active = row({
      territory: 'MENTALIDAD',
      label: 'Mentalidad',
      planCount: 1,
      plan: {
        id: 'p1',
        title: 'Escribir cada mañana antes de abrir el correo y dejar la frase terminada',
        stage: 'ACTIVE',
        isFocus: true,
        nextOccasion: { day: '2026-10-28', title: 'Escribir' },
        week: { done: 0, notDone: 0, noInformation: 2, excepted: 0, dueUnmarked: 0, upcoming: 0, percent: null, percentReason: 'NO_INFORMATION' },
      },
    });
    const records = dashboardNextStep([active, ...four.slice(1)], null);
    expect(records.primaryAction).toBe('Revisar mi semana');
    expect(records.title).toBe('Hay acciones por revisar');

    active.plan = { ...active.plan!, week: { ...active.plan!.week!, noInformation: 0, percentReason: 'OPEN_WEEK' } };
    const openWeek = dashboardNextStep([active, ...four.slice(1)], null);
    expect(openWeek.primaryAction).toBe('Ir a mi semana');
    expect(openWeek.href).toBe('/semana?planId=p1');

    active.plan = { ...active.plan!, nextOccasion: { day: '2026-10-29', title: 'Escribir' }, week: { ...active.plan!.week!, noInformation: 0, percentReason: 'OPEN_WEEK' } };
    expect(dashboardNextStep([active, ...four.slice(1)], null).description).toBe('Tu próxima acción es: Escribir.');

    active.plan = { ...active.plan!, nextOccasion: null, week: { ...active.plan!.week!, upcoming: 1, dueUnmarked: 0 } };
    expect(dashboardNextStep([active, ...four.slice(1)], null).description).toBe('No tienes otra acción programada por ahora.');

    active.plan = { ...active.plan!, nextOccasion: null, week: { ...active.plan!.week!, upcoming: 0, dueUnmarked: 2 } };
    expect(dashboardNextStep([active, ...four.slice(1)], null).description).toBe('Te quedan 2 acciones sin registrar esta semana.');

    active.plan = { ...active.plan!, nextOccasion: null, week: { ...active.plan!.week!, upcoming: 0, dueUnmarked: 0 } };
    expect(dashboardNextStep([active, ...four.slice(1)], null).description).toBe('No tienes otra acción programada por ahora.');

    active.plan = { ...active.plan!, stage: 'PAUSED', week: null, nextOccasion: null, isFocus: true };
    const focusPaused = dashboardNextStep([active, ...four.slice(1)], null);
    expect(focusPaused.title).toContain('pausa');
    expect(focusPaused.resumePaused).toBe(true);

    active.plan = { ...active.plan!, stage: 'PREPARING', isFocus: false };
    const draft = dashboardNextStep([active, ...four.slice(1)], null);
    expect(draft.href).toBe('/disenar/p1');
    expect(draft.title).toContain('Escribir cada mañana');
    expect(draft.eyebrow).toBe('Mentalidad · Borrador');
    expect(draft.description).toBe('');
    expect(draft.primaryAction).toBe('Continuar diseño');

    const draftWithReturn = dashboardNextStep(
      [active, ...four.slice(1)],
      { headline: 'Vuelves después de un tiempo', protectedNote: null, daysAway: 12 },
    );
    expect(draftWithReturn.kind).toBe('draft');
    expect(draftWithReturn.primaryHref).toBe('/disenar/p1');

    active.plan = { ...active.plan!, stage: 'CLOSED' };
    const closed = dashboardNextStep([active, ...four.slice(1)], null);
    expect(closed.action).toBe('Ver cierre');
    expect(closed.title).toBe('Cerraste este plan');
    expect(closed.secondaryAction).toBe('Crear otro plan');
  });

  it('formats the civil week without turning a missing date into a range', () => {
    expect(weekPeriodLabel('2026-10-26')).toBe('26 oct a 1 nov');
    expect(weekPeriodLabel(null)).toBeNull();
  });

  it('prefers week entry resume and review only when no active focus plan', () => {
    const weekResume = {
      draftOpen: true,
      currentWeekOrganized: false,
      reviewDueWeekStarts: [],
      primaryEntry: 'resume_draft' as const,
    };
    const fromWeek = dashboardNextStep(four, null, { reviewAt: null }, weekResume);
    expect(fromWeek.kind).toBe('draft');
    expect(fromWeek.primaryHref).toBe('/semana/organizar');

    const weekReview = {
      draftOpen: false,
      currentWeekOrganized: true,
      reviewDueWeekStarts: ['2026-10-19'],
      primaryEntry: 'review_organization' as const,
    };
    expect(dashboardNextStep(four, null, { reviewAt: null }, weekReview).kind).toBe('review');

    const active = row({
      territory: 'MENTALIDAD',
      label: 'Mentalidad',
      planCount: 1,
      plan: {
        id: 'p1',
        title: 'Plan activo',
        stage: 'ACTIVE',
        isFocus: true,
        nextOccasion: { day: '2026-10-28', title: 'Acción' },
        week: {
          done: 1,
          notDone: 0,
          noInformation: 0,
          excepted: 0,
          dueUnmarked: 0,
          upcoming: 0,
          percent: null,
          percentReason: 'OPEN_WEEK',
        },
      },
    });
    const withActive = dashboardNextStep([active, ...four.slice(1)], null, { reviewAt: null }, weekReview);
    expect(withActive.kind).toBe('active');
    expect(withActive.planId).toBe('p1');
  });

  it('does not recommend organizing the week from Inicio when there is no active plan', () => {
    const organize = {
      draftOpen: false,
      currentWeekOrganized: false,
      reviewDueWeekStarts: [],
      primaryEntry: 'organize' as const,
    };
    expect(dashboardNextStep(four, null, { reviewAt: null }, organize).primaryAction).toBe('Crear un plan');

    const active = row({
      territory: 'MENTALIDAD',
      label: 'Mentalidad',
      planCount: 1,
      plan: {
        id: 'p1',
        title: 'Plan',
        stage: 'ACTIVE',
        isFocus: true,
        nextOccasion: null,
        week: {
          done: 0,
          notDone: 0,
          noInformation: 0,
          excepted: 0,
          dueUnmarked: 1,
          upcoming: 0,
          percent: null,
          percentReason: 'OPEN_WEEK',
        },
      },
    });
    expect(dashboardNextStep([active, ...four.slice(1)], null, { reviewAt: null }, organize).planId).toBe('p1');
  });

  it('keeps next kind on focus plan when other active plans exist', () => {
    const focus = row({
      territory: 'MENTALIDAD',
      label: 'Mentalidad',
      planCount: 2,
      plan: {
        id: 'focus',
        title: 'En foco',
        stage: 'ACTIVE',
        isFocus: true,
        nextOccasion: { day: '2026-10-29', title: 'Escribir' },
        week: {
          done: 0,
          notDone: 0,
          noInformation: 0,
          excepted: 0,
          dueUnmarked: 0,
          upcoming: 1,
          percent: null,
          percentReason: 'OPEN_WEEK',
        },
      },
    });
    const other = row({
      territory: 'FINANZAS',
      label: 'Finanzas',
      planCount: 1,
      plan: {
        id: 'other',
        title: 'Otro plan',
        stage: 'ACTIVE',
        isFocus: false,
        nextOccasion: null,
        week: null,
      },
    });
    expect(dashboardNextStep([focus, other, ...four.slice(2)], null).planId).toBe('focus');
    expect(dashboardNextStep([focus, other, ...four.slice(2)], null).kind).toBe('active');
  });

  it('labels a review inside the shown week differently from a later one', () => {
    const active = row({
      territory: 'MENTALIDAD',
      label: 'Mentalidad',
      planCount: 1,
      plan: {
        id: 'p1',
        title: 'Plan',
        stage: 'ACTIVE',
        isFocus: true,
        nextOccasion: null,
        week: { done: 1, notDone: 0, noInformation: 0, excepted: 0, dueUnmarked: 0, upcoming: 0, percent: null, percentReason: 'OPEN_WEEK' },
      },
    });
    const inside = dashboardNextStep([active], null, { reviewAt: '2026-11-10', weekStart: '2026-11-09' });
    expect(inside.meta).toBe('Revisión de esta semana: 10 nov');
    const later = dashboardNextStep([active], null, { reviewAt: '2026-12-01', weekStart: '2026-11-09' });
    expect(later.meta).toBe('Próxima revisión de este plan: 1 dic');
  });
});
