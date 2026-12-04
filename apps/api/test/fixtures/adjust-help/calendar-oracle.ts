/**
 * Fechas efectivas escritas a mano.
 * Regla de producto, en palabras: el cambio no entra durante la semana revisada
 * ni en un lunes ya pasado. Si hoy es lunes, ese lunes cuenta. Si no, el lunes
 * siguiente. De ese lunes y del lunes posterior a la semana revisada, se usa el más tardío.
 *
 * Este archivo no importa reviewAppliesFrom ni civil-week.
 * Noviembre 2026: lunes 2, 9, 16, 23 y 30.
 */

export type CalendarEntry = {
  id: string;
  today: string;
  todayWeekday: 'MON' | 'WED' | 'FRI' | 'SUN';
  todayWeekStart: string;
  reviewedWeek: string;
  appliesFrom: string;
  reviewedIsCurrent: boolean;
  note: string;
};

export const CALENDAR_ORACLE: readonly CalendarEntry[] = [
  {
    id: 'FRI_PREV',
    today: '2026-11-20',
    todayWeekday: 'FRI',
    todayWeekStart: '2026-11-16',
    reviewedWeek: '2026-11-09',
    appliesFrom: '2026-11-23',
    reviewedIsCurrent: false,
    note: 'Viernes 20. El lunes siguiente es 23. El lunes posterior al 9 es 16. Entra el 23.',
  },
  {
    id: 'FRI_CUR',
    today: '2026-11-20',
    todayWeekday: 'FRI',
    todayWeekStart: '2026-11-16',
    reviewedWeek: '2026-11-16',
    appliesFrom: '2026-11-23',
    reviewedIsCurrent: true,
    note: 'Viernes 20, semana revisada todavía abierta. El lunes posterior a esa semana ya es 23.',
  },
  {
    id: 'MON_BOUNDARY',
    today: '2026-11-16',
    todayWeekday: 'MON',
    todayWeekStart: '2026-11-16',
    reviewedWeek: '2026-11-09',
    appliesFrom: '2026-11-16',
    reviewedIsCurrent: false,
    note: 'Hoy es lunes. Ese lunes cuenta. Coincide con el lunes posterior a la semana del 9.',
  },
  {
    id: 'MON_LATE',
    today: '2026-11-23',
    todayWeekday: 'MON',
    todayWeekStart: '2026-11-23',
    reviewedWeek: '2026-11-09',
    appliesFrom: '2026-11-23',
    reviewedIsCurrent: false,
    note: 'Lunes 23, revisión atrasada. El 16 ya pasó. Entra el 23, no un lunes anterior.',
  },
  {
    id: 'SUN_PREV',
    today: '2026-11-22',
    todayWeekday: 'SUN',
    todayWeekStart: '2026-11-16',
    reviewedWeek: '2026-11-09',
    appliesFrom: '2026-11-23',
    reviewedIsCurrent: false,
    note: 'Domingo 22. El lunes siguiente es 23, posterior al lunes 16 que sigue a la semana revisada.',
  },
  {
    id: 'WED_CUR',
    today: '2026-11-11',
    todayWeekday: 'WED',
    todayWeekStart: '2026-11-09',
    reviewedWeek: '2026-11-09',
    appliesFrom: '2026-11-16',
    reviewedIsCurrent: true,
    note: 'Miércoles 11, semana en curso. El lunes siguiente y el lunes posterior a la semana revisada son el 16.',
  },
  {
    id: 'WED_PREV',
    today: '2026-11-18',
    todayWeekday: 'WED',
    todayWeekStart: '2026-11-16',
    reviewedWeek: '2026-11-09',
    appliesFrom: '2026-11-23',
    reviewedIsCurrent: false,
    note: 'Miércoles 18. El lunes siguiente es 23. El lunes posterior al 9 es 16. Entra el 23.',
  },
];

export function calendarById(id: string): CalendarEntry {
  const found = CALENDAR_ORACLE.find((row) => row.id === id);
  if (!found) throw new Error(`Fecha sin oráculo escrito: ${id}`);
  return found;
}
