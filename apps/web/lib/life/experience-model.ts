import { activityFromSuggestion, suggestionByKey, SUGGESTIONS } from '@/lib/life/catalog';
import type { Activity, ActivityType, ClockRange, Schedule } from '@/lib/life/model';
import { DAY_LABEL, DAY_SHORT } from '@/lib/life/model';
import { clockLength, parseClock } from '@/lib/life/time';
import type { WeekSlice } from '@/lib/life/life-patterns';

export const STORAGE_KEY = 'mk-experiencia-prototype';

export const FREQUENT = ['work', 'study', 'gym', 'commute', 'eat', 'home', 'family', 'leisure'] as const;

export const FREQUENT_LABEL: Record<string, string> = {
  sleep: 'Descanso',
  work: 'Trabajo',
  study: 'Estudios',
  gym: 'Gimnasio',
  commute: 'Traslados',
  eat: 'Comidas',
  home: 'Hogar',
  family: 'Familia',
  leisure: 'Tiempo personal',
};

const RAW_PRESENTATION_LABEL: Record<string, string> = {
  Dormir: 'Descanso',
  Trabajar: 'Trabajo',
  Estudiar: 'Estudios',
  Alimentarme: 'Comidas',
  Trasladarme: 'Traslados',
  'Mantener mi hogar': 'Hogar',
  'Tiempo en familia': 'Familia',
  Ocio: 'Tiempo personal',
};

/**
 * Unified presentation label across Fundación, Inicio, Semana, Análisis and SessionEditor
 * without mutating catalog keys, IDs or domain contracts.
 */
/** Activities shown as the habitual routine. Indicators and wishes stay out of this count. */
export function visibleHabitualActivities(activities: Activity[]): Activity[] {
  return activities.filter(
    (item) => item.configured && item.incorporation === 'INCORPORATED' && item.role !== 'metric',
  );
}

export function presentActivityName(activity: { catalogKey?: string | null; name: string }): string {
  if (activity.catalogKey && FREQUENT_LABEL[activity.catalogKey]) {
    return FREQUENT_LABEL[activity.catalogKey];
  }
  return RAW_PRESENTATION_LABEL[activity.name] ?? activity.name;
}

export function presentNameByRaw(name: string, catalogKey?: string | null): string {
  if (catalogKey && FREQUENT_LABEL[catalogKey]) return FREQUENT_LABEL[catalogKey];
  return RAW_PRESENTATION_LABEL[name] ?? name;
}

export type Scene =
  | 'welcome'
  | 'hours'
  | 'sleep-mode'
  | 'sleep-clock'
  | 'sleep-flex'
  | 'pick'
  | 'activity'
  | 'map'
  | 'insight'
  | 'review'
  | 'done'
  | 'home'
  | 'day'
  | 'agenda';

export type Ask =
  | { kind: 'clock'; days: number[]; start: string; end: string; suggestion?: boolean }
  | { kind: 'count'; times: number; minutesEach: number; suggestion: boolean }
  | { kind: 'weekly'; minutes: number; suggestion: boolean }
  | { kind: 'daily'; days: number[]; minutes: number; suggestion: boolean };

export type Draft = {
  scene: Scene;
  activities: Activity[];
  nextId: number;
  queue: string[];
  sleepMode: 'clock' | 'flex';
  sleepStart: string;
  sleepEnd: string;
  sleepDays: number[];
  sleepHours: number;
  sleepFlexMinutes: number;
  ask: Ask | null;
  modeStep: boolean;
  weekOpened: boolean;
  focusDay: number;
  editorId: string | null;
  editorStart: string;
  editorEnd: string;
  sessions: { id: string; activityId: string; day: number; start: string; end: string }[];
  overloadAccepted: boolean;
  confirmed: boolean;
  habitual: Activity[] | null;
  weeks: Record<string, WeekSlice>;
  weekOffset: number;
  viewIso: string | null;
  resume: Scene | null;
  occurrenceId: string | null;
};

export function freshDraft(): Draft {
  return {
    scene: 'welcome',
    activities: [],
    nextId: 1,
    queue: [],
    sleepMode: 'clock',
    sleepStart: '23:00',
    sleepEnd: '07:00',
    sleepDays: [1, 2, 3, 4, 5, 6, 7],
    sleepHours: 8,
    sleepFlexMinutes: 8 * 60,
    ask: null,
    modeStep: true,
    weekOpened: false,
    focusDay: 1,
    editorId: null,
    editorStart: '19:00',
    editorEnd: '20:00',
    sessions: [],
    overloadAccepted: false,
    confirmed: false,
    habitual: null,
    weeks: {},
    weekOffset: 0,
    viewIso: null,
    resume: null,
    occurrenceId: null,
  };
}

export function spansNextDay(start: string, end: string): boolean {
  const a = parseClock(start);
  const b = parseClock(end);
  if (a === null || b === null) return false;
  return b <= a;
}

export function rangeMinutes(start: string, end: string): number {
  const a = parseClock(start);
  const b = parseClock(end);
  if (a === null || b === null || a === b) return 0;
  return clockLength(a, b, b <= a);
}

function restDurationWords(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const hourPart = hours === 0 ? '' : hours === 1 ? '1 hora' : `${hours} horas`;
  const minPart = mins === 0 ? '' : mins === 1 ? '1 minuto' : `${mins} minutos`;
  if (hourPart && minPart) return `${hourPart} y ${minPart}`;
  return hourPart || minPart || '0 minutos';
}

/** How a rest span reads, using the first selected day as the example. Stored clocks stay unchanged. */
export function sleepBedtimeSentence(days: number[], start: string, end: string): string | null {
  const minutes = rangeMinutes(start, end);
  if (!start || !end || days.length === 0 || minutes <= 0) return null;
  const ordered = [...days].sort((a, b) => a - b);
  const first = ordered[0] ?? 1;
  const overnight = spansNextDay(start, end);
  const wakeDay = overnight ? (first === 7 ? 1 : first + 1) : first;
  const bed = (DAY_LABEL[first] ?? '').toLowerCase();
  const wake = (DAY_LABEL[wakeDay] ?? '').toLowerCase();
  return `Te acuestas el ${bed} a las ${start} y te levantas el ${wake} a las ${end}. Son ${restDurationWords(minutes)} de descanso.`;
}

export function clockSchedule(days: number[], start: string, end: string, id = 'range'): Schedule {
  const range: ClockRange = {
    id,
    days,
    start,
    end,
    spansNextDay: spansNextDay(start, end),
  };
  return { kind: 'clock', ranges: [range] };
}

export function applySchedule(activity: Activity, schedule: Schedule): Activity {
  return { ...activity, schedule, configured: true, incorporation: 'INCORPORATED' };
}

export function ensureSleep(draft: Draft): Draft {
  if (draft.activities.some((activity) => activity.role === 'rest')) return draft;
  const suggestion = suggestionByKey('sleep');
  if (!suggestion) return draft;
  const activity = activityFromSuggestion(suggestion, `act-${draft.nextId}`, 'INCORPORATED');
  return { ...draft, activities: [...draft.activities, activity], nextId: draft.nextId + 1 };
}

export function sleepActivity(draft: Draft): Activity | undefined {
  return draft.activities.find((activity) => activity.role === 'rest');
}

export function askFromSaved(activity: Activity): Ask | null {
  if (!activity.configured) return null;
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') {
    const range = schedule.ranges[0];
    if (!range) return null;
    return { kind: 'clock', days: [...range.days], start: range.start, end: range.end };
  }
  if (schedule.kind === 'weekly_count') {
    return { kind: 'count', times: schedule.times, minutesEach: schedule.minutesEach, suggestion: false };
  }
  if (schedule.kind === 'weekly_hours') return { kind: 'weekly', minutes: schedule.minutes, suggestion: false };
  if (schedule.kind === 'duration') return { kind: 'daily', days: [...schedule.days], minutes: schedule.minutes, suggestion: false };
  return null;
}

function pickEvenDays(count: number): number[] {
  const n = Math.max(1, Math.min(7, Math.round(count)));
  const presets: Record<number, number[]> = {
    1: [3],
    2: [2, 4],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 4, 5],
    6: [1, 2, 3, 4, 5, 6],
    7: [1, 2, 3, 4, 5, 6, 7],
  };
  return presets[n] ?? [1, 3, 5];
}

function addMinutesToClock(clock: string, deltaMinutes: number): string {
  const [hh, mm] = clock.split(':').map((part) => Number(part));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return '20:00';
  const total = ((hh * 60 + mm + Math.max(5, Math.round(deltaMinutes))) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function suggestedClockAsk(activity: Activity, fromAsk?: Ask | null): Ask {
  if (fromAsk?.kind === 'clock' && fromAsk.days.length && fromAsk.start && fromAsk.end) {
    return { ...fromAsk };
  }
  if (activity.configured && activity.schedule.kind === 'clock' && activity.schedule.ranges[0]) {
    const r = activity.schedule.ranges[0];
    return { kind: 'clock', days: [...r.days], start: r.start, end: r.end, suggestion: false };
  }
  if (fromAsk?.kind === 'count') {
    const days = pickEvenDays(fromAsk.times || 3);
    const start = activity.type === 'food' ? '13:00' : activity.type === 'learning' ? '09:00' : '19:00';
    const duration = Math.max(15, fromAsk.minutesEach || 60);
    return { kind: 'clock', days, start, end: addMinutesToClock(start, duration), suggestion: true };
  }
  if (activity.type === 'work') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', suggestion: true };
  }
  if (activity.type === 'learning' || activity.catalogKey === 'study') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '09:00', end: '13:00', suggestion: true };
  }
  if (activity.type === 'food' || activity.catalogKey === 'lunch') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '13:00', end: '14:00', suggestion: true };
  }
  if (activity.type === 'sport' || activity.catalogKey === 'gym' || activity.catalogKey === 'train') {
    const times = activity.schedule.kind === 'weekly_count' ? activity.schedule.times : 3;
    const mins = activity.schedule.kind === 'weekly_count' ? activity.schedule.minutesEach : 60;
    return { kind: 'clock', days: pickEvenDays(times), start: '19:00', end: addMinutesToClock('19:00', mins), suggestion: true };
  }
  if (activity.catalogKey === 'reading') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '21:30', end: '21:50', suggestion: true };
  }
  return { kind: 'clock', days: [1, 3, 5], start: '19:00', end: '19:30', suggestion: true };
}

export function initialAsk(activity: Activity): Ask {
  const schedule = activity.schedule;
  if (schedule.kind === 'weekly_count') {
    return { kind: 'count', times: schedule.times, minutesEach: schedule.minutesEach, suggestion: true };
  }
  if (schedule.kind === 'weekly_hours') {
    return { kind: 'weekly', minutes: schedule.minutes, suggestion: true };
  }
  if (schedule.kind === 'duration') {
    return { kind: 'daily', days: [...schedule.days], minutes: schedule.minutes, suggestion: true };
  }
  if (activity.type === 'work') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', suggestion: true };
  }
  if (activity.type === 'learning' || activity.catalogKey === 'study') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '09:00', end: '13:00', suggestion: true };
  }
  if (activity.type === 'transit') {
    return { kind: 'weekly', minutes: 300, suggestion: true };
  }
  if (activity.type === 'food') {
    return { kind: 'clock', days: [1, 2, 3, 4, 5], start: '13:00', end: '14:00', suggestion: true };
  }
  if (activity.catalogKey === 'reading') {
    return { kind: 'daily', days: [1, 2, 3, 4, 5, 6, 7], minutes: 20, suggestion: true };
  }
  if (activity.type === 'leisure' || activity.catalogKey === 'personal') {
    return { kind: 'daily', days: [1, 2, 3, 4, 5, 6, 7], minutes: 30, suggestion: true };
  }
  if (activity.type === 'home') return { kind: 'daily', days: [1, 2, 3, 4, 5], minutes: 30, suggestion: true };
  if (activity.type === 'social' || activity.type === 'care') {
    return { kind: 'weekly', minutes: 120, suggestion: true };
  }
  return { kind: 'weekly', minutes: 60, suggestion: true };
}

const QUESTION: Record<string, Partial<Record<Ask['kind'] | 'mode', string>>> = {
  work: {
    mode: '¿Cómo es tu horario de trabajo?',
    clock: '¿Cuándo sueles trabajar?',
    daily: '¿Cuánto tiempo trabajas cada día?',
    weekly: '¿Cuánto tiempo dedicas al trabajo en la semana?',
  },
  'second-job': {
    mode: '¿Cómo organizas tu segundo trabajo?',
    clock: '¿Cuándo sueles hacer este trabajo?',
    daily: '¿Cuánto tiempo le dedicas cada día?',
    weekly: '¿Cuánto tiempo le dedicas en la semana?',
  },
  business: {
    mode: '¿Cómo organizas la gestión de tu negocio?',
    clock: '¿Cuándo sueles dedicarte al negocio?',
    daily: '¿Cuánto tiempo le dedicas cada día?',
    weekly: '¿Cuánto tiempo dedicas a tu negocio en la semana?',
  },
  study: {
    mode: '¿Cómo organizas tus estudios?',
    clock: '¿Cuándo sueles estudiar?',
    daily: '¿Cuánto tiempo estudias cada día?',
    weekly: '¿Cuánto tiempo dedicas a estudiar en la semana?',
  },
  gym: {
    count: '¿Cuántas veces sueles entrenar?',
    clock: '¿Cuándo sueles ir al gimnasio?',
    weekly: '¿Cuánto tiempo dedicas al gimnasio en la semana?',
    daily: '¿Cuánto dura tu gimnasio cada día elegido?',
  },
  train: {
    count: '¿Cuántas veces sueles entrenar?',
    clock: '¿Cuándo sueles entrenar?',
    weekly: '¿Cuánto tiempo entrenas en la semana?',
  },
  football: {
    count: '¿Cuántas veces sueles jugar al fútbol?',
    clock: '¿Cuándo sueles jugar al fútbol?',
  },
  run: {
    count: '¿Cuántas veces sueles salir a correr?',
    clock: '¿Cuándo sueles correr?',
  },
  swim: {
    count: '¿Cuántas veces sueles nadar?',
    clock: '¿Cuándo sueles nadar?',
  },
  walk: {
    count: '¿Cuántas veces sueles caminar?',
    clock: '¿Cuándo sueles salir a caminar?',
  },
  eat: {
    daily: '¿Cuánto tiempo dedicas a tus comidas cada día?',
    weekly: '¿Cuánto tiempo dedicas a tus comidas en la semana?',
    clock: '¿En qué horario sueles comer?',
  },
  cook: {
    daily: '¿Cuánto tiempo dedicas a cocinar cada día?',
    weekly: '¿Cuánto tiempo dedicas a cocinar en la semana?',
  },
  commute: {
    mode: '¿Cómo son tus traslados habituales?',
    clock: '¿En qué horarios sueles desplazarte?',
    daily: '¿Cuánto duran tus traslados cada día?',
    weekly: '¿Cuánto tiempo dedicas a desplazarte en la semana?',
  },
  family: {
    weekly: '¿Cuánto tiempo compartes con tu familia en la semana?',
    daily: '¿Cuánto tiempo compartes con tu familia cada día?',
    clock: '¿En qué horarios sueles compartir en familia?',
  },
  partner: {
    weekly: '¿Cuánto tiempo dedicas a tu pareja en la semana?',
    daily: '¿Cuánto tiempo compartes con tu pareja cada día?',
  },
  friends: {
    weekly: '¿Cuánto tiempo dedicas a ver a tus amigos?',
    count: '¿Cuántas veces por semana sueles ver a tus amigos?',
  },
  care: {
    mode: '¿Cómo se organiza el cuidado de otras personas?',
    clock: '¿En qué horarios sueles ocuparte de ese cuidado?',
    daily: '¿Cuánto tiempo dedicas cada día a ese cuidado?',
    weekly: '¿Cuánto tiempo dedicas en la semana a ese cuidado?',
  },
  home: {
    daily: '¿Cuánto tiempo dedicas a las tareas del hogar?',
    weekly: '¿Cuánto tiempo dedicas a las tareas del hogar en la semana?',
  },
  clean: {
    weekly: '¿Cuánto tiempo dedicas a la limpieza en la semana?',
    daily: '¿Cuánto tiempo dedicas a limpiar cada día?',
  },
  shop: {
    count: '¿Cuántas veces por semana sueles hacer compras?',
    weekly: '¿Cuánto tiempo dedicas a compras en la semana?',
  },
  leisure: {
    weekly: '¿Cuánto tiempo dedicas a tu tiempo personal?',
    daily: '¿Cuánto tiempo personal tienes cada día elegido?',
  },
  read: {
    weekly: '¿Cuánto tiempo dedicas a leer en la semana?',
    daily: '¿Cuánto tiempo sueles leer cada día?',
  },
  meditate: {
    count: '¿Cuántas veces por semana sueles meditar?',
    daily: '¿Cuánto tiempo meditas cada día?',
  },
  selfcare: {
    daily: '¿Cuánto tiempo dedicas a tu cuidado personal cada día?',
    weekly: '¿Cuánto tiempo dedicas a tu cuidado personal en la semana?',
  },
};

function neutralQuestion(kind: Ask['kind'] | 'mode'): string {
  if (kind === 'mode') return '¿Cómo sueles organizar esta actividad?';
  if (kind === 'clock') return '¿En qué días y horarios sueles hacerla?';
  if (kind === 'count') return '¿Cuántas veces por semana sueles hacerla?';
  if (kind === 'daily') return '¿Cuánto tiempo le dedicas cada día?';
  return '¿Cuánto tiempo le dedicas en la semana?';
}

export function askTitle(activity: Activity, ask: Ask, modeStep: boolean): string {
  const key = activity.catalogKey ?? '';
  const slot = modeStep ? 'mode' : ask.kind;
  return QUESTION[key]?.[slot] ?? neutralQuestion(slot);
}

const CATEGORY_LABEL: Record<ActivityType, string> = {
  sleep: 'Descanso',
  sport: 'Actividad física',
  food: 'Alimentación',
  work: 'Trabajo',
  learning: 'Aprendizaje',
  social: 'Relaciones',
  home: 'Hogar',
  transit: 'Traslados',
  care: 'Cuidado',
  money: 'Finanzas',
  leisure: 'Tiempo personal',
  metric: 'Indicador',
  other: 'Actividad habitual',
};

export function categoryLabel(type: ActivityType): string {
  return CATEGORY_LABEL[type] ?? 'Actividad habitual';
}

export function countLabels(activity: Activity): { singular: string; plural: string; durationPrompt: string; note: string } {
  const key = activity.catalogKey ?? '';
  if (key === 'gym' || key === 'train') {
    return {
      singular: 'entrenamiento por semana',
      plural: 'entrenamientos por semana',
      durationPrompt: '¿Cuánto dura cada entrenamiento?',
      note: 'Podrás distribuir tus entrenamientos después.',
    };
  }
  if (key === 'football') {
    return {
      singular: 'partido por semana',
      plural: 'partidos por semana',
      durationPrompt: '¿Cuánto dura cada partido?',
      note: 'Podrás ubicar tus partidos en la semana cuando quieras.',
    };
  }
  return {
    singular: 'sesión por semana',
    plural: 'sesiones por semana',
    durationPrompt: '¿Cuánto dura cada sesión?',
    note: 'Podrás distribuir estas sesiones después.',
  };
}

export function displayNameForPick(key: string, fallback: string): string {
  return FREQUENT_LABEL[key] ?? fallback;
}

export function commuteEstimateMinutes(tripMin: number, tripsPerDay: number, days: number): number {
  if (tripMin <= 0 || tripsPerDay <= 0 || days <= 0) return 0;
  return Math.round(tripMin * tripsPerDay * days);
}

export function restRangeTitle(
  range: { start: string; end: string; spansNextDay: boolean; label?: string },
  index: number,
  total: number,
): string {
  if (range.label && range.label.trim()) return range.label.trim();
  if (total <= 1) return 'Descanso';
  const start = parseClock(range.start);
  const end = parseClock(range.end);
  const overnight = range.spansNextDay || (start !== null && end !== null && end <= start);
  if (index === 0) return overnight ? 'Descanso nocturno' : 'Descanso principal';
  return total === 2 ? 'Descanso complementario' : `Descanso ${index + 1}`;
}

export function reviewActivitySummary(activity: Activity): string {
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') {
    if (schedule.ranges.length === 0) return 'Horario pendiente';
    const parts = schedule.ranges.map((range, idx) => {
      const overnight = range.spansNextDay;
      const daysText =
        range.days.length === 7
          ? activity.role === 'rest' && overnight
            ? 'Todas las noches'
            : 'Todos los días'
          : dayLetters(range.days);
      const namePrefix =
        activity.role === 'rest' && schedule.ranges.length > 1
          ? `${restRangeTitle(range, idx, schedule.ranges.length)}: `
          : '';
      const overText = overnight ? ' (día siguiente)' : '';
      return `${namePrefix}${daysText}, ${range.start} a ${range.end}${overText}`;
    });
    return activity.role === 'rest' ? parts.join(' · ') : `Horario fijo: ${parts.join(' · ')}`;
  }
  if (schedule.kind === 'weekly_count') {
    const noun = schedule.times === 1 ? '1 sesión' : `${schedule.times} sesiones`;
    const mins = schedule.minutesEach;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const dur = h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
    return `Por sesiones: ${noun} de ${dur} por semana`;
  }
  if (schedule.kind === 'duration') {
    const mins = schedule.minutes;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const dur = h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
    const daysText = schedule.days.length === 7 ? 'todos los días' : dayLetters(schedule.days);
    return `Sin hora fija: ${dur} por día (${daysText})`;
  }
  if (schedule.kind === 'weekly_hours') {
    const mins = schedule.minutes;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const dur = h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
    return `Duración flexible: ${dur} en la semana, sin día fijo`;
  }
  if (schedule.kind === 'unquantified') {
    return 'Sin horario ni duración indicada';
  }
  return 'Sin configurar';
}

export type TimeInsights = {
  restAndWorkMinutes: number;
  restMinutes: number;
  workMinutes: number;
  dayClocked: { day: number; minutes: number }[];
  hasDayVariance: boolean;
  flexibleNames: string[];
  observations: string[];
};

export function buildTimeInsights(
  activities: Activity[],
  report: import('@/lib/life/time').TimeReport,
): TimeInsights {
  const included = activities.filter((item) => item.configured && item.role !== 'metric' && item.incorporation === 'INCORPORATED');
  const rest = included.find((item) => item.role === 'rest');
  const work = included.find((item) => item.type === 'work');

  const restMinutes = rest ? (report.byActivity[rest.id]?.reserved ?? 0) + (report.byActivity[rest.id]?.estimated ?? 0) : 0;
  const workMinutes = work ? (report.byActivity[work.id]?.reserved ?? 0) + (report.byActivity[work.id]?.estimated ?? 0) : 0;
  const restAndWorkMinutes = restMinutes + workMinutes;

  const dayClocked = report.days.map((d) => ({ day: d.day, minutes: d.occupiedMinutes }));
  const positiveDays = dayClocked.map((d) => d.minutes);
  const minDay = positiveDays.length ? Math.min(...positiveDays) : 0;
  const maxDay = positiveDays.length ? Math.max(...positiveDays) : 0;
  const hasDayVariance = maxDay > 0 && maxDay !== minDay;

  const flexibleNames = included
    .filter((item) => {
      const s = report.byActivity[item.id];
      return (s?.estimated ?? 0) > 0;
    })
    .map((item) => presentActivityName(item));

  const observations = buildTimeObservations(activities, report);

  return {
    restAndWorkMinutes,
    restMinutes,
    workMinutes,
    dayClocked,
    hasDayVariance,
    flexibleNames,
    observations,
  };
}

export function buildTimeObservations(
  activities: Activity[],
  report: import('@/lib/life/time').TimeReport,
): string[] {
  const obs: string[] = [];
  const included = activities.filter((item) => item.configured && item.role !== 'metric' && item.incorporation === 'INCORPORATED');
  const rest = included.find((item) => item.role === 'rest');
  const work = included.find((item) => item.type === 'work');
  const overlapGap = Math.max(0, report.summedMinutes - report.estimatedMinutes - report.occupiedMinutes);

  const fmt = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  };

  // 1. Joint share of rest + work (only when no overlap distorts the sum)
  const restMins = rest ? (report.byActivity[rest.id]?.reserved ?? 0) + (report.byActivity[rest.id]?.estimated ?? 0) : 0;
  const workMins = work ? (report.byActivity[work.id]?.reserved ?? 0) + (report.byActivity[work.id]?.estimated ?? 0) : 0;
  if (restMins > 0 && workMins > 0 && overlapGap === 0) {
    const joint = restMins + workMins;
    obs.push(`Descanso y trabajo concentran juntos ${fmt(joint)}.`);
  }

  // 2. Day-to-day clocked variance
  const maxDay = report.days.length ? Math.max(...report.days.map((d) => d.occupiedMinutes)) : 0;
  const minDay = report.days.length ? Math.min(...report.days.map((d) => d.occupiedMinutes)) : 0;
  if (maxDay > 0 && maxDay > minDay) {
    obs.push(`Tus días tienen carga horaria distinta: entre ${fmt(minDay)} y ${fmt(maxDay)} con horario fijo.`);
  }

  // 3. Flexible share / overlap note
  if (overlapGap > 0) {
    obs.push(`Los horarios que coinciden (${fmt(overlapGap)}) cuentan una sola vez en el total.`);
  } else if (report.estimatedMinutes > 0) {
    const flexCount = included.filter((item) => (report.byActivity[item.id]?.estimated ?? 0) > 0).length;
    obs.push(
      `${fmt(report.estimatedMinutes)} se organizan de forma flexible entre ${flexCount === 1 ? '1 actividad' : `${flexCount} actividades`}.`,
    );
  }

  return obs.slice(0, 3);
}

export function scheduleFromAsk(ask: Ask): Schedule | null {
  if (ask.kind === 'clock') {
    if (ask.days.length === 0 || rangeMinutes(ask.start, ask.end) <= 0) return null;
    return clockSchedule(ask.days, ask.start, ask.end);
  }
  if (ask.kind === 'count') {
    if (ask.times < 1 || ask.times > 21 || ask.minutesEach < 1) return null;
    return {
      kind: 'weekly_count',
      times: ask.times,
      minutesEach: ask.minutesEach,
      daysAllowed: [1, 2, 3, 4, 5, 6, 7],
      moment: null,
      anchors: [],
    };
  }
  if (ask.kind === 'weekly') {
    if (ask.minutes <= 0) return null;
    return { kind: 'weekly_hours', minutes: ask.minutes };
  }
  if (ask.days.length === 0 || ask.minutes <= 0) return null;
  return { kind: 'duration', days: ask.days, minutes: ask.minutes };
}

export function currentActivity(draft: Draft): Activity | undefined {
  const id = draft.queue[0];
  return draft.activities.find((activity) => activity.id === id);
}

export function queueFromPicks(activities: Activity[]): string[] {
  return activities
    .filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'rest' && activity.role !== 'metric')
    .map((activity) => activity.id);
}

export function toggleDay(days: number[], day: number): number[] {
  return days.includes(day) ? days.filter((item) => item !== day) : [...days, day].sort();
}

export function countNoun(count: number, singular: string, plural: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

export function dayLetters(days: number[]): string {
  if (days.length === 7) return 'Todos los días';
  if (days.join() === '1,2,3,4,5') return 'Lunes a viernes';
  if (days.join() === '6,7') return 'Fin de semana';
  return days.map((day) => DAY_SHORT[day]).join(', ');
}

export function lifeSuggestions() {
  return SUGGESTIONS.filter((item) => item.role === 'life');
}
