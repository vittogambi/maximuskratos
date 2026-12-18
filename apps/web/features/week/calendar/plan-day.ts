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
  planStage?: string | null;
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
  paused: boolean;
};

export type PastEmptyNotice = {
  message: string;
  dayAriaSuffix: string;
} | null;

const UNRELIABLE_SOURCES = new Set(['PAUSE', 'LEGACY_CURRENT']);

export function earliestRoutineEffectiveFrom(
  activities: { archivedAt?: string | null; policy?: { effectiveFrom?: string | null } | null }[] | undefined,
): string | null {
  if (!activities || activities.length === 0) return null;
  const activeDates = activities
    .filter((row) => !row.archivedAt && row.policy?.effectiveFrom)
    .map((row) => row.policy!.effectiveFrom!.slice(0, 10))
    .filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso));
  const pool =
    activeDates.length > 0
      ? activeDates
      : activities
          .map((row) => row.policy?.effectiveFrom?.slice(0, 10) ?? '')
          .filter((iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso));
  if (pool.length === 0) return null;
  return pool.reduce((min, iso) => (iso < min ? iso : min));
}

export function pastEmptyWeekNotice(input: {
  todayIso: string;
  absent: boolean;
  routineEffectiveFrom: string | null;
  emptyDayIsos: string[];
}): PastEmptyNotice {
  const pastEmpty = input.emptyDayIsos.filter((iso) => Boolean(iso && input.todayIso && iso < input.todayIso));
  if (pastEmpty.length === 0) return null;
  const effectiveFrom = input.routineEffectiveFrom;
  const hasBeforeRoutine = Boolean(effectiveFrom && pastEmpty.some((iso) => iso < effectiveFrom));
  const hasUnappliedAfterRoutine = Boolean(
    input.absent && pastEmpty.some((iso) => !effectiveFrom || iso >= effectiveFrom),
  );
  if (hasBeforeRoutine && hasUnappliedAfterRoutine) {
    return {
      message:
        'Los días anteriores al inicio de tu rutina no tienen planificación guardada y esta semana aún no se ha aplicado.',
      dayAriaSuffix: ', sin sesiones previstas',
    };
  }
  if (hasBeforeRoutine) {
    return {
      message: 'Los días anteriores al inicio de tu rutina no tienen planificación guardada.',
      dayAriaSuffix: ', sin planificación guardada',
    };
  }
  if (hasUnappliedAfterRoutine) {
    return {
      message: 'Esta semana aún no se ha aplicado. Los días anteriores a hoy no muestran sesiones previstas.',
      dayAriaSuffix: ', sin sesiones previstas',
    };
  }
  return null;
}

export function emptyDayMessage(input: {
  dayIso: string;
  dayLabelLower: string;
  todayIso?: string;
  absent: boolean;
  routineEffectiveFrom: string | null;
}): string {
  const { dayIso, dayLabelLower, todayIso, absent, routineEffectiveFrom } = input;
  if (todayIso && dayIso && dayIso > todayIso) {
    return `Sin bloques con horario fijo previstos para el ${dayLabelLower}.`;
  }
  if (todayIso && dayIso && dayIso < todayIso) {
    if (routineEffectiveFrom && dayIso < routineEffectiveFrom) {
      return 'Este día es anterior al inicio de tu rutina. No hay planificación guardada.';
    }
    if (absent) {
      return 'Esta semana aún no se ha aplicado. Este día no muestra sesiones previstas.';
    }
    return `Sin bloques con horario fijo guardados para el ${dayLabelLower}.`;
  }
  return `Sin bloques con horario fijo para hoy (${dayLabelLower}).`;
}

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
    const paused = action.planStage === 'PAUSED' || occasion?.scheduleSource === 'PAUSE';
    const reliable = Boolean(occasion && !UNRELIABLE_SOURCES.has(occasion.scheduleSource));
    const scheduled = Boolean(reliable && occasion && occasion.days.includes(dayIso));
    const flexible = Boolean(reliable && occasion && occasion.days.length === 0);
    if (!scheduled && !flexible && dayRecords.length === 0) continue;
    rows.push({ action, records: dayRecords, flexible: flexible && !scheduled, paused });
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
