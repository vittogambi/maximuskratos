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
const WEEKDAY_COMPACT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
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

/** Compact civil day for operational sheets, for example Sáb 26 dic. */
export function compactCivilDay(iso: string): string {
  const parts = civilParts(iso);
  if (!parts) return iso;
  const weekday = WEEKDAY_COMPACT[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
  return `${weekday} ${parts.day} ${MONTH_SHORT[parts.month - 1]}`;
}

/** Date and clock range once, with an overnight mark taken from session data. */
export function glanceWhenLabel(
  iso: string,
  start?: string | null,
  end?: string | null,
  spansNextDay = false,
): string {
  const day = compactCivilDay(iso);
  if (!start) return day;
  if (!end) return `${day} · ${start}`;
  const overnight = spansNextDay || (end !== '24:00' && end <= start);
  return overnight ? `${day} · ${start}–${end} (+1 día)` : `${day} · ${start}–${end}`;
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

export function santiagoNowMinutes(clock = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(clock);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

/** Compact range for the Semana toolbar, aligned with common calendar apps (single year, no “de”). */
export function weekToolbarRangeLabel(weekStart: string, weekEnd: string, todayIso: string): string {
  const start = civilParts(weekStart);
  const end = civilParts(weekEnd);
  const today = civilParts(todayIso);
  if (!start || !end) return weekStart;
  const todayYear = today?.year;
  const sep = '-';
  const sameMonth = start.month === end.month && start.year === end.year;
  const sameYear = start.year === end.year;

  const yearSuffix = (year: number) => (todayYear != null && year === todayYear ? '' : ` ${year}`);

  if (!sameYear) {
    const startYearToken = todayYear != null && start.year === todayYear ? '' : ` ${start.year}`;
    const endYearToken = yearSuffix(end.year);
    return `${start.day} ${MONTH_SHORT[start.month - 1]}${startYearToken} ${sep} ${end.day} ${MONTH_SHORT[end.month - 1]}${endYearToken}`.trim();
  }

  if (sameMonth) {
    return `${start.day}${sep}${end.day} ${MONTH_SHORT[start.month - 1]}${yearSuffix(start.year)}`.trim();
  }

  return `${start.day} ${MONTH_SHORT[start.month - 1]} ${sep} ${end.day} ${MONTH_SHORT[end.month - 1]}${yearSuffix(start.year)}`.trim();
}

export function civilRangeLabel(startIso: string, endIso: string, todayIso: string): string {
  const start = civilParts(startIso);
  const end = civilParts(endIso);
  const today = civilParts(todayIso);
  if (!start || !end) return startIso;
  const currentYear = today?.year ?? start.year;
  const sameYear = start.year === end.year;
  const inCurrentYear = start.year === currentYear && end.year === currentYear;
  if (startIso === endIso) {
    return inCurrentYear ? `${start.day} de ${MONTH_LONG[start.month - 1]}` : `${start.day} ${MONTH_SHORT[start.month - 1]} ${start.year}`;
  }
  if (!sameYear) {
    return `${start.day} ${MONTH_SHORT[start.month - 1]} ${start.year}–${end.day} ${MONTH_SHORT[end.month - 1]} ${end.year}`;
  }
  if (!inCurrentYear) {
    return start.month === end.month
      ? `${start.day}–${end.day} ${MONTH_SHORT[start.month - 1]} ${start.year}`
      : `${start.day} ${MONTH_SHORT[start.month - 1]}–${end.day} ${MONTH_SHORT[end.month - 1]} ${end.year}`;
  }
  if (start.month === end.month) return `${start.day}–${end.day} de ${MONTH_LONG[start.month - 1]}`;
  return `${start.day} de ${MONTH_LONG[start.month - 1]}–${end.day} de ${MONTH_LONG[end.month - 1]}`;
}

export function lifeErrorCopy(code: string | undefined, fallback: string): string {
  if (code === 'DAY_NOT_ALLOWED') return 'Ese día no está entre los permitidos para esta actividad.';
  if (code === 'NONEXISTENT_TIME') return 'Esa hora no existe ese día por el cambio de hora.';
  if (code === 'AMBIGUOUS_TIME') return 'Esa hora ocurre dos veces ese día. Elige otro horario.';
  if (code === 'DAY_NOT_PLACEABLE') {
    if (fallback && fallback !== 'No se pudo guardar.') return fallback;
    return 'Esa sesión no se puede agendar ese día.';
  }
  if (code === 'FUTURE_WEEK') return 'Todavía no puedes aplicar tu rutina a una semana futura.';
  if (code === 'PAST_WEEK') return 'Esta semana ya pasó. No se puede modificar.';
  if (code === 'FOUNDATION_REQUIRED') return 'Configura tu rutina para empezar.';
  if (code === 'NOT_PERSISTED') return 'Aplica tu rutina a esta semana para cambiar esta sesión.';
  if (code === 'CONFLICT_REVISION') return 'Esta sesión cambió en otra pestaña o dispositivo. Tus cambios siguen aquí, sin guardar.';
  if (code === 'DURATION_INVALID') return 'Indica una duración antes de elegir una hora.';
  if (code === 'VALIDATION') return 'Esta sesión está protegida.';
  return fallback;
}
