import type {
  Activity,
  ActivityType,
  CommitmentLevel,
  Incorporation,
  Placement,
  ReviewGroup,
  Schedule,
  Tracking,
} from '@/lib/life/model';

export type Suggestion = {
  key: string;
  name: string;
  group: string;
  type: ActivityType;
  reviewGroup: ReviewGroup;
  placement: Placement;
  role: Activity['role'];
  commitment: CommitmentLevel;
  tracking: Tracking;
  schedule: Schedule;
};

const unset: Schedule = { kind: 'unset' };

export const QUICK_PICKS = [
  { key: 'work', label: 'Trabajo' },
  { key: 'study', label: 'Estudios' },
  { key: 'commute', label: 'Traslados' },
  { key: 'train', label: 'Entrenamiento' },
  { key: 'eat', label: 'Comidas' },
  { key: 'care', label: 'Cuidado de otras personas' },
  { key: 'home', label: 'Tareas del hogar' },
  { key: 'leisure', label: 'Tiempo personal' },
] as const;

export const GROUPS = [
  'Cuerpo y salud',
  'Trabajo y dinero',
  'Aprendizaje y crecimiento',
  'Familia y vida social',
  'Vida cotidiana',
] as const;

export const REVIEW_GROUPS: { id: ReviewGroup; label: string }[] = [
  { id: 'rest_care', label: 'Descanso y cuidado personal' },
  { id: 'work_study', label: 'Trabajo, estudios y responsabilidades' },
  { id: 'food_home', label: 'Alimentación y hogar' },
  { id: 'relations', label: 'Relaciones y familia' },
  { id: 'sport_personal', label: 'Deporte y tiempo personal' },
  { id: 'transit_other', label: 'Traslados y otros compromisos' },
];

export const TYPE_LABEL: Record<ActivityType, string> = {
  sleep: 'Descanso',
  sport: 'Deporte',
  food: 'Alimentación',
  work: 'Trabajo',
  learning: 'Aprendizaje',
  social: 'Vínculos',
  home: 'Hogar',
  transit: 'Traslado',
  care: 'Cuidado',
  money: 'Dinero',
  leisure: 'Ocio',
  metric: 'Indicador',
  other: 'Otro',
};

export const COMMITMENT_COPY: { id: CommitmentLevel; title: string; text: string }[] = [
  { id: 'NON_NEGOTIABLE', title: 'Irrenunciable', text: 'Lo sostengo aunque tenga que reorganizar otras cosas.' },
  { id: 'REQUIRED', title: 'Obligatorio', text: 'Necesito hacerlo, aunque pueda cambiar cuándo.' },
  { id: 'DESIRED', title: 'Deseable', text: 'Quiero reservarle un lugar.' },
  { id: 'DISPENSABLE', title: 'Prescindible', text: 'Puedo dejarlo fuera si necesito priorizar otras cosas.' },
];

export const TRACKING_COPY: { id: Tracking; title: string; text: string }[] = [
  { id: 'NONE', title: 'Sin seguimiento', text: 'Solo ocupa un lugar en la semana. No te pediremos que anotes si la hiciste.' },
  { id: 'OPTIONAL', title: 'Seguimiento opcional', text: 'Podrás anotar si la hiciste cuando te resulte útil. No es una obligación.' },
  { id: 'REQUIRED', title: 'Seguimiento requerido', text: 'Quieres revisar de forma habitual si realmente la realizaste.' },
];

export function reviewGroupForType(type: ActivityType): ReviewGroup {
  if (type === 'sleep') return 'rest_care';
  if (type === 'work' || type === 'learning' || type === 'money') return 'work_study';
  if (type === 'food' || type === 'home') return 'food_home';
  if (type === 'social' || type === 'care') return 'relations';
  if (type === 'sport' || type === 'leisure') return 'sport_personal';
  return 'transit_other';
}

function item(
  key: string,
  name: string,
  group: string,
  type: ActivityType,
  reviewGroup: ReviewGroup,
  placement: Placement,
  role: Activity['role'],
  commitment: CommitmentLevel,
  tracking: Tracking,
  schedule: Schedule = unset,
): Suggestion {
  return { key, name, group, type, reviewGroup, placement, role, commitment, tracking, schedule };
}

const SEARCH_ALIASES: Record<string, string[]> = {
  work: ['trabajo'],
  study: ['estudios', 'estudio'],
  commute: ['traslados', 'traslado'],
  eat: ['comidas', 'comida'],
  cook: ['cocina'],
  family: ['familia'],
  gym: ['gimnasio'],
  train: ['entrenamiento'],
  football: ['futbol'],
};

export function foldSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function suggestionSearchNames(item: { key: string; name: string }): string[] {
  return [item.name, ...(SEARCH_ALIASES[item.key] ?? [])];
}

export function suggestionMatchesQuery(item: { key: string; name: string }, query: string): boolean {
  const needle = foldSearch(query);
  if (!needle) return true;
  return suggestionSearchNames(item).some((name) => foldSearch(name).includes(needle));
}

export const SUGGESTIONS: Suggestion[] = [
  item('sleep', 'Dormir', 'Cuerpo y salud', 'sleep', 'rest_care', 'pillar', 'rest', 'NON_NEGOTIABLE', 'NONE'),
  item('train', 'Entrenamiento', 'Cuerpo y salud', 'sport', 'sport_personal', 'flex', 'life', 'DESIRED', 'OPTIONAL', {
    kind: 'weekly_count',
    times: 3,
    minutesEach: 60,
    daysAllowed: [1, 2, 3, 4, 5],
    moment: 'afternoon',
    anchors: [],
  }),
  item('gym', 'Gimnasio', 'Cuerpo y salud', 'sport', 'sport_personal', 'flex', 'life', 'DESIRED', 'OPTIONAL', {
    kind: 'weekly_count',
    times: 3,
    minutesEach: 60,
    daysAllowed: [1, 2, 3, 4, 5],
    moment: 'evening',
    anchors: [],
  }),
  item('football', 'Fútbol', 'Cuerpo y salud', 'sport', 'sport_personal', 'flex', 'life', 'DESIRED', 'NONE', {
    kind: 'weekly_count',
    times: 1,
    minutesEach: 90,
    daysAllowed: [6, 7],
    moment: 'afternoon',
    anchors: [],
  }),
  item('run', 'Correr', 'Cuerpo y salud', 'sport', 'sport_personal', 'flex', 'life', 'DESIRED', 'OPTIONAL', {
    kind: 'weekly_count',
    times: 2,
    minutesEach: 40,
    daysAllowed: [1, 2, 3, 4, 5, 6, 7],
    moment: 'morning',
    anchors: [],
  }),
  item('swim', 'Natación', 'Cuerpo y salud', 'sport', 'sport_personal', 'flex', 'life', 'DESIRED', 'OPTIONAL', {
    kind: 'weekly_count',
    times: 2,
    minutesEach: 45,
    daysAllowed: [1, 2, 3, 4, 5, 6, 7],
    moment: null,
    anchors: [],
  }),
  item('walk', 'Caminar', 'Cuerpo y salud', 'sport', 'sport_personal', 'flex', 'life', 'DESIRED', 'NONE', {
    kind: 'weekly_count',
    times: 3,
    minutesEach: 30,
    daysAllowed: [1, 2, 3, 4, 5, 6, 7],
    moment: null,
    anchors: [],
  }),
  item('eat', 'Alimentarme', 'Cuerpo y salud', 'food', 'food_home', 'flex', 'life', 'REQUIRED', 'NONE', {
    kind: 'duration',
    days: [1, 2, 3, 4, 5, 6, 7],
    minutes: 60,
  }),
  item('selfcare', 'Cuidado personal', 'Cuerpo y salud', 'care', 'rest_care', 'flex', 'life', 'REQUIRED', 'NONE', {
    kind: 'duration',
    days: [1, 2, 3, 4, 5, 6, 7],
    minutes: 30,
  }),
  item('recover', 'Recuperación', 'Cuerpo y salud', 'sleep', 'rest_care', 'flex', 'life', 'DESIRED', 'NONE'),
  item('work', 'Trabajar', 'Trabajo y dinero', 'work', 'work_study', 'pillar', 'life', 'REQUIRED', 'NONE'),
  item('second-job', 'Segundo trabajo', 'Trabajo y dinero', 'work', 'work_study', 'pillar', 'life', 'REQUIRED', 'NONE'),
  item('study', 'Estudiar', 'Trabajo y dinero', 'learning', 'work_study', 'pillar', 'life', 'REQUIRED', 'NONE'),
  item('business', 'Gestionar un negocio', 'Trabajo y dinero', 'work', 'work_study', 'pillar', 'life', 'REQUIRED', 'NONE'),
  item('money', 'Revisar mis finanzas', 'Trabajo y dinero', 'money', 'work_study', 'flex', 'life', 'DESIRED', 'OPTIONAL', {
    kind: 'weekly_count',
    times: 1,
    minutesEach: 30,
    daysAllowed: [1, 2, 3, 4, 5, 6, 7],
    moment: null,
    anchors: [],
  }),
  item('errand', 'Realizar trámites', 'Trabajo y dinero', 'other', 'work_study', 'flex', 'life', 'REQUIRED', 'NONE'),
  item('read', 'Leer', 'Aprendizaje y crecimiento', 'learning', 'sport_personal', 'flex', 'life', 'DESIRED', 'OPTIONAL'),
  item('learn', 'Aprender', 'Aprendizaje y crecimiento', 'learning', 'sport_personal', 'flex', 'life', 'DESIRED', 'NONE'),
  item('meditate', 'Meditar', 'Aprendizaje y crecimiento', 'learning', 'sport_personal', 'flex', 'life', 'DESIRED', 'OPTIONAL', {
    kind: 'weekly_count',
    times: 3,
    minutesEach: 15,
    daysAllowed: [1, 2, 3, 4, 5, 6, 7],
    moment: 'morning',
    anchors: [],
  }),
  item('create', 'Crear', 'Aprendizaje y crecimiento', 'leisure', 'sport_personal', 'flex', 'life', 'DESIRED', 'NONE'),
  item('project', 'Desarrollar un proyecto', 'Aprendizaje y crecimiento', 'learning', 'work_study', 'flex', 'life', 'DESIRED', 'OPTIONAL'),
  item('partner', 'Tiempo en pareja', 'Familia y vida social', 'social', 'relations', 'flex', 'life', 'DESIRED', 'NONE'),
  item('family', 'Tiempo en familia', 'Familia y vida social', 'social', 'relations', 'flex', 'life', 'DESIRED', 'NONE'),
  item('friends', 'Amigos', 'Familia y vida social', 'social', 'relations', 'flex', 'life', 'DISPENSABLE', 'NONE'),
  item('care', 'Cuidado de otras personas', 'Familia y vida social', 'care', 'relations', 'pillar', 'life', 'NON_NEGOTIABLE', 'NONE'),
  item('cook', 'Cocinar', 'Vida cotidiana', 'food', 'food_home', 'flex', 'life', 'REQUIRED', 'NONE', {
    kind: 'duration',
    days: [1, 2, 3, 4, 5, 6, 7],
    minutes: 45,
  }),
  item('clean', 'Limpiar', 'Vida cotidiana', 'home', 'food_home', 'flex', 'life', 'REQUIRED', 'NONE', {
    kind: 'weekly_hours',
    minutes: 120,
  }),
  item('shop', 'Comprar', 'Vida cotidiana', 'home', 'food_home', 'flex', 'life', 'REQUIRED', 'NONE', {
    kind: 'weekly_count',
    times: 1,
    minutesEach: 60,
    daysAllowed: [1, 2, 3, 4, 5, 6, 7],
    moment: null,
    anchors: [],
  }),
  item('commute', 'Trasladarme', 'Vida cotidiana', 'transit', 'transit_other', 'pillar', 'life', 'REQUIRED', 'NONE'),
  item('home', 'Mantener mi hogar', 'Vida cotidiana', 'home', 'food_home', 'flex', 'life', 'REQUIRED', 'NONE'),
  item('leisure', 'Ocio', 'Vida cotidiana', 'leisure', 'sport_personal', 'flex', 'life', 'DISPENSABLE', 'NONE'),
];

export const INDICATORS: Suggestion[] = [
  item('water', 'Consumo de agua', 'Cuerpo y salud', 'metric', 'rest_care', 'metric', 'metric', 'DESIRED', 'OPTIONAL', {
    kind: 'metric',
    unit: 'ml',
    aggregation: 'sum',
    targetOp: 'at_least',
    targetValue: 2500,
  }),
  item('steps', 'Pasos', 'Cuerpo y salud', 'metric', 'sport_personal', 'metric', 'metric', 'DESIRED', 'OPTIONAL', {
    kind: 'metric',
    unit: 'pasos',
    aggregation: 'replace',
    targetOp: 'at_least',
    targetValue: 8000,
  }),
  item('caffeine', 'Cafeína', 'Cuerpo y salud', 'metric', 'rest_care', 'metric', 'metric', 'DISPENSABLE', 'OPTIONAL', {
    kind: 'metric',
    unit: 'mg',
    aggregation: 'sum',
    targetOp: 'at_most',
    targetValue: 300,
  }),
  item('sleep-log', 'Duración de sueño', 'Cuerpo y salud', 'metric', 'rest_care', 'metric', 'metric', 'DESIRED', 'OPTIONAL', {
    kind: 'metric',
    unit: 'min',
    aggregation: 'replace',
    targetOp: null,
    targetValue: null,
  }),
];

export function suggestionByKey(key: string): Suggestion | undefined {
  return [...SUGGESTIONS, ...INDICATORS].find((row) => row.key === key);
}

export function activityFromSuggestion(suggestion: Suggestion, id: string, incorporation: Incorporation): Activity {
  const aspirational = incorporation === 'ASPIRATIONAL';
  const schedule = aspirational ? ({ kind: 'unset' } as Schedule) : structuredClone(suggestion.schedule);
  if (schedule.kind === 'metric') {
    schedule.targetValue = null;
    schedule.targetOp = null;
  }
  return {
    id,
    catalogKey: suggestion.key,
    name: suggestion.name,
    type: suggestion.type,
    reviewGroup: suggestion.reviewGroup,
    placement: suggestion.placement,
    role: suggestion.role,
    commitment: suggestion.commitment,
    tracking: aspirational ? 'NONE' : suggestion.tracking,
    incorporation,
    schedule,
    exclusive: suggestion.role !== 'metric',
    compatibleWith: [],
    territory: null,
    configured: false,
    existingActivityId: null,
  };
}
