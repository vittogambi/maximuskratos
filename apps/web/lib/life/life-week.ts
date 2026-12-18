const TZ = 'America/Santiago';

export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function civilMonday(raw: string | null): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [year, month, day] = raw.split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return mondayOf(raw);
}

export function exactWeekOffset(fromMonday: string, toMonday: string): number {
  const from = Date.parse(`${fromMonday}T00:00:00Z`);
  const to = Date.parse(`${toMonday}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / (7 * 86_400_000));
}

export function mondayOf(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addIsoDays(iso, offset);
}

export function weekdayFromIso(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export function isoFromWeekday(weekStart: string, weekday: number): string {
  return addIsoDays(weekStart, weekday - 1);
}

const WEEKDAY_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const;
const MONTH_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

function civilParts(iso: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Weekday and calendar day taken from the civil date, not from a UTC instant of local midnight. */
export function longCivilDay(iso: string): string {
  const parts = civilParts(iso);
  if (!parts) return iso;
  const weekday = WEEKDAY_LONG[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return `${weekday} ${parts.day} de ${MONTH_LONG[parts.month - 1]}`;
}

/** Compact range of a Monday-start week, for example 7–13 dic. */
export function shortWeekRange(weekStart: string): string {
  const parts = civilParts(weekStart);
  if (!parts) return weekStart;
  const endIso = addIsoDays(weekStart, 6);
  const end = civilParts(endIso);
  if (!end) return weekStart;
  if (parts.month === end.month) return `${parts.day}–${end.day} ${MONTH_SHORT[parts.month - 1]}`;
  return `${parts.day} ${MONTH_SHORT[parts.month - 1]}–${end.day} ${MONTH_SHORT[end.month - 1]}`;
}

export function santiagoToday(clock = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(clock);
}

export function lifeErrorCopy(code: string | undefined, fallback: string): string {
  if (code === 'DAY_NOT_ALLOWED') return 'Ese día no está entre los permitidos para esta actividad.';
  if (code === 'NONEXISTENT_TIME') return 'Esa hora no existe ese día por el cambio de hora.';
  if (code === 'AMBIGUOUS_TIME') return 'Esa hora ocurre dos veces ese día. Elige otro horario.';
  if (code === 'DAY_NOT_PLACEABLE') return 'Ese día ya pasó o la actividad todavía no existía.';
  if (code === 'FUTURE_WEEK') return 'Esta fase no materializa semanas futuras.';
  if (code === 'PAST_WEEK') return 'No se edita una semana pasada.';
  if (code === 'FOUNDATION_REQUIRED') return 'Completa la fundación de tu semana para entrar.';
  if (code === 'NOT_PERSISTED') return 'Esa sesión no está materializada. No se puede editar una lectura virtual.';
  return fallback;
}
