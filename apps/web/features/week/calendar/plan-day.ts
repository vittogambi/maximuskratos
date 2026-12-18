export type DayOccasion = {
  actionId: string;
  days: string[];
  scheduleSource: string;
};

export type DayPlanAction = {
  id: string;
  title: string;
  planId: string;
  planTitle: string;
  active?: boolean;
  doneWhen?: string | null;
  minutesPerOccasion?: number | null;
};

export type DayRecordRef = {
  id: string;
  actionId: string;
  day: string;
  status: string;
  occurrenceKey?: string | null;
  revision?: number | null;
  note: string | null;
};

export type DayActionRow = {
  action: DayPlanAction;
  records: DayRecordRef[];
  flexible: boolean;
};

const UNRELIABLE_SOURCES = new Set(['PAUSE', 'LEGACY_CURRENT']);

export function historicalPlanningReliable(occasions: DayOccasion[] | undefined): boolean {
  if (!occasions) return false;
  return occasions.every((row) => !UNRELIABLE_SOURCES.has(row.scheduleSource));
}

export function actionsForDay(
  actions: DayPlanAction[],
  occasions: DayOccasion[] | undefined,
  records: DayRecordRef[],
  dayIso: string,
): DayActionRow[] {
  const rows: DayActionRow[] = [];
  for (const action of actions) {
    const dayRecords = records.filter((row) => row.actionId === action.id && row.day === dayIso);
    const occasion = (occasions ?? []).find((row) => row.actionId === action.id);
    const reliable = Boolean(occasion && !UNRELIABLE_SOURCES.has(occasion.scheduleSource));
    const scheduled = Boolean(reliable && occasion && occasion.days.includes(dayIso));
    const flexible = Boolean(reliable && occasion && occasion.days.length === 0);
    if (!scheduled && !flexible && dayRecords.length === 0) continue;
    rows.push({ action, records: dayRecords, flexible: flexible && !scheduled });
  }
  return rows;
}

export function executionStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'DONE':
      return 'Realizada';
    case 'PARTIAL':
      return 'Parcial';
    case 'SKIPPED':
      return 'No realizada';
    case 'NOT_APPLICABLE':
      return 'No correspondía';
    case 'PENDING':
      return 'Sin registro';
    default:
      return 'Estado no disponible';
  }
}
