import { Injectable } from '@nestjs/common';
import { WeekPlanService } from '../week-plan/week-plan.service';
import {
  buildExportPreview,
  exportFileName,
  parseExportFlags,
  parseExportWeekStart,
  renderExportCalendar,
  selectExportEvents,
  type ExportActivity,
  type ExportPlanWeek,
  type ExportWeek,
} from './calendar-export';
import { LifeService } from './life.service';
import type { PolicyRow } from './policy';

@Injectable()
export class CalendarExportService {
  constructor(
    private readonly life: LifeService,
    private readonly weekPlans: WeekPlanService,
  ) {}

  async preview(userId: string, weekStartRaw: string | undefined) {
    const assembled = await this.assemble(userId, parseExportWeekStart(weekStartRaw));
    return buildExportPreview(assembled.week, assembled.plans, assembled.links);
  }

  async download(
    userId: string,
    query: { weekStart?: string; life?: string; plans?: string; generic?: string },
  ) {
    const weekStart = parseExportWeekStart(query.weekStart);
    const flags = parseExportFlags(query);
    const assembled = await this.assemble(userId, weekStart);
    const events = selectExportEvents(assembled.week, assembled.plans, assembled.links, flags);
    return {
      body: renderExportCalendar(events, flags.generic),
      fileName: exportFileName(weekStart),
      count: events.length,
    };
  }

  private async assemble(userId: string, weekStart: string) {
    const [weekRaw, plansRaw, linkRaw] = await Promise.all([
      this.life.readWeek(userId, weekStart),
      this.weekPlans.readPlanPlacements(userId, weekStart),
      this.life.listActionLinks(userId, false),
    ]);
    return {
      week: asExportWeek(weekRaw),
      plans: asExportPlans(plansRaw),
      links: (linkRaw.links ?? []).map((link) => ({
        planActionId: link.planActionId,
        lifeActivityId: link.lifeActivityId,
      })),
    };
  }
}

function asExportWeek(raw: Awaited<ReturnType<LifeService['readWeek']>>): ExportWeek {
  return {
    mode: raw.mode as ExportWeek['mode'],
    weekStart: raw.weekStart,
    activities: raw.activities.map((activity) => {
      const row = activity as ExportActivity & { policies?: PolicyRow[]; occurrences?: ExportActivity['occurrences'] };
      return {
        id: row.id,
        archivedAt: row.archivedAt ?? null,
        policies: row.policies,
        occurrences: row.occurrences,
      };
    }),
  };
}

function asExportPlans(raw: Awaited<ReturnType<WeekPlanService['readPlanPlacements']>>): ExportPlanWeek {
  return {
    weekStart: raw.weekStart,
    actions: raw.actions.map((action) => ({
      actionId: action.actionId,
      title: action.title,
      minutesPerOccasion: action.minutesPerOccasion,
    })),
    placementsByActionId: raw.placementsByActionId,
  };
}
