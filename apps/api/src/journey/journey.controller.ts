import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Put, Query, Request, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../admin/no-store.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { MemberOnlyGuard } from '../auth/member-only.guard';
import { CommercialWriteGuard } from '../billing/commercial-write.guard';
import { DiagnosticOpenGuard } from '../diagnostic/diagnostic-open.guard';
import { FoundationAccessGuard } from './life/foundation.guard';
import { IAD_IDS, scoreIad, type IadAnswer, type IadId } from '../instrumentos/iad';
import { JourneyService } from './journey.service';
import type { DirectionMode } from './member-direction';
import type { DirectionExplorationDraft } from './direction-exploration';

type PriorityDirection = 'EXPLORANDO' | 'PROVISIONAL' | 'CONFIRMADO_POR_USUARIO' | null;

@ApiTags('journey')
@Controller('journey')
@UseGuards(JwtAuthGuard, MemberOnlyGuard, DiagnosticOpenGuard, CommercialWriteGuard, FoundationAccessGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
@SkipThrottle({ auth: true })
export class JourneyController {
  constructor(private readonly journey: JourneyService) {}

  @Get('state')
  state(@Request() req: AuthenticatedRequest) {
    return this.journey.state(req.user.sub);
  }

  @Get('dashboard')
  dashboard(@Request() req: AuthenticatedRequest) {
    return this.journey.memberDashboard(req.user.sub);
  }

  @Post('continuity/dismiss')
  dismissContinuity(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      stableKey?: string;
      expiresDigest?: string;
      outcome?: 'DISMISSED' | 'POSTPONED';
      postponedUntil?: string | null;
    },
  ) {
    if (!body?.stableKey || !body?.expiresDigest) {
      throw new BadRequestException('Indica stableKey y expiresDigest.');
    }
    const outcome = body.outcome === 'POSTPONED' ? 'POSTPONED' : 'DISMISSED';
    if (outcome === 'POSTPONED' && (!body.postponedUntil || !/^\d{4}-\d{2}-\d{2}$/.test(body.postponedUntil))) {
      throw new BadRequestException('Indica postponedUntil (YYYY-MM-DD) para posponer.');
    }
    return this.journey.dismissContinuity(req.user.sub, {
      stableKey: body.stableKey,
      expiresDigest: body.expiresDigest,
      outcome,
      postponedUntil: outcome === 'POSTPONED' ? body.postponedUntil ?? null : null,
    });
  }

  @Get('templates')
  templates() {
    return this.journey.planTemplatesCatalog();
  }

  @Post('reevaluation/snapshot')
  createReevaluationSnapshot(
    @Request() req: AuthenticatedRequest,
    @Body() body: { commandKey?: string; territory?: string | null },
  ) {
    if (!body?.commandKey || typeof body.commandKey !== 'string' || !body.commandKey.trim()) {
      throw new BadRequestException('Indica commandKey para registrar el corte de reevaluación.');
    }
    return this.journey.recordReevaluationSnapshot(req.user.sub, {
      commandKey: body.commandKey.trim(),
      territory: body.territory ?? null,
    });
  }

  @Get('reevaluation/:territory')
  territoryReevaluation(@Request() req: AuthenticatedRequest, @Param('territory') territory: string) {
    return this.journey.territoryReevaluation(req.user.sub, territory);
  }

  @Post('reevaluation/:territory/draft')
  openTerritoryReevaluation(@Request() req: AuthenticatedRequest, @Param('territory') territory: string) {
    return this.journey.openTerritoryReevaluation(req.user.sub, territory);
  }

  @Put('reevaluation/:territory/answers')
  saveTerritoryReevaluation(
    @Request() req: AuthenticatedRequest,
    @Param('territory') territory: string,
    @Body() body: { sourceRef?: string; value?: string | null; values?: string[] | null; exception?: string | null; expectedRevision?: number | null },
  ) {
    if (!body?.sourceRef) throw new BadRequestException('Falta la pregunta.');
    return this.journey.saveTerritoryReevaluation(req.user.sub, territory, {
      sourceRef: body.sourceRef,
      value: body.value ?? null,
      values: Array.isArray(body.values) ? body.values : null,
      exception: body.exception ?? null,
      expectedRevision: body.expectedRevision ?? null,
    });
  }

  @Post('reevaluation/:territory/abandon')
  abandonTerritoryReevaluation(@Request() req: AuthenticatedRequest, @Param('territory') territory: string) {
    return this.journey.abandonTerritoryReevaluation(req.user.sub, territory);
  }

  @Post('reevaluation/:territory/confirm')
  confirmTerritoryReevaluation(@Request() req: AuthenticatedRequest, @Param('territory') territory: string) {
    return this.journey.confirmTerritoryReevaluation(req.user.sub, territory);
  }

  @Get('territories/:territory')
  territory(@Request() req: AuthenticatedRequest, @Param('territory') territory: string) {
    return this.journey.territoryView(req.user.sub, territory);
  }

  @Get('memory')
  memory(@Request() req: AuthenticatedRequest) {
    return this.journey.memory(req.user.sub);
  }

  @Get('intelligence')
  intelligence(@Request() req: AuthenticatedRequest) {
    return this.journey.memberIntelligence(req.user.sub);
  }

  @Get('return')
  returnReading(@Request() req: AuthenticatedRequest) {
    return this.journey.returnReading(req.user.sub);
  }

  @Post('return')
  returnPanel(@Request() req: AuthenticatedRequest) {
    return this.journey.returnReading(req.user.sub);
  }

  @Post('plans/draft')
  createPlanDraft(
    @Request() req: AuthenticatedRequest,
    @Body() body: { entry?: 'NO_DIRECTION' | 'GOAL' | 'OWN_PLAN'; territory?: string | null },
  ) {
    return this.journey.createPlanDraft(req.user.sub, body);
  }

  @Post('plans/:planId/proposals/:proposalId/decision')
  decidePlanProposal(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Param('proposalId') proposalId: string,
    @Body() body: {
      decision: 'ACCEPT' | 'EDIT' | 'REJECT';
      editedPayload?: Record<string, unknown>;
      commandKey?: string;
      expectedVersion?: number;
    },
  ) {
    return this.journey.decidePlanProposal(req.user.sub, planId, proposalId, body);
  }

  @Get('plans/:planId/proposals')
  listPlanProposals(@Request() req: AuthenticatedRequest, @Param('planId') planId: string) {
    return this.journey.listPlanProposals(req.user.sub, planId);
  }

  @Patch('plans/:planId/draft')
  patchPlanDraft(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: {
      title?: string;
      outcome?: string;
      whyItMatters?: string | null;
      whyStatus?: string | null;
      territory?: string | null;
      capacityMinutes?: number;
      protectNote?: string | null;
      criterionText?: string | null;
      criterionStatus?: string | null;
      expectedVersion?: number;
    },
  ) {
    return this.journey.patchPlanDraft(req.user.sub, planId, body);
  }

  @Post('plans/own/preview')
  ownPlanPreview(@Request() req: AuthenticatedRequest, @Body() body: { planId: string }) {
    return this.journey.ownPlanPreview(req.user.sub, body.planId);
  }

  @Post('purpose/seed/preview')
  previewPurposeSeed(@Request() req: AuthenticatedRequest) {
    return this.journey.previewPurposeSeed(req.user.sub);
  }

  @Post('purpose/seed')
  confirmPurposeSeed(
    @Request() req: AuthenticatedRequest,
    @Body() body: { commandKey?: string; confirm?: boolean },
  ) {
    return this.journey.confirmPurposeSeed(req.user.sub, body);
  }

  @Get('purpose/contract')
  contract(@Request() req: AuthenticatedRequest) {
    return this.journey.contractDraft(req.user.sub);
  }

  @Get('direction')
  direction(@Request() req: AuthenticatedRequest) {
    return this.journey.memberDirection(req.user.sub);
  }

  @Post('direction')
  saveDirection(
    @Request() req: AuthenticatedRequest,
    @Body() body: {
      mode?: DirectionMode;
      statement?: string | null;
      desiredChange?: string | null;
      commandKey?: string | null;
      sourceIds?: string[];
    },
  ) {
    if (!body.mode) throw new BadRequestException('Falta el modo de dirección.');
    return this.journey.saveMemberDirection(req.user.sub, {
      mode: body.mode,
      statement: body.statement,
      desiredChange: body.desiredChange,
      commandKey: body.commandKey,
      sourceIds: body.sourceIds,
    });
  }

  @Get('direction/overview')
  directionOverview(@Request() req: AuthenticatedRequest) {
    return this.journey.directionOverview(req.user.sub);
  }

  @Get('direction/exploration')
  directionExploration(@Request() req: AuthenticatedRequest) {
    return this.journey.getDirectionExploration(req.user.sub);
  }

  @Put('direction/exploration')
  saveDirectionExploration(
    @Request() req: AuthenticatedRequest,
    @Body() body: { draft?: Record<string, unknown> },
  ) {
    if (!body.draft || typeof body.draft !== 'object') {
      throw new BadRequestException('Falta el borrador de exploración.');
    }
    return this.journey.saveDirectionExplorationDraft(req.user.sub, body.draft as Partial<DirectionExplorationDraft>);
  }

  @Post('direction/exploration/confirm')
  confirmDirectionExploration(
    @Request() req: AuthenticatedRequest,
    @Body() body: {
      statement?: string;
      desiredChange?: string | null;
      commandKey?: string | null;
      keepExploring?: boolean;
      draft?: Record<string, unknown>;
    },
  ) {
    return this.journey.confirmDirectionExploration(req.user.sub, {
      statement: body.statement ?? '',
      desiredChange: body.desiredChange,
      commandKey: body.commandKey,
      keepExploring: body.keepExploring,
      draft: body.draft as Partial<DirectionExplorationDraft> | undefined,
    });
  }

  @Get('purpose')
  purpose(@Request() req: AuthenticatedRequest) {
    return this.journey.latestPurpose(req.user.sub);
  }

  @Post('purpose')
  savePurpose(@Request() req: AuthenticatedRequest, @Body() body: { content: Record<string, string> }) {
    return this.journey.savePurpose(req.user.sub, body.content ?? {});
  }

  @Get('synthesis')
  synthesis(@Request() req: AuthenticatedRequest) {
    return this.journey.synthesis(req.user.sub);
  }

  @Post('synthesis')
  saveSynthesis(@Request() req: AuthenticatedRequest, @Body() body: unknown) {
    return this.journey.saveSynthesis(req.user.sub, body);
  }

  @Get('purpose/history')
  purposeHistory(@Request() req: AuthenticatedRequest) {
    return this.journey.purposeHistory(req.user.sub);
  }

  @Post('alignment')
  alignment(
    @Request() req: AuthenticatedRequest,
    @Body() body: { answers?: Record<string, { value?: number | null; unknown?: boolean }> },
  ) {
    const answers = {} as Record<IadId, IadAnswer>;
    for (const id of IAD_IDS) {
      const row = body.answers?.[id];
      const value = row?.value;
      answers[id] = {
        value: value === 1 || value === 2 || value === 3 || value === 4 || value === 5 ? value : null,
        unknown: Boolean(row?.unknown) || value == null,
      };
    }
    return this.journey.saveAlignment(req.user.sub, answers, scoreIad(answers));
  }

  @Post('purpose/confirm')
  confirmPurpose(@Request() req: AuthenticatedRequest) {
    return this.journey.confirmPurpose(req.user.sub);
  }

  @Post('purpose/reopen')
  reopenGap(@Request() req: AuthenticatedRequest, @Body() body: { moduleSlug?: string }) {
    const moduleSlug = body.moduleSlug?.trim() ?? '';
    if (!moduleSlug) throw new BadRequestException('Falta el módulo.');
    return this.journey.reopenGap(req.user.sub, moduleSlug);
  }

  @Get('execution')
  execution(@Request() req: AuthenticatedRequest) {
    return this.journey.execution(req.user.sub);
  }

  @Get('domains/:domain')
  domain(@Request() req: AuthenticatedRequest, @Param('domain') domain: string) {
    return this.journey.domainView(req.user.sub, this.journey.parseDomain(domain));
  }

  @Post('domains/:domain/actions')
  addDomainAction(
    @Request() req: AuthenticatedRequest,
    @Param('domain') domain: string,
    @Body() body: { title: string; doneWhen: string; weekday?: number; contentTags?: string[]; healthLimit?: string; conversation?: string },
  ) {
    return this.journey.addDomainAction(req.user.sub, this.journey.parseDomain(domain), body);
  }

  @Get('plans')
  plans(@Request() req: AuthenticatedRequest) {
    return this.journey.listPlans(req.user.sub);
  }

  @Get('plans/:planId/summary')
  planSummary(@Request() req: AuthenticatedRequest, @Param('planId') planId: string) {
    return this.journey.planSummary(req.user.sub, planId);
  }

  @Post('plans')
  createPlan(
    @Request() req: AuthenticatedRequest,
    @Body() body: {
      title: string;
      outcome: string;
      priorityNote?: string;
      linkKind?: string;
      valueRef?: string;
      purposeRevisionId?: string;
      sourceCombinationId?: string;
      territory?: string;
      origin?: { kind: string; sourceId: string; versionId?: string | null } | null;
    },
  ) {
    return this.journey.createPlan(req.user.sub, body);
  }

  @Post('reading/recover')
  recoverReading(@Request() req: AuthenticatedRequest) {
    return this.journey.recoverReading(req.user.sub);
  }

  @Post('priority/preview')
  previewPriority(
    @Request() req: AuthenticatedRequest,
    @Body() body: { direction?: PriorityDirection; interest?: string | null; capacity?: number | null; weeklyMinutes?: number | null; healthLimit?: boolean; hasIkigaiExperiment?: boolean; goal?: string | null },
  ) {
    return this.journey.previewPriority(req.user.sub, {
      direction: body.direction ?? null,
      interest: body.interest ?? null,
      capacity: body.capacity ?? null,
      weeklyMinutes: body.weeklyMinutes ?? null,
      healthLimit: body.healthLimit,
      hasIkigaiExperiment: Boolean(body.hasIkigaiExperiment),
      goal: body.goal ?? null,
    });
  }

  @Post('priority')
  confirmPriority(
    @Request() req: AuthenticatedRequest,
    @Body() body: { direction?: PriorityDirection; interest?: string | null; capacity?: number | null; weeklyMinutes?: number | null; healthLimit?: boolean; hasIkigaiExperiment?: boolean; goal?: string | null; focus?: string; digest?: string; commandKey?: string },
  ) {
    return this.journey.confirmPriority(req.user.sub, {
      direction: body.direction ?? null,
      interest: body.interest ?? null,
      capacity: body.capacity ?? null,
      weeklyMinutes: body.weeklyMinutes ?? null,
      healthLimit: body.healthLimit,
      hasIkigaiExperiment: Boolean(body.hasIkigaiExperiment),
      goal: body.goal ?? null,
      focus: body.focus,
      digest: body.digest,
      commandKey: body.commandKey,
    });
  }

  @Post('depth')
  confirmDepth(
    @Request() req: AuthenticatedRequest,
    @Body() body: { component: string; meaning?: string; matters?: string; change?: string; link?: string; evidence?: string; decision?: 'KEEP' | 'CHANGE' | 'NOT_APPLY' },
  ) {
    return this.journey.confirmDepth(req.user.sub, body);
  }

  @Post('measurements')
  openMeasurement(@Request() req: AuthenticatedRequest, @Body() body: { kind: 'RECONFIRM' | 'REMEASURE'; sessionId?: string | null }) {
    return this.journey.openCoreMeasurement(req.user.sub, body.kind, body.sessionId ?? null);
  }

  @Post('measurements/:id/answers')
  answerMeasurement(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { sourceRef: string; value?: number | null; exception?: string | null },
  ) {
    return this.journey.answerCoreMeasurement(req.user.sub, id, body.sourceRef, body.value ?? null, body.exception ?? null);
  }

  @Post('measurements/:id/close')
  closeMeasurement(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.journey.finishCoreMeasurement(req.user.sub, id);
  }

  @Post('plans/:planId/actions')
  addAction(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: { title: string; doneWhen: string; weekday?: number; guideId?: string; contentTags?: string[]; healthLimit?: string; conversation?: string; occasionsPerWeek?: number; minutesPerOccasion?: number; templateRef?: string; minimumVersion?: string },
  ) {
    return this.journey.addAction(req.user.sub, planId, body);
  }

  @Patch('actions/:actionId')
  patchAction(
    @Request() req: AuthenticatedRequest,
    @Param('actionId') actionId: string,
    @Body() body: { title?: string; doneWhen?: string; contentTags?: string[]; healthLimit?: string; conversation?: string },
  ) {
    return this.journey.patchAction(req.user.sub, actionId, body);
  }

  @Post('plans/:planId/activate')
  activatePlan(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: {
      confirmed?: boolean;
      capacityMinutes?: number;
      protectNote?: string | null;
      explicitNoSchedule?: boolean;
      expectedVersion?: number;
      commandKey?: string;
    },
  ) {
    return this.journey.activatePlan(req.user.sub, planId, body);
  }

  @Post('plans/:planId/transition')
  transitionPlan(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: { toStage: 'PREPARING' | 'ACTIVE' | 'PAUSED' | 'MAINTENANCE' | 'CLOSED'; reason?: string | null; learningNote?: string | null; expectedVersion?: number },
  ) {
    return this.journey.transitionPlan(req.user.sub, planId, body);
  }

  @Post('plans/:planId/focus')
  focusPlan(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: { enable: boolean; expectedVersion?: number },
  ) {
    return this.journey.setPlanFocus(req.user.sub, planId, body);
  }

  @Post('plans/:planId/evidence')
  planEvidence(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: {
      kind: string;
      status: string;
      text?: string | null;
      observedOn?: string;
      actionRecordId?: string | null;
      commandKey?: string;
    },
  ) {
    return this.journey.addPlanEvidence(req.user.sub, planId, body);
  }

  @Get('plans/:planId/territory/proposal')
  planTerritoryProposal(@Request() req: AuthenticatedRequest, @Param('planId') planId: string) {
    return this.journey.planTerritoryProposal(req.user.sub, planId);
  }

  @Post('plans/:planId/territory')
  confirmPlanTerritory(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: { territory: string; expectedVersion?: number },
  ) {
    return this.journey.confirmPlanTerritory(req.user.sub, planId, body);
  }

  @Get('plans/:planId/maintenance/preview')
  maintenancePreview(@Request() req: AuthenticatedRequest, @Param('planId') planId: string) {
    return this.journey.proposeMaintenance(req.user.sub, planId);
  }

  @Post('plans/:planId/achievement')
  planAchievement(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: { confirm: boolean; expectedVersion?: number; commandKey?: string; learningNote?: string | null },
  ) {
    return this.journey.declareAchievement(req.user.sub, planId, body);
  }

  @Patch('plans/:planId')
  patchPlan(
    @Request() req: AuthenticatedRequest,
    @Param('planId') planId: string,
    @Body() body: {
      title?: string;
      outcome?: string;
      status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
      valueRef?: string | null;
      linkKind?: string | null;
      confirmed?: boolean;
      capacityMinutes?: number;
      protectNote?: string | null;
      explicitNoSchedule?: boolean;
      expectedVersion?: number;
    },
  ) {
    return this.journey.patchPlan(req.user.sub, planId, body);
  }

  @Get('calendar/occasion-summary')
  occasionSummary(
    @Request() req: AuthenticatedRequest,
    @Query('weekStart') weekStart: string,
    @Query('planId') planId?: string,
  ) {
    return this.journey.occasionSummary(req.user.sub, weekStart, planId);
  }

  @Get('calendar')
  calendar(
    @Request() req: AuthenticatedRequest,
    @Query('weekStart') weekStart?: string,
  ) {
    return this.journey.calendar(req.user.sub, weekStart);
  }

  @Post('records')
  record(
    @Request() req: AuthenticatedRequest,
    @Body() body: {
      actionId: string;
      day: string;
      occurrenceKey?: string;
      status: 'PENDING' | 'DONE' | 'PARTIAL' | 'SKIPPED' | 'NOT_APPLICABLE';
      note?: string;
      actualMinutes?: number | null;
      resultNote?: string;
      resultStatus?: 'OBSERVED' | 'NOT_YET_OBSERVED' | 'NOT_OBSERVED' | 'NO_INFORMATION' | null;
      expectedRevision?: number | null;
    },
  ) {
    return this.journey.upsertRecord(req.user.sub, body);
  }

  @Post('weeks/preview')
  previewWeek(
    @Request() req: AuthenticatedRequest,
    @Body() body: {
      weekStart: string;
      decisions?: Record<string, 'KEEP' | 'REDUCE' | 'SUBSTITUTE' | 'PAUSE' | 'RESUME' | 'CLOSE' | 'MODIFY' | 'RETIRE'>;
      revisions?: Record<string, { title?: string; doneWhen?: string; weekday?: number | null; intervalDays?: number | null }>;
      outcomes?: Record<string, string>;
      review?: { done: number; applicable: number; result: 'MOVED' | 'STUCK' | 'UNKNOWN'; alignmentLow?: boolean; bodyCareLow?: boolean; directionChanged?: boolean };
    },
  ) {
    return this.journey.previewClose(req.user.sub, body.weekStart, body.decisions, body.revisions, body.outcomes, body.review);
  }

  @Post('weeks/close')
  closeWeek(
    @Request() req: AuthenticatedRequest,
    @Body() body: {
      weekStart: string;
      note?: string;
      decisions?: Record<string, 'KEEP' | 'REDUCE' | 'SUBSTITUTE' | 'PAUSE' | 'RESUME' | 'CLOSE' | 'MODIFY' | 'RETIRE'>;
      revisions?: Record<string, { title?: string; doneWhen?: string; weekday?: number | null; intervalDays?: number | null }>;
      outcomes?: Record<string, string>;
    },
  ) {
    return this.journey.closeWeek(req.user.sub, body.weekStart, body.note, body.decisions, body.revisions, body.outcomes);
  }

  @Get('weeks')
  weeks(@Request() req: AuthenticatedRequest) {
    return this.journey.weeks(req.user.sub);
  }

  @Post('guidance')
  guidance(@Request() req: AuthenticatedRequest, @Body() body: { source: string; note?: string }) {
    return this.journey.requestGuidance(req.user.sub, body.source, body.note);
  }
}
