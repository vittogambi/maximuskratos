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
    throw new WeekPlanInputError(field, 'La hora no es válida.');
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
    throw new WeekPlanInputError(field, 'La hora de término no puede ser igual al inicio.');
  }
  const startMin = clockToMinutes(start);
  const endMin = clockToMinutes(end);
  if (spansNextDay === true) {
    if (endMin > startMin) {
      throw new WeekPlanInputError(field, 'Si termina al día siguiente, la hora de término tiene que ser anterior al inicio.');
    }
    return { start, end, spansNextDay: true };
  }
  if (endMin > startMin) return { start, end };
  if (legacy && spansNextDay !== false) return { start, end, spansNextDay: true };
  throw new WeekPlanInputError(field, 'El término es anterior al inicio. Confirma que termina al día siguiente.');
}

function readSpansNextDay(row: Record<string, unknown>, field: string): boolean | undefined {
  if (row.spansNextDay === undefined) return undefined;
  if (typeof row.spansNextDay !== 'boolean') {
    throw new WeekPlanInputError(field, 'La confirmación de término al día siguiente no es válida.');
  }
  return row.spansNextDay;
}

function parseIsoDays(value: unknown, field: string): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new WeekPlanInputError(field, 'Elige al menos un día.');
  }
  const days: number[] = [];
  for (const raw of value) {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > 7) {
      throw new WeekPlanInputError(field, 'Hay un día que no es válido.');
    }
    if (days.includes(raw)) {
      throw new WeekPlanInputError(field, 'No repitas el mismo día.');
    }
    days.push(raw);
  }
  days.sort((a, b) => a - b);
  return days;
}

function parseCommitmentTime(value: unknown, base: string, legacy = false): CommitmentTime {
  if (!value || typeof value !== 'object') {
    throw new WeekPlanInputError(`${base}.time`, 'El horario no es válido.');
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
      throw new WeekPlanInputError(`${base}.time.moment`, 'Elige mañana, tarde o noche.');
    }
    return { kind: 'MOMENT', moment: moment as DayMoment };
  }
  if (kind === 'VARIES') return { kind: 'VARIES' };
  throw new WeekPlanInputError(`${base}.time`, 'El horario no es válido.');
}

export function parseCommitments(value: unknown, mode: ParseMode = {}): Commitment[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) {
    throw new WeekPlanInputError('commitments', 'Los compromisos no son válidos.');
  }
  if (value.length > 20) {
    throw new WeekPlanInputError('commitments', 'Puedes anotar hasta 20 horarios fijos.');
  }
  const ids = new Set<string>();
  const out: Commitment[] = [];
  value.forEach((raw, index) => {
    const base = `commitments[${index}]`;
    if (!raw || typeof raw !== 'object') {
      throw new WeekPlanInputError(base, 'El horario no es válido.');
    }
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${base}.id`, 'El identificador no es válido.');
    }
    if (ids.has(id)) {
      throw new WeekPlanInputError(`${base}.id`, 'Hay identificadores repetidos.');
    }
    ids.add(id);
    const kind = row.kind;
    if (typeof kind !== 'string' || !COMMITMENT_KINDS.has(kind)) {
      throw new WeekPlanInputError(`${base}.kind`, 'El tipo no es válido.');
    }
    const label = row.label;
    if (typeof label !== 'string' || label.length < 1 || label.length > 80) {
      throw new WeekPlanInputError(`${base}.label`, 'El nombre debe tener entre 1 y 80 caracteres.');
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
    throw new WeekPlanInputError(base, 'Las excepciones del compromiso no son válidas.');
  }
  if (value.length > 7) {
    throw new WeekPlanInputError(base, 'Solo puedes definir una excepción por día de la semana.');
  }
  const seenDays = new Set<number>();
  const out: CommitmentException[] = [];
  value.forEach((raw, idx) => {
    const field = `${base}[${idx}]`;
    if (!raw || typeof raw !== 'object') {
      throw new WeekPlanInputError(field, 'La excepción no es válida.');
    }
    const ex = raw as Record<string, unknown>;
    const day = ex.day;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) {
      throw new WeekPlanInputError(`${field}.day`, 'El día de la excepción no es válido.');
    }
    if (seenDays.has(day)) {
      throw new WeekPlanInputError(`${field}.day`, 'No repitas excepciones para el mismo día.');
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
          throw new WeekPlanInputError(`${field}.label`, 'El nombre debe tener entre 1 y 80 caracteres.');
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
    throw new WeekPlanInputError(`${field}.kind`, 'El tipo de excepción no es válido.');
  });
  out.sort((a, b) => a.day - b.day);
  return out;
}

export function parseRest(value: unknown, mode: ParseMode = {}): RestPayload | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object') {
    throw new WeekPlanInputError('rest', 'El descanso no es válido.');
  }
  const row = value as Record<string, unknown>;
  const status = row.status;
  if (status === 'SKIPPED') return { status: 'SKIPPED' };
  if (status !== 'ANSWERED') {
    throw new WeekPlanInputError('rest.status', 'El descanso no es válido.');
  }
  const windowsRaw = row.windows;
  if (!Array.isArray(windowsRaw) || windowsRaw.length === 0) {
    throw new WeekPlanInputError('rest.windows', 'Agrega al menos una ventana de descanso.');
  }
  if (windowsRaw.length > 10) {
    throw new WeekPlanInputError('rest.windows', 'Puedes anotar hasta 10 ventanas de descanso.');
  }
  const out: RestWindow[] = [];
  windowsRaw.forEach((raw, index) => {
    const base = `rest.windows[${index}]`;
    if (!raw || typeof raw !== 'object') {
      throw new WeekPlanInputError(base, 'La ventana no es válida.');
    }
    const w = raw as Record<string, unknown>;
    const id = w.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${base}.id`, 'El identificador no es válido.');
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
    throw new WeekPlanConfirmError('INVALID_REVIEW_TIME', 'reviewTime', 'La hora de revisión debe tener formato HH:MM.');
  }
  return value.trim();
}

export function parseReviewDurationMin(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 5 || n > 120) {
    throw new WeekPlanConfirmError('INVALID_REVIEW_DURATION', 'reviewDurationMin', 'La duración de revisión debe estar entre 5 y 120 minutos.');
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

export function parseReviewOn(value: unknown, weekStart: string): string {
  if (typeof value !== 'string' || !isIsoDate(value)) {
    throw new WeekPlanConfirmError('INVALID_REVIEW_ON', 'reviewOn', 'La fecha de revisión no es válida.');
  }
  const sunday = weekEndSunday(weekStart);
  const latest = addIsoDays(sunday, 28);
  if (value < weekStart || value > latest) {
    throw new WeekPlanConfirmError('INVALID_REVIEW_ON', 'reviewOn', 'La fecha de revisión debe estar dentro del rango permitido.');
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
      'Para sumar acciones nuevas, entra a la revisión del plan. Aquí solo puedes ubicar las que ya tiene.',
    );
  }

  if (creatingPlan) {
    if (!territory) {
      throw new WeekPlanConfirmError('MISSING_TERRITORY', 'territory', 'Elige un ámbito para el plan.');
    }
    const outcome = payload.result?.outcome?.trim() ?? '';
    if (!outcome) {
      throw new WeekPlanConfirmError('MISSING_OUTCOME', 'result.outcome', 'Escribe qué resultado quieres de esta prioridad.');
    }
    payload.newActions.forEach((row, index) => {
      const base = `newActions[${index}]`;
      if (!row.doneWhen?.trim()) {
        throw new WeekPlanConfirmError('MISSING_DONE_WHEN', `${base}.doneWhen`, 'Cada acción nueva necesita un criterio de hecho.');
      }
      if (!row.frequency) {
        throw new WeekPlanConfirmError('MISSING_FREQUENCY', `${base}.frequency`, 'Cada acción nueva necesita una frecuencia.');
      }
    });
  }

  if (newPriority && !creatingPlan && payload.newActions.length === 0) {
    throw new WeekPlanConfirmError('NEW_PRIORITY_WITHOUT_ACTIONS', 'newPriority', 'Si cambias de prioridad, confirma al menos una acción nueva.');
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
    throw new WeekPlanInputError(base, 'El horario no es válido.');
  }
  const row = value as Record<string, unknown>;
  const kind = row.kind;
  if (kind === 'AT') {
    return { kind: 'AT', start: parseClock(row.start, `${base}.start`) };
  }
  if (kind === 'MOMENT') {
    const moment = row.moment;
    if (typeof moment !== 'string' || !MOMENTS.has(moment)) {
      throw new WeekPlanInputError(`${base}.moment`, 'Elige mañana, tarde o noche.');
    }
    return { kind: 'MOMENT', moment: moment as DayMoment };
  }
  if (kind === 'ANY') return { kind: 'ANY' };
  throw new WeekPlanInputError(base, 'El horario no es válido.');
}

export function parsePlacements(value: unknown, base: string): Placement[] {
  if (!Array.isArray(value)) {
    throw new WeekPlanInputError(base, 'Las ubicaciones no son válidas.');
  }
  const ids = new Set<string>();
  const out: Placement[] = [];
  value.forEach((raw, index) => {
    const field = `${base}[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(field, 'La ubicación no es válida.');
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${field}.id`, 'El identificador no es válido.');
    }
    if (ids.has(id)) throw new WeekPlanInputError(`${field}.id`, 'Hay identificadores repetidos.');
    ids.add(id);
    const day = row.day;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) {
      throw new WeekPlanInputError(`${field}.day`, 'Hay un día que no es válido.');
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
  if (!value || typeof value !== 'object') throw new WeekPlanInputError('focus', 'El foco no es válido.');
  const row = value as Record<string, unknown>;
  let area: FocusArea | null = null;
  if (row.area !== null && row.area !== undefined) {
    if (typeof row.area !== 'string' || !FOCUS_AREAS.has(row.area)) {
      throw new WeekPlanInputError('focus.area', 'El área no es válida.');
    }
    area = row.area as FocusArea;
  }
  let note: string | null = null;
  if (row.note !== null && row.note !== undefined) {
    if (typeof row.note !== 'string' || row.note.length > 200) {
      throw new WeekPlanInputError('focus.note', 'La nota debe tener hasta 200 caracteres.');
    }
    note = row.note.length ? row.note : null;
  }
  return { area, note };
}

export function parseResult(value: unknown): WeekPlanPayload['result'] {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError('result', 'El resultado no es válido.');
  const row = value as Record<string, unknown>;
  const recognitionUnsure = row.recognitionUnsure === true;
  let outcome: string | null = null;
  if (row.outcome !== null && row.outcome !== undefined) {
    if (typeof row.outcome !== 'string' || row.outcome.length > 300) {
      throw new WeekPlanInputError('result.outcome', 'El resultado debe tener hasta 300 caracteres.');
    }
    outcome = row.outcome.length ? row.outcome : null;
  }
  let recognition: string | null = null;
  if (!recognitionUnsure && row.recognition !== null && row.recognition !== undefined) {
    if (typeof row.recognition !== 'string' || row.recognition.length > 300) {
      throw new WeekPlanInputError('result.recognition', 'La señal debe tener hasta 300 caracteres.');
    }
    recognition = row.recognition.length ? row.recognition : null;
  }
  return { outcome, recognition, recognitionUnsure };
}

function parseFrequency(value: unknown, base: string): NewActionFrequency {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(base, 'La frecuencia no es válida.');
  const row = value as Record<string, unknown>;
  if (row.kind === 'ONCE') return { kind: 'ONCE' };
  if (row.kind === 'WEEKLY') {
    const n = row.occasionsPerWeek;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 21) {
      throw new WeekPlanInputError(`${base}.occasionsPerWeek`, 'La frecuencia semanal no es válida.');
    }
    return { kind: 'WEEKLY', occasionsPerWeek: n };
  }
  throw new WeekPlanInputError(base, 'La frecuencia no es válida.');
}

export function parseNewActions(value: unknown): NewAction[] {
  if (!Array.isArray(value)) throw new WeekPlanInputError('newActions', 'Las acciones no son válidas.');
  if (value.length > MAX_NEW_ACTIONS) {
    throw new WeekPlanInputError('newActions', `Puedes anotar hasta ${MAX_NEW_ACTIONS} acciones nuevas.`);
  }
  const keys = new Set<string>();
  const out: NewAction[] = [];
  value.forEach((raw, index) => {
    const base = `newActions[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(base, 'La acción no es válida.');
    const row = raw as Record<string, unknown>;
    const key = row.key;
    if (typeof key !== 'string' || key.length < 1 || key.length > 40) {
      throw new WeekPlanInputError(`${base}.key`, 'El identificador no es válido.');
    }
    if (keys.has(key)) throw new WeekPlanInputError(`${base}.key`, 'Hay identificadores repetidos.');
    keys.add(key);
    const title = row.title;
    if (typeof title !== 'string' || title.length < 1 || title.length > 180) {
      throw new WeekPlanInputError(`${base}.title`, 'El título debe tener entre 1 y 180 caracteres.');
    }
    let doneWhen: string | null = null;
    if (row.doneWhen !== null && row.doneWhen !== undefined) {
      if (typeof row.doneWhen !== 'string' || row.doneWhen.length > 500) {
        throw new WeekPlanInputError(`${base}.doneWhen`, 'El criterio no es válido.');
      }
      doneWhen = row.doneWhen.length ? row.doneWhen : null;
    }
    const frequency = parseFrequency(row.frequency, `${base}.frequency`);
    let minutesPerOccasion: number | null = null;
    if (row.minutesPerOccasion !== null && row.minutesPerOccasion !== undefined) {
      const m = row.minutesPerOccasion;
      if (typeof m !== 'number' || !Number.isInteger(m) || m < 1 || m > 600) {
        throw new WeekPlanInputError(`${base}.minutesPerOccasion`, 'La duración no es válida.');
      }
      minutesPerOccasion = m;
    }
    const placements = parsePlacements(row.placements, `${base}.placements`);
    const cap = placementCap(frequency);
    if (placements.length > cap) {
      throw new WeekPlanInputError(`${base}.placements`, 'Hay más ubicaciones que ocasiones para esta acción.');
    }
    out.push({ key, title, doneWhen, frequency, minutesPerOccasion, placements });
  });
  return out;
}

export function parseReferencesShape(value: unknown): Omit<ActionReference, 'contractDigest'>[] {
  if (!Array.isArray(value)) throw new WeekPlanInputError('references', 'Las referencias no son válidas.');
  if (value.length > MAX_REFERENCES) {
    throw new WeekPlanInputError('references', `Puedes ubicar hasta ${MAX_REFERENCES} acciones.`);
  }
  const ids = new Set<string>();
  const out: Omit<ActionReference, 'contractDigest'>[] = [];
  value.forEach((raw, index) => {
    const base = `references[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(base, 'La referencia no es válida.');
    const row = raw as Record<string, unknown>;
    const actionId = row.actionId;
    if (typeof actionId !== 'string' || actionId.length < 1 || actionId.length > 40) {
      throw new WeekPlanInputError(`${base}.actionId`, 'La acción no es válida.');
    }
    if (ids.has(actionId)) throw new WeekPlanInputError(`${base}.actionId`, 'Hay acciones repetidas.');
    ids.add(actionId);
    const placements = parsePlacements(row.placements, `${base}.placements`);
    out.push({ actionId, placements });
  });
  return out;
}

function parseActionRef(value: unknown, field: string): ActionRef {
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(field, 'La referencia no es válida.');
  const row = value as Record<string, unknown>;
  if (row.kind === 'NEW') {
    const key = row.key;
    if (typeof key !== 'string' || key.length < 1 || key.length > 40) {
      throw new WeekPlanInputError(`${field}.key`, 'La referencia no es válida.');
    }
    return { kind: 'NEW', key };
  }
  if (row.kind === 'EXISTING') {
    const actionId = row.actionId;
    if (typeof actionId !== 'string' || actionId.length < 1 || actionId.length > 40) {
      throw new WeekPlanInputError(`${field}.actionId`, 'La referencia no es válida.');
    }
    return { kind: 'EXISTING', actionId };
  }
  throw new WeekPlanInputError(field, 'La referencia no es válida.');
}

function parseSpaceReservedTime(value: unknown, base: string, legacy = false): SpaceReservedTime {
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(base, 'El horario no es válido.');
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
      throw new WeekPlanInputError(`${base}.moment`, 'Elige mañana, tarde o noche.');
    }
    return { kind: 'MOMENT', moment: moment as DayMoment };
  }
  throw new WeekPlanInputError(base, 'El horario no es válido.');
}

function parseSpaceAnswer(value: unknown, field: string, legacy = false): SpaceAnswer {
  if (!value || typeof value !== 'object') throw new WeekPlanInputError(field, 'La respuesta no es válida.');
  const row = value as Record<string, unknown>;
  const kind = row.kind;
  if (kind === 'NOT_NOW') return { kind: 'NOT_NOW' };
  if (kind === 'COVERED') {
    return { kind: 'COVERED', by: parseActionRef(row.by, `${field}.by`) };
  }
  if (kind === 'RESERVED') {
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${field}.id`, 'El identificador no es válido.');
    }
    const label = row.label;
    if (typeof label !== 'string' || label.length < 1 || label.length > 80) {
      throw new WeekPlanInputError(`${field}.label`, 'El nombre debe tener entre 1 y 80 caracteres.');
    }
    const days = parseIsoDaysLoose(row.days, `${field}.days`);
    const time = parseSpaceReservedTime(row.time, `${field}.time`, legacy);
    return { kind: 'RESERVED', id, label, days, time };
  }
  throw new WeekPlanInputError(field, 'La respuesta no es válida.');
}

export function parseSpaces(value: unknown, mode: ParseMode = {}): WeekPlanPayload['spaces'] {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new WeekPlanInputError('spaces', 'Los espacios no son válidos.');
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
  if (!Array.isArray(value)) throw new WeekPlanInputError('obstacles', 'Los obstáculos no son válidos.');
  if (value.length > MAX_OBSTACLES) {
    throw new WeekPlanInputError('obstacles', `Puedes anotar hasta ${MAX_OBSTACLES} obstáculos.`);
  }
  const ids = new Set<string>();
  const out: WeekObstacle[] = [];
  value.forEach((raw, index) => {
    const base = `obstacles[${index}]`;
    if (!raw || typeof raw !== 'object') throw new WeekPlanInputError(base, 'El obstáculo no es válido.');
    const row = raw as Record<string, unknown>;
    const id = row.id;
    if (typeof id !== 'string' || id.length < 1 || id.length > 40) {
      throw new WeekPlanInputError(`${base}.id`, 'El identificador no es válido.');
    }
    if (ids.has(id)) throw new WeekPlanInputError(`${base}.id`, 'Hay identificadores repetidos.');
    ids.add(id);
    const obstacle = row.obstacle;
    if (typeof obstacle !== 'string' || obstacle.length < 1 || obstacle.length > 300) {
      throw new WeekPlanInputError(`${base}.obstacle`, 'El obstáculo debe tener entre 1 y 300 caracteres.');
    }
    let alternative: string | null = null;
    if (row.alternative !== null && row.alternative !== undefined) {
      if (typeof row.alternative !== 'string' || row.alternative.length > 300) {
        throw new WeekPlanInputError(`${base}.alternative`, 'La alternativa debe tener hasta 300 caracteres.');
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
        throw new WeekPlanInputError(field, 'La acción referenciada ya no está en el borrador.');
      }
      return;
    }
    if (!existingIds.has(ref.actionId)) {
      throw new WeekPlanInputError(field, 'La acción referenciada ya no está en el borrador.');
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
