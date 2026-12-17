import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContentTag } from '../instrumentos/restrictions';
import { PrismaService } from '../prisma/prisma.service';
import { loadActionSchedules } from './action-schedules.db';
import { JourneyClock, journeyNow } from './journey-clock';
import { JourneyService } from './journey.service';
import { addIsoDays } from './civil-date';
import { weekEndSunday } from './civil-week';
import {
  assertOrganizationReviewComplete,
  parseOrganizationReview,
  type OrganizationReview,
} from './week-plan/week-organization-review';
import { buildOutcomeContract } from './plan-outcome-contract';
import { parseContentTags } from './plan-gate';
import {
  TIMEZONE,
  WEEK_PLAN_STATUS_CONFIRMED,
  WEEK_PLAN_STATUS_DRAFT,
  WEEK_PLAN_VERSION,
  WeekPlanConfirmError,
  WeekPlanInputError,
  assertConfirmable,
  assertCrossRefs,
  confirmContentHash,
  defaultReviewOn,
  emptyPayload,
  mergePayload,
  parseCommitments,
  parseFocus,
  parseNewActions,
  parsePlanTerritory,
  parseReferencesShape,
  parseRest,
  parseResult,
  parseReviewDurationMin,
  parseReviewOn,
  parseReviewTime,
  parseSpaces,
  parseWeekObstacles,
  readPayload,
  suggestTerritory,
  suggestedWeekStart,
  validateWeekStart,
  weekBounds,
  type ActionReference,
  type PlanTerritory,
  type WeekPlanPayload,
} from './week-plan/week-plan';
import {
  WeekPlanReferenceError,
  buildAvailableActions,
  referenceStatus,
  validatePlacements,
  type PersonalPlanRow,
  type ReferenceStatus,
} from './week-plan/week-actions';

const PLAN_ACTION_SELECT = {
  id: true,
  title: true,
  doneWhen: true,
  cue: true,
  minimumVersion: true,
  minutesPerOccasion: true,
  weekday: true,
  intervalDays: true,
  occasionsPerWeek: true,
  active: true,
  pausedAt: true,
  effectiveFrom: true,
  effectiveTo: true,
  replacesActionId: true,
} as const;

function asJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

@Injectable()
export class WeekPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: JourneyClock,
    private readonly journey: JourneyService,
  ) {}

  private async memberPlans(userId: string): Promise<PersonalPlanRow[]> {
    const rows = await this.prisma.personalPlan.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        stage: true,
        status: true,
        actions: { select: PLAN_ACTION_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((plan) => ({
      id: plan.id,
      title: plan.title,
      stage: plan.stage,
      status: plan.status,
      actions: plan.actions.map((action) => ({
        ...action,
        cue: action.cue ?? null,
        minimumVersion: action.minimumVersion ?? null,
        minutesPerOccasion: action.minutesPerOccasion ?? null,
        weekday: action.weekday ?? null,
        occasionsPerWeek: action.occasionsPerWeek ?? null,
        effectiveFrom: action.effectiveFrom ?? null,
        effectiveTo: action.effectiveTo ?? null,
        replacesActionId: action.replacesActionId ?? null,
      })),
    }));
  }

  private async schedulesForPlans(plans: PersonalPlanRow[]) {
    const ids = plans.flatMap((plan) => plan.actions.map((action) => action.id));
    return ids.length ? loadActionSchedules(this.prisma, ids) : [];
  }

  private availableByWeek(plans: PersonalPlanRow[], schedules: ReturnType<typeof loadActionSchedules> extends Promise<infer R> ? R : never, weekStarts: string[]) {
    const out: Record<string, ReturnType<typeof buildAvailableActions>> = {};
    for (const start of weekStarts) {
      out[start] = buildAvailableActions(plans, schedules, start);
    }
    return out;
  }

  private draftReferencesFor(
    references: ActionReference[],
    weekStart: string,
    plans: PersonalPlanRow[],
    schedules: Awaited<ReturnType<typeof loadActionSchedules>>,
  ) {
    const catalog = buildAvailableActions(plans, schedules, weekStart);
    return references.map((ref) => {
      const { status, title, planTitle } = referenceStatus(ref.actionId, ref.contractDigest, catalog, plans, schedules, weekStart);
      return { actionId: ref.actionId, status, title, planTitle };
    });
  }

  private normalizeReferences(
    incoming: Omit<ActionReference, 'contractDigest'>[],
    previous: ActionReference[],
    weekStart: string,
    plans: PersonalPlanRow[],
    schedules: Awaited<ReturnType<typeof loadActionSchedules>>,
    acknowledgeChanged: string[],
  ): ActionReference[] {
    const catalog = buildAvailableActions(plans, schedules, weekStart);
    const byId = new Map(catalog.map((row) => [row.actionId, row]));
    const prevById = new Map(previous.map((row) => [row.actionId, row]));
    const ack = new Set(acknowledgeChanged);
    const out: ActionReference[] = [];

    for (let index = 0; index < incoming.length; index += 1) {
      const field = `references[${index}]`;
      const row = incoming[index]!;
      const available = byId.get(row.actionId);
      const prev = prevById.get(row.actionId);
      const { status } = referenceStatus(row.actionId, prev?.contractDigest, catalog, plans, schedules, weekStart);

      if (!prev) {
        if (!available || status !== 'AVAILABLE') {
          throw new WeekPlanReferenceError(
            'ACTION_NOT_AVAILABLE',
            field,
            'La acción no está disponible esta semana.',
            row.actionId,
            status,
          );
        }
        validatePlacements(field, available, row.placements);
        out.push({ ...row, contractDigest: available.contractDigest });
        continue;
      }

      if (status === 'AVAILABLE') {
        if (!available) {
          throw new WeekPlanReferenceError('ACTION_NOT_AVAILABLE', field, 'La acción no está disponible esta semana.', row.actionId, status);
        }
        validatePlacements(field, available, row.placements);
        out.push({ ...row, contractDigest: prev.contractDigest || available.contractDigest });
        continue;
      }

      if (status === 'CHANGED') {
        const samePlacements =
          JSON.stringify(prev.placements) === JSON.stringify(row.placements);
        if (!samePlacements && !ack.has(row.actionId)) {
          throw new WeekPlanReferenceError('ACTION_CHANGED', field, 'Esta acción cambió en su plan.', row.actionId, status);
        }
        if (!available) {
          throw new WeekPlanReferenceError('ACTION_NOT_AVAILABLE', field, 'La acción no está disponible esta semana.', row.actionId, status);
        }
        validatePlacements(field, available, row.placements);
        out.push({ ...row, contractDigest: available.contractDigest });
        continue;
      }

      const unchanged =
        JSON.stringify(prev.placements) === JSON.stringify(row.placements) && prev.actionId === row.actionId;
      const removed = incoming.length < previous.length && !incoming.some((r) => r.actionId === row.actionId);
      if (!unchanged && !removed) {
        throw new WeekPlanReferenceError(
          'ACTION_NOT_AVAILABLE',
          field,
          'La acción no está disponible esta semana.',
          row.actionId,
          status,
        );
      }
      out.push({ ...row, contractDigest: prev.contractDigest });
    }

    return out;
  }

  private async continuablePlan(userId: string) {
    const row = await this.prisma.weekPlan.findFirst({
      where: { userId, status: WEEK_PLAN_STATUS_CONFIRMED, planId: { not: null } },
      orderBy: { confirmedAt: 'desc' },
      select: {
        planId: true,
        plan: { select: { id: true, title: true, territory: true, stage: true, status: true } },
      },
    });
    if (!row?.plan || row.plan.stage !== 'ACTIVE' || row.plan.status !== 'ACTIVE') return null;
    return {
      id: row.plan.id,
      title: row.plan.title,
      territory: row.plan.territory as PlanTerritory | null,
    };
  }

  private draftShape(
    row: { id: string; weekStart: string; revision: number; payload: unknown; updatedAt: Date; version: string; status: string },
    stale: boolean,
  ) {
    return {
      id: row.id,
      weekStart: row.weekStart,
      revision: row.revision,
      payload: readPayload(row.payload, row.version),
      updatedAt: row.updatedAt.toISOString(),
      stale,
      status: row.status,
    };
  }

  async draftView(userId: string) {
    const today = this.clock.today();
    const bounds = weekBounds(today);
    const draft = await this.prisma.weekPlan.findFirst({
      where: { userId, status: WEEK_PLAN_STATUS_DRAFT },
      select: { id: true, weekStart: true, revision: true, payload: true, updatedAt: true, version: true, status: true },
    });
    const stale = draft ? draft.weekStart < bounds.currentWeekStart : false;
    const plans = await this.memberPlans(userId);
    const schedules = await this.schedulesForPlans(plans);
    const availableActions = this.availableByWeek(plans, schedules, bounds.allowedWeekStarts);
    const refWeek = draft && stale ? bounds.currentWeekStart : draft?.weekStart ?? bounds.currentWeekStart;
    const payload = draft ? readPayload(draft.payload, draft.version) : emptyPayload();
    const draftReferences = this.draftReferencesFor(payload.references, refWeek, plans, schedules);
    const continuablePlan = await this.continuablePlan(userId);
    const suggestedTerritory = suggestTerritory(payload.focus?.area);

    return {
      today,
      timezone: TIMEZONE,
      currentWeekStart: bounds.currentWeekStart,
      nextWeekStart: bounds.nextWeekStart,
      suggestedWeekStart: suggestedWeekStart(today, draft?.weekStart ?? null, stale),
      allowedWeekStarts: bounds.allowedWeekStarts,
      availableActions,
      draftReferences,
      continuablePlan,
      suggestedTerritory,
      defaultReviewOn: draft ? defaultReviewOn(draft.weekStart) : defaultReviewOn(bounds.currentWeekStart),
      draft: draft ? this.draftShape(draft, stale) : null,
    };
  }

  private revalidateReferences(
    payload: WeekPlanPayload,
    weekStart: string,
    plans: PersonalPlanRow[],
    schedules: Awaited<ReturnType<typeof loadActionSchedules>>,
    acknowledgeChanged: string[],
  ) {
    const catalog = buildAvailableActions(plans, schedules, weekStart);
    const ack = new Set(acknowledgeChanged);
    for (let index = 0; index < payload.references.length; index += 1) {
      const ref = payload.references[index]!;
      const field = `references[${index}]`;
      const { status } = referenceStatus(ref.actionId, ref.contractDigest, catalog, plans, schedules, weekStart);
      if (status === 'AVAILABLE') {
        const available = catalog.find((row) => row.actionId === ref.actionId);
        if (!available) {
          throw new WeekPlanReferenceError('ACTION_NOT_AVAILABLE', field, 'La acción no está disponible esta semana.', ref.actionId, status);
        }
        validatePlacements(field, available, ref.placements);
        continue;
      }
      if (status === 'CHANGED') {
        if (!ack.has(ref.actionId)) {
          throw new WeekPlanReferenceError('ACTION_CHANGED', field, 'Esta acción cambió en su plan.', ref.actionId, status);
        }
        const available = catalog.find((row) => row.actionId === ref.actionId);
        if (!available) {
          throw new WeekPlanReferenceError('ACTION_NOT_AVAILABLE', field, 'La acción no está disponible esta semana.', ref.actionId, status);
        }
        validatePlacements(field, available, ref.placements);
        continue;
      }
      throw new WeekPlanReferenceError(
        'ACTION_NOT_AVAILABLE',
        field,
        'La acción no está disponible esta semana.',
        ref.actionId,
        status,
      );
    }
  }

  private planTitleFromPayload(payload: WeekPlanPayload): string {
    const note = payload.focus?.note?.trim();
    if (note) return note.slice(0, 180);
    const first = payload.newActions[0]?.title?.trim();
    if (first) return first.slice(0, 180);
    return 'Mi prioridad de la semana';
  }

  private outcomeCriterion(payload: WeekPlanPayload): { soughtOutcome: string; criterion: string } {
    const outcome = payload.result?.outcome?.trim() ?? '';
    const recognition = payload.result?.recognition?.trim();
    if (recognition) return { soughtOutcome: outcome, criterion: recognition };
    if (payload.result?.recognitionUnsure) {
      return { soughtOutcome: outcome, criterion: `Reconozco que ocurrió cuando: ${outcome}` };
    }
    return { soughtOutcome: outcome, criterion: outcome };
  }

  async confirmDraft(
    userId: string,
    body: {
      expectedRevision: number;
      commandKey: string;
      territory?: unknown;
      reviewOn?: unknown;
      reviewTime?: unknown;
      reviewDurationMin?: unknown;
      continuePlanId?: string | null;
      newPriority?: boolean;
      actions?: { key: string; contentTags?: unknown; healthLimit?: unknown; conversation?: unknown }[];
      acknowledgeChanged?: string[];
    },
  ) {
    const commandKey = typeof body.commandKey === 'string' ? body.commandKey.trim() : '';
    if (!commandKey || commandKey.length > 80) {
      throw new BadRequestException({ message: 'La clave de confirmación no es válida.', code: 'INVALID_COMMAND_KEY' });
    }

    const acknowledgeChanged = Array.isArray(body.acknowledgeChanged)
      ? body.acknowledgeChanged.filter((id): id is string => typeof id === 'string')
      : [];
    const continuePlanId = body.continuePlanId?.trim() || null;
    const newPriority = body.newPriority === true;
    const territory = parsePlanTerritory(body.territory);
    const today = this.clock.today();

    const tagByKey = new Map<string, { tags: ContentTag[]; healthLimit?: unknown; conversation?: unknown }>();
    if (Array.isArray(body.actions)) {
      for (const row of body.actions) {
        if (!row || typeof row !== 'object' || typeof row.key !== 'string') continue;
        const parsed = parseContentTags(row.contentTags);
        if (parsed === null) {
          throw new BadRequestException({ message: 'Las marcas de contenido no son válidas.', code: 'INVALID_CONTENT_TAGS' });
        }
        tagByKey.set(row.key, { tags: parsed, healthLimit: row.healthLimit, conversation: row.conversation });
      }
    }

    const view = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;

      const draft = await tx.weekPlan.findFirst({ where: { userId, status: WEEK_PLAN_STATUS_DRAFT } });
      if (!draft) {
        const confirmed = await tx.weekPlan.findFirst({
          where: { userId, status: WEEK_PLAN_STATUS_CONFIRMED },
          orderBy: { confirmedAt: 'desc' },
        });
        if (!confirmed) {
          throw new BadRequestException({ message: 'No hay una semana para confirmar.', code: 'NO_WEEK_DRAFT' });
        }
        const byKey = await tx.weekPlan.findFirst({ where: { userId, confirmCommandKey: commandKey } });
        if (byKey) {
          const payload = readPayload(byKey.payload, byKey.version);
          const reviewOn =
            body.reviewOn === undefined ? (payload.reviewAt ?? defaultReviewOn(byKey.weekStart)) : parseReviewOn(body.reviewOn, byKey.weekStart);
          const hash = confirmContentHash({
            weekStart: byKey.weekStart,
            payload,
            territory,
            reviewOn,
            continuePlanId,
          });
          if (byKey.confirmContentHash === hash) {
            return { row: byKey, payload, createdPlanId: byKey.planId, repeated: true };
          }
          throw new ConflictException({ message: 'Esta clave ya se usó con otro contenido.', code: 'COMMAND_KEY_REUSED' });
        }
        if (confirmed.confirmCommandKey === commandKey) {
          const payload = readPayload(confirmed.payload, confirmed.version);
          const reviewOn =
            body.reviewOn === undefined ? (payload.reviewAt ?? defaultReviewOn(confirmed.weekStart)) : parseReviewOn(body.reviewOn, confirmed.weekStart);
          const hash = confirmContentHash({
            weekStart: confirmed.weekStart,
            payload,
            territory,
            reviewOn,
            continuePlanId,
          });
          if (confirmed.confirmContentHash === hash) {
            return { row: confirmed, payload, createdPlanId: confirmed.planId, repeated: true };
          }
          throw new ConflictException({ message: 'Esta clave ya se usó con otro contenido.', code: 'COMMAND_KEY_REUSED' });
        }
        throw new ConflictException({
          message: 'La semana ya estaba confirmada.',
          code: 'WEEK_PLAN_CONFIRMED',
          weekPlan: this.draftShape(confirmed, confirmed.weekStart < weekBounds(today).currentWeekStart),
          planId: confirmed.planId,
        });
      }

      if (draft.revision !== body.expectedRevision) {
        throw new ConflictException({
          message: 'Esta semana cambió en otra pestaña.',
          code: 'STALE_WEEK_PLAN',
          currentRevision: draft.revision,
          draft: this.draftShape(draft, draft.weekStart < weekBounds(today).currentWeekStart),
        });
      }

      const existingConfirmed = await tx.weekPlan.findFirst({
        where: { userId, weekStart: draft.weekStart, status: WEEK_PLAN_STATUS_CONFIRMED },
      });
      if (existingConfirmed) {
        if (existingConfirmed.confirmCommandKey === commandKey) {
          const payload = readPayload(existingConfirmed.payload, existingConfirmed.version);
          const hash = confirmContentHash({
            weekStart: existingConfirmed.weekStart,
            payload,
            territory,
            reviewOn: payload.reviewAt ?? defaultReviewOn(existingConfirmed.weekStart),
            continuePlanId,
          });
          if (existingConfirmed.confirmContentHash === hash) {
            return { row: existingConfirmed, payload, createdPlanId: existingConfirmed.planId, repeated: true };
          }
          throw new ConflictException({ message: 'Esta clave ya se usó con otro contenido.', code: 'COMMAND_KEY_REUSED' });
        }
        throw new ConflictException({
          message: 'La semana ya estaba confirmada.',
          code: 'WEEK_PLAN_CONFIRMED',
          weekPlan: this.draftShape(existingConfirmed, existingConfirmed.weekStart < weekBounds(today).currentWeekStart),
          planId: existingConfirmed.planId,
        });
      }

      let payload = readPayload(draft.payload, draft.version);
      const reviewOn = body.reviewOn === undefined ? defaultReviewOn(draft.weekStart) : parseReviewOn(body.reviewOn, draft.weekStart);
      const reviewTime = body.reviewTime === undefined ? (payload.reviewTime ?? null) : parseReviewTime(body.reviewTime);
      const reviewDurationMin =
        reviewTime == null
          ? null
          : body.reviewDurationMin === undefined
            ? (payload.reviewDurationMin ?? 15)
            : parseReviewDurationMin(body.reviewDurationMin);
      payload = mergePayload(payload, { reviewAt: reviewOn, reviewTime, reviewDurationMin });

      const plans = await this.memberPlans(userId);
      const schedules = await this.schedulesForPlans(plans);
      this.revalidateReferences(payload, draft.weekStart, plans, schedules, acknowledgeChanged);
      assertCrossRefs(payload);

      try {
        assertConfirmable({
          payload,
          weekStart: draft.weekStart,
          territory,
          reviewOn,
          continuePlanId,
          newPriority,
        });
      } catch (err) {
        if (err instanceof WeekPlanConfirmError) {
          throw new UnprocessableEntityException({ message: err.message, code: err.code, field: err.field });
        }
        throw err;
      }

      const creatingPlan = payload.newActions.length > 0 && !continuePlanId;
      let createdPlanId: string | null = null;
      const hash = confirmContentHash({
        weekStart: draft.weekStart,
        payload,
        territory,
        reviewOn,
        continuePlanId,
      });

      if (continuePlanId) {
        const linked = await tx.weekPlan.findFirst({ where: { userId, planId: continuePlanId, status: WEEK_PLAN_STATUS_CONFIRMED } });
        const plan = await tx.personalPlan.findFirst({ where: { id: continuePlanId, userId, stage: 'ACTIVE', status: 'ACTIVE' } });
        if (!linked || !plan) {
          throw new UnprocessableEntityException({ message: 'Ese plan no se puede continuar aquí.', code: 'PLAN_NOT_CONTINUABLE' });
        }
      }

      if (creatingPlan && territory) {
        for (const action of payload.newActions) {
          const marks = tagByKey.get(action.key)?.tags ?? [];
          try {
            await this.journey.assertMemberContentTags(userId, marks, {
              healthLimit: tagByKey.get(action.key)?.healthLimit,
              conversation: tagByKey.get(action.key)?.conversation,
            });
          } catch (err) {
            if (err instanceof ForbiddenException) throw err;
            throw err;
          }
        }

        const title = this.planTitleFromPayload(payload);
        const { soughtOutcome, criterion } = this.outcomeCriterion(payload);
        const contract = buildOutcomeContract({
          change: title,
          soughtOutcome,
          criterion,
          checkAt: reviewOn,
          effectiveFrom: today,
        });

        const plan = await tx.personalPlan.create({
          data: {
            userId,
            title,
            outcome: soughtOutcome,
            status: 'ACTIVE',
            stage: 'ACTIVE',
            territory,
            entry: 'NO_DIRECTION',
            activatedAt: journeyNow(this.clock),
            reviewAt: new Date(`${reviewOn}T12:00:00.000Z`),
            outcomeContract: asJson({ current: contract, history: [] }),
            criterionText: contract.criterion,
            criterionStatus: 'CONFIRMED',
          },
        });
        createdPlanId = plan.id;

        const sunday = weekEndSunday(draft.weekStart);
        for (const [index, row] of payload.newActions.entries()) {
          const marks = tagByKey.get(row.key)?.tags ?? [];
          const conversation = tagByKey.get(row.key)?.conversation;
          const conversationOutcome =
            marks.includes('CONFRONTATION') && conversation === 'VIABLE' ? 'VIABLE' : null;
          const freq = row.frequency!;
          const created = await tx.planAction.create({
            data: {
              planId: plan.id,
              title: row.title.slice(0, 180),
              doneWhen: row.doneWhen!.slice(0, 500),
              position: index,
              occasionsPerWeek: freq.kind === 'WEEKLY' ? freq.occasionsPerWeek : null,
              minutesPerOccasion: row.minutesPerOccasion,
              origin: 'MEMBER',
              effectiveFrom: today,
              contentTags: marks,
              conversationOutcome,
            },
          });
          if (freq.kind === 'ONCE') {
            await tx.actionSchedule.create({
              data: {
                actionId: created.id,
                effectiveFrom: new Date(`${today}T12:00:00.000Z`),
                effectiveTo: new Date(`${sunday}T12:00:00.000Z`),
                kind: 'FLEXIBLE',
                occasionsPerWeek: 1,
                source: 'CREATE',
              },
            });
          }
        }
      }

      const updated = await tx.weekPlan.update({
        where: { id: draft.id },
        data: {
          status: WEEK_PLAN_STATUS_CONFIRMED,
          payload: payload as Prisma.InputJsonValue,
          confirmedAt: journeyNow(this.clock),
          confirmCommandKey: commandKey,
          confirmContentHash: hash,
          planId: createdPlanId ?? continuePlanId ?? null,
          revision: draft.revision + 1,
        },
      });

      return { row: updated, payload, createdPlanId: createdPlanId ?? continuePlanId ?? null, repeated: false };
    });

    const bounds = weekBounds(this.clock.today());
    const base = await this.draftView(userId);
    return {
      ...base,
      draft: this.draftShape(view.row, view.row.weekStart < bounds.currentWeekStart),
      createdPlanId: view.createdPlanId,
      repeated: view.repeated,
    };
  }

  async saveDraft(
    userId: string,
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
    const today = this.clock.today();
    const weekError = validateWeekStart(body.weekStart, today);
    if (weekError?.code === 'INVALID_WEEK_START') {
      throw new BadRequestException({ message: 'La semana elegida no es válida.', code: 'INVALID_WEEK_START' });
    }
    if (weekError?.code === 'WEEK_TOO_FAR') {
      throw new BadRequestException({ message: 'Solo puedes organizar esta semana o la siguiente.', code: 'WEEK_TOO_FAR' });
    }
    if (weekError?.code === 'WEEK_PASSED') {
      throw new ConflictException({
        message: 'Esa semana ya terminó.',
        code: 'WEEK_PASSED',
        currentWeekStart: weekError.currentWeekStart,
      });
    }

    let patch: Parameters<typeof mergePayload>[1] = {};
    try {
      if (body.commitments !== undefined) patch = { ...patch, commitments: parseCommitments(body.commitments) };
      if (body.rest !== undefined) patch = { ...patch, rest: parseRest(body.rest) };
      if (body.focus !== undefined) patch = { ...patch, focus: parseFocus(body.focus) };
      if (body.result !== undefined) patch = { ...patch, result: parseResult(body.result) };
      if (body.spaces !== undefined) patch = { ...patch, spaces: parseSpaces(body.spaces) };
      if (body.obstacles !== undefined) patch = { ...patch, obstacles: parseWeekObstacles(body.obstacles) };
      if (body.actions !== undefined) {
        patch = {
          ...patch,
          newActions: parseNewActions(body.actions.newActions ?? []),
        };
      }
    } catch (err) {
      if (err instanceof WeekPlanInputError) {
        throw new UnprocessableEntityException({ message: err.message, code: err.code, field: err.field });
      }
      throw err;
    }

    const hasSection =
      body.commitments !== undefined ||
      body.rest !== undefined ||
      body.focus !== undefined ||
      body.result !== undefined ||
      body.actions !== undefined ||
      body.spaces !== undefined ||
      body.obstacles !== undefined;
    if (!hasSection) {
      throw new BadRequestException({ message: 'No hay nada que guardar.', code: 'SECTION_NOT_AVAILABLE' });
    }

    let referenceShapes: Omit<ActionReference, 'contractDigest'>[] | undefined;
    if (body.actions?.references !== undefined) {
      try {
        referenceShapes = parseReferencesShape(body.actions.references);
      } catch (err) {
        if (err instanceof WeekPlanInputError) {
          throw new UnprocessableEntityException({ message: err.message, code: err.code, field: err.field });
        }
        throw err;
      }
    }

    const acknowledgeChanged = Array.isArray(body.acknowledgeChanged)
      ? body.acknowledgeChanged.filter((id): id is string => typeof id === 'string')
      : [];

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
        const existing = await tx.weekPlan.findFirst({
          where: { userId, status: WEEK_PLAN_STATUS_DRAFT },
        });
        if (!existing) {
          if (body.expectedRevision !== 0) {
            throw new ConflictException({
              message: 'Esta semana cambió en otra pestaña.',
              code: 'STALE_WEEK_PLAN',
              currentRevision: 0,
              draft: null,
            });
          }
          let payload = mergePayload(emptyPayload(), patch);
          if (referenceShapes !== undefined) {
            const plans = await this.memberPlans(userId);
            const schedules = await this.schedulesForPlans(plans);
            payload = {
              ...payload,
              references: this.normalizeReferences(referenceShapes, [], body.weekStart, plans, schedules, acknowledgeChanged),
            };
          }
          assertCrossRefs(payload);
          await tx.weekPlan.create({
            data: {
              userId,
              weekStart: body.weekStart,
              status: WEEK_PLAN_STATUS_DRAFT,
              version: WEEK_PLAN_VERSION,
              revision: 1,
              payload: payload as Prisma.InputJsonValue,
            },
          });
          return;
        }
        if (existing.revision !== body.expectedRevision) {
          throw new ConflictException({
            message: 'Esta semana cambió en otra pestaña.',
            code: 'STALE_WEEK_PLAN',
            currentRevision: existing.revision,
            draft: {
              id: existing.id,
              weekStart: existing.weekStart,
              revision: existing.revision,
              payload: readPayload(existing.payload, existing.version),
              updatedAt: existing.updatedAt.toISOString(),
              stale: existing.weekStart < weekBounds(today).currentWeekStart,
            },
          });
        }
        const base = readPayload(existing.payload, existing.version);
        let payload = mergePayload(base, patch);
        if (referenceShapes !== undefined) {
          const plans = await this.memberPlans(userId);
          const schedules = await this.schedulesForPlans(plans);
          payload = {
            ...payload,
            references: this.normalizeReferences(
              referenceShapes,
              base.references,
              body.weekStart,
              plans,
              schedules,
              acknowledgeChanged,
            ),
          };
        }
        assertCrossRefs(payload);
        await tx.weekPlan.update({
          where: { id: existing.id },
          data: {
            weekStart: body.weekStart,
            version: WEEK_PLAN_VERSION,
            revision: existing.revision + 1,
            payload: payload as Prisma.InputJsonValue,
          },
        });
      });
    } catch (err) {
      if (err instanceof WeekPlanReferenceError) {
        throw new UnprocessableEntityException({
          message: err.message,
          code: err.code,
          field: err.field,
          actionId: err.actionId,
          status: err.status as ReferenceStatus,
        });
      }
      if (err instanceof WeekPlanInputError) {
        throw new UnprocessableEntityException({ message: err.message, code: err.code, field: err.field });
      }
      if (err instanceof ConflictException) throw err;
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const current = await this.prisma.weekPlan.findFirst({
          where: { userId, status: WEEK_PLAN_STATUS_DRAFT },
        });
        throw new ConflictException({
          message: 'Esta semana cambió en otra pestaña.',
          code: 'STALE_WEEK_PLAN',
          currentRevision: current?.revision ?? 0,
          draft: current
            ? {
                id: current.id,
                weekStart: current.weekStart,
                revision: current.revision,
                payload: readPayload(current.payload, current.version),
                updatedAt: current.updatedAt.toISOString(),
                stale: current.weekStart < weekBounds(today).currentWeekStart,
              }
            : null,
        });
      }
      throw err;
    }

    return this.draftView(userId);
  }

  async saveOrganization(
    userId: string,
    weekStart: string,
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
    const today = this.clock.today();
    const weekError = validateWeekStart(weekStart, today);
    if (weekError?.code === 'INVALID_WEEK_START') {
      throw new BadRequestException({ message: 'La semana elegida no es válida.', code: 'INVALID_WEEK_START' });
    }
    if (weekError?.code === 'WEEK_PASSED') {
      throw new ConflictException({
        message: 'Esa semana ya terminó.',
        code: 'WEEK_PASSED',
        currentWeekStart: weekError.currentWeekStart,
      });
    }

    let patch: Parameters<typeof mergePayload>[1] = {};
    try {
      if (body.commitments !== undefined) patch = { ...patch, commitments: parseCommitments(body.commitments) };
      if (body.rest !== undefined) patch = { ...patch, rest: parseRest(body.rest) };
      if (body.spaces !== undefined) patch = { ...patch, spaces: parseSpaces(body.spaces) };
      if (body.obstacles !== undefined) patch = { ...patch, obstacles: parseWeekObstacles(body.obstacles) };
    } catch (err) {
      if (err instanceof WeekPlanInputError) {
        throw new UnprocessableEntityException({ message: err.message, code: err.code, field: err.field });
      }
      throw err;
    }

    const hasSection =
      body.commitments !== undefined ||
      body.rest !== undefined ||
      body.actions?.references !== undefined ||
      body.spaces !== undefined ||
      body.obstacles !== undefined;
    if (!hasSection) {
      throw new BadRequestException({ message: 'No hay nada que guardar.', code: 'SECTION_NOT_AVAILABLE' });
    }

    let referenceShapes: Omit<ActionReference, 'contractDigest'>[] | undefined;
    if (body.actions?.references !== undefined) {
      try {
        referenceShapes = parseReferencesShape(body.actions.references);
      } catch (err) {
        if (err instanceof WeekPlanInputError) {
          throw new UnprocessableEntityException({ message: err.message, code: err.code, field: err.field });
        }
        throw err;
      }
    }

    if (body.actions && typeof body.actions === 'object' && 'newActions' in body.actions) {
      throw new BadRequestException({
        message: 'Para cambiar una acción, usa Diseñar o tu plan.',
        code: 'SECTION_NOT_AVAILABLE',
      });
    }

    const acknowledgeChanged = Array.isArray(body.acknowledgeChanged)
      ? body.acknowledgeChanged.filter((id): id is string => typeof id === 'string')
      : [];

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
        const row = await tx.weekPlan.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
        if (!row || row.status !== WEEK_PLAN_STATUS_CONFIRMED) {
          throw new NotFoundException({ message: 'No hay una semana organizada para ajustar.', code: 'WEEK_NOT_ORGANIZED' });
        }
        if (row.revision !== body.expectedRevision) {
          const payload = readPayload(row.payload, row.version);
          throw new ConflictException({
            message: 'Esta semana cambió en otra pestaña.',
            code: 'STALE_WEEK_PLAN',
            currentRevision: row.revision,
            organization: { id: row.id, weekStart: row.weekStart, revision: row.revision, payload },
          });
        }

        const base = readPayload(row.payload, row.version);
        let payload = mergePayload(base, patch);
        if (referenceShapes !== undefined) {
          const plans = await this.memberPlans(userId);
          const schedules = await this.schedulesForPlans(plans);
          payload = {
            ...payload,
            references: this.normalizeReferences(
              referenceShapes,
              base.references,
              weekStart,
              plans,
              schedules,
              acknowledgeChanged,
            ),
          };
        }
        assertCrossRefs(payload);

        await tx.weekPlanSnapshot.create({
          data: {
            userId,
            weekStart,
            weekPlanId: row.id,
            payload: row.payload as Prisma.InputJsonValue,
            version: row.version,
            reason: 'EDIT',
          },
        });

        await tx.weekPlan.update({
          where: { id: row.id },
          data: {
            revision: row.revision + 1,
            payload: payload as Prisma.InputJsonValue,
          },
        });
      });
    } catch (err) {
      if (err instanceof WeekPlanReferenceError) {
        throw new UnprocessableEntityException({
          message: err.message,
          code: err.code,
          field: err.field,
          actionId: err.actionId,
          status: err.status as ReferenceStatus,
        });
      }
      if (err instanceof ConflictException || err instanceof NotFoundException) throw err;
      throw err;
    }

    return this.weekView(userId, weekStart);
  }

  async entryView(userId: string) {
    const base = await this.draftView(userId);
    const today = this.clock.today();
    const current = base.currentWeekStart;
    const confirmed = await this.prisma.weekPlan.findUnique({
      where: { userId_weekStart: { userId, weekStart: current } },
      select: { status: true, reviewCompletedAt: true, payload: true, version: true },
    });
    const organizedCurrent = confirmed?.status === WEEK_PLAN_STATUS_CONFIRMED;
    const pending = await this.prisma.weekPlan.findMany({
      where: { userId, status: WEEK_PLAN_STATUS_CONFIRMED, reviewCompletedAt: null },
      select: { weekStart: true, payload: true, version: true },
    });
    const reviewDueWeekStarts = pending
      .filter((row) => {
        const payload = readPayload(row.payload, row.version);
        const reviewAt = payload.reviewAt;
        return typeof reviewAt === 'string' && reviewAt <= today;
      })
      .map((row) => row.weekStart)
      .sort();

    let primaryEntry: 'organize' | 'resume_draft' | 'review_organization' | 'semana' | null = null;
    if (base.draft) primaryEntry = 'resume_draft';
    else if (!organizedCurrent) primaryEntry = 'organize';
    else if (reviewDueWeekStarts.includes(current)) primaryEntry = 'review_organization';
    else primaryEntry = 'semana';

    return {
      ...base,
      entry: {
        draftOpen: Boolean(base.draft),
        currentWeekOrganized: organizedCurrent,
        currentWeekStart: current,
        reviewDueWeekStarts,
        primaryEntry,
      },
    };
  }

  async weekView(userId: string, weekStart: string) {
    const today = this.clock.today();
    const invalid = validateWeekStart(weekStart, today);
    if (invalid?.code === 'INVALID_WEEK_START') {
      throw new BadRequestException({ message: 'La semana elegida no es válida.', code: 'INVALID_WEEK_START' });
    }
    const { nextWeekStart } = weekBounds(today);
    if (weekStart > addIsoDays(nextWeekStart, 7)) {
      throw new BadRequestException({ message: 'Semana fuera del rango visible.', code: 'WEEK_TOO_FAR' });
    }

    const row = await this.prisma.weekPlan.findUnique({
      where: { userId_weekStart: { userId, weekStart } },
    });
    const plans = await this.memberPlans(userId);
    const schedules = await this.schedulesForPlans(plans);
    const catalog = buildAvailableActions(plans, schedules, weekStart);
    const prevStart = addIsoDays(weekStart, -7);
    const prev = await this.prisma.weekPlan.findUnique({
      where: { userId_weekStart: { userId, weekStart: prevStart } },
    });
    const previousWeekPayload =
      prev?.status === WEEK_PLAN_STATUS_CONFIRMED ? readPayload(prev.payload, prev.version) : null;

    const payload = row ? readPayload(row.payload, row.version) : null;
    const draftReferences = payload ? this.draftReferencesFor(payload.references, weekStart, plans, schedules) : [];

    const registrableActionIds = new Set<string>();
    if (payload) {
      for (const ref of payload.references) registrableActionIds.add(ref.actionId);
      for (const na of payload.newActions) registrableActionIds.add(na.key);
    }
    if (row?.planId) {
      const plan = plans.find((p) => p.id === row.planId);
      for (const action of plan?.actions ?? []) registrableActionIds.add(action.id);
      if (payload) {
        for (const na of payload.newActions) {
          const match = plan?.actions.find((action) => action.title === na.title);
          if (match) registrableActionIds.add(match.id);
        }
      }
    }

    const oldestSnapshot = row?.status === WEEK_PLAN_STATUS_CONFIRMED
      ? await this.prisma.weekPlanSnapshot.findFirst({
        where: { weekPlanId: row.id },
        orderBy: { createdAt: 'asc' },
        select: { payload: true, version: true, createdAt: true },
      })
      : null;
    const planningBaseline =
      oldestSnapshot && row
        ? {
            payload: readPayload(oldestSnapshot.payload, oldestSnapshot.version),
            capturedAt: oldestSnapshot.createdAt.toISOString(),
          }
        : null;

    const openDraft =
      row?.status === WEEK_PLAN_STATUS_DRAFT
        ? {
            id: row.id,
            revision: row.revision,
            payload,
            updatedAt: row.updatedAt.toISOString(),
          }
        : null;

    const organization =
      row?.status === WEEK_PLAN_STATUS_CONFIRMED && payload
        ? {
            id: row.id,
            weekStart: row.weekStart,
            revision: row.revision,
            payload,
            confirmedAt: row.confirmedAt?.toISOString() ?? null,
            reviewAt: payload.reviewAt ?? null,
            reviewCompletedAt: row.reviewCompletedAt?.toISOString() ?? null,
            organizationReview: row.organizationReview ?? null,
            planId: row.planId,
          }
        : null;

    return {
      today,
      timezone: TIMEZONE,
      weekStart,
      organization,
      openDraft,
      previousWeekPayload,
      planningBaseline,
      catalog: { available: catalog, references: draftReferences },
      registrableActionIds: [...registrableActionIds],
    };
  }

  async saveOrganizationReview(
    userId: string,
    weekStart: string,
    body: { review: unknown; prepareDraft?: boolean },
  ) {
    const today = this.clock.today();
    let review: OrganizationReview;
    try {
      review = parseOrganizationReview(body.review);
    } catch {
      throw new UnprocessableEntityException({ message: 'La revisión no es válida.', code: 'ORGANIZATION_REVIEW_INVALID' });
    }

    const row = await this.prisma.weekPlan.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
    if (!row || row.status !== WEEK_PLAN_STATUS_CONFIRMED) {
      throw new NotFoundException({ message: 'No hay una semana organizada para revisar.', code: 'WEEK_NOT_ORGANIZED' });
    }
    const payload = readPayload(row.payload, row.version);
    const requiresResult = Boolean(payload.newActions.length > 0 || row.planId);
    try {
      assertOrganizationReviewComplete(review, requiresResult && Boolean(payload.result?.outcome));
    } catch (err) {
      const code = err instanceof Error ? err.message : 'ORGANIZATION_REVIEW_INCOMPLETE';
      throw new UnprocessableEntityException({ message: 'Completa la revisión antes de guardar.', code });
    }

    await this.prisma.weekPlan.update({
      where: { id: row.id },
      data: {
        reviewCompletedAt: journeyNow(this.clock),
        organizationReview: review as Prisma.InputJsonValue,
      },
    });

    if (body.prepareDraft && review.prepareNext === 'CONTINUE') {
      const nextStart = addIsoDays(weekStart, 7);
      const weekError = validateWeekStart(nextStart, today);
      if (!weekError) {
        const existingDraft = await this.prisma.weekPlan.findFirst({ where: { userId, status: WEEK_PLAN_STATUS_DRAFT } });
        const existingNext = await this.prisma.weekPlan.findUnique({ where: { userId_weekStart: { userId, weekStart: nextStart } } });
        if (!existingDraft && !existingNext) {
          const plans = await this.memberPlans(userId);
          const continuableId = row.planId;
          const references: ActionReference[] = [];
          if (continuableId) {
            const plan = plans.find((p) => p.id === continuableId);
            const schedules = await this.schedulesForPlans(plans);
            const catalog = buildAvailableActions(plans, schedules, nextStart);
            for (const action of plan?.actions ?? []) {
              const available = catalog.find((a) => a.actionId === action.id);
              if (available) {
                references.push({ actionId: action.id, placements: [], contractDigest: available.contractDigest });
              }
            }
          }
          const seed: WeekPlanPayload = {
            ...emptyPayload(),
            focus: payload.focus,
            references,
          };
          await this.prisma.weekPlan.create({
            data: {
              userId,
              weekStart: nextStart,
              status: WEEK_PLAN_STATUS_DRAFT,
              version: WEEK_PLAN_VERSION,
              revision: 1,
              payload: seed as Prisma.InputJsonValue,
            },
          });
        }
      }
    }

    return this.weekView(userId, weekStart);
  }

  /**
   * V12 non-mutating read of active plan actions, their week-specific placements (keyed by canonical actionId),
   * and execution records for a civil Monday week. Never creates a WeekPlan or materializes a Life week.
   */
  async readPlanPlacements(userId: string, weekStart: string, planId?: string | null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
      throw new BadRequestException({ code: 'INVALID_WEEK', message: 'La fecha de semana no es válida.' });
    }
    const today = this.clock.today();
    const weekEnd = weekEndSunday(weekStart);
    const trimmedPlanId = planId?.trim() || null;

    const allPlans = await this.memberPlans(userId);
    const activePlans = allPlans.filter((p) => p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE');
    let scopedPlans = activePlans;
    let planNotFound = false;
    if (trimmedPlanId) {
      const matched = allPlans.find((p) => p.id === trimmedPlanId);
      if (!matched) {
        planNotFound = true;
        scopedPlans = [];
      } else {
        scopedPlans = [matched];
      }
    }

    const schedules = await this.schedulesForPlans(scopedPlans);
    const available = buildAvailableActions(scopedPlans, schedules, weekStart);
    const availableByActionId = new Map(available.map((item) => [item.actionId, item]));

    const weekRow = await this.prisma.weekPlan.findUnique({
      where: { userId_weekStart: { userId, weekStart } },
    });
    const payload = weekRow ? readPayload(weekRow.payload, weekRow.version) : emptyPayload();

    const placementsByActionId: Record<string, ActionReference['placements']> = {};
    for (const ref of payload.references) {
      if (availableByActionId.has(ref.actionId)) {
        placementsByActionId[ref.actionId] = ref.placements;
      }
    }

    const actionIds = available.map((a) => a.actionId);
    const records = actionIds.length
      ? await this.prisma.actionRecord.findMany({
          where: {
            actionId: { in: actionIds },
            day: { gte: weekStart, lte: weekEnd },
          },
          orderBy: [{ day: 'asc' }, { updatedAt: 'asc' }],
        })
      : [];

    return {
      weekStart,
      weekEnd,
      today,
      revision: weekRow?.revision ?? 0,
      planNotFound,
      plans: scopedPlans.map((p) => ({
        id: p.id,
        title: p.title,
        stage: p.stage,
        territory: null as string | null,
      })),
      actions: available.map((a) => {
        const plan = scopedPlans.find((p) => p.id === a.planId);
        const rawAction = plan?.actions.find((act) => act.id === a.actionId);
        return {
          actionId: a.actionId,
          planId: a.planId,
          planTitle: a.planTitle,
          title: a.title,
          doneWhen: a.doneWhen,
          occasionsPerWeek: rawAction?.occasionsPerWeek ?? 1,
          minutesPerOccasion: a.minutesPerOccasion ?? rawAction?.minutesPerOccasion ?? null,
          cue: rawAction?.cue ?? null,
          contractDigest: a.contractDigest,
        };
      }),
      placementsByActionId,
      records: records.map((r) => ({
        id: r.id,
        actionId: r.actionId,
        day: r.day,
        occasionKey: r.occurrenceKey,
        status: r.status,
        note: r.note,
      })),
    };
  }

  /**
   * V12 atomic, idempotent placement of a single active PlanAction's sessions into a civil week's WeekPlan.
   * Preserves habitual LifeActivity untouched, supports multiple sessions per day, flexible empty placements,
   * optimistic CAS revision, and strict ownership verification.
   */
  async savePlanPlacements(
    userId: string,
    weekStart: string,
    body: {
      commandKey?: string;
      actionId: string;
      placements: unknown;
      expectedRevision?: number;
    },
  ) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
      throw new BadRequestException({ code: 'INVALID_WEEK', message: 'La fecha de semana no es válida.' });
    }
    const actionId = body.actionId?.trim();
    if (!actionId) {
      throw new BadRequestException({ code: 'ACTION_REQUIRED', message: 'Indica qué acción quieres ubicar.' });
    }

    const plans = await this.memberPlans(userId);
    const activePlans = plans.filter((p) => p.stage === 'ACTIVE' || p.stage === 'MAINTENANCE');
    const schedules = await this.schedulesForPlans(activePlans);
    const catalog = buildAvailableActions(activePlans, schedules, weekStart);
    const available = catalog.find((item) => item.actionId === actionId);
    if (!available) {
      throw new NotFoundException({
        code: 'ACTION_NOT_ACTIVE',
        message: 'Esa acción no está activa para esta semana.',
      });
    }

    let parsed: Omit<ActionReference, 'contractDigest'>[];
    try {
      parsed = parseReferencesShape([{ actionId, placements: body.placements ?? [] }]);
    } catch (err) {
      throw new BadRequestException({
        code: 'INVALID_PLACEMENTS',
        message: err instanceof Error ? err.message : 'Las ubicaciones indicadas no son válidas.',
      });
    }
    const nextRef: ActionReference = {
      actionId,
      placements: parsed[0]?.placements ?? [],
      contractDigest: available.contractDigest,
    };

    const existing = await this.prisma.weekPlan.findUnique({
      where: { userId_weekStart: { userId, weekStart } },
    });

    if (
      typeof body.expectedRevision === 'number' &&
      (existing?.revision ?? 0) !== body.expectedRevision
    ) {
      throw new ConflictException({
        code: 'CONFLICT_REVISION',
        message: 'La semana cambió en otra pestaña. Vuelve a cargar antes de guardar.',
      });
    }

    if (!existing) {
      const payload: WeekPlanPayload = {
        ...emptyPayload(),
        references: nextRef.placements.length > 0 ? [nextRef] : [],
      };
      const created = await this.prisma.weekPlan.create({
        data: {
          userId,
          weekStart,
          status: WEEK_PLAN_STATUS_CONFIRMED,
          version: WEEK_PLAN_VERSION,
          revision: 1,
          confirmedAt: journeyNow(this.clock),
          confirmCommandKey: body.commandKey?.trim() || null,
          payload: payload as Prisma.InputJsonValue,
        },
      });
      return {
        weekStart,
        revision: created.revision,
        actionId,
        placements: nextRef.placements,
      };
    }

    const currentPayload = readPayload(existing.payload, existing.version);
    const otherRefs = currentPayload.references.filter((r) => r.actionId !== actionId);
    const nextReferences = nextRef.placements.length > 0 ? [...otherRefs, nextRef] : otherRefs;
    const prevRef = currentPayload.references.find((r) => r.actionId === actionId);
    if (
      prevRef &&
      JSON.stringify(prevRef.placements) === JSON.stringify(nextRef.placements)
    ) {
      return {
        weekStart,
        revision: existing.revision,
        actionId,
        placements: nextRef.placements,
      };
    }

    const nextPayload: WeekPlanPayload = {
      ...currentPayload,
      references: nextReferences,
    };
    const updated = await this.prisma.weekPlan.update({
      where: { id: existing.id },
      data: {
        revision: existing.revision + 1,
        payload: nextPayload as Prisma.InputJsonValue,
      },
    });
    return {
      weekStart,
      revision: updated.revision,
      actionId,
      placements: nextRef.placements,
    };
  }
}
