import { createHash } from 'node:crypto';
import { addIsoDays, isIsoDate, isMonday } from '../civil-date';
import { isoWeekdayFromDay, weekEndSunday, weekStartForDay } from '../civil-week';

export const WEEK_PLAN_VERSION = 'semana-organizada@2';
export const WEEK_PLAN_VERSION_V1 = 'semana-organizada@1';
export const WEEK_PLAN_STATUS_DRAFT = 'DRAFT';
export const WEEK_PLAN_STATUS_CONFIRMED = 'CONFIRMED';
export const TIMEZONE = 'America/Santiago';

export const MAX_NEW_ACTIONS = 6;
export const MAX_REFERENCES = 12;
export const MAX_OBSTACLES = 3;

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const COMMITMENT_KINDS = new Set(['WORK', 'STUDY', 'COMMUTE', 'CARE', 'OTHER']);
const MOMENTS = new Set(['MORNING', 'AFTERNOON', 'EVENING']);
const FOCUS_AREAS = new Set(['REST_BODY', 'TASKS', 'RELATIONSHIPS', 'MONEY', 'PERSONAL_SPACE']);

export type CommitmentKind = 'WORK' | 'STUDY' | 'COMMUTE' | 'CARE' | 'OTHER';
export type DayMoment = 'MORNING' | 'AFTERNOON' | 'EVENING';

export type CommitmentTime =
  | { kind: 'AT'; start: string; end: string; spansNextDay?: boolean }
  | { kind: 'MOMENT'; moment: DayMoment }
  | { kind: 'VARIES' };

export type CommitmentException =
  | { day: number; kind: 'SKIP' }
  | { day: number; kind: 'OVERRIDE'; label?: string; time?: CommitmentTime };

export type Commitment = {
  id: string;
  kind: CommitmentKind;
  label: string;
  days: number[];
  time: CommitmentTime;
  exceptions?: CommitmentException[];
};

export type RestWindow = {
  id: string;
  days: number[];
  sleep: string;
  wake: string;
  /** Explicit overnight continuation. Absent on a same-day window. */
  spansNextDay?: boolean;
};

export type RestPayload =
  | { status: 'SKIPPED' }
  | { status: 'ANSWERED'; windows: RestWindow[] };

export type FocusArea = 'REST_BODY' | 'TASKS' | 'RELATIONSHIPS' | 'MONEY' | 'PERSONAL_SPACE';

export type ActionRef = { kind: 'NEW'; key: string } | { kind: 'EXISTING'; actionId: string };

export type PlacementTime =
  | { kind: 'AT'; start: string }
  | { kind: 'MOMENT'; moment: DayMoment }
  | { kind: 'ANY' };

export type Placement = { id: string; day: number; time: PlacementTime };

export type NewActionFrequency =
  | { kind: 'WEEKLY'; occasionsPerWeek: number }
  | { kind: 'ONCE' }
  | null;

export type NewAction = {
  key: string;
  title: string;
  doneWhen: string | null;
  frequency: NewActionFrequency;
  minutesPerOccasion: number | null;
  placements: Placement[];
};

export type ActionReference = { actionId: string; placements: Placement[]; contractDigest: string };

export type SpaceReservedTime =
  | { kind: 'AT'; start: string; end: string; spansNextDay?: boolean }
  | { kind: 'MOMENT'; moment: DayMoment };

export type SpaceAnswer =
  | { kind: 'COVERED'; by: ActionRef }
  | { kind: 'RESERVED'; id: string; label: string; days: number[]; time: SpaceReservedTime }
  | { kind: 'NOT_NOW' };

export type WeekObstacle = {
  id: string;
  obstacle: string;
  alternative: string | null;
  appliesTo: ActionRef | null;
};

export type PlanTerritory = 'MENTALIDAD' | 'FINANZAS' | 'RELACIONES' | 'SALUD_FISICA';

export const PLAN_TERRITORIES: readonly PlanTerritory[] = ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA'];

export type WeekPlanPayload = {
  commitments: Commitment[] | null;
  rest: RestPayload | null;
  focus: { area: FocusArea | null; note: string | null } | null;
  result: { outcome: string | null; recognition: string | null; recognitionUnsure: boolean } | null;
  newActions: NewAction[];
  references: ActionReference[];
  spaces: { relationship: SpaceAnswer | null; personal: SpaceAnswer | null } | null;
  obstacles: WeekObstacle[];
  reviewAt?: string | null;
  /** Optional HH:MM clock time for the weekly review block. Never invented on legacy weeks. */
  reviewTime?: string | null;
  /** Optional duration in minutes (5..120) when reviewTime is set. */
  reviewDurationMin?: number | null;
};

export class WeekPlanInputError extends Error {
  readonly code = 'WEEK_PLAN_INVALID' as const;
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'WeekPlanInputError';
  }
}

export function emptyPayload(): WeekPlanPayload {
  return {
    commitments: null,
    rest: null,
    focus: null,
    result: null,
    newActions: [],
    references: [],
    spaces: null,
    obstacles: [],
  };
}

export function parseClock(value: unknown, field: string): string {
  if (typeof value !== 'string' || !CLOCK_RE.test(value)) {
    throw new WeekPlanInputError(field, 'Introduce una hora válida, por ejemplo 09:30.');
  }
  return value;
}

export type ParseMode = { legacy?: boolean };

function clockToMinutes(value: string): number {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

/**
 * Same-day when end is later. Overnight only with spansNextDay, or on legacy
 * reads where the stored end is earlier and the flag was not yet written.
 * Equal clocks are never a full day. An earlier end without confirmation is rejected.
 */
export function resolveStoredRange(
  start: string,
  end: string,
  spansNextDay: boolean | undefined,
  legacy: boolean,
  field: string,
): { start: string; end: string; spansNextDay?: true } {
  if (start === end) {
    throw new WeekPlanInputError(field, 'Elige una hora de fin distinta de la hora de inicio.');
  }
  const startMin = clockToMinutes(start);
  const endMin = clockToMinutes(end);
  if (spansNextDay === true) {
    if (endMin > startMin) {
      throw new WeekPlanInputError(field, 'Para terminar al día siguiente, elige una hora de fin anterior a la de inicio o desmarca «Termina al día siguiente».');
    }
    return { start, end, spansNextDay: true };
  }
  if (endMin > startMin) return { start, end };
  if (legacy && spansNextDay !== false) return { start, end, spansNextDay: true };
  throw new WeekPlanInputError(field, 'La hora de fin es anterior a la de inicio. Indica si termina al día siguiente.');
}

function readSpansNextDay(row: Record<string, unknown>, field: string): boolean | undefined {
  if (row.spansNextDay === undefined) return undefined;
  if (typeof row.spansNextDay !== 'boolean') {
    throw new WeekPlanInputError(field, 'Revisa si el horario termina el mismo día o al día siguiente.');
  }
  return row.spansNextDay;
}

function parseIsoDays(value: unknown, field: string): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new WeekPlanInputError(field, 'Selecciona al menos un día.');
  }
  const days: number[] = [];
  for (const raw of value) {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > 7) {
      throw new WeekPlanInputError(field, 'Revisa los días seleccionados.');
    }
    if (days.includes(raw)) {
      throw new WeekPlanInputError(field, 'Selecciona cada día una sola vez.');
    }
    days.push(raw);
  }
  days.sort((a, b) => a - b);
  return days;
}

function parseCommitmentTime(value: unknown, base: string, legacy = false): CommitmentTime {
  if (!value || typeof value !== 'object') {
    throw new WeekPlanInputError(`${base}.time`, 'Revisa el horario o elige otra opción de tiempo.');
  }
  const row = value as Record<string, unknown>;
  const kind = row.kind;
  if (kind === 'AT') {
    const start = parseClock(row.start, `${base}.time.start`);
    const end = parseClock(row.end, `${base}.time.end`);
    const spansNextDay = readSpansNextDay(row, `${base}.time.spansNextDay`);
    const range = resolveStoredRange(start, end, spansNextDay, legacy, `${base}.time.end`);
    return { kind: 'AT', ...range };
  }
  if (kind === 'MOMENT') {
    const moment = row.moment;
    if (typeof moment !== 'string' || !MOMENTS.has(moment)) {
      throw new WeekPlanInputError(`${base}.time.moment`, 'Elige un momento del día: mañana, tarde o noche.');
    }
    return { kind: 'MOMENT', moment: moment as DayMoment };
  }
  if (kind === 'VARIES') return { kind: 'VARIES' };
  throw new WeekPlanInputError(`${base}.time`, 'Revisa el horario o elige otra opción de tiempo.');
}

export function parseCommitments(value: unknown, mode: ParseMode = {}): Commitment[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) {
    throw new WeekPlanInputError('commitments', 'No pudimos guardar tus compromisos. Revisa la lista e inténtalo de nuevo.');
  }
  if (value.length > 20) {
    throw new WeekPlanInputError('commitments', 'Puedes añadir hasta 20 compromisos.');
  }
  const ids = new Set<string>();
  const out: Commitment[] = [];
  value.forEach((raw, index) => {
    const base = `commitments[${index}]`;
    if (!raw || typeof raw !== 'object') {
      throw new WeekPlanInputError(base, 'Revisa el horario o elige otra opción de tiempo.');
    }
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${base}.id`, 'No pudimos procesar este elemento. Intenta volver a seleccionarlo.');
    }
    if (ids.has(id)) {
      throw new WeekPlanInputError(`${base}.id`, 'No pudimos guardar la selección. Revisa si hay elementos duplicados e inténtalo de nuevo.');
    }
    ids.add(id);
    const kind = row.kind;
    if (typeof kind !== 'string' || !COMMITMENT_KINDS.has(kind)) {
      throw new WeekPlanInputError(`${base}.kind`, 'Elige una categoría para este compromiso.');
    }
    const label = row.label;
    if (typeof label !== 'string' || label.length < 1 || label.length > 80) {
      throw new WeekPlanInputError(`${base}.label`, 'Escribe un nombre de hasta 80 caracteres.');
    }
    const days = parseIsoDays(row.days, `${base}.days`);
    const time = parseCommitmentTime(row.time, base, mode.legacy === true);
    const exceptions = parseCommitmentExceptions(row.exceptions, `${base}.exceptions`, mode.legacy === true);
    out.push({
      id,
      kind: kind as CommitmentKind,
      label,
      days,
      time,
      ...(exceptions && exceptions.length > 0 ? { exceptions } : {}),
    });
  });
  return out;
}

function parseCommitmentExceptions(value: unknown, base: string, legacy = false): CommitmentException[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    throw new WeekPlanInputError(base, 'Revisa los cambios de horario que has indicado para este compromiso.');
  }
  if (value.length > 7) {
    throw new WeekPlanInputError(base, 'Puedes indicar un cambio por cada día de la semana.');
  }
  const seenDays = new Set<number>();
  const out: CommitmentException[] = [];
  value.forEach((raw, idx) => {
    const field = `${base}[${idx}]`;
    if (!raw || typeof raw !== 'object') {
      throw new WeekPlanInputError(field, 'Revisa el cambio que quieres hacer ese día.');
    }
    const ex = raw as Record<string, unknown>;
    const day = ex.day;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) {
      throw new WeekPlanInputError(`${field}.day`, 'Elige el día en el que quieres hacer el cambio.');
    }
    if (seenDays.has(day)) {
      throw new WeekPlanInputError(`${field}.day`, 'Ya has indicado un cambio para ese día. Edita ese cambio en lugar de añadir otro.');
    }
    seenDays.add(day);
    if (ex.kind === 'SKIP') {
      out.push({ day, kind: 'SKIP' });
      return;
    }
    if (ex.kind === 'OVERRIDE') {
      let label: string | undefined;
      if (ex.label !== undefined) {
        if (typeof ex.label !== 'string' || ex.label.trim().length < 1 || ex.label.length > 80) {
          throw new WeekPlanInputError(`${field}.label`, 'Escribe un nombre de hasta 80 caracteres.');
        }
        label = ex.label.trim();
      }
      const time = ex.time !== undefined ? parseCommitmentTime(ex.time, field, legacy) : undefined;
      out.push({
        day,
        kind: 'OVERRIDE',
        ...(label !== undefined ? { label } : {}),
        ...(time !== undefined ? { time } : {}),
      });
      return;
    }
    throw new WeekPlanInputError(`${field}.kind`, 'Indica si ese día quieres omitir el compromiso o modificarlo.');
  });
  out.sort((a, b) => a.day - b.day);
  return out;
}

export function parseRest(value: unknown, mode: ParseMode = {}): RestPayload | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object') {
    throw new WeekPlanInputError('rest', 'Revisa cómo has configurado tu descanso.');
  }
  const row = value as Record<string, unknown>;
  const status = row.status;
  if (status === 'SKIPPED') return { status: 'SKIPPED' };
  if (status !== 'ANSWERED') {
    throw new WeekPlanInputError('rest.status', 'Revisa cómo has configurado tu descanso.');
  }
  const windowsRaw = row.windows;
  if (!Array.isArray(windowsRaw) || windowsRaw.length === 0) {
    throw new WeekPlanInputError('rest.windows', 'Añade al menos un horario de descanso.');
  }
  if (windowsRaw.length > 10) {
    throw new WeekPlanInputError('rest.windows', 'Puedes añadir hasta 10 horarios de descanso.');
  }
  const out: RestWindow[] = [];
  windowsRaw.forEach((raw, index) => {
    const base = `rest.windows[${index}]`;
    if (!raw || typeof raw !== 'object') {
      throw new WeekPlanInputError(base, 'Revisa este horario de descanso.');
    }
    const w = raw as Record<string, unknown>;
    const id = w.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${base}.id`, 'No pudimos procesar este elemento. Intenta volver a seleccionarlo.');
    }
    const days = parseIsoDays(w.days, `${base}.days`);
    const sleep = parseClock(w.sleep, `${base}.sleep`);
    const wake = parseClock(w.wake, `${base}.wake`);
    const spansNextDay = readSpansNextDay(w, `${base}.spansNextDay`);
    const range = resolveStoredRange(sleep, wake, spansNextDay, mode.legacy === true, `${base}.wake`);
    out.push({ id, days, sleep: range.start, wake: range.end, ...(range.spansNextDay ? { spansNextDay: true as const } : {}) });
  });
  return { status: 'ANSWERED', windows: out };
}

export function weekBounds(today: string): { currentWeekStart: string; nextWeekStart: string; allowedWeekStarts: string[] } {
  const currentWeekStart = weekStartForDay(today);
  const nextWeekStart = addIsoDays(currentWeekStart, 7);
  return { currentWeekStart, nextWeekStart, allowedWeekStarts: [currentWeekStart, nextWeekStart] };
}

export function suggestedWeekStart(today: string, draftWeekStart: string | null, draftStale: boolean): string {
  if (draftWeekStart && !draftStale) return draftWeekStart;
  const { currentWeekStart, nextWeekStart } = weekBounds(today);
  const weekday = isoWeekdayFromDay(today);
  if (weekday === 6 || weekday === 7) return nextWeekStart;
  return currentWeekStart;
}

export type WeekStartViolation =
  | { code: 'INVALID_WEEK_START' }
  | { code: 'WEEK_PASSED'; currentWeekStart: string }
  | { code: 'WEEK_TOO_FAR' };

export function validateWeekStart(weekStart: string, today: string): WeekStartViolation | null {
  if (!isIsoDate(weekStart) || !isMonday(weekStart)) {
    return { code: 'INVALID_WEEK_START' };
  }
  const { currentWeekStart, nextWeekStart } = weekBounds(today);
  if (weekStart < currentWeekStart) {
    return { code: 'WEEK_PASSED', currentWeekStart };
  }
  if (weekStart > nextWeekStart) {
    return { code: 'WEEK_TOO_FAR' };
  }
  return null;
}

export function isPayload(value: unknown): value is WeekPlanPayload {
  if (!value || typeof value !== 'object') return false;
  const row = value as WeekPlanPayload;
  return (
    (row.commitments === null || Array.isArray(row.commitments)) &&
    (row.rest === null || (typeof row.rest === 'object' && row.rest !== null)) &&
    Array.isArray(row.newActions ?? []) &&
    Array.isArray(row.references ?? []) &&
    Array.isArray(row.obstacles ?? [])
  );
}

export type WeekPlanPatch = {
  commitments?: Commitment[] | null;
  rest?: RestPayload | null;
  focus?: WeekPlanPayload['focus'];
  result?: WeekPlanPayload['result'];
  newActions?: NewAction[];
  references?: ActionReference[];
  spaces?: WeekPlanPayload['spaces'];
  obstacles?: WeekObstacle[];
  reviewAt?: string | null;
  reviewTime?: string | null;
  reviewDurationMin?: number | null;
};

export function mergePayload(existing: WeekPlanPayload, patch: WeekPlanPatch): WeekPlanPayload {
  return {
    commitments: patch.commitments !== undefined ? patch.commitments : existing.commitments,
    rest: patch.rest !== undefined ? patch.rest : existing.rest,
    focus: patch.focus !== undefined ? patch.focus : existing.focus,
    result: patch.result !== undefined ? patch.result : existing.result,
    newActions: patch.newActions !== undefined ? patch.newActions : existing.newActions,
    references: patch.references !== undefined ? patch.references : existing.references,
    spaces: patch.spaces !== undefined ? patch.spaces : existing.spaces,
    obstacles: patch.obstacles !== undefined ? patch.obstacles : existing.obstacles,
    reviewAt: patch.reviewAt !== undefined ? patch.reviewAt : existing.reviewAt,
    reviewTime: patch.reviewTime !== undefined ? patch.reviewTime : existing.reviewTime,
    reviewDurationMin: patch.reviewDurationMin !== undefined ? patch.reviewDurationMin : existing.reviewDurationMin,
  };
}

export function parseReviewTime(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !CLOCK_RE.test(value.trim())) {
    throw new WeekPlanConfirmError('INVALID_REVIEW_TIME', 'reviewTime', 'Introduce la hora a la que quieres revisar tu semana, por ejemplo 18:30.');
  }
  return value.trim();
}

export function parseReviewDurationMin(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 5 || n > 120) {
    throw new WeekPlanConfirmError('INVALID_REVIEW_DURATION', 'reviewDurationMin', 'Elige entre 5 minutos y 2 horas para tu revisión.');
  }
  return n;
}

export function suggestTerritory(area: FocusArea | null | undefined): PlanTerritory | null {
  if (!area) return null;
  const map: Record<FocusArea, PlanTerritory> = {
    REST_BODY: 'SALUD_FISICA',
    TASKS: 'MENTALIDAD',
    RELATIONSHIPS: 'RELACIONES',
    MONEY: 'FINANZAS',
    PERSONAL_SPACE: 'MENTALIDAD',
  };
  return map[area] ?? null;
}

export function parsePlanTerritory(value: unknown): PlanTerritory | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !PLAN_TERRITORIES.includes(value as PlanTerritory)) return null;
  return value as PlanTerritory;
}

const REVIEW_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function formatReviewDate(iso: string, withYear: boolean): string {
  const [year, month, day] = iso.split('-');
  const name = REVIEW_MONTHS[Number(month) - 1] ?? month;
  const base = `${Number(day)} de ${name}`;
  return withYear ? `${base} de ${year}` : base;
}

export function parseReviewOn(value: unknown, weekStart: string): string {
  if (typeof value !== 'string' || !isIsoDate(value)) {
    throw new WeekPlanConfirmError('INVALID_REVIEW_ON', 'reviewOn', 'Elige una fecha válida para tu revisión.');
  }
  const sunday = weekEndSunday(weekStart);
  const latest = addIsoDays(sunday, 28);
  if (value < weekStart || value > latest) {
    const withYear = weekStart.slice(0, 4) !== latest.slice(0, 4);
    throw new WeekPlanConfirmError(
      'INVALID_REVIEW_ON',
      'reviewOn',
      `Elige una fecha entre el ${formatReviewDate(weekStart, withYear)} y el ${formatReviewDate(latest, withYear)}.`,
    );
  }
  return value;
}

export function defaultReviewOn(weekStart: string): string {
  return weekEndSunday(weekStart);
}

export class WeekPlanConfirmError extends Error {
  constructor(
    readonly code: string,
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'WeekPlanConfirmError';
  }
}

export type AssertConfirmableInput = {
  payload: WeekPlanPayload;
  weekStart: string;
  territory: PlanTerritory | null;
  reviewOn: string;
  continuePlanId: string | null;
  newPriority: boolean;
};

export function assertConfirmable(input: AssertConfirmableInput): void {
  const { payload, territory, continuePlanId, newPriority } = input;
  const creatingPlan = payload.newActions.length > 0 && !continuePlanId;

  if (payload.newActions.length > 0 && continuePlanId) {
    throw new WeekPlanConfirmError(
      'CONTINUE_WITH_NEW_ACTIONS',
      'actions',
      'Para añadir acciones a este plan, usa su revisión. Desde aquí puedes organizar las acciones que ya tienes.',
    );
  }

  if (creatingPlan) {
    if (!territory) {
      throw new WeekPlanConfirmError('MISSING_TERRITORY', 'territory', 'Elige el ámbito de este cambio.');
    }
    const outcome = payload.result?.outcome?.trim() ?? '';
    if (!outcome) {
      throw new WeekPlanConfirmError('MISSING_OUTCOME', 'result.outcome', 'Escribe qué quieres conseguir con este cambio.');
    }
    payload.newActions.forEach((row, index) => {
      const base = `newActions[${index}]`;
      if (!row.doneWhen?.trim()) {
        throw new WeekPlanConfirmError('MISSING_DONE_WHEN', `${base}.doneWhen`, 'Indica cómo sabrás que has realizado esta acción.');
      }
      if (!row.frequency) {
        throw new WeekPlanConfirmError('MISSING_FREQUENCY', `${base}.frequency`, 'Elige con qué frecuencia quieres realizar esta acción.');
      }
    });
  }

  if (newPriority && !creatingPlan && payload.newActions.length === 0) {
    throw new WeekPlanConfirmError('NEW_PRIORITY_WITHOUT_ACTIONS', 'newPriority', 'Para confirmar una nueva prioridad, añade al menos una acción.');
  }
}

function stableValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stableValue);
  const keys = Object.keys(value as Record<string, unknown>).sort();
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    out[key] = stableValue((value as Record<string, unknown>)[key]);
  }
  return out;
}

export function confirmContentHash(input: {
  weekStart: string;
  payload: WeekPlanPayload;
  territory: string | null;
  reviewOn: string;
  continuePlanId: string | null;
}): string {
  const body = stableValue({
    weekStart: input.weekStart,
    payload: input.payload,
    territory: input.territory,
    reviewOn: input.reviewOn,
    continuePlanId: input.continuePlanId,
  });
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

function parseIsoDaysLoose(value: unknown, field: string): number[] {
  return parseIsoDays(value, field);
}

function parsePlacementTime(value: unknown, base: string): PlacementTime {
  if (!value || typeof value !== 'object') {
    throw new WeekPlanInputError(base, 'Revisa el horario o elige otra opción de tiempo.');
  }
  const row = value as Record<string, unknown>;
  const kind = row.kind;
  if (kind === 'AT') {
    return { kind: 'AT', start: parseClock(row.start, `${base}.start`) };
  }
  if (kind === 'MOMENT') {
    const moment = row.moment;
    if (typeof moment !== 'string' || !MOMENTS.has(moment)) {
      throw new WeekPlanInputError(`${base}.moment`, 'Elige un momento del día: mañana, tarde o noche.');
    }
    return { kind: 'MOMENT', moment: moment as DayMoment };
  }
  if (kind === 'ANY') return { kind: 'ANY' };
  throw new WeekPlanInputError(base, 'Revisa el horario o elige otra opción de tiempo.');
}

export function parsePlacements(value: unknown, base: string): Placement[] {
  if (!Array.isArray(value)) {
    throw new WeekPlanInputError(base, 'No pudimos guardar los horarios de tus sesiones. Revisa la programación.');
  }
  const ids = new Set<string>();
  const out: Placement[] = [];
  value.forEach((raw, index) => {
    const field = `${base}[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(field, 'Revisa el día y la hora que elegiste para esta sesión.');
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${field}.id`, 'No pudimos procesar este elemento. Intenta volver a seleccionarlo.');
    }
    if (ids.has(id)) throw new WeekPlanInputError(`${field}.id`, 'No pudimos guardar la selección. Revisa si hay elementos duplicados e inténtalo de nuevo.');
    ids.add(id);
    const day = row.day;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) {
      throw new WeekPlanInputError(`${field}.day`, 'Revisa los días seleccionados.');
    }
    const time = parsePlacementTime(row.time, `${field}.time`);
    out.push({ id, day, time });
  });
  return out;
}

function placementCap(frequency: NewActionFrequency): number {
  if (frequency?.kind === 'WEEKLY') return frequency.occasionsPerWeek;
  if (frequency?.kind === 'ONCE') return 1;
  return 7;
}

export function parseFocus(value: unknown): WeekPlanPayload['focus'] {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError('focus', 'Revisa la prioridad que has elegido para tu semana.');
  const row = value as Record<string, unknown>;
  let area: FocusArea | null = null;
  if (row.area !== null && row.area !== undefined) {
    if (typeof row.area !== 'string' || !FOCUS_AREAS.has(row.area)) {
      throw new WeekPlanInputError('focus.area', 'Elige un ámbito disponible.');
    }
    area = row.area as FocusArea;
  }
  let note: string | null = null;
  if (row.note !== null && row.note !== undefined) {
    if (typeof row.note !== 'string' || row.note.length > 200) {
      throw new WeekPlanInputError('focus.note', 'Puedes escribir hasta 200 caracteres en esta nota.');
    }
    note = row.note.length ? row.note : null;
  }
  return { area, note };
}

export function parseResult(value: unknown): WeekPlanPayload['result'] {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError('result', 'Revisa qué quieres conseguir esta semana.');
  const row = value as Record<string, unknown>;
  const recognitionUnsure = row.recognitionUnsure === true;
  let outcome: string | null = null;
  if (row.outcome !== null && row.outcome !== undefined) {
    if (typeof row.outcome !== 'string' || row.outcome.length > 300) {
      throw new WeekPlanInputError('result.outcome', 'Describe qué quieres conseguir en hasta 300 caracteres.');
    }
    outcome = row.outcome.length ? row.outcome : null;
  }
  let recognition: string | null = null;
  if (!recognitionUnsure && row.recognition !== null && row.recognition !== undefined) {
    if (typeof row.recognition !== 'string' || row.recognition.length > 300) {
      throw new WeekPlanInputError('result.recognition', 'Describe cómo reconocerás el resultado en hasta 300 caracteres.');
    }
    recognition = row.recognition.length ? row.recognition : null;
  }
  return { outcome, recognition, recognitionUnsure };
}

function parseFrequency(value: unknown, base: string): NewActionFrequency {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(base, 'Elige si quieres realizar esta acción una vez o varias veces por semana.');
  const row = value as Record<string, unknown>;
  if (row.kind === 'ONCE') return { kind: 'ONCE' };
  if (row.kind === 'WEEKLY') {
    const n = row.occasionsPerWeek;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 21) {
      throw new WeekPlanInputError(`${base}.occasionsPerWeek`, 'Elige entre 1 y 21 veces por semana.');
    }
    return { kind: 'WEEKLY', occasionsPerWeek: n };
  }
  throw new WeekPlanInputError(base, 'Elige si quieres realizar esta acción una vez o varias veces por semana.');
}

export function parseNewActions(value: unknown): NewAction[] {
  if (!Array.isArray(value)) throw new WeekPlanInputError('newActions', 'No pudimos guardar tus acciones. Revisa la lista e inténtalo de nuevo.');
  if (value.length > MAX_NEW_ACTIONS) {
    throw new WeekPlanInputError('newActions', `Puedes añadir hasta ${MAX_NEW_ACTIONS} acciones nuevas.`);
  }
  const keys = new Set<string>();
  const out: NewAction[] = [];
  value.forEach((raw, index) => {
    const base = `newActions[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(base, 'Revisa esta acción antes de continuar.');
    const row = raw as Record<string, unknown>;
    const key = row.key;
    if (typeof key !== 'string' || key.length < 1 || key.length > 40) {
      throw new WeekPlanInputError(`${base}.key`, 'No pudimos procesar este elemento. Intenta volver a seleccionarlo.');
    }
    if (keys.has(key)) throw new WeekPlanInputError(`${base}.key`, 'No pudimos guardar la selección. Revisa si hay elementos duplicados e inténtalo de nuevo.');
    keys.add(key);
    const title = row.title;
    if (typeof title !== 'string' || title.length < 1 || title.length > 180) {
      throw new WeekPlanInputError(`${base}.title`, 'Escribe un nombre para la acción, de hasta 180 caracteres.');
    }
    let doneWhen: string | null = null;
    if (row.doneWhen !== null && row.doneWhen !== undefined) {
      if (typeof row.doneWhen !== 'string' || row.doneWhen.length > 500) {
        throw new WeekPlanInputError(`${base}.doneWhen`, 'Describe cómo sabrás que realizaste la acción, en hasta 500 caracteres.');
      }
      doneWhen = row.doneWhen.length ? row.doneWhen : null;
    }
    const frequency = parseFrequency(row.frequency, `${base}.frequency`);
    let minutesPerOccasion: number | null = null;
    if (row.minutesPerOccasion !== null && row.minutesPerOccasion !== undefined) {
      const m = row.minutesPerOccasion;
      if (typeof m !== 'number' || !Number.isInteger(m) || m < 1 || m > 600) {
        throw new WeekPlanInputError(`${base}.minutesPerOccasion`, 'Indica una duración de entre 1 minuto y 10 horas.');
      }
      minutesPerOccasion = m;
    }
    const placements = parsePlacements(row.placements, `${base}.placements`);
    const cap = placementCap(frequency);
    if (placements.length > cap) {
      throw new WeekPlanInputError(`${base}.placements`, 'Has programado más sesiones de las que corresponden a esta acción. Ajusta la frecuencia o quita una sesión.');
    }
    out.push({ key, title, doneWhen, frequency, minutesPerOccasion, placements });
  });
  return out;
}

export function parseReferencesShape(value: unknown): Omit<ActionReference, 'contractDigest'>[] {
  if (!Array.isArray(value)) throw new WeekPlanInputError('references', 'No pudimos guardar las acciones elegidas. Revisa la lista e inténtalo de nuevo.');
  if (value.length > MAX_REFERENCES) {
    throw new WeekPlanInputError('references', `Puedes organizar hasta ${MAX_REFERENCES} acciones.`);
  }
  const ids = new Set<string>();
  const out: Omit<ActionReference, 'contractDigest'>[] = [];
  value.forEach((raw, index) => {
    const base = `references[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(base, 'Revisa la acción que elegiste.');
    const row = raw as Record<string, unknown>;
    const actionId = row.actionId;
    if (typeof actionId !== 'string' || actionId.length < 1 || actionId.length > 40) {
      throw new WeekPlanInputError(`${base}.actionId`, 'Revisa esta acción antes de continuar.');
    }
    if (ids.has(actionId)) throw new WeekPlanInputError(`${base}.actionId`, 'Esta acción ya está añadida. Organiza sus sesiones desde la misma acción.');
    ids.add(actionId);
    const placements = parsePlacements(row.placements, `${base}.placements`);
    out.push({ actionId, placements });
  });
  return out;
}

function parseActionRef(value: unknown, field: string): ActionRef {
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(field, 'Revisa la acción que elegiste.');
  const row = value as Record<string, unknown>;
  if (row.kind === 'NEW') {
    const key = row.key;
    if (typeof key !== 'string' || key.length < 1 || key.length > 40) {
      throw new WeekPlanInputError(`${field}.key`, 'Revisa la acción que elegiste.');
    }
    return { kind: 'NEW', key };
  }
  if (row.kind === 'EXISTING') {
    const actionId = row.actionId;
    if (typeof actionId !== 'string' || actionId.length < 1 || actionId.length > 40) {
      throw new WeekPlanInputError(`${field}.actionId`, 'Revisa la acción que elegiste.');
    }
    return { kind: 'EXISTING', actionId };
  }
  throw new WeekPlanInputError(field, 'Revisa la acción que elegiste.');
}

function parseSpaceReservedTime(value: unknown, base: string, legacy = false): SpaceReservedTime {
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(base, 'Revisa el horario o elige otra opción de tiempo.');
  const row = value as Record<string, unknown>;
  if (row.kind === 'AT') {
    const start = parseClock(row.start, `${base}.start`);
    const end = parseClock(row.end, `${base}.end`);
    const spansNextDay = readSpansNextDay(row, `${base}.spansNextDay`);
    const range = resolveStoredRange(start, end, spansNextDay, legacy, `${base}.end`);
    return { kind: 'AT', ...range };
  }
  if (row.kind === 'MOMENT') {
    const moment = row.moment;
    if (typeof moment !== 'string' || !MOMENTS.has(moment)) {
      throw new WeekPlanInputError(`${base}.moment`, 'Elige un momento del día: mañana, tarde o noche.');
    }
    return { kind: 'MOMENT', moment: moment as DayMoment };
  }
  throw new WeekPlanInputError(base, 'Revisa el horario o elige otra opción de tiempo.');
}

function parseSpaceAnswer(value: unknown, field: string, legacy = false): SpaceAnswer {
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(field, 'Revisa la opción que elegiste.');
  const row = value as Record<string, unknown>;
  const kind = row.kind;
  if (kind === 'NOT_NOW') return { kind: 'NOT_NOW' };
  if (kind === 'COVERED') {
    return { kind: 'COVERED', by: parseActionRef(row.by, `${field}.by`) };
  }
  if (kind === 'RESERVED') {
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${field}.id`, 'No pudimos procesar este elemento. Intenta volver a seleccionarlo.');
    }
    const label = row.label;
    if (typeof label !== 'string' || label.length < 1 || label.length > 80) {
      throw new WeekPlanInputError(`${field}.label`, 'Escribe un nombre de hasta 80 caracteres.');
    }
    const days = parseIsoDaysLoose(row.days, `${field}.days`);
    const time = parseSpaceReservedTime(row.time, `${field}.time`, legacy);
    return { kind: 'RESERVED', id, label, days, time };
  }
  throw new WeekPlanInputError(field, 'Revisa la opción que elegiste.');
}

export function parseSpaces(value: unknown, mode: ParseMode = {}): WeekPlanPayload['spaces'] {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError('spaces', 'Revisa los espacios personales y de relaciones que has definido.');
  const row = value as Record<string, unknown>;
  const relationship =
    row.relationship === null || row.relationship === undefined
      ? null
      : parseSpaceAnswer(row.relationship, 'spaces.relationship', mode.legacy === true);
  const personal =
    row.personal === null || row.personal === undefined
      ? null
      : parseSpaceAnswer(row.personal, 'spaces.personal', mode.legacy === true);
  return { relationship, personal };
}

export function parseWeekObstacles(value: unknown): WeekObstacle[] {
  if (!Array.isArray(value)) throw new WeekPlanInputError('obstacles', 'No pudimos guardar los obstáculos. Revisa la lista e inténtalo de nuevo.');
  if (value.length > MAX_OBSTACLES) {
    throw new WeekPlanInputError('obstacles', `Puedes anotar hasta ${MAX_OBSTACLES} posibles obstáculos.`);
  }
  const ids = new Set<string>();
  const out: WeekObstacle[] = [];
  value.forEach((raw, index) => {
    const base = `obstacles[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(base, 'Revisa este posible obstáculo.');
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${base}.id`, 'No pudimos procesar este elemento. Intenta volver a seleccionarlo.');
    }
    if (ids.has(id)) throw new WeekPlanInputError(`${base}.id`, 'No pudimos guardar la selección. Revisa si hay elementos duplicados e inténtalo de nuevo.');
    ids.add(id);
    const obstacle = row.obstacle;
    if (typeof obstacle !== 'string' || obstacle.length < 1 || obstacle.length > 300) {
      throw new WeekPlanInputError(`${base}.obstacle`, 'Describe qué podría dificultar tu plan, en hasta 300 caracteres.');
    }
    let alternative: string | null = null;
    if (row.alternative !== null && row.alternative !== undefined) {
      if (typeof row.alternative !== 'string' || row.alternative.length > 300) {
        throw new WeekPlanInputError(`${base}.alternative`, 'Describe qué podrías hacer en ese caso, en hasta 300 caracteres.');
      }
      alternative = row.alternative.length ? row.alternative : null;
    }
    let appliesTo: ActionRef | null = null;
    if (row.appliesTo !== null && row.appliesTo !== undefined) {
      appliesTo = parseActionRef(row.appliesTo, `${base}.appliesTo`);
    }
    out.push({ id, obstacle, alternative, appliesTo });
  });
  return out;
}

export function assertCrossRefs(payload: WeekPlanPayload): void {
  const newKeys = new Set(payload.newActions.map((row) => row.key));
  const existingIds = new Set(payload.references.map((row) => row.actionId));
  const resolve = (ref: ActionRef, field: string) => {
    if (ref.kind === 'NEW') {
      if (!newKeys.has(ref.key)) {
        throw new WeekPlanInputError(field, 'La acción que habías elegido ya no forma parte de este borrador. Elige otra.');
      }
      return;
    }
    if (!existingIds.has(ref.actionId)) {
      throw new WeekPlanInputError(field, 'La acción que habías elegido ya no forma parte de este borrador. Elige otra.');
    }
  };
  for (const obs of payload.obstacles) {
    if (obs.appliesTo) resolve(obs.appliesTo, `obstacles.${obs.id}.appliesTo`);
  }
  if (payload.spaces) {
    for (const slot of ['relationship', 'personal'] as const) {
      const answer = payload.spaces[slot];
      if (answer?.kind === 'COVERED') resolve(answer.by, `spaces.${slot}.by`);
    }
  }
}

function safeParse<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function readPayload(raw: unknown, storedVersion: string): WeekPlanPayload {
  if (!raw || typeof raw !== 'object') return emptyPayload();
  const row = raw as Record<string, unknown>;
  const commitments =
    row.commitments === undefined
      ? null
      : safeParse(() => (row.commitments === null ? null : parseCommitments(row.commitments, { legacy: true })), null);
  const rest = row.rest === undefined ? null : safeParse(() => (row.rest === null ? null : parseRest(row.rest, { legacy: true })), null);

  if (storedVersion === WEEK_PLAN_VERSION_V1) {
    return { ...emptyPayload(), commitments, rest };
  }

  const focus = row.focus === undefined ? null : safeParse(() => parseFocus(row.focus), null);
  const result = row.result === undefined ? null : safeParse(() => parseResult(row.result), null);
  const newActions = safeParse(() => parseNewActions(row.newActions ?? []), []);
  const references: ActionReference[] = safeParse(() => {
    const list = Array.isArray(row.references) ? row.references : [];
    return list.map((item) => {
      const shaped = parseReferencesShape([item])[0]!;
      const digest =
        item && typeof item === 'object' && typeof (item as Record<string, unknown>).contractDigest === 'string'
          ? ((item as Record<string, unknown>).contractDigest as string)
          : '';
      return { ...shaped, contractDigest: digest };
    });
  }, []);
  const spaces = row.spaces === undefined ? null : safeParse(() => parseSpaces(row.spaces, { legacy: true }), null);
  const obstacles = safeParse(() => parseWeekObstacles(row.obstacles ?? []), []);
  const reviewAtRaw = row.reviewAt;
  const reviewAt =
    reviewAtRaw === undefined
      ? undefined
      : reviewAtRaw === null
        ? null
        : typeof reviewAtRaw === 'string' && isIsoDate(reviewAtRaw)
          ? reviewAtRaw.slice(0, 10)
          : undefined;
  const reviewTimeRaw = row.reviewTime;
  const reviewTime =
    reviewTimeRaw === undefined
      ? undefined
      : typeof reviewTimeRaw === 'string' && CLOCK_RE.test(reviewTimeRaw.trim())
        ? reviewTimeRaw.trim()
        : null;
  const reviewDurationRaw = row.reviewDurationMin;
  const reviewDurationMin =
    reviewDurationRaw === undefined
      ? undefined
      : typeof reviewDurationRaw === 'number' && Number.isInteger(reviewDurationRaw) && reviewDurationRaw >= 5 && reviewDurationRaw <= 120
        ? reviewDurationRaw
        : null;
  return {
    commitments,
    rest,
    focus,
    result,
    newActions,
    references,
    spaces,
    obstacles,
    ...(reviewAt !== undefined ? { reviewAt } : {}),
    ...(reviewTime !== undefined ? { reviewTime } : {}),
    ...(reviewDurationMin !== undefined ? { reviewDurationMin } : {}),
  };
}
