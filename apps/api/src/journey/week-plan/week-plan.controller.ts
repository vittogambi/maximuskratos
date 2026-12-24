import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Request, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../admin/no-store.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/jwt-auth.guard';
import { MemberOnlyGuard } from '../../auth/member-only.guard';
import { CommercialWriteGuard } from '../../billing/commercial-write.guard';
import { DiagnosticOpenGuard } from '../../diagnostic/diagnostic-open.guard';
import { FoundationAccessGuard } from '../life/foundation.guard';
import { WeekPlanService } from './week-plan.service';

@ApiTags('journey')
@Controller('journey/week-plans')
@UseGuards(JwtAuthGuard, MemberOnlyGuard, DiagnosticOpenGuard, CommercialWriteGuard, FoundationAccessGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
@SkipThrottle({ auth: true })
export class WeekPlanController {
  constructor(private readonly weekPlans: WeekPlanService) {}

  @Get('draft')
  draft(@Request() req: AuthenticatedRequest) {
    return this.weekPlans.draftView(req.user.sub);
  }

  @Get('entry')
  entry(@Request() req: AuthenticatedRequest) {
    return this.weekPlans.entryView(req.user.sub);
  }

  @Get('weeks/:weekStart')
  week(@Request() req: AuthenticatedRequest, @Param('weekStart') weekStart: string) {
    return this.weekPlans.weekView(req.user.sub, weekStart);
  }

  @Get('weeks/:weekStart/plan-placements')
  planPlacements(
    @Request() req: AuthenticatedRequest,
    @Param('weekStart') weekStart: string,
    @Query('planId') planId?: string,
  ) {
    return this.weekPlans.readPlanPlacements(req.user.sub, weekStart, planId);
  }

  @Post('weeks/:weekStart/plan-placements')
  @HttpCode(200)
  savePlanPlacements(
    @Request() req: AuthenticatedRequest,
    @Param('weekStart') weekStart: string,
    @Body()
    body: {
      commandKey?: string;
      actionId: string;
      placements: unknown;
      expectedRevision?: number;
    },
  ) {
    return this.weekPlans.savePlanPlacements(req.user.sub, weekStart, body);
  }

  @Put('weeks/:weekStart/organization')
  saveOrganization(
    @Request() req: AuthenticatedRequest,
    @Param('weekStart') weekStart: string,
    @Body()
    body: {
      expectedRevision: number;
      commitments?: unknown;
      rest?: unknown;
      actions?: { references?: unknown };
      spaces?: unknown;
      obstacles?: unknown;
      acknowledgeChanged?: string[];
    },
  ) {
    return this.weekPlans.saveOrganization(req.user.sub, weekStart, body);
  }

  @Post('weeks/:weekStart/organization-review')
  @HttpCode(200)
  organizationReview(
    @Request() req: AuthenticatedRequest,
    @Param('weekStart') weekStart: string,
    @Body() body: { review: unknown; prepareDraft?: boolean },
  ) {
    return this.weekPlans.saveOrganizationReview(req.user.sub, weekStart, body);
  }

  @Put('draft')
  saveDraft(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      weekStart: string;
      expectedRevision: number;
      commitments?: unknown;
      rest?: unknown;
      focus?: unknown;
      result?: unknown;
      actions?: { newActions?: unknown; references?: unknown };
      spaces?: unknown;
      obstacles?: unknown;
      acknowledgeChanged?: string[];
    },
  ) {
    return this.weekPlans.saveDraft(req.user.sub, body);
  }

  @Post('draft/confirm')
  @HttpCode(200)
  confirmDraft(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      expectedRevision: number;
      commandKey: string;
      territory?: string;
      reviewOn?: string;
      reviewTime?: string | null;
      reviewDurationMin?: number | null;
      continuePlanId?: string | null;
      newPriority?: boolean;
      actions?: { key: string; contentTags?: string[]; healthLimit?: string; conversation?: string }[];
      acknowledgeChanged?: string[];
    },
  ) {
    return this.weekPlans.confirmDraft(req.user.sub, body);
  }
}
