import { activityFromSuggestion, suggestionByKey, SUGGESTIONS } from '@/app/prototipos/vida/v4/catalog';
import type { Activity, ActivityType, ClockRange, Schedule } from '@/app/prototipos/vida/v4/model';
import { DAY_SHORT } from '@/app/prototipos/vida/v4/model';
import { clockLength, parseClock } from '@/app/prototipos/vida/v4/time';
import type { WeekSlice } from './prototype-life';

export const STORAGE_KEY = 'mk-experiencia-prototype';

export const FREQUENT = ['work', 'study', 'gym', 'commute', 'eat', 'home', 'family', 'leisure'] as const;

export const FREQUENT_LABEL: Record<string, string> = {
  work: 'Trabajo',
  study: 'Estudios',
  gym: 'Gimnasio',
  commute: 'Traslados',
  eat: 'Comidas',
  home: 'Hogar',
  family: 'Familia',
  leisure: 'Tiempo personal',
};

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
  | { kind: 'clock'; days: number[]; start: string; end: string }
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

export function initialAsk(activity: Activity): Ask {
  const schedule = activity.schedule;
  if (schedule.kind === 'weekly_count') {
    return { kind: 'count', times: schedule.times, minutesEach: schedule.minutesEach, suggestion: true };
  }
  if (schedule.kind === 'weekly_hours') {
    return { kind: 'weekly', minutes: schedule.minutes, suggestion: true };
  }
  if (schedule.kind === 'duration') {
    return { kind: 'daily', days: [], minutes: 0, suggestion: true };
  }
  if (activity.type === 'work' || activity.type === 'learning') {
    return { kind: 'clock', days: [], start: '', end: '' };
  }
  if (activity.type === 'transit') return { kind: 'weekly', minutes: 0, suggestion: false };
  if (activity.type === 'food') return { kind: 'daily', days: [], minutes: 0, suggestion: false };
  if (activity.type === 'home') return { kind: 'daily', days: [], minutes: 0, suggestion: false };
  if (activity.type === 'social' || activity.type === 'leisure' || activity.type === 'care') {
    return { kind: 'weekly', minutes: 0, suggestion: false };
  }
  return { kind: 'weekly', minutes: 0, suggestion: false };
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

export function reviewActivitySummary(activity: Activity): string {
  const schedule = activity.schedule;
  if (schedule.kind === 'clock') {
    if (schedule.ranges.length === 0) return 'Horario pendiente';
    const parts = schedule.ranges.map((range) => {
      const daysText =
        range.days.length === 7
          ? activity.role === 'rest'
            ? 'Todas las noches'
            : 'Todos los días'
          : dayLetters(range.days);
      const overnight = range.spansNextDay ? ' (día siguiente)' : '';
      return `${daysText}, ${range.start} a ${range.end}${overnight}`;
    });
    return activity.role === 'rest' ? parts.join('. ') : `Horario fijo: ${parts.join('. ')}`;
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
  return 'Sin configurar';
}

export function buildTimeObservations(
  activities: Activity[],
  report: import('@/app/prototipos/vida/v4/time').TimeReport,
): string[] {
  const obs: string[] = [];
  const rest = activities.find((item) => item.role === 'rest' && item.configured && item.incorporation === 'INCORPORATED');
  if (rest) {
    const slice = report.byActivity[rest.id];
    const mins = (slice?.reserved ?? 0) + (slice?.estimated ?? 0);
    if (mins > 0) {
      const pct = Math.round((mins / (7 * 24 * 60)) * 100);
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      const fmt = m === 0 ? `${h} h` : `${h} h ${m} min`;
      if (pct >= 31 && pct <= 35) {
        obs.push(`El descanso representa ${fmt}, aproximadamente un tercio de tu semana.`);
      } else {
        obs.push(`El descanso ocupa ${fmt}, equivalente al ${pct}% de las 168 horas.`);
      }
    }
  }
  const work = activities.find((item) => item.type === 'work' && item.configured && item.incorporation === 'INCORPORATED');
  if (work) {
    const slice = report.byActivity[work.id];
    const mins = (slice?.reserved ?? 0) + (slice?.estimated ?? 0);
    if (mins > 0) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      const fmt = m === 0 ? `${h} h` : `${h} h ${m} min`;
      const dayCount =
        work.schedule.kind === 'clock'
          ? new Set(work.schedule.ranges.flatMap((r) => r.days)).size
          : work.schedule.kind === 'duration'
            ? work.schedule.days.length
            : 0;
      if (dayCount > 0) {
        obs.push(`${work.name} suma ${fmt} distribuidas en ${dayCount === 1 ? '1 día' : `${dayCount} días`}.`);
      } else {
        obs.push(`${work.name} suma ${fmt} en modalidad flexible.`);
      }
    }
  }
  if (report.estimatedMinutes > 0) {
    const h = Math.floor(report.estimatedMinutes / 60);
    const m = report.estimatedMinutes % 60;
    const fmt = m === 0 ? `${h} h` : `${h} h ${m} min`;
    obs.push(`Tienes ${fmt} en actividades flexibles sin horario fijo.`);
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
