const TZ = 'America/Santiago';

export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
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
