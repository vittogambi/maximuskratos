import { fetchOccasionSummary, type OccasionSummaryPayload } from '@/lib/journey-api';
import { getLife } from '@/lib/life/life-client';
import { fetchLifeActivityLogs, type LifeActivityLogDto } from '@/lib/life/life-records-api';
import type { DatedWeekResponse, TemplateResponse } from '@/lib/life/life-types';
import { addIsoDays } from '@/lib/life/life-week';
import type { EvolutionPeriod } from './evolution-period';

export type EvolutionReads = {
  template: TemplateResponse | null;
  weeks: Record<string, DatedWeekResponse | null>;
  logs: LifeActivityLogDto[];
  logsCapped: boolean;
  liveSummaries: Record<string, (OccasionSummaryPayload & { partial?: number }) | null>;
  failed: boolean;
  partial: boolean;
};

export async function loadEvolutionReads(
  token: string,
  period: EvolutionPeriod,
  closedWeekStarts: Set<string>,
): Promise<EvolutionReads> {
  const from = period.startMonday;
  const to = addIsoDays(period.endMonday, 6);
  const openStarts = period.weekStarts.filter((weekStart) => !closedWeekStarts.has(weekStart));

  try {
    const [templateRes, logs, weekResults, summaryResults] = await Promise.all([
      getLife(token, '/life/template'),
      fetchLifeActivityLogs(token, { from, to }),
      Promise.all(period.weekStarts.map((weekStart) => getLife(token, `/life/week?weekStart=${encodeURIComponent(weekStart)}`))),
      Promise.all(openStarts.map((weekStart) => fetchOccasionSummary(token, weekStart).catch(() => null))),
    ]);

    const template =
      templateRes.status < 400 && templateRes.body ? (templateRes.body as unknown as TemplateResponse) : null;

    const weeks: Record<string, DatedWeekResponse | null> = {};
    let missingWeeks = 0;
    period.weekStarts.forEach((weekStart, index) => {
      const res = weekResults[index];
      const week =
        res && res.status < 400 && res.body && typeof res.body === 'object' && 'weekStart' in res.body
          ? (res.body as unknown as DatedWeekResponse)
          : null;
      weeks[weekStart] = week;
      if (!week) missingWeeks += 1;
    });

    const liveSummaries: Record<string, (OccasionSummaryPayload & { partial?: number }) | null> = {};
    openStarts.forEach((weekStart, index) => {
      liveSummaries[weekStart] = (summaryResults[index] as (OccasionSummaryPayload & { partial?: number }) | null) ?? null;
    });

    const failed = !template && missingWeeks === period.weekStarts.length;
    return {
      template,
      weeks,
      logs,
      logsCapped: logs.length >= 120,
      liveSummaries,
      failed,
      partial: !failed && (missingWeeks > 0 || !template || logs.length >= 120),
    };
  } catch {
    return {
      template: null,
      weeks: Object.fromEntries(period.weekStarts.map((weekStart) => [weekStart, null])),
      logs: [],
      logsCapped: false,
      liveSummaries: {},
      failed: true,
      partial: false,
    };
  }
}
