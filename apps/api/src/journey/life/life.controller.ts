import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  Request,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { NoStoreInterceptor } from '../../admin/no-store.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/jwt-auth.guard';
import { MemberOnlyGuard } from '../../auth/member-only.guard';
import { CalendarExportService } from './calendar-export.service';
import { LifeError } from './errors';
import { FoundationAccessGuard } from './foundation.guard';
import { LifeSliceGuard } from './life-slice.guard';
import { lifeSliceEnabled } from './life-slice-gate';
import { LifeService } from './life.service';

const STATUS: Record<string, number> = {
  NOT_IN_PHASE: HttpStatus.NOT_FOUND,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  NOT_PERSISTED: HttpStatus.NOT_FOUND,
  CONFLICT_REVISION: HttpStatus.CONFLICT,
  COMMAND_MISMATCH: HttpStatus.CONFLICT,
  ARCHIVED: HttpStatus.CONFLICT,
  FOUNDATION_REQUIRED: HttpStatus.FORBIDDEN,
  WEEK_NOT_MONDAY: HttpStatus.BAD_REQUEST,
  FUTURE_WEEK: HttpStatus.BAD_REQUEST,
  PAST_WEEK: HttpStatus.BAD_REQUEST,
  DAY_NOT_ALLOWED: HttpStatus.BAD_REQUEST,
  DAY_NOT_PLACEABLE: HttpStatus.BAD_REQUEST,
  NONEXISTENT_TIME: HttpStatus.BAD_REQUEST,
  AMBIGUOUS_TIME: HttpStatus.BAD_REQUEST,
  CLOCK_INVALID: HttpStatus.BAD_REQUEST,
  FUTURE_EXECUTION_DATE: HttpStatus.CONFLICT,
};

function wrap<T>(work: () => Promise<T>): Promise<T> {
  if (!lifeSliceEnabled()) throw new NotFoundException();
  return work().catch((error: unknown) => {
    if (error instanceof LifeError) {
      if (error.code === 'NOT_IN_PHASE' || error.code === 'NOT_FOUND') throw new NotFoundException();
      throw new HttpException({ code: error.code, message: error.message }, STATUS[error.code] ?? HttpStatus.BAD_REQUEST);
    }
    throw error;
  });
}

@ApiTags('life')
@Controller('life')
@UseGuards(LifeSliceGuard, JwtAuthGuard, MemberOnlyGuard, FoundationAccessGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
@SkipThrottle({ auth: true })
export class LifeController {
  constructor(
    private readonly life: LifeService,
    private readonly calendarExport: CalendarExportService,
  ) {}

  @Get('template')
  template(@Request() req: AuthenticatedRequest) {
    return wrap(() => this.life.readTemplate(req.user.sub));
  }

  @Get('snapshot')
  snapshot(@Request() req: AuthenticatedRequest) {
    return wrap(() => this.life.readSnapshot(req.user.sub));
  }

  @Get('week')
  week(@Request() req: AuthenticatedRequest, @Query('weekStart') weekStart: string) {
    return wrap(() => this.life.readWeek(req.user.sub, weekStart));
  }

  @Get('calendar-export/preview')
  calendarExportPreview(@Request() req: AuthenticatedRequest, @Query('weekStart') weekStart: string) {
    return wrap(() => this.calendarExport.preview(req.user.sub, weekStart));
  }

  @Get('calendar-export')
  async calendarExportFile(
    @Request() req: AuthenticatedRequest,
    @Query('weekStart') weekStart: string,
    @Query('life') life: string | undefined,
    @Query('plans') plans: string | undefined,
    @Query('generic') generic: string | undefined,
    @Res() res: Response,
  ) {
    if (!lifeSliceEnabled()) throw new NotFoundException();
    try {
      const file = await this.calendarExport.download(req.user.sub, { weekStart, life, plans, generic });
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
      res.send(file.body);
    } catch (error: unknown) {
      if (error instanceof LifeError) {
        if (error.code === 'NOT_IN_PHASE' || error.code === 'NOT_FOUND') throw new NotFoundException();
        throw new HttpException({ code: error.code, message: error.message }, STATUS[error.code] ?? HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
  }

  @Get('calendar-summary')
  calendarSummary(
    @Request() req: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('planId') planId?: string,
  ) {
    return wrap(() => this.life.getCalendarSummary(req.user.sub, { from, to, planId }));
  }

  @Post('activities')
  create(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.createActivity(req.user.sub, {
        commandKey: String(body.commandKey ?? ''),
        catalogKey: (body.catalogKey as string | null | undefined) ?? null,
        kind: body.kind as string | undefined,
        title: String(body.title ?? ''),
        typeKey: String(body.typeKey ?? ''),
        commitment: String(body.commitment ?? ''),
        tracking: String(body.tracking ?? ''),
        incorporation: String(body.incorporation ?? ''),
        schedule: body.schedule,
        exclusive: body.exclusive as boolean | undefined,
        territory: (body.territory as string | null | undefined) ?? null,
      }),
    );
  }

  @Post('activities/:id/policy')
  policy(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.revisePolicy(req.user.sub, id, {
        commandKey: String(body.commandKey ?? ''),
        expectedPolicyRevision: Number(body.expectedPolicyRevision),
        title: body.title as string | undefined,
        commitment: body.commitment as string | undefined,
        tracking: body.tracking as string | undefined,
        incorporation: body.incorporation as string | undefined,
        schedule: body.schedule,
        exclusive: body.exclusive as boolean | undefined,
        territory: body.territory as string | null | undefined,
      }),
    );
  }

  @Post('activities/:id/archive')
  archive(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.archiveActivity(req.user.sub, id, {
        commandKey: String(body.commandKey ?? ''),
        expectedPolicyRevision: Number(body.expectedPolicyRevision),
      }),
    );
  }

  @Post('compatibilities')
  setCompatibility(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.setCompatibility(req.user.sub, {
        commandKey: String(body.commandKey ?? ''),
        activityAId: String(body.activityAId ?? ''),
        activityBId: String(body.activityBId ?? ''),
        allowed: Boolean(body.allowed),
        expectedRevisionA:
          body.expectedRevisionA !== undefined && body.expectedRevisionA !== null
            ? Number(body.expectedRevisionA)
            : undefined,
        expectedRevisionB:
          body.expectedRevisionB !== undefined && body.expectedRevisionB !== null
            ? Number(body.expectedRevisionB)
            : undefined,
      }),
    );
  }

  @Post('weeks/open')
  open(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.openWeek(req.user.sub, {
        commandKey: String(body.commandKey ?? ''),
        weekStart: String(body.weekStart ?? ''),
        allowNextWeek: Boolean(body.allowNextWeek),
      }),
    );
  }

  @Post('occurrences/:id/place')
  place(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.placeOccurrence(req.user.sub, id, {
        commandKey: String(body.commandKey ?? ''),
        expectedRevision: Number(body.expectedRevision),
        day: String(body.day ?? ''),
        start: typeof body.start === 'string' && body.start.trim() ? String(body.start) : undefined,
        exception: Boolean(body.exception),
        allowNextWeek: Boolean(body.allowNextWeek),
      }),
    );
  }

  @Post('occurrences/:id/move')
  move(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.moveOccurrence(req.user.sub, id, {
        commandKey: String(body.commandKey ?? ''),
        expectedRevision: Number(body.expectedRevision),
        day: String(body.day ?? ''),
        start: typeof body.start === 'string' && body.start.trim() ? String(body.start) : undefined,
        exception: Boolean(body.exception),
        allowNextWeek: Boolean(body.allowNextWeek),
      }),
    );
  }

  @Post('occurrences/:id/cancel')
  cancel(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.cancelOccurrence(req.user.sub, id, {
        commandKey: String(body.commandKey ?? ''),
        expectedRevision: Number(body.expectedRevision),
      }),
    );
  }

  @Post('occurrences/:id/unanchor')
  unanchor(@Request() req: AuthenticatedRequest, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.unanchorOccurrence(req.user.sub, id, {
        commandKey: String(body.commandKey ?? ''),
        expectedRevision: Number(body.expectedRevision),
      }),
    );
  }

  @Get('action-links')
  actionLinks(@Request() req: AuthenticatedRequest, @Query('includeUnlinked') includeUnlinked?: string) {
    return wrap(() => this.life.listActionLinks(req.user.sub, includeUnlinked === '1'));
  }

  @Post('action-links')
  createActionLink(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.linkPlanActionToActivity(req.user.sub, {
        planActionId: String(body.planActionId ?? ''),
        lifeActivityId: String(body.lifeActivityId ?? ''),
      }),
    );
  }

  @Post('action-links/:id/unlink')
  unlinkActionLink(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return wrap(() => this.life.unlinkPlanActionActivity(req.user.sub, id));
  }

  @Get('reflections')
  reflections(@Request() req: AuthenticatedRequest, @Query('from') from?: string, @Query('to') to?: string) {
    return wrap(() => this.life.listDailyReflections(req.user.sub, { from, to }));
  }

  @Post('reflections')
  saveReflection(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.upsertDailyReflection(req.user.sub, {
        day: typeof body.day === 'string' ? body.day : undefined,
        feeling: typeof body.feeling === 'string' ? body.feeling : null,
        note: typeof body.note === 'string' ? body.note : null,
        deepNote: typeof body.deepNote === 'string' ? body.deepNote : null,
        followUp: typeof body.followUp === 'string' ? body.followUp : null,
        linkedActivityId: typeof body.linkedActivityId === 'string' ? body.linkedActivityId : null,
        linkedPlanId: typeof body.linkedPlanId === 'string' ? body.linkedPlanId : null,
        linkedActionId: typeof body.linkedActionId === 'string' ? body.linkedActionId : null,
        linkedTerritory: typeof body.linkedTerritory === 'string' ? body.linkedTerritory : null,
      }),
    );
  }

  @Post('reflections/:day/delete')
  deleteReflection(@Request() req: AuthenticatedRequest, @Param('day') day: string) {
    return wrap(() => this.life.deleteDailyReflection(req.user.sub, day));
  }

  @Get('activity-logs')
  activityLogs(@Request() req: AuthenticatedRequest, @Query('from') from?: string, @Query('to') to?: string) {
    return wrap(() => this.life.listActivityLogs(req.user.sub, { from, to }));
  }

  @Post('activity-logs')
  saveActivityLog(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.upsertActivityLog(req.user.sub, {
        id: typeof body.id === 'string' ? body.id : undefined,
        day: typeof body.day === 'string' ? body.day : undefined,
        source: body.source === 'HABITUAL' ? 'HABITUAL' : 'SPONTANEOUS',
        lifeActivityId: typeof body.lifeActivityId === 'string' ? body.lifeActivityId : null,
        occurrenceId: typeof body.occurrenceId === 'string' ? body.occurrenceId : null,
        title: typeof body.title === 'string' ? body.title : '',
        status: typeof body.status === 'string' ? body.status : 'DONE',
        actualMinutes: typeof body.actualMinutes === 'number' ? body.actualMinutes : body.actualMinutes === null ? null : undefined,
        start: typeof body.start === 'string' ? body.start : body.start === null ? null : undefined,
        note: typeof body.note === 'string' ? body.note : null,
        linkedActionId: typeof body.linkedActionId === 'string' ? body.linkedActionId : null,
        linkedPlanId: typeof body.linkedPlanId === 'string' ? body.linkedPlanId : null,
        expectedRevision: typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined,
      }),
    );
  }

  @Post('activity-logs/:id/delete')
  deleteActivityLog(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return wrap(() => this.life.deleteActivityLog(req.user.sub, id));
  }

  @Get('week-reviews')
  lifeWeekReviews(@Request() req: AuthenticatedRequest, @Query('weekStart') weekStart?: string) {
    return wrap(() => this.life.listLifeWeekReviews(req.user.sub, weekStart));
  }

  @Post('week-reviews')
  saveLifeWeekReview(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.life.upsertLifeWeekReview(req.user.sub, {
        weekStart: typeof body.weekStart === 'string' ? body.weekStart : '',
        note: typeof body.note === 'string' ? body.note : null,
        decision: typeof body.decision === 'string' ? body.decision : null,
        adjustmentSummary: typeof body.adjustmentSummary === 'string' ? body.adjustmentSummary : null,
        appliedScope: typeof body.appliedScope === 'string' ? body.appliedScope : null,
      }),
    );
  }

  @Get('routine-snapshots')
  routineSnapshots(@Request() req: AuthenticatedRequest, @Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : undefined;
    return wrap(() => this.life.listRoutineSnapshots(req.user.sub, parsed));
  }

  @Get('routine-snapshots/:id')
  routineSnapshotById(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return wrap(() => this.life.getRoutineSnapshot(req.user.sub, id));
  }
}
