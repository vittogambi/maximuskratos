import { Prisma } from '@prisma/client';
import { distributeTemplate, templateTotals } from './distribution';
import { hasUnknownDuration, parseSchedule, type ScheduleDoc } from './schedule';

export type RoutineSnapshotSource = 'FOUNDATION_CONFIRMED' | 'TEMPLATE_CHANGED';

export type RoutineSnapshotActivityEntry = {
  activityId: string;
  title: string;
  typeKey: string;
  territory: string | null;
  incorporation: string;
  commitment: string;
  scheduleKind: 'FIXED' | 'FLEXIBLE' | 'UNQUANTIFIED' | 'MIXED';
  days: number[];
  weeklyCount: number | null;
  weeklyMinutes: number | null;
  unknownDuration: boolean;
  summary: string;
};

export type RoutineSnapshotPayload = {
  version: 1;
  activities: RoutineSnapshotActivityEntry[];
};

export type RoutineSnapshotDto = {
  id: string;
  source: RoutineSnapshotSource;
  capturedAt: string;
  activityCount: number;
  quantifiedMinutes: number;
  unknownDurationCount: number;
  payload: RoutineSnapshotPayload;
};

function summarizeSchedule(schedule: ScheduleDoc): {
  scheduleKind: RoutineSnapshotActivityEntry['scheduleKind'];
  days: number[];
  weeklyCount: number | null;
  weeklyMinutes: number | null;
  unknownDuration: boolean;
  summary: string;
} {
  const lines = schedule.lines;
  const hasClock = lines.some((l) => l.kind === 'CLOCK');
  const hasFlex = lines.some(
    (l) => l.kind === 'COUNT' || l.kind === 'DAY' || l.kind === 'WEEKLY_HOURS' || l.kind === 'WINDOW',
  );
  const hasUnquantified = lines.some((l) => l.kind === 'UNQUANTIFIED');

  let scheduleKind: RoutineSnapshotActivityEntry['scheduleKind'] = 'FLEXIBLE';
  if (hasUnquantified && !hasClock && !hasFlex) {
    scheduleKind = 'UNQUANTIFIED';
  } else if (hasClock && !hasFlex && !hasUnquantified) {
    scheduleKind = 'FIXED';
  } else if ((hasClock ? 1 : 0) + (hasFlex ? 1 : 0) + (hasUnquantified ? 1 : 0) > 1) {
    scheduleKind = 'MIXED';
  }

  const daySet = new Set<number>();
  let countSum = 0;
  let hasCount = false;

  for (const line of lines) {
    if (line.kind === 'CLOCK') {
      for (const d of line.days) daySet.add(d);
      countSum += line.days.length;
      hasCount = true;
    } else if (line.kind === 'DAY' || line.kind === 'WINDOW') {
      for (const d of line.days) daySet.add(d);
      countSum += line.days.length;
      hasCount = true;
    } else if (line.kind === 'COUNT') {
      for (const d of line.days) daySet.add(d);
      countSum += line.count;
      hasCount = true;
    } else if (line.kind === 'UNQUANTIFIED') {
      if (Array.isArray(line.days)) {
        for (const d of line.days) daySet.add(d);
      }
    }
  }

  const days = Array.from(daySet).sort((a, b) => a - b);
  const unknownDuration = hasUnknownDuration(schedule);
  const slice = distributeTemplate(schedule);
  const weeklyMinutes = unknownDuration ? null : slice.totalMinutes;
  const weeklyCount = hasCount && countSum > 0 ? countSum : null;

  const bits: string[] = [];
  if (weeklyCount != null) {
    bits.push(weeklyCount === 1 ? '1 vez por semana' : `${weeklyCount} veces por semana`);
  }
  if (unknownDuration) {
    bits.push('Sin duración indicada');
  } else if (slice.totalMinutes > 0) {
    const h = Math.floor(slice.totalMinutes / 60);
    const m = slice.totalMinutes % 60;
    bits.push(h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`);
  }
  if (scheduleKind === 'FIXED') bits.push('Horario fijo');
  else if (scheduleKind === 'FLEXIBLE') bits.push('Flexible');

  return {
    scheduleKind,
    days,
    weeklyCount,
    weeklyMinutes,
    unknownDuration,
    summary: bits.join(', ') || 'Actividad habitual',
  };
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/**
 * Captures an immutable snapshot of the member's active habitual routine template
 * INSIDE an existing advisory-locked Prisma transaction.
 * Idempotent on (userId, commandKey). Never called from GET endpoints or single-week edits.
 */
export async function captureRoutineSnapshot(
  tx: Prisma.TransactionClient,
  userId: string,
  source: RoutineSnapshotSource,
  commandKey: string,
): Promise<void> {
  const existing = await tx.lifeRoutineSnapshot.findUnique({
    where: { userId_commandKey: { userId, commandKey } },
    select: { id: true },
  });
  if (existing) return;

  const activities = await tx.lifeActivity.findMany({
    where: { userId, archivedAt: null },
    include: {
      policies: {
        where: { effectiveTo: null },
        orderBy: { revision: 'desc' },
        take: 1,
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const entries: RoutineSnapshotActivityEntry[] = [];
  const totalInputs: Array<{ incorporation: string; schedule: ScheduleDoc }> = [];

  for (const act of activities) {
    const policy = act.policies[0];
    if (!policy) continue;
    const schedule = parseSchedule(policy.schedule);
    totalInputs.push({ incorporation: policy.incorporation, schedule });
    const meta = summarizeSchedule(schedule);
    entries.push({
      activityId: act.id,
      title: policy.title,
      typeKey: policy.typeKey,
      territory: policy.territory,
      incorporation: policy.incorporation,
      commitment: policy.commitment,
      scheduleKind: meta.scheduleKind,
      days: meta.days,
      weeklyCount: meta.weeklyCount,
      weeklyMinutes: meta.weeklyMinutes,
      unknownDuration: meta.unknownDuration,
      summary: meta.summary,
    });
  }

  const totals = templateTotals(totalInputs);

  const payload: RoutineSnapshotPayload = {
    version: 1,
    activities: entries,
  };

  await tx.lifeRoutineSnapshot.create({
    data: {
      userId,
      source,
      commandKey,
      activityCount: entries.length,
      quantifiedMinutes: totals.totalMinutes,
      unknownDurationCount: totals.unknownDurationCount,
      payload: asJson(payload),
    },
  });
}

export function mapRoutineSnapshot(row: {
  id: string;
  source: string;
  capturedAt: Date;
  activityCount: number;
  quantifiedMinutes: number;
  unknownDurationCount: number;
  payload: Prisma.JsonValue;
}): RoutineSnapshotDto {
  const raw = (
    row.payload && typeof row.payload === 'object' ? row.payload : { version: 1, activities: [] }
  ) as RoutineSnapshotPayload;
  return {
    id: row.id,
    source: row.source === 'FOUNDATION_CONFIRMED' ? 'FOUNDATION_CONFIRMED' : 'TEMPLATE_CHANGED',
    capturedAt: row.capturedAt.toISOString(),
    activityCount: row.activityCount,
    quantifiedMinutes: row.quantifiedMinutes,
    unknownDurationCount: row.unknownDurationCount,
    payload: {
      version: 1,
      activities: Array.isArray(raw.activities) ? raw.activities : [],
    },
  };
}
