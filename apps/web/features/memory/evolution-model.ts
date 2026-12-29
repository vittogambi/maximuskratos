import { STATUS_COLOR } from '@/components/time/calendar-colors';
import { TYPE_LABEL } from '@/lib/life/catalog';
import { snapshotFromDatedWeek, overlayWeek } from '@/lib/life/life-overlay';
import { toInventoryActivity } from '@/lib/life/present';
import { analyzeWeek, formatMinutes, remainingMinutes, weekLoadMinutes, WEEK_MINUTES } from '@/lib/life/time';
import type { Activity, ActivityType } from '@/lib/life/model';
import type { DatedWeekResponse, OccurrenceView, PolicyView, TemplateActivity, TemplateResponse } from '@/lib/life/life-types';
import type { LifeActivityLogDto, LifeWeekReviewDto } from '@/lib/life/life-records-api';
import type { MemberIntelligenceView, MemoryPlanRow, OccasionSummaryPayload } from '@/lib/journey-api';
import { addIsoDays } from '@/lib/life/life-week';
import { currentMonday, selectedWeekCaption, weekShortLabel, type EvolutionPeriod } from './evolution-period';

export type WeekKind = 'closed' | 'open' | 'current' | 'missing';

export type CommitmentWeek = {
  weekStart: string;
  shortLabel: string;
  rangeLabel: string;
  kind: WeekKind;
  done: number;
  partial: number;
  skipped: number;
  noInformation: number;
  counted: number;
  reliable: boolean;
};

export type TimeWeek = {
  weekStart: string;
  mode: DatedWeekResponse['mode'] | 'MISSING';
  projection: boolean;
  occupiedMinutes: number;
  flexibleMinutes: number;
  unknownMinutes: number;
  describedMinutes: number;
  unknownDuration: boolean;
  reliable: boolean;
  byType: Array<{ type: ActivityType; label: string; minutes: number }>;
  byActivity: Record<string, number>;
};

export type ActivityWeekSlice = {
  weekStart: string;
  planned: number;
  done: number;
  partial: number;
  skipped: number;
  unrecorded: number;
};

export type HabitualActivityRow = {
  activityId: string;
  title: string;
  type: ActivityType;
  catalogKey: string | null;
  tracking: 'NONE' | 'OPTIONAL' | 'REQUIRED';
  archived: boolean;
  frequencyLabel: string;
  planned: number;
  done: number;
  partial: number;
  skipped: number;
  unrecorded: number;
  recorded: number;
  showRatio: boolean;
  ratioLabel: string | null;
  hint: string;
  subtitle: string;
  valueLabel: string | null;
  weeks: ActivityWeekSlice[];
  plannedMinutes: number;
  annotatedMinutes: number | null;
  annotatedWithDuration: number;
  annotatedEligible: number;
};

export type AnnotatedDuration = {
  minutes: number;
  withDuration: number;
  eligible: number;
  reliable: boolean;
};

export type PlanResultRow = {
  planId: string;
  title: string;
  href: string;
  actionsLabel: string | null;
  evaluationLabel: string;
  evaluationKnown: boolean;
};

export type EvolutionBundle = {
  period: EvolutionPeriod;
  selectedWeek: string;
  today: string;
  commitments: CommitmentWeek[];
  timeWeeks: TimeWeek[];
  activities: HabitualActivityRow[];
  annotated: AnnotatedDuration;
  results: PlanResultRow[];
  reviews: LifeWeekReviewDto[];
  incomplete: boolean;
};

type ClosedWeekRow = {
  id: string;
  weekStart: string;
  summary?: (OccasionSummaryPayload & { partial?: number }) | null;
};

function covers(policy: PolicyView, day: string): boolean {
  if (policy.effectiveFrom > day) return false;
  if (policy.effectiveTo !== null && policy.effectiveTo <= day) return false;
  return true;
}

function policyForWeek(
  week: DatedWeekResponse['activities'][number],
  template: TemplateResponse | null,
  weekStart: string,
): PolicyView | null {
  const fromWeek = week.policy
    ?? week.policies?.filter((row) => covers(row, weekStart)).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
    ?? week.policies?.find((row) => row.effectiveTo === null)
    ?? null;
  if (fromWeek) return fromWeek;
  return template?.activities.find((row) => row.id === week.id)?.policy ?? null;
}

function asTemplateActivity(
  id: string,
  policy: PolicyView,
  template: TemplateResponse | null,
  archivedAt: string | null,
): TemplateActivity {
  const known = template?.activities.find((row) => row.id === id);
  return {
    id,
    catalogKey: known?.catalogKey ?? null,
    archivedAt,
    policyRevision: known?.policyRevision ?? 0,
    policy,
    lineKeys: policy.schedule.lines.map((line) => line.key),
    figures: known?.figures ?? { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 },
  };
}

export function activitiesFromWeek(week: DatedWeekResponse, template: TemplateResponse | null): Activity[] {
  return week.activities.flatMap((row) => {
    const policy = policyForWeek(row, template, week.weekStart);
    if (!policy || policy.incorporation !== 'INCORPORATED') return [];
    return [toInventoryActivity(asTemplateActivity(row.id, policy, template, row.archivedAt ?? null))];
  });
}

function liveOccurrences(week: DatedWeekResponse, activityId: string): OccurrenceView[] {
  const snap = snapshotFromDatedWeek(week, week.weekStart);
  return snap.activities.find((row) => row.id === activityId)?.occurrences ?? [];
}

function logForOccurrence(
  logs: LifeActivityLogDto[],
  activityId: string,
  occurrence: OccurrenceView,
): LifeActivityLogDto | undefined {
  if (occurrence.id) {
    const byOcc = logs.find((row) => row.occurrenceId === occurrence.id);
    if (byOcc) return byOcc;
  }
  if (!occurrence.plannedDay) return undefined;
  return logs.find((row) => row.lifeActivityId === activityId && row.day === occurrence.plannedDay && row.source === 'HABITUAL');
}

function trackingOf(value: string | undefined): HabitualActivityRow['tracking'] {
  if (value === 'REQUIRED' || value === 'OPTIONAL') return value;
  return 'NONE';
}

function frequencyLabel(policy: PolicyView | null): string {
  if (!policy) return '';
  const line = policy.schedule.lines[0];
  if (!line) return '';
  if (line.kind === 'CLOCK' && line.days.length === 7) return 'Todos los días';
  if (line.kind === 'WINDOW' || line.kind === 'WEEKLY_HOURS') return 'Horario flexible';
  if (line.kind === 'CLOCK' || line.kind === 'DAY') {
    if (line.days.length === 7) return 'Todos los días';
    if (line.days.length === 1) return '1 día';
    if (line.days.length > 1) return `${line.days.length} días`;
  }
  if (line.kind === 'COUNT') return `${line.count} ${line.count === 1 ? 'sesión semanal' : 'sesiones semanales'}`;
  if (line.kind === 'UNQUANTIFIED') return 'Sin duración indicada';
  return '';
}

function trackingLabel(tracking: HabitualActivityRow['tracking']): string {
  if (tracking === 'REQUIRED') return 'Seguimiento requerido';
  if (tracking === 'OPTIONAL') return 'Registro opcional';
  return 'Sin seguimiento';
}

export function presentActivityRow(
  row: Pick<HabitualActivityRow, 'frequencyLabel' | 'tracking' | 'showRatio' | 'ratioLabel' | 'plannedMinutes' | 'recorded'>,
  mode: 'reference' | 'period',
): { subtitle: string; valueLabel: string | null } {
  const subtitle = row.frequencyLabel || (mode === 'period' && row.recorded > 0
    ? `${row.recorded} ${row.recorded === 1 ? 'registro' : 'registros'}`
    : '');
  if (mode === 'reference') {
    if (row.plannedMinutes > 0) return { subtitle, valueLabel: hoursShort(row.plannedMinutes) };
    return { subtitle, valueLabel: null };
  }
  if (row.showRatio && row.ratioLabel) return { subtitle: subtitle || 'Sesiones previstas', valueLabel: row.ratioLabel };
  if (row.tracking === 'OPTIONAL' && row.recorded > 0) {
    return { subtitle: subtitle || trackingLabel(row.tracking), valueLabel: String(row.recorded) };
  }
  if (row.tracking === 'OPTIONAL') {
    return { subtitle, valueLabel: 'Registro opcional' };
  }
  if (row.plannedMinutes > 0) {
    return { subtitle, valueLabel: `${hoursShort(row.plannedMinutes)} previstas` };
  }
  return { subtitle, valueLabel: null };
}

export function commitmentFromSummary(
  weekStart: string,
  summary: (OccasionSummaryPayload & { partial?: number }) | null | undefined,
  kind: WeekKind,
): CommitmentWeek {
  const done = summary?.done ?? 0;
  const partial = summary?.partial ?? 0;
  const skipped = summary?.skipped ?? 0;
  const noInformation = summary?.noInformation ?? 0;
  const counted = summary?.totalCounted ?? 0;
  return {
    weekStart,
    shortLabel: weekShortLabel(weekStart),
    rangeLabel: selectedWeekCaption(weekStart),
    kind,
    done,
    partial,
    skipped,
    noInformation,
    counted,
    reliable: kind === 'closed' && counted > 0,
  };
}

export function buildCommitments(input: {
  period: EvolutionPeriod;
  today: string;
  closedWeeks: ClosedWeekRow[];
  liveSummaries: Record<string, (OccasionSummaryPayload & { partial?: number }) | null>;
}): CommitmentWeek[] {
  const closed = new Map(input.closedWeeks.map((row) => [row.weekStart, row]));
  const current = input.today >= input.period.weekStarts[0]! ? mondayOfSafe(input.today) : '';
  return input.period.weekStarts.map((weekStart) => {
    const closedRow = closed.get(weekStart);
    if (closedRow?.summary) return commitmentFromSummary(weekStart, closedRow.summary, 'closed');
    const live = input.liveSummaries[weekStart] ?? null;
    if (weekStart === current) return commitmentFromSummary(weekStart, live, live ? 'current' : 'missing');
    if (live && (live.totalCounted > 0 || live.done > 0)) return commitmentFromSummary(weekStart, live, 'open');
    return commitmentFromSummary(weekStart, live, 'missing');
  });
}

function mondayOfSafe(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addIsoDays(iso, offset);
}

export function buildTimeWeek(week: DatedWeekResponse | null, template: TemplateResponse | null, weekStart: string): TimeWeek {
  if (!week) {
    return {
      weekStart,
      mode: 'MISSING',
      projection: false,
      occupiedMinutes: 0,
      flexibleMinutes: 0,
      unknownMinutes: 0,
      describedMinutes: 0,
      unknownDuration: false,
      reliable: false,
      byType: [],
      byActivity: {},
    };
  }
  const base = activitiesFromWeek(week, template);
  const snap = snapshotFromDatedWeek(week, template?.today ?? week.weekStart);
  const overlaid = overlayWeek(base, snap);
  const report = analyzeWeek(overlaid);
  const described = weekLoadMinutes(report);
  const unknownMinutes = remainingMinutes(report);
  const byType = Object.entries(report.byType)
    .map(([type, slice]) => ({
      type: type as ActivityType,
      label: TYPE_LABEL[type as ActivityType] ?? type,
      minutes: slice.reserved + slice.estimated,
    }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  const byActivity: Record<string, number> = {};
  for (const [id, slice] of Object.entries(report.byActivity)) {
    byActivity[id] = slice.reserved + slice.estimated;
  }
  return {
    weekStart,
    mode: week.mode,
    projection: week.mode === 'VIRTUAL' || week.mode === 'FORECAST' || week.mode === 'ABSENT',
    occupiedMinutes: report.occupiedMinutes,
    flexibleMinutes: report.estimatedMinutes,
    unknownMinutes,
    describedMinutes: described,
    unknownDuration: report.undurationIds.length > 0,
    reliable: week.mode === 'REALIZED' || week.mode === 'VIRTUAL' || week.mode === 'FORECAST',
    byType,
    byActivity,
  };
}

export function buildAnnotated(logs: LifeActivityLogDto[], weekStart: string | null, period: EvolutionPeriod): AnnotatedDuration {
  const from = weekStart ?? period.startMonday;
  const to = addIsoDays(weekStart ?? period.endMonday, 6);
  const eligible = logs.filter((row) => row.day >= from && row.day <= to && (row.status === 'DONE' || row.status === 'PARTIAL'));
  const withDuration = eligible.filter((row) => row.actualMinutes != null && row.actualMinutes > 0);
  return {
    minutes: withDuration.reduce((sum, row) => sum + (row.actualMinutes ?? 0), 0),
    withDuration: withDuration.length,
    eligible: eligible.length,
    reliable: eligible.length > 0,
  };
}

export function buildActivities(input: {
  period: EvolutionPeriod;
  today: string;
  weeks: Record<string, DatedWeekResponse | null>;
  template: TemplateResponse | null;
  logs: LifeActivityLogDto[];
  timeWeeks: TimeWeek[];
}): HabitualActivityRow[] {
  const ids = new Set<string>();
  for (const week of Object.values(input.weeks)) {
    for (const activity of week?.activities ?? []) ids.add(activity.id);
  }
  for (const log of input.logs) {
    if (log.lifeActivityId) ids.add(log.lifeActivityId);
  }
  const includesCurrentWeek = input.period.weekStarts.includes(currentMonday(input.today));
  if (includesCurrentWeek) {
    for (const row of input.template?.activities ?? []) {
      if (row.archivedAt == null && row.policy?.incorporation === 'INCORPORATED') ids.add(row.id);
    }
  }

  const rows: HabitualActivityRow[] = [];
  for (const activityId of ids) {
    const templateRow = input.template?.activities.find((row) => row.id === activityId) ?? null;
    let policy: PolicyView | null = templateRow?.policy ?? null;
    let archived = Boolean(templateRow?.archivedAt);
    const weeks: ActivityWeekSlice[] = [];
    let planned = 0;
    let done = 0;
    let partial = 0;
    let skipped = 0;
    let unrecorded = 0;
    let title = templateRow?.policy?.title ?? 'Actividad';
    let type = (templateRow?.policy?.typeKey ?? 'other') as ActivityType;
    let tracking = trackingOf(templateRow?.policy?.tracking);

    for (const weekStart of input.period.weekStarts) {
      const week = input.weeks[weekStart];
      const weekActivity = week?.activities.find((row) => row.id === activityId);
      if (weekActivity) {
        const weekPolicy = policyForWeek(weekActivity, input.template, weekStart);
        if (weekPolicy) {
          policy = weekPolicy;
          title = weekPolicy.title;
          type = weekPolicy.typeKey as ActivityType;
          tracking = trackingOf(weekPolicy.tracking);
        }
        if (weekActivity.archivedAt) archived = true;
      }
      const occs = week ? liveOccurrences(week, activityId) : [];
      const due = occs.filter((occ) => occ.plannedDay && occ.plannedDay <= input.today);
      let weekDone = 0;
      let weekPartial = 0;
      let weekSkipped = 0;
      let weekUnrecorded = 0;
      for (const occ of due) {
        const log = logForOccurrence(input.logs, activityId, occ);
        if (log?.status === 'DONE') weekDone += 1;
        else if (log?.status === 'PARTIAL') weekPartial += 1;
        else if (log?.status === 'SKIPPED') weekSkipped += 1;
        else weekUnrecorded += 1;
      }
      weeks.push({
        weekStart,
        planned: due.length,
        done: weekDone,
        partial: weekPartial,
        skipped: weekSkipped,
        unrecorded: weekUnrecorded,
      });
      planned += due.length;
      done += weekDone;
      partial += weekPartial;
      skipped += weekSkipped;
      unrecorded += weekUnrecorded;
    }

    const periodLogs = input.logs.filter((row) => row.lifeActivityId === activityId);
    const recorded = periodLogs.filter((row) => row.status === 'DONE' || row.status === 'PARTIAL' || row.status === 'SKIPPED').length;
    const annotatedEligible = periodLogs.filter((row) => row.status === 'DONE' || row.status === 'PARTIAL');
    const annotatedWith = annotatedEligible.filter((row) => row.actualMinutes != null && row.actualMinutes > 0);
    const plannedMinutes = input.timeWeeks.reduce((sum, week) => sum + (week.byActivity[activityId] ?? 0), 0);
    const showRatio = tracking === 'REQUIRED' && planned > 0;
    const hint =
      tracking === 'NONE'
        ? 'Sin seguimiento'
        : tracking === 'OPTIONAL'
          ? recorded > 0
            ? `${recorded} ${recorded === 1 ? 'registro voluntario' : 'registros voluntarios'}`
            : 'Registro opcional'
          : planned > 0
            ? 'Realizadas de las previstas'
            : 'Sin sesiones previstas en este periodo';

    const ratioLabel = showRatio ? `${done} / ${planned}` : tracking === 'OPTIONAL' && recorded > 0 ? String(recorded) : null;
    const presented = presentActivityRow(
      {
        frequencyLabel: frequencyLabel(policy),
        tracking,
        showRatio,
        ratioLabel,
        plannedMinutes,
        recorded,
      },
      'period',
    );
    rows.push({
      activityId,
      title,
      type,
      catalogKey: templateRow?.catalogKey ?? null,
      tracking,
      archived,
      frequencyLabel: frequencyLabel(policy),
      planned,
      done,
      partial,
      skipped,
      unrecorded,
      recorded,
      showRatio,
      ratioLabel,
      hint,
      subtitle: presented.subtitle,
      valueLabel: presented.valueLabel,
      weeks,
      plannedMinutes,
      annotatedMinutes: annotatedWith.length > 0 ? annotatedWith.reduce((sum, row) => sum + (row.actualMinutes ?? 0), 0) : null,
      annotatedWithDuration: annotatedWith.length,
      annotatedEligible: annotatedEligible.length,
    });
  }

  const rank = (row: HabitualActivityRow) => (row.tracking === 'REQUIRED' ? 0 : row.tracking === 'OPTIONAL' ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'es'));
}

export function buildResults(input: {
  plans: MemoryPlanRow[];
  intelligence: MemberIntelligenceView | null;
  commitments: CommitmentWeek[];
  period: EvolutionPeriod;
}): PlanResultRow[] {
  const outcomes = input.intelligence?.outcomeHistory ?? [];
  const closedInPeriod = new Set(
    input.commitments.filter((week) => week.kind === 'closed').map((week) => week.weekStart),
  );
  const done = input.commitments.filter((week) => week.reliable).reduce((sum, week) => sum + week.done, 0);
  const counted = input.commitments.filter((week) => week.reliable).reduce((sum, week) => sum + week.counted, 0);
  const actionsLabel = counted > 0 ? `${done} de ${counted} ocasiones realizadas` : null;

  return input.plans
    .filter((plan) => plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE' || plan.stage === 'PAUSED' || plan.stage === 'CLOSED')
    .slice(0, 6)
    .map((plan) => {
      const evidence = outcomes.find((row) => row.planId === plan.id && row.text?.trim());
      const evaluationKnown = Boolean(evidence?.text?.trim() || plan.learningNote?.trim() || plan.achievedAt);
      return {
        planId: plan.id,
        title: plan.title,
        href: `/planes/${plan.id}`,
        actionsLabel: plan.stage === 'CLOSED' ? null : actionsLabel,
        evaluationLabel: evaluationKnown
          ? (evidence?.text?.trim() || plan.learningNote?.trim() || 'Resultado declarado')
          : 'Sin evaluación',
        evaluationKnown,
      };
    })
    .filter((row) => closedInPeriod.size > 0 || row.evaluationKnown || input.plans.length > 0);
}

export type TemplateReference = {
  time: TimeWeek;
  activities: HabitualActivityRow[];
};

export function buildTemplateReference(template: TemplateResponse | null, today: string): TemplateReference | null {
  if (!template) return null;
  const incorporated = (template.activities ?? []).filter((row) => {
    if (row.archivedAt != null || row.policy?.incorporation !== 'INCORPORATED') return false;
    const mapped = toInventoryActivity(row);
    return mapped.type !== 'metric';
  });
  if (incorporated.length === 0) return null;

  const report = analyzeWeek(incorporated.map(toInventoryActivity));
  const described = weekLoadMinutes(report);
  const unknownMinutes = remainingMinutes(report);
  const byType = Object.entries(report.byType)
    .map(([type, slice]) => ({
      type: type as ActivityType,
      label: TYPE_LABEL[type as ActivityType] ?? type,
      minutes: slice.reserved + slice.estimated,
    }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  const byActivity: Record<string, number> = {};
  for (const [id, slice] of Object.entries(report.byActivity)) {
    byActivity[id] = slice.reserved + slice.estimated;
  }
  const weekStart = template.weekStart || currentMonday(today);
  const time: TimeWeek = {
    weekStart,
    mode: 'FORECAST',
    projection: true,
    occupiedMinutes: report.occupiedMinutes,
    flexibleMinutes: report.estimatedMinutes,
    unknownMinutes,
    describedMinutes: described,
    unknownDuration: report.undurationIds.length > 0,
    reliable: described > 0,
    byType,
    byActivity,
  };

  const activities = incorporated.map((row) => {
    const policy = row.policy;
    const tracking = trackingOf(policy?.tracking);
    const plannedMinutes = byActivity[row.id] ?? 0;
    const presented = presentActivityRow(
      {
        frequencyLabel: frequencyLabel(policy),
        tracking,
        showRatio: false,
        ratioLabel: null,
        plannedMinutes,
        recorded: 0,
      },
      'reference',
    );
    return {
      activityId: row.id,
      title: policy?.title ?? 'Actividad',
      type: (policy?.typeKey ?? 'other') as ActivityType,
      catalogKey: row.catalogKey,
      tracking,
      archived: false,
      frequencyLabel: frequencyLabel(policy),
      planned: 0,
      done: 0,
      partial: 0,
      skipped: 0,
      unrecorded: 0,
      recorded: 0,
      showRatio: false,
      ratioLabel: null,
      hint: presented.subtitle,
      subtitle: presented.subtitle,
      valueLabel: presented.valueLabel,
      weeks: [],
      plannedMinutes,
      annotatedMinutes: null,
      annotatedWithDuration: 0,
      annotatedEligible: 0,
    } satisfies HabitualActivityRow;
  }).sort((a, b) => b.plannedMinutes - a.plannedMinutes || a.title.localeCompare(b.title, 'es'));

  return { time, activities };
}

export function hoursLabel(minutes: number): string {
  return formatMinutes(minutes);
}

export function hoursShort(minutes: number): string {
  const hours = Math.round(minutes / 60);
  if (minutes < 60) return formatMinutes(minutes);
  if (minutes % 60 === 0) return `${hours} h`;
  return formatMinutes(minutes);
}

export { STATUS_COLOR, WEEK_MINUTES };
