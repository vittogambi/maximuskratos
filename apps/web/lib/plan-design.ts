import type { ContentMark, DesignAction, DesignSchedule, Template } from '@/lib/intervention-api';

export const DESIGN_STEPS = [
  'Tu cambio',
  'Tu objetivo',
  'Tu estrategia',
  'Tus acciones',
  'Revisar y activar',
] as const;

export const NOTHING_TO_PROTECT =
  'No has identificado aspectos que requieran atención especial.';

/** Texto persistido antes de la revisión editorial M10; se reconoce al cargar borradores. */
export const LEGACY_NOTHING_TO_PROTECT = 'Por ahora no hay nada que cuidar.';

const PROTECT_NOTHING_SENTINELS = new Set([NOTHING_TO_PROTECT, LEGACY_NOTHING_TO_PROTECT]);

export function isNothingToProtect(note: string | null | undefined): boolean {
  const trimmed = note?.trim();
  if (!trimmed) return false;
  return PROTECT_NOTHING_SENTINELS.has(trimmed);
}

/** Copy de producto para revisión y estados vacíos de precauciones. */
export function displayProtectNote(note: string | null | undefined): string {
  if (!note?.trim() || isNothingToProtect(note)) return NOTHING_TO_PROTECT;
  return note.trim();
}

/** Valor canónico al hidratar el editor (checkbox y campo de texto). */
export function protectNoteForEditor(note: string | null | undefined): string {
  if (isNothingToProtect(note)) return NOTHING_TO_PROTECT;
  return note?.trim() ?? '';
}

export const TRIGGER_LOAD_NOTE =
  'La estimación cuenta una vez por semana cada acción que haces cuando ocurre algo. El tiempo real puede variar.';

export function planHasTriggerActions(actions: DesignAction[]): boolean {
  return actions.some((row) => row.schedule.kind === 'TRIGGER');
}

export function substantiveActionCount(actions: DesignAction[]): number {
  return actions.filter((row) => row.title.trim().length > 0).length;
}

export type LoadLineOptions = {
  /** Acciones con título no vacío (no inferir solo desde minutos). */
  substantiveActionCount: number;
};

function resolveLoadLineOptions(
  options?: boolean | LoadLineOptions,
): LoadLineOptions | null {
  if (options === undefined) return { substantiveActionCount: 1 };
  if (typeof options === 'boolean') {
    return { substantiveActionCount: options ? 1 : 0 };
  }
  return options;
}

export const MARK_LABELS: Record<ContentMark, string> = {
  PHYSICAL_EXERTION: 'Actividad o esfuerzo físico',
  DIET: 'Cambios en la alimentación',
  SUPPLEMENT: 'Uso de suplementos',
  MEDICATION: 'Medicación',
  CONFRONTATION: 'Conversaciones difíciles',
  INVESTMENT: 'Decisiones de inversión',
  DEBT: 'Préstamos o endeudamiento',
};

export const LINK_OPTIONS: { value: string; label: string }[] = [
  { value: 'DIRECT', label: 'Me acerca a donde quiero ir.' },
  { value: 'ENABLING', label: 'Crea las condiciones para avanzar hacia ella.' },
  { value: 'PROTECTIVE', label: 'Protege algo que también es importante para mí.' },
  { value: 'EXPLORATORY', label: 'Me ayuda a comprender mejor mi dirección.' },
];

export const HORIZON_OPTIONS = [1, 2, 3, 4, 5, 6, 8];

export type ChangePhraseExample = {
  goalId: string;
  /** Etiqueta de catálogo; no se muestra en el paso 1. */
  category: string;
  phrase: string;
};

export const CHANGE_PHRASE_EXAMPLES: Record<string, ChangePhraseExample[]> = {
  MENTALIDAD: [
    {
      goalId: 'organizar',
      category: 'Organizar mis prioridades',
      phrase: 'Quiero definir mi prioridad del día antes de revisar el correo.',
    },
    {
      goalId: 'avanzar',
      category: 'Superar la postergación',
      phrase: 'Quiero dedicar tiempo esta semana a resolver un trámite que llevo postergando.',
    },
    {
      goalId: 'sostener',
      category: 'Cumplir mis compromisos',
      phrase: 'Quiero terminar una tarea antes de empezar otra.',
    },
    {
      goalId: 'habito',
      category: 'Transformar un hábito',
      phrase: 'Quiero empezar mis mañanas sin revisar el teléfono apenas despierto.',
    },
    {
      goalId: 'responder',
      category: 'Responder con intención',
      phrase: 'Quiero hacer una pausa antes de responder cuando me siento bajo presión.',
    },
    {
      goalId: 'rumbo',
      category: 'Vivir en coherencia con mi visión',
      phrase: 'Quiero elegir mejor mis compromisos para dedicar más tiempo a lo que realmente me importa.',
    },
  ],
  FINANZAS: [
    {
      goalId: 'margen',
      category: 'Conocer mi margen financiero',
      phrase: 'Quiero saber cuánto dinero tengo disponible antes de asumir un nuevo gasto.',
    },
    {
      goalId: 'ahorro',
      category: 'Priorizar mi ahorro',
      phrase: 'Quiero reservar una parte de mis ingresos en cuanto los reciba.',
    },
    {
      goalId: 'gastos',
      category: 'Comprender mis gastos',
      phrase: 'Quiero revisar en qué estoy gastando mi dinero cada mes.',
    },
    {
      goalId: 'deudas',
      category: 'Ordenar mis deudas',
      phrase: 'Quiero saber cuánto debo, cuándo vencen mis pagos y cuál es el próximo.',
    },
    {
      goalId: 'plan',
      category: 'Diseñar mi presupuesto',
      phrase: 'Quiero tener un presupuesto sencillo que pueda seguir al tomar decisiones de gasto.',
    },
  ],
  RELACIONES: [
    {
      goalId: 'pareja',
      category: 'Cuidar mi relación de pareja',
      phrase: 'Quiero reservar un momento cada semana para conversar con mi pareja sin distracciones.',
    },
    {
      goalId: 'familia',
      category: 'Establecer límites familiares',
      phrase: 'Quiero comunicar con claridad y respeto un límite a alguien de mi familia.',
    },
    {
      goalId: 'circulo',
      category: 'Elegir mis vínculos con intención',
      phrase: 'Quiero dedicar más tiempo a las personas con las que disfruto compartir.',
    },
    {
      goalId: 'trabajo',
      category: 'Mejorar mis relaciones laborales',
      phrase: 'Quiero preparar y abordar una conversación difícil en el trabajo.',
    },
  ],
  SALUD_FISICA: [
    {
      goalId: 'entrenar',
      category: 'Moverme con constancia',
      phrase: 'Quiero realizar actividad física tres veces por semana, aunque sean pocos minutos.',
    },
    {
      goalId: 'comer',
      category: 'Organizar mi alimentación',
      phrase: 'Quiero planificar mi almuerzo la noche anterior.',
    },
    {
      goalId: 'dormir',
      category: 'Mejorar mi rutina de descanso',
      phrase: 'Quiero apagar las pantallas treinta minutos antes de acostarme.',
    },
  ],
};

export function changePhraseExamples(
  territory: string | null | undefined,
  goalId?: string | null,
): ChangePhraseExample[] {
  if (!territory) return [];
  const all = CHANGE_PHRASE_EXAMPLES[territory.toUpperCase()] ?? [];
  if (!goalId) return all;
  const matched = all.filter((row) => row.goalId === goalId);
  return matched.length ? matched : all;
}

/** Primera frase del catálogo: pista inline cuando el panel de ejemplos está cerrado. */
export function changeFieldHintPhrase(territory: string | null | undefined, goalId?: string | null): string {
  return changePhraseExamples(territory, goalId)[0]?.phrase ?? '';
}

const CHANGE_PLACEHOLDERS: Record<string, Record<string, string>> = {
  MENTALIDAD: {
    organizar: 'Me gustaría organizar mi semana para...',
    avanzar: 'Me gustaría avanzar esta semana en...',
    sostener: 'Me gustaría terminar lo que empiezo cuando...',
    habito: 'Me gustaría cambiar el hábito de...',
    responder: 'Me gustaría pausar antes de responder cuando...',
    rumbo: 'Me gustaría dedicar más tiempo a...',
  },
  FINANZAS: {
    margen: 'Me gustaría saber cuánto me queda antes de...',
    ahorro: 'Me gustaría apartar dinero cuando...',
    gastos: 'Me gustaría ver en qué se va el dinero cuando...',
    deudas: 'Me gustaría tener claras mis deudas para...',
    plan: 'Me gustaría escribir un presupuesto simple para...',
  },
  RELACIONES: {
    pareja: 'Me gustaría que mi pareja y yo...',
    familia: 'Me gustaría que en mi familia...',
    circulo: 'Me gustaría pasar más tiempo con...',
    trabajo: 'Me gustaría resolver con claridad una situación de trabajo...',
  },
  SALUD_FISICA: {
    entrenar: 'Me gustaría moverme con más constancia...',
    comer: 'Me gustaría organizar mi alimentación para...',
    dormir: 'Me gustaría acostarme más temprano cuando...',
  },
};

export function changeFieldPlaceholder(territory: string | null | undefined, goalId?: string | null): string {
  const pack = territory ? CHANGE_PLACEHOLDERS[territory.toUpperCase()] : undefined;
  if (goalId && pack?.[goalId]) return pack[goalId];
  if (pack) return Object.values(pack)[0] ?? 'Me gustaría...';
  return 'Me gustaría...';
}

const EXPLORE_COPY: Record<string, { action: string; noun: string }> = {
  MENTALIDAD: { action: 'Explorar mi mentalidad', noun: 'tu mentalidad' },
  FINANZAS: { action: 'Explorar mis finanzas', noun: 'tus finanzas' },
  RELACIONES: { action: 'Explorar mis relaciones', noun: 'tus relaciones' },
  SALUD_FISICA: { action: 'Explorar mi salud física', noun: 'tu salud física' },
};

export function exploreTerritoryAction(territory: string | null | undefined): string {
  if (!territory) return 'Explorar este ámbito';
  return EXPLORE_COPY[territory.toUpperCase()]?.action ?? 'Explorar este ámbito';
}

export function exploreTerritoryHelp(territory: string | null | undefined): string {
  const noun = territory ? EXPLORE_COPY[territory.toUpperCase()]?.noun : null;
  return `Puedes explorar cómo estás viviendo ${noun ?? 'este ámbito'} antes de definir tu plan.`;
}

export function weeksLabel(weeks: number): string {
  return weeks === 1 ? '1 semana' : `${weeks} semanas`;
}

export function scheduleLabel(schedule: DesignSchedule): string {
  const duration = `${schedule.minutesPerOccasion} min`;

  if (schedule.kind === 'WEEKLY') {
    const frequency =
      schedule.occasionsPerWeek === 1
        ? '1 vez por semana'
        : `${schedule.occasionsPerWeek} veces por semana`;

    return `${frequency} · ${duration}`;
  }

  if (schedule.kind === 'ONCE') {
    return `Semana ${schedule.week} · Una vez · ${duration}`;
  }

  return `${schedule.trigger} · ${duration}`;
}

export function emptyAction(horizonWeeks: number): DesignAction {
  return {
    key: '',
    title: '',
    doneWhen: '',
    cue: null,
    minimum: null,
    schedule: horizonWeeks > 1 ? { kind: 'WEEKLY', occasionsPerWeek: 1, minutesPerOccasion: 15 } : { kind: 'ONCE', week: 1, minutesPerOccasion: 15 },
    contentTags: [],
    source: { kind: 'MEMBER' },
    basis: 0,
  };
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Switches a template action between its suggested load and the template's minimum, without touching the text. */
export function withTemplateMinimum(action: DesignAction, template: Template, useMinimum: boolean): DesignAction {
  if (action.source.kind !== 'TEMPLATE') return action;
  const minutes = useMinimum ? template.minimum.minutesPerOccasion : template.schedule.minutesPerOccasion;
  let schedule: DesignSchedule;
  if (template.schedule.kind === 'TRIGGER') {
    schedule = { kind: 'TRIGGER', trigger: template.schedule.trigger, minutesPerOccasion: minutes };
  } else {
    const occasions = useMinimum ? template.minimum.occasionsPerWeek ?? 1 : template.schedule.occasionsPerWeek;
    schedule = { kind: 'WEEKLY', occasionsPerWeek: occasions, minutesPerOccasion: minutes };
  }
  return { ...action, schedule, source: { ...action.source, usesMinimum: useMinimum } };
}

/** Body for PATCH actions. Server keeps source and trigger by key. */
export function actionsForSave(actions: DesignAction[]) {
  return actions.map((row) => ({
    key: row.key || undefined,
    title: row.title,
    doneWhen: row.doneWhen,
    cue: row.cue?.trim() ? row.cue : null,
    minimum: row.minimum?.trim() ? row.minimum : null,
    schedule: row.schedule,
    contentTags: row.contentTags,
    usesMinimum: row.source.kind === 'TEMPLATE' ? row.source.usesMinimum : undefined,
  }));
}

/** Same arithmetic as the server, for live feedback while editing. The server stays the authority. */
export function weeklyLoad(actions: DesignAction[], horizonWeeks: number): number[] {
  return Array.from({ length: Math.max(1, horizonWeeks) }, (_, index) => actions.reduce((sum, row) => {
    if (row.schedule.kind === 'WEEKLY') return sum + row.schedule.occasionsPerWeek * row.schedule.minutesPerOccasion;
    if (row.schedule.kind === 'ONCE') return row.schedule.week === index + 1 ? sum + row.schedule.minutesPerOccasion : sum;
    return sum + row.schedule.minutesPerOccasion;
  }, 0));
}

export function loadLine(byWeek: number[], options?: boolean | LoadLineOptions): string {
  const resolved = resolveLoadLineOptions(options);
  const substantive = resolved?.substantiveActionCount ?? 0;
  if (substantive === 0 || !byWeek.length) {
    return 'Aún no has añadido acciones.';
  }
  const max = Math.max(...byWeek);
  if (max === 0) {
    return 'Revisa los minutos de cada acción para estimar la dedicación.';
  }
  const varies = byWeek.some((value) => value !== byWeek[0]);
  if (!varies) {
    return `${max} min por semana`;
  }
  return byWeek.map((value, index) => `Semana ${index + 1}: ${value} min`).join(' · ');
}

export function formatCivilDate(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha definida';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${d} de ${months[(m ?? 1) - 1]} de ${y}`;
}