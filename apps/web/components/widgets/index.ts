import type { CalendarPayload } from '@/lib/journey-api';
import type { WeekCadenceDay } from './WeeklyPulseWidget';

export { WeeklyPulseWidget } from './WeeklyPulseWidget';
export type { WeeklyPulseWidgetProps, WeekCadenceDay } from './WeeklyPulseWidget';
export { TodayCommitmentWidget } from './TodayCommitmentWidget';
export { DiagnosticCoverageWidget } from './DiagnosticCoverageWidget';
export type { DiagnosticCoverageWidgetProps } from './DiagnosticCoverageWidget';
export { PersonalReadingWidget } from './PersonalReadingWidget';
export type { PersonalReadingWidgetProps, DeclaredEvidenceItem } from './PersonalReadingWidget';
export { ActivePlanWidget } from './ActivePlanWidget';
export type { ActivePlanWidgetProps } from './ActivePlanWidget';
export { ReviewSummaryWidget } from './ReviewSummaryWidget';
export type { ReviewSummaryWidgetProps, ReviewSummaryEntry } from './ReviewSummaryWidget';
export { WeeklyHistoryWidget, summarizeClosedWeeks } from './WeeklyHistoryWidget';
export type { WeeklyHistoryWidgetProps, ClosedWeekInput, ClosedWeekSummary } from './WeeklyHistoryWidget';
export { ContinuityCard } from './ContinuityCard';
export type { ContinuityCardProps } from './ContinuityCard';
export { MasterProfileWidget } from './MasterProfileWidget';
export type { MasterProfileWidgetProps } from './MasterProfileWidget';
export { OrganizationHistoryWidget } from './OrganizationHistoryWidget';
export type { OrganizationHistoryWidgetProps } from './OrganizationHistoryWidget';
export type { TodayCommitmentWidgetProps } from './TodayCommitmentWidget';

const SHORT_DAYS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'] as const;
const LONG_DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const;

function parseCivil(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addCivilDays(iso: string, offset: number): string {
  const date = parseCivil(iso);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/**
 * Derives a real 7-day cadence strip from CalendarPayload using the domain's civil date convention.
 * Distinguishes done, skipped, today, planned, and rest days without fabricating data.
 */
export function buildCalendarWeekCadence(calendar: CalendarPayload | null): WeekCadenceDay[] | undefined {
  if (!calendar?.weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(calendar.weekStart)) return undefined;
  const activePlans = calendar.plans.filter(
    (p) => p.status === 'ACTIVE' && (p.stage ?? 'ACTIVE') !== 'PAUSED' && (p.stage ?? 'ACTIVE') !== 'CLOSED',
  );
  if (activePlans.length === 0) return undefined;

  const activeActions = activePlans.flatMap((p) =>
    p.actions.filter((a) => a.active !== false && !a.pausedAt),
  );
  if (activeActions.length === 0) return undefined;

  const doneDays = new Set(calendar.records.filter((r) => r.status === 'DONE').map((r) => r.day));
  const skippedDays = new Set(calendar.records.filter((r) => r.status === 'SKIPPED').map((r) => r.day));
  const scheduledWeekdays = new Set(
    activeActions.map((a) => a.weekday).filter((w): w is number => typeof w === 'number'),
  );
  const hasFlexible = activeActions.some((a) => a.weekday == null);

  return Array.from({ length: 7 }, (_, index) => {
    const day = addCivilDays(calendar.weekStart, index);
    const parsed = parseCivil(day);
    const utcDay = parsed.getUTCDay();
    const dayNum = parsed.getUTCDate();
    const isoWeekday = utcDay === 0 ? 7 : utcDay;
    const isToday = day === calendar.today;
    const isDone = doneDays.has(day);
    const isSkipped = !isDone && skippedDays.has(day);
    const isPlanned = scheduledWeekdays.has(isoWeekday) || (hasFlexible && isToday);

    const state: WeekCadenceDay['state'] = isDone
      ? 'done'
      : isSkipped
        ? 'skipped'
        : isToday
          ? 'today'
          : isPlanned
            ? 'planned'
            : 'rest';

    const stateText =
      state === 'done'
        ? 'hecha'
        : state === 'skipped'
          ? 'omitida'
          : state === 'today'
            ? 'hoy'
            : state === 'planned'
              ? 'prevista'
              : 'sin acciones previstas';

    return {
      day,
      short: SHORT_DAYS[utcDay],
      state,
      isToday,
      label: `${LONG_DAYS[utcDay]} ${dayNum}: ${isToday && state !== 'today' ? `hoy, ${stateText}` : stateText}`,
    };
  });
}
