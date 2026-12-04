export type ProfileState = 'NEW' | 'PARTIAL' | 'COMPLETE' | 'REEVALUATED' | 'RECENT_CHANGE';
export type ProfileAction = 'START' | 'CONTINUE' | 'SAVE_GLOBAL_CUT' | 'REVIEW_CHANGE' | 'OPEN_REEVALUATION';

export type ProfileReading = {
  state: ProfileState;
  label: string;
  reason: string;
  next: { action: ProfileAction; label: string; href: string; reason: string };
};

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from.slice(0, 10)}T12:00:00Z`);
  const end = Date.parse(`${to.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 9999;
  return Math.round((end - start) / 86_400_000);
}

export function newestDay(values: Array<string | null | undefined>): string | null {
  const days = values.filter((value): value is string => Boolean(value)).map((value) => value.slice(0, 10)).sort();
  return days.length ? days[days.length - 1] : null;
}

export function readProfile(input: {
  today: string;
  alignmentEligible: number;
  alignmentRequired: number;
  alignmentGeneral: number | null;
  hasTerritoryAnswers: boolean;
  hasPurposeWork: boolean;
  hasPlans: boolean;
  hasClosedWeeks: boolean;
  hasOrganization: boolean;
  cutCount: number;
  latestChangeOn: string | null;
}): ProfileReading {
  const hasMaterial = input.hasTerritoryAnswers || input.alignmentEligible > 0 || input.hasPurposeWork || input.hasPlans || input.hasClosedWeeks || input.hasOrganization || input.cutCount > 0;
  const alignmentComplete = input.alignmentGeneral != null && input.alignmentRequired > 0 && input.alignmentEligible === input.alignmentRequired;
  const recent = input.cutCount > 0 && input.latestChangeOn != null && daysBetween(input.latestChangeOn, input.today) <= 14;
  const state: ProfileState = !hasMaterial
    ? 'NEW'
    : recent
      ? 'RECENT_CHANGE'
      : input.cutCount > 0
        ? 'REEVALUATED'
        : alignmentComplete
          ? 'COMPLETE'
          : 'PARTIAL';
  if (state === 'NEW') {
    return {
      state,
      label: 'Cuenta nueva',
      reason: 'Todavía no hay una lectura, un plan ni una semana guardada.',
      next: {
        action: 'START',
        label: 'Explorar un ámbito',
        href: '/diagnostico',
        reason: 'Puedes empezar por aquí. Organizar la semana no exige este cuestionario.',
      },
    };
  }
  if (state === 'RECENT_CHANGE') {
    return {
      state,
      label: 'Con un cambio reciente',
      reason: 'Hay un registro reciente. Lo anterior sigue guardado.',
      next: {
        action: 'REVIEW_CHANGE',
        label: 'Ver qué cambió',
        href: '/memoria',
        reason: 'El cambio reciente no borra el corte anterior.',
      },
    };
  }
  if (state === 'REEVALUATED') {
    return {
      state,
      label: 'Tu historia personal',
      reason: 'Hay al menos un registro de evolución. Dos registros comparables describen una diferencia, no una tendencia.',
      next: {
        action: 'OPEN_REEVALUATION',
        label: 'Revisar un ámbito',
        href: '/perfil/reevaluar',
        reason: 'Puedes actualizar un solo ámbito. No hace falta repetir toda la exploración.',
      },
    };
  }
  if (state === 'COMPLETE') {
    return {
      state,
      label: 'Exploración completa',
      reason: 'Tu lectura global tiene progreso suficiente. Guardarla permite compararla después.',
      next: {
        action: 'SAVE_GLOBAL_CUT',
        label: 'Guardar registro de evolución',
        href: '/perfil',
        reason: 'Este registro abarca la lectura global. No mide un solo ámbito.',
      },
    };
  }
  const exploring = input.hasTerritoryAnswers || input.alignmentEligible > 0;
  return {
    state,
    label: 'Exploración parcial',
    reason: exploring
      ? 'Hay respuestas y también preguntas sin responder. Lo que falta no es un mal resultado.'
      : 'Hay organización o un plan, y todavía no hay una lectura. Eso no es un resultado bajo.',
    next: exploring
      ? {
          action: 'CONTINUE',
          label: 'Continuar la exploración',
          href: '/diagnostico',
          reason: 'Puedes seguir por donde quedaste, o usar la semana sin completar esto.',
        }
      : {
          action: 'START',
          label: 'Explorar un ámbito cuando quieras',
          href: '/diagnostico',
          reason: 'Tu semana y tus planes siguen aparte. Este perfil se completa solo si quieres explorarlo.',
        },
  };
}
