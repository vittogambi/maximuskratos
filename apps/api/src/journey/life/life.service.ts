import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isAdminRole } from '../../auth/admin-roles';
import { PrismaService } from '../../prisma/prisma.service';
import { addIsoDays, isMonday, weekStartMonday } from '../civil-date';
import { JourneyClock } from '../journey-clock';
import { payloadHash } from './command';
import { distributeActivity, distributeTemplate, templateTotals } from './distribution';
import { LifeError } from './errors';
import { captureRoutineSnapshot, mapRoutineSnapshot } from './routine-snapshot';
import {
  enumerateCivilDays,
  evaluateExecutionDatePolicy,
  isValidCivilDate,
} from '../execution-date-policy';
import { lifeLabEnabled, lifeSliceEnabled } from './life-slice-gate';
import type { ActivityRow, OccurrenceRow } from './model';
import { hadExecutionToday, policyOnDay, policyStartsOn, type PolicyRow } from './policy';
import { assertPlaceable, endClock, isLive, reconcileActivityWeek, virtualWeekItems } from './reconcile';
import {
  COMMITMENTS,
  INCORPORATIONS,
  TRACKINGS,
  TERRITORIES,
  TYPE_KEYS,
  compatibilitiesEqual,
  parseSchedule,
  scheduleEqual,
  type ScheduleDoc,
} from './schedule';
import { classifyWallClock, parseClock, TEMPLATE_WEEK_MINUTES } from './time';

function isoDate(value: Date | string): string {
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function dateIso(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

const TX = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  timeout: 60_000,
  maxWait: 10_000,
} as const;

@Injectable()
export class LifeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: JourneyClock,
  ) {}

  private guard(): void {
    if (!lifeSliceEnabled()) throw new LifeError('NOT_IN_PHASE', 'Este corte no está disponible.');
  }

  private async assertFoundation(userId: string): Promise<void> {
    this.guard();
    if (lifeLabEnabled()) return;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (isAdminRole(user?.role)) return;
    const foundation = await this.prisma.lifeFoundation.findUnique({ where: { userId } });
    if (!foundation) {
      throw new LifeError('FOUNDATION_REQUIRED', 'Completa la fundación de tu semana para entrar.');
    }
  }

  /**
   * One advisory lock per user serializes every life write in this slice.
   * Overlap is deferred to commit; identity and quota are decided after the lock.
   * Concurrent create+openWeek, policy conflict and same commandKey already prove
   * that extra FOR UPDATE or retries would not add an invariant.
   */
  private async lock(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`life:${userId}`}))`;
  }

  private async run<T>(userId: string, commandKey: string, payload: unknown, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    await this.assertFoundation(userId);
    if (!commandKey?.trim()) throw new LifeError('VALIDATION', 'Indica commandKey.');
    const hash = payloadHash(payload);
    return this.prisma.$transaction(
      async (tx) => {
        await this.lock(tx, userId);
        const existing = await tx.lifeCommand.findUnique({ where: { userId_commandKey: { userId, commandKey } } });
        if (existing) {
          if (existing.payloadHash !== hash) {
            throw new LifeError('COMMAND_MISMATCH', 'Esa clave ya se usó para otra operación.');
          }
          return existing.result as T;
        }
        const result = await work(tx);
        await tx.lifeCommand.create({
          data: { userId, commandKey, payloadHash: hash, result: asJson(result) },
        });
        return result;
      },
      TX,
    );
  }

  private mapPolicy(row: {
    id: string;
    activityId: string;
    revision: number;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    title: string;
    typeKey: string;
    territory: string | null;
    commitment: string;
    tracking: string;
    incorporation: string;
    exclusive: boolean;
    schedule: Prisma.JsonValue;
  }): PolicyRow {
    return {
      id: row.id,
      activityId: row.activityId,
      revision: row.revision,
      effectiveFrom: isoDate(row.effectiveFrom),
      effectiveTo: row.effectiveTo ? isoDate(row.effectiveTo) : null,
      title: row.title,
      typeKey: row.typeKey,
      territory: row.territory,
      commitment: row.commitment,
      tracking: row.tracking,
      incorporation: row.incorporation,
      exclusive: row.exclusive,
      schedule: parseSchedule(row.schedule),
    };
  }

  private mapOcc(row: {
    id: string;
    activityId: string;
    policyId: string;
    weekStart: string;
    slot: number;
    habitualKey: string;
    lineOrdinal: number;
    origin: string;
    shield: string | null;
    nominalMinutes: number | null;
    plannedDay: string | null;
    plannedStart: string | null;
    plannedEnd: string | null;
    spansNextDay: boolean;
    status: string;
    revision: number;
  }): OccurrenceRow {
    return {
      id: row.id,
      activityId: row.activityId,
      policyId: row.policyId,
      weekStart: row.weekStart,
      slot: row.slot,
      habitualKey: row.habitualKey,
      lineOrdinal: row.lineOrdinal,
      origin: row.origin as OccurrenceRow['origin'],
      shield: row.shield === 'EXECUTED' ? 'EXECUTED' : null,
      nominalMinutes: row.nominalMinutes,
      plannedDay: row.plannedDay,
      plannedStart: row.plannedStart,
      plannedEnd: row.plannedEnd,
      spansNextDay: row.spansNextDay,
      status: row.status as OccurrenceRow['status'],
      revision: row.revision,
    };
  }

  private async persistOccurrences(tx: Prisma.TransactionClient, rows: OccurrenceRow[]): Promise<void> {
    if (rows.length === 0) return;
    const ids = rows.map((row) => row.id);
    const existing = await tx.lifeOccurrence.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const have = new Set(existing.map((row) => row.id));
    const creates = rows.filter((row) => !have.has(row.id));
    const updates = rows.filter((row) => have.has(row.id));
    if (creates.length > 0) {
      await tx.lifeOccurrence.createMany({
        data: creates.map((row) => ({
          id: row.id,
          activityId: row.activityId,
          policyId: row.policyId,
          weekStart: row.weekStart,
          slot: row.slot,
          habitualKey: row.habitualKey,
          lineOrdinal: row.lineOrdinal,
          origin: row.origin,
          shield: row.shield,
          nominalMinutes: row.nominalMinutes,
          plannedDay: row.plannedDay,
          plannedStart: row.plannedStart,
          plannedEnd: row.plannedEnd,
          spansNextDay: row.spansNextDay,
          status: row.status,
          revision: row.revision,
        })),
      });
    }
    for (const row of updates) {
      await tx.lifeOccurrence.update({
        where: { id: row.id },
        data: {
          policyId: row.policyId,
          origin: row.origin,
          shield: row.shield,
          nominalMinutes: row.nominalMinutes,
          plannedDay: row.plannedDay,
          plannedStart: row.plannedStart,
          plannedEnd: row.plannedEnd,
          spansNextDay: row.spansNextDay,
          status: row.status,
          revision: row.revision,
        },
      });
    }
  }

  private async loadPolicies(tx: Prisma.TransactionClient, activityId: string): Promise<PolicyRow[]> {
    const rows = await tx.lifePolicyVersion.findMany({ where: { activityId }, orderBy: { effectiveFrom: 'asc' } });
    return rows.map((row) => this.mapPolicy(row));
  }

  private async reconcileWeek(
    tx: Prisma.TransactionClient,
    userId: string,
    activityId: string,
    weekStart: string,
    todayRef: string,
    changeFrom: string,
  ): Promise<void> {
    const realization = await tx.lifeWeekRealization.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
    if (!realization) return;
    const activity = await tx.lifeActivity.findUnique({ where: { id: activityId } });
    const archivedAt = activity?.archivedAt ? isoDate(activity.archivedAt) : null;
    const policies = await this.loadPolicies(tx, activityId);
    const occRows = await tx.lifeOccurrence.findMany({ where: { activityId, weekStart } });
    const result = reconcileActivityWeek({
      today: todayRef,
      weekStart,
      changeFrom,
      policies,
      occurrences: occRows.map((row) => this.mapOcc(row)),
      activityId,
      allocate: { id: () => randomUUID() },
      archivedAt,
    });
    await this.persistOccurrences(tx, result.occurrences);
  }

  private async reconcileCurrentWeek(tx: Prisma.TransactionClient, userId: string, activityId: string, changeFrom: string): Promise<void> {
    const today = this.clock.today();
    const weekStart = weekStartMonday(today);
    await this.reconcileWeek(tx, userId, activityId, weekStart, today, changeFrom);
  }

  private async snapshot(tx: Prisma.TransactionClient, userId: string) {
    const today = this.clock.today();
    const weekStart = weekStartMonday(today);
    const activities = await tx.lifeActivity.findMany({
      where: { userId },
        include: { policies: true, occurrences: { where: { weekStart }, orderBy: { slot: 'asc' } } },
        orderBy: { createdAt: 'asc' },
    });
    const realization = await tx.lifeWeekRealization.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
    return {
      today,
      weekStart,
      mode: realization ? 'REALIZED' : 'ABSENT',
      activities: activities.map((activity) => {
        const policies = activity.policies.map((row) => this.mapPolicy(row));
        const current = policyOnDay(policies, today);
        const occurrences = activity.occurrences.map((row) => this.mapOcc(row));
        const figures = distributeActivity({
          weekStart,
          occurrences,
          policies,
          territories: [current?.territory ?? null],
        });
        return {
          id: activity.id,
          kind: activity.kind,
          catalogKey: activity.catalogKey,
          archivedAt: activity.archivedAt ? isoDate(activity.archivedAt) : null,
          policyRevision: activity.policyRevision,
          policy: current,
          occurrences: occurrences.filter(isLive),
          allOccurrences: occurrences,
          figures,
        };
      }),
    };
  }

  async readTemplate(userId: string) {
    await this.assertFoundation(userId);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const today = this.clock.today();
      const activities = await tx.lifeActivity.findMany({
        where: { userId },
        include: { policies: true },
        orderBy: { createdAt: 'asc' },
      });
      const metrics = await tx.lifeMetricConfig.findMany({ where: { userId }, orderBy: { catalogKey: 'asc' } });
      const realizationCount = await tx.lifeWeekRealization.count({ where: { userId } });
      const rows = activities.map((activity) => {
        const policies = activity.policies.map((row) => this.mapPolicy(row));
        const open = policies.find((policy) => policy.effectiveTo === null) ?? null;
        const incorporated = open?.incorporation === 'INCORPORATED' && !activity.archivedAt;
        const figures = open && incorporated ? distributeTemplate(open.schedule) : { reservedMinutes: 0, estimatedMinutes: 0, totalMinutes: 0 };
        return {
          id: activity.id,
          kind: activity.kind,
          catalogKey: activity.catalogKey,
          archivedAt: activity.archivedAt ? isoDate(activity.archivedAt) : null,
          policyRevision: activity.policyRevision,
          policy: open,
          lineKeys: open?.schedule.lines.map((line) => line.key) ?? [],
          figures,
        };
      });
      const live = rows.filter((row) => !row.archivedAt);
      const figures = templateTotals(
        live
          .filter((row) => row.policy)
          .map((row) => ({ incorporation: row.policy!.incorporation, schedule: row.policy!.schedule })),
      );
      return {
        today,
        weekStart: weekStartMonday(today),
        templateMinutes: TEMPLATE_WEEK_MINUTES,
        figures,
        incorporatedCount: live.filter((row) => row.policy?.incorporation === 'INCORPORATED').length,
        wishCount: live.filter((row) => row.policy?.incorporation === 'ASPIRATIONAL').length,
        activities: rows,
        metrics: metrics.map((row) => ({
          id: row.id,
          catalogKey: row.catalogKey,
          title: row.title,
          unit: row.unit,
          aggregation: row.aggregation,
          period: row.period,
          targetOp: row.targetOp,
          targetValue: row.targetValue,
          tracking: row.tracking,
        })),
        realizationCount,
      };
    }, TX);
  }

  async readSnapshot(userId: string) {
    await this.assertFoundation(userId);
    return this.prisma.$transaction(
      async (tx) => {
        await this.lock(tx, userId);
        return this.snapshot(tx, userId);
      },
      TX,
    );
  }

  async readWeek(userId: string, weekStart: string) {
    await this.assertFoundation(userId);
    if (!isMonday(weekStart)) throw new LifeError('WEEK_NOT_MONDAY', 'La semana empieza un lunes.');
    const today = this.clock.today();
    const current = weekStartMonday(today);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const realization = await tx.lifeWeekRealization.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
      const activities = await tx.lifeActivity.findMany({
        where: { userId },
        include: { policies: true, occurrences: { where: { weekStart } } },
      });
      if (realization) {
        return {
          mode: 'REALIZED' as const,
          weekStart,
          activities: activities.map((activity) => ({
            id: activity.id,
            archivedAt: activity.archivedAt ? isoDate(activity.archivedAt) : null,
            occurrences: activity.occurrences.map((row) => this.mapOcc(row)),
            policies: activity.policies.map((row) => this.mapPolicy(row)),
          })),
        };
      }
      const mode = weekStart < current ? 'VIRTUAL' : 'FORECAST';
      const weekEnd = addDaysCompareIso(weekStart, 6);
      return {
        mode,
        weekStart,
        activities: activities
          .map((activity) => {
            const policies = activity.policies.map((row) => this.mapPolicy(row));
            const coversWeek = policies.some((policy) => policy.effectiveFrom <= weekEnd && (policy.effectiveTo === null || policy.effectiveTo > weekStart));
            if (!coversWeek) return null;
            return {
              id: activity.id,
              items: virtualWeekItems({ weekStart, activityId: activity.id, policies }),
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null),
      };
    }, TX);
  }

  createActivity(
    userId: string,
    body: {
      commandKey: string;
      catalogKey?: string | null;
      kind?: string;
      title: string;
      typeKey: string;
      commitment: string;
      tracking: string;
      incorporation: string;
      schedule: unknown;
      exclusive?: boolean;
      territory?: string | null;
    },
  ) {
    return this.run(userId, body.commandKey, { op: 'createActivity', ...body }, async (tx) => {
      if (body.kind === 'METRIC' || body.typeKey === 'metric') {
        throw new LifeError('METRIC_NOT_IN_PHASE', 'Los indicadores cuantitativos no entran en esta fase.');
      }
      if (body.kind != null && body.kind !== 'BLOCK') {
        throw new LifeError('VALIDATION', 'Ese tipo de actividad no existe.');
      }
      const title = body.title?.trim();
      if (!title) throw new LifeError('VALIDATION', 'El nombre no puede estar vacío.');
      if (!TYPE_KEYS.includes(body.typeKey as (typeof TYPE_KEYS)[number])) {
        throw new LifeError('VALIDATION', 'Ese tipo no existe.');
      }
      if (!COMMITMENTS.includes(body.commitment as (typeof COMMITMENTS)[number])) {
        throw new LifeError('VALIDATION', 'Ese compromiso no existe.');
      }
      if (!TRACKINGS.includes(body.tracking as (typeof TRACKINGS)[number])) {
        throw new LifeError('VALIDATION', 'Ese seguimiento no existe.');
      }
      if (!INCORPORATIONS.includes(body.incorporation as (typeof INCORPORATIONS)[number])) {
        throw new LifeError('VALIDATION', 'Esa incorporación no existe.');
      }
      if (body.territory != null && !TERRITORIES.includes(body.territory as (typeof TERRITORIES)[number])) {
        throw new LifeError('VALIDATION', 'Ese ámbito no existe.');
      }
      const schedule = parseSchedule(body.schedule);
      const today = this.clock.today();
      const activity = await tx.lifeActivity.create({
        data: {
          userId,
          kind: 'BLOCK',
          catalogKey: body.catalogKey ?? null,
          policyRevision: 1,
        },
      });
      await tx.lifePolicyVersion.create({
        data: {
          activityId: activity.id,
          revision: 1,
          effectiveFrom: dateIso(today),
          title,
          typeKey: body.typeKey,
          territory: body.territory ?? null,
          commitment: body.commitment,
          tracking: body.tracking,
          incorporation: body.incorporation,
          exclusive: body.exclusive ?? true,
          schedule: asJson(schedule),
        },
      });
      await this.reconcileCurrentWeek(tx, userId, activity.id, today);
      await captureRoutineSnapshot(tx, userId, 'TEMPLATE_CHANGED', body.commandKey);
      return this.snapshot(tx, userId);
    });
  }

  revisePolicy(
    userId: string,
    activityId: string,
    body: {
      commandKey: string;
      expectedPolicyRevision: number;
      title?: string;
      commitment?: string;
      tracking?: string;
      incorporation?: string;
      schedule?: unknown;
      exclusive?: boolean;
      territory?: string | null;
    },
  ) {
    return this.run(userId, body.commandKey, { op: 'revisePolicy', activityId, ...body }, async (tx) => {
      const activity = await tx.lifeActivity.findFirst({ where: { id: activityId, userId } });
      if (!activity) throw new LifeError('NOT_FOUND', 'No está esa actividad.');
      if (activity.policyRevision !== body.expectedPolicyRevision) {
        throw new LifeError('CONFLICT_REVISION', 'La actividad cambió. Vuelve a cargar.');
      }
      const policies = await this.loadPolicies(tx, activityId);
      const today = this.clock.today();
      const occs = await tx.lifeOccurrence.findMany({ where: { activityId } });
      const start = policyStartsOn(today, hadExecutionToday(occs.map((row) => this.mapOcc(row)), today));
      const open = policies.find((policy) => policy.effectiveTo === null);
      if (!open) throw new LifeError('ARCHIVED', 'La actividad está archivada.');
      let schedule = body.schedule !== undefined ? parseSchedule(body.schedule) : open.schedule;
      // Preserve existing compatibilities when revising hours/title unless explicitly provided in schedule.
      const rawHasCompat =
        body.schedule !== undefined &&
        typeof body.schedule === 'object' &&
        body.schedule !== null &&
        'compatibleActivityIds' in (body.schedule as Record<string, unknown>);
      if (!rawHasCompat && open.schedule.compatibleActivityIds?.length) {
        schedule = parseSchedule({ ...schedule, compatibleActivityIds: open.schedule.compatibleActivityIds });
      }
      const next = {
        title: body.title?.trim() || open.title,
        commitment: body.commitment ?? open.commitment,
        tracking: body.tracking ?? open.tracking,
        incorporation: body.incorporation ?? open.incorporation,
        exclusive: body.exclusive ?? open.exclusive,
        territory: body.territory === undefined ? open.territory : body.territory,
        schedule,
      };
      const programmingChanged = !scheduleEqual(open.schedule, schedule);
      const compatChanged = !compatibilitiesEqual(open.schedule, schedule);
      const sameDay = open.effectiveFrom === start;
      const future = policies.find((policy) => policy.effectiveFrom === start && policy.id !== open.id);
      if (sameDay) {
        await tx.lifePolicyVersion.update({
          where: { id: open.id },
          data: {
            title: next.title,
            commitment: next.commitment,
            tracking: next.tracking,
            incorporation: next.incorporation,
            exclusive: next.exclusive,
            territory: next.territory,
            schedule: asJson(next.schedule),
          },
        });
      } else if (future) {
        await tx.lifePolicyVersion.update({
          where: { id: future.id },
          data: {
            title: next.title,
            commitment: next.commitment,
            tracking: next.tracking,
            incorporation: next.incorporation,
            exclusive: next.exclusive,
            territory: next.territory,
            schedule: asJson(next.schedule),
          },
        });
      } else {
        await tx.lifePolicyVersion.update({
          where: { id: open.id },
          data: { effectiveTo: dateIso(start) },
        });
        await tx.lifePolicyVersion.create({
          data: {
            activityId,
            revision: open.revision + 1,
            effectiveFrom: dateIso(start),
            title: next.title,
            typeKey: open.typeKey,
            territory: next.territory,
            commitment: next.commitment,
            tracking: next.tracking,
            incorporation: next.incorporation,
            exclusive: next.exclusive,
            schedule: asJson(next.schedule),
          },
        });
      }
      const semanticChanged =
        programmingChanged ||
        compatChanged ||
        next.title !== open.title ||
        next.commitment !== open.commitment ||
        next.tracking !== open.tracking ||
        next.incorporation !== open.incorporation ||
        next.exclusive !== open.exclusive ||
        next.territory !== open.territory;
      await tx.lifeActivity.update({ where: { id: activityId }, data: { policyRevision: activity.policyRevision + 1 } });
      await this.reconcileCurrentWeek(
        tx,
        userId,
        activityId,
        programmingChanged || next.incorporation !== open.incorporation ? start : '9999-12-31',
      );
      if (semanticChanged) {
        await captureRoutineSnapshot(tx, userId, 'TEMPLATE_CHANGED', body.commandKey);
      }
      return this.snapshot(tx, userId);
    });
  }

  /**
   * Atomically authorize or revoke bilateral habitual compatibility between two activities owned by the same member.
   * Preserves historical policy versions (closes old effectiveFrom < start and creates new version from start).
   */
  setCompatibility(
    userId: string,
    body: {
      commandKey: string;
      activityAId: string;
      activityBId: string;
      allowed: boolean;
      expectedRevisionA?: number;
      expectedRevisionB?: number;
    },
  ) {
    return this.run(userId, body.commandKey, { op: 'setCompatibility', ...body }, async (tx) => {
      const idA = body.activityAId?.trim();
      const idB = body.activityBId?.trim();
      if (!idA || !idB || idA === idB) {
        throw new LifeError('VALIDATION', 'Indica dos actividades distintas para actualizar su compatibilidad.');
      }
      const [actA, actB] = await Promise.all([
        tx.lifeActivity.findFirst({ where: { id: idA, userId, archivedAt: null } }),
        tx.lifeActivity.findFirst({ where: { id: idB, userId, archivedAt: null } }),
      ]);
      if (!actA || !actB) {
        throw new LifeError('NOT_FOUND', 'No se encontraron ambas actividades activas.');
      }
      if (typeof body.expectedRevisionA === 'number' && actA.policyRevision !== body.expectedRevisionA) {
        throw new LifeError('CONFLICT_REVISION', 'La primera actividad cambió. Vuelve a cargar.');
      }
      if (typeof body.expectedRevisionB === 'number' && actB.policyRevision !== body.expectedRevisionB) {
        throw new LifeError('CONFLICT_REVISION', 'La segunda actividad cambió. Vuelve a cargar.');
      }
      const today = this.clock.today();
      const applySide = async (act: typeof actA, otherId: string) => {
        const policies = await this.loadPolicies(tx, act.id);
        const open = policies.find((p) => p.effectiveTo === null);
        if (!open) throw new LifeError('ARCHIVED', 'La actividad está archivada.');
        const occs = await tx.lifeOccurrence.findMany({ where: { activityId: act.id } });
        const start = policyStartsOn(today, hadExecutionToday(occs.map((row) => this.mapOcc(row)), today));
        const currentIds = open.schedule.compatibleActivityIds ?? [];
        const nextIds = body.allowed
          ? [...new Set([...currentIds, otherId])].filter((id) => id !== act.id).sort()
          : currentIds.filter((id) => id !== otherId);
        const nextSchedule: ScheduleDoc = parseSchedule(
          nextIds.length > 0
            ? { version: 1, lines: open.schedule.lines, compatibleActivityIds: nextIds }
            : { version: 1, lines: open.schedule.lines },
        );
        if (compatibilitiesEqual(open.schedule, nextSchedule)) return false;
        const sameDay = open.effectiveFrom === start;
        const future = policies.find((p) => p.effectiveFrom === start && p.id !== open.id);
        if (sameDay) {
          await tx.lifePolicyVersion.update({
            where: { id: open.id },
            data: { schedule: asJson(nextSchedule) },
          });
        } else if (future) {
          await tx.lifePolicyVersion.update({
            where: { id: future.id },
            data: { schedule: asJson(nextSchedule) },
          });
        } else {
          await tx.lifePolicyVersion.update({
            where: { id: open.id },
            data: { effectiveTo: dateIso(start) },
          });
          await tx.lifePolicyVersion.create({
            data: {
              activityId: act.id,
              revision: open.revision + 1,
              effectiveFrom: dateIso(start),
              title: open.title,
              typeKey: open.typeKey,
              territory: open.territory,
              commitment: open.commitment,
              tracking: open.tracking,
              incorporation: open.incorporation,
              exclusive: open.exclusive,
              schedule: asJson(nextSchedule),
            },
          });
        }
        await tx.lifeActivity.update({
          where: { id: act.id },
          data: { policyRevision: act.policyRevision + 1 },
        });
        return true;
      };
      const changedA = await applySide(actA, actB.id);
      const changedB = await applySide(actB, actA.id);
      if (changedA || changedB) {
        await captureRoutineSnapshot(tx, userId, 'TEMPLATE_CHANGED', body.commandKey);
      }
      return this.snapshot(tx, userId);
    });
  }

  archiveActivity(userId: string, activityId: string, body: { commandKey: string; expectedPolicyRevision: number }) {
    return this.run(userId, body.commandKey, { op: 'archive', activityId, ...body }, async (tx) => {
      const activity = await tx.lifeActivity.findFirst({ where: { id: activityId, userId } });
      if (!activity) throw new LifeError('NOT_FOUND', 'No está esa actividad.');
      if (activity.policyRevision !== body.expectedPolicyRevision) {
        throw new LifeError('CONFLICT_REVISION', 'La actividad cambió. Vuelve a cargar.');
      }
      const occs = await tx.lifeOccurrence.findMany({ where: { activityId } });
      const today = this.clock.today();
      const start = policyStartsOn(today, hadExecutionToday(occs.map((row) => this.mapOcc(row)), today));
      const open = await tx.lifePolicyVersion.findFirst({ where: { activityId, effectiveTo: null } });
      if (open) {
        const from = isoDate(open.effectiveFrom);
        if (from < start) {
          await tx.lifePolicyVersion.update({ where: { id: open.id }, data: { effectiveTo: dateIso(start) } });
        } else if (from === start) {
          const previous = await tx.lifePolicyVersion.findFirst({
            where: { activityId, effectiveTo: dateIso(from), id: { not: open.id } },
          });
          if (previous) {
            await tx.lifePolicyVersion.delete({ where: { id: open.id } });
          } else {
            await tx.lifePolicyVersion.update({
              where: { id: open.id },
              data: { effectiveTo: dateIso(addIsoDays(from, 1)) },
            });
          }
        } else {
          throw new LifeError('VALIDATION', 'La vigencia abierta no puede empezar después del archivo.');
        }
      }
      await tx.lifeActivity.update({
        where: { id: activityId },
        data: { archivedAt: dateIso(start), policyRevision: activity.policyRevision + 1 },
      });
      await this.reconcileCurrentWeek(tx, userId, activityId, start);
      await captureRoutineSnapshot(tx, userId, 'TEMPLATE_CHANGED', body.commandKey);
      return this.snapshot(tx, userId);
    });
  }

  openWeek(userId: string, body: { commandKey: string; weekStart: string; allowNextWeek?: boolean }) {
    return this.run(userId, body.commandKey, { op: 'openWeek', ...body }, async (tx) => {
      if (!isMonday(body.weekStart)) throw new LifeError('WEEK_NOT_MONDAY', 'La semana empieza un lunes.');
      const today = this.clock.today();
      const current = weekStartMonday(today);
      const nextWeek = addIsoDays(current, 7);
      const isAllowedNext = Boolean(body.allowNextWeek) && body.weekStart === nextWeek;
      if (body.weekStart > current && !isAllowedNext) {
        throw new LifeError('FUTURE_WEEK', 'Esta fase no materializa semanas futuras.');
      }
      if (body.weekStart < current) throw new LifeError('PAST_WEEK', 'Esta fase no materializa semanas pasadas.');
      await tx.lifeWeekRealization.upsert({
        where: { userId_weekStart: { userId, weekStart: body.weekStart } },
        create: { userId, weekStart: body.weekStart },
        update: {},
      });
      const activities = await tx.lifeActivity.findMany({ where: { userId } });
      for (const activity of activities.sort((a, b) => a.id.localeCompare(b.id))) {
        const refDay = isAllowedNext ? body.weekStart : today;
        const changeFrom = activity.archivedAt ? isoDate(activity.archivedAt) : refDay;
        await this.reconcileWeek(tx, userId, activity.id, body.weekStart, refDay, changeFrom);
      }
      return this.snapshot(tx, userId);
    });
  }

  placeOccurrence(
    userId: string,
    occurrenceId: string,
    body: { commandKey: string; expectedRevision: number; day: string; start?: string; exception?: boolean; allowNextWeek?: boolean },
  ) {
    return this.run(userId, body.commandKey, { op: 'place', occurrenceId, ...body }, async (tx) => {
      const occ = await tx.lifeOccurrence.findUnique({ where: { id: occurrenceId }, include: { activity: true } });
      if (!occ || occ.activity.userId !== userId) throw new LifeError('NOT_FOUND', 'No está esa sesión.');
      return this.applyPlacement(tx, userId, occ, {
        expectedRevision: body.expectedRevision,
        day: body.day,
        start: body.start,
        exception: Boolean(body.exception),
        moved: Boolean(occ.plannedDay),
        allowNextWeek: Boolean(body.allowNextWeek),
      });
    });
  }

  private async applyPlacement(
    tx: Prisma.TransactionClient,
    userId: string,
    occ: {
      id: string;
      activityId: string;
      weekStart: string;
      habitualKey: string;
      revision: number;
      plannedDay: string | null;
      nominalMinutes: number | null;
      shield: string | null;
      activity: { userId: string };
    },
    body: { expectedRevision: number; day: string; start?: string; exception: boolean; moved: boolean; allowNextWeek?: boolean },
  ) {
    if (occ.revision !== body.expectedRevision) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
    if (occ.shield) throw new LifeError('VALIDATION', 'No se modifica una sesión protegida.');
    const today = this.clock.today();
    const current = weekStartMonday(today);
    const nextWeek = addIsoDays(current, 7);
    const isAllowedNext = Boolean(body.allowNextWeek) && occ.weekStart === nextWeek;
    if (occ.weekStart !== current && !isAllowedNext) {
      if (occ.weekStart > current) throw new LifeError('FUTURE_WEEK', 'Esta fase no materializa semanas futuras.');
      throw new LifeError('PAST_WEEK', 'No se edita una semana pasada.');
    }
    const policies = await this.loadPolicies(tx, occ.activityId);
    const covering = policyOnDay(policies, body.day) ?? policyOnDay(policies, today);
    if (!covering) throw new LifeError('ARCHIVED', 'La actividad no está vigente.');
    const line = covering.schedule.lines.find((item) => item.key === occ.habitualKey);
    assertPlaceable({
      today,
      day: body.day,
      weekStart: occ.weekStart,
      effectiveFrom: covering.effectiveFrom,
      line,
      exception: body.exception,
    });
    if (!body.start) {
      const updated = await tx.lifeOccurrence.updateMany({
        where: { id: occ.id, revision: body.expectedRevision },
        data: {
          plannedDay: body.day,
          plannedStart: null,
          plannedEnd: null,
          spansNextDay: false,
          origin: 'WEEK',
          status: body.moved || occ.plannedDay ? 'MOVED' : 'EXPECTED',
          revision: { increment: 1 },
        },
      });
      if (updated.count === 0) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
      return this.snapshot(tx, userId);
    }
    const startMin = parseClock(body.start);
    if (startMin === null) throw new LifeError('CLOCK_INVALID', 'Hora inválida.');
    const wall = classifyWallClock(body.day, startMin);
    if (wall === 'nonexistent') throw new LifeError('NONEXISTENT_TIME', 'Esa hora no existe ese día.');
    if (wall === 'ambiguous') throw new LifeError('AMBIGUOUS_TIME', 'Esa hora ocurre dos veces.');
    const minutes = occ.nominalMinutes ?? (line && line.kind === 'COUNT' ? line.minutesEach : null);
    if (minutes == null || minutes < 1) {
      throw new LifeError('DURATION_INVALID', 'Indica una duración antes de fijar una hora de inicio y término.');
    }
    const clock = endClock(body.start, minutes);
    const updated = await tx.lifeOccurrence.updateMany({
      where: { id: occ.id, revision: body.expectedRevision },
      data: {
        plannedDay: body.day,
        plannedStart: body.start,
        plannedEnd: clock.end,
        spansNextDay: clock.spansNextDay,
        origin: 'WEEK',
        status: body.moved || occ.plannedDay ? 'MOVED' : 'EXPECTED',
        revision: { increment: 1 },
      },
    });
    if (updated.count === 0) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
    return this.snapshot(tx, userId);
  }

  moveOccurrence(
    userId: string,
    occurrenceId: string,
    body: { commandKey: string; expectedRevision: number; day: string; start?: string; exception?: boolean; allowNextWeek?: boolean },
  ) {
    return this.run(userId, body.commandKey, { op: 'move', occurrenceId, ...body }, async (tx) => {
      const occ = await tx.lifeOccurrence.findUnique({ where: { id: occurrenceId }, include: { activity: true } });
      if (!occ || occ.activity.userId !== userId) throw new LifeError('NOT_FOUND', 'No está esa sesión.');
      const start = body.start ?? occ.plannedStart ?? undefined;
      return this.applyPlacement(tx, userId, occ, {
        expectedRevision: body.expectedRevision,
        day: body.day,
        start,
        exception: Boolean(body.exception),
        moved: true,
        allowNextWeek: Boolean(body.allowNextWeek),
      });
    });
  }

  cancelOccurrence(userId: string, occurrenceId: string, body: { commandKey: string; expectedRevision: number }) {
    return this.run(userId, body.commandKey, { op: 'cancel', occurrenceId, ...body }, async (tx) => {
      const occ = await tx.lifeOccurrence.findUnique({ where: { id: occurrenceId }, include: { activity: true } });
      if (!occ || occ.activity.userId !== userId) throw new LifeError('NOT_FOUND', 'No está esa sesión.');
      if (occ.revision !== body.expectedRevision) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
      if (occ.shield) throw new LifeError('VALIDATION', 'No se cancela una sesión protegida.');
      const today = this.clock.today();
      const current = weekStartMonday(today);
      if (occ.weekStart !== current) throw new LifeError('PAST_WEEK', 'No se edita una semana pasada.');
      const updated = await tx.lifeOccurrence.updateMany({
        where: { id: occ.id, revision: body.expectedRevision },
        data: {
          origin: 'WEEK',
          status: 'CANCELLED',
          revision: { increment: 1 },
        },
      });
      if (updated.count === 0) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
      await this.reconcileCurrentWeek(tx, userId, occ.activityId, today);
      return this.snapshot(tx, userId);
    });
  }

  unanchorOccurrence(userId: string, occurrenceId: string, body: { commandKey: string; expectedRevision: number }) {
    return this.run(userId, body.commandKey, { op: 'unanchor', occurrenceId, ...body }, async (tx) => {
      const occ = await tx.lifeOccurrence.findUnique({ where: { id: occurrenceId }, include: { activity: true } });
      if (!occ || occ.activity.userId !== userId) throw new LifeError('NOT_FOUND', 'No está esa sesión.');
      if (occ.revision !== body.expectedRevision) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
      if (occ.shield) throw new LifeError('VALIDATION', 'No se modifica una sesión protegida.');
      const today = this.clock.today();
      const current = weekStartMonday(today);
      if (occ.weekStart !== current) throw new LifeError('PAST_WEEK', 'No se edita una semana pasada.');
      const updated = await tx.lifeOccurrence.updateMany({
        where: { id: occ.id, revision: body.expectedRevision },
        data: {
          plannedDay: null,
          plannedStart: null,
          plannedEnd: null,
          spansNextDay: false,
          origin: 'WEEK',
          status: 'EXPECTED',
          revision: { increment: 1 },
        },
      });
      if (updated.count === 0) throw new LifeError('CONFLICT_REVISION', 'La sesión cambió. Vuelve a cargar.');
      return this.snapshot(tx, userId);
    });
  }

  async listActionLinks(userId: string, includeUnlinked = false) {
    await this.assertFoundation(userId);
    const links = await this.prisma.planActionActivityLink.findMany({
      where: {
        userId,
        ...(includeUnlinked ? {} : { unlinkedAt: null }),
      },
      include: {
        planAction: {
          select: {
            id: true,
            planId: true,
            title: true,
            territory: true,
            occasionsPerWeek: true,
            minutesPerOccasion: true,
            plan: { select: { id: true, title: true, stage: true, status: true } },
          },
        },
        lifeActivity: {
          select: {
            id: true,
            archivedAt: true,
            policies: {
              orderBy: { revision: 'desc' },
              take: 1,
              select: { title: true, typeKey: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return {
      links: links
        .filter((row) => includeUnlinked || !row.lifeActivity.archivedAt)
        .map((row) => ({
          id: row.id,
          planActionId: row.planActionId,
          planId: row.planAction.planId,
          planTitle: row.planAction.plan.title,
          planStage: row.planAction.plan.stage,
          actionTitle: row.planAction.title,
          territory: row.planAction.territory,
          occasionsPerWeek: row.planAction.occasionsPerWeek,
          minutesPerOccasion: row.planAction.minutesPerOccasion,
          lifeActivityId: row.lifeActivityId,
          lifeActivityTitle: row.lifeActivity.policies[0]?.title ?? 'Actividad habitual',
          lifeActivityTypeKey: row.lifeActivity.policies[0]?.typeKey ?? 'other',
          createdAt: row.createdAt.toISOString(),
          unlinkedAt: row.unlinkedAt ? row.unlinkedAt.toISOString() : null,
        })),
    };
  }

  async linkPlanActionToActivity(
    userId: string,
    body: { planActionId: string; lifeActivityId: string },
  ) {
    await this.assertFoundation(userId);
    const planActionId = body.planActionId?.trim();
    const lifeActivityId = body.lifeActivityId?.trim();
    if (!planActionId || !lifeActivityId) {
      throw new LifeError('VALIDATION', 'Indica la acción del plan y la actividad habitual.');
    }
    const [action, activity] = await Promise.all([
      this.prisma.planAction.findFirst({
        where: { id: planActionId, plan: { userId } },
        select: { id: true, planId: true },
      }),
      this.prisma.lifeActivity.findFirst({
        where: { id: lifeActivityId, userId, archivedAt: null },
        select: { id: true },
      }),
    ]);
    if (!action) throw new LifeError('NOT_FOUND', 'No se encontró esa acción de tu plan.');
    if (!activity) throw new LifeError('NOT_FOUND', 'No se encontró esa actividad habitual activa.');

    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const existingSame = await tx.planActionActivityLink.findFirst({
        where: { userId, planActionId, lifeActivityId, unlinkedAt: null },
      });
      if (existingSame) return;

      // Conservative 1-active-link-per-planAction: preserve history of prior link via unlinkedAt.
      await tx.planActionActivityLink.updateMany({
        where: { userId, planActionId, unlinkedAt: null },
        data: { unlinkedAt: new Date() },
      });
      await tx.planActionActivityLink.create({
        data: { userId, planActionId, lifeActivityId },
      });
    }, TX);

    return this.listActionLinks(userId, false);
  }

  async unlinkPlanActionActivity(userId: string, linkId: string) {
    await this.assertFoundation(userId);
    const link = await this.prisma.planActionActivityLink.findFirst({
      where: { id: linkId, userId },
      select: { id: true, unlinkedAt: true },
    });
    if (!link) throw new LifeError('NOT_FOUND', 'No se encontró ese vínculo.');
    if (!link.unlinkedAt) {
      await this.prisma.planActionActivityLink.update({
        where: { id: link.id },
        data: { unlinkedAt: new Date() },
      });
    }
    return this.listActionLinks(userId, false);
  }

  async listDailyReflections(userId: string, query?: { from?: string; to?: string }) {
    await this.assertFoundation(userId);
    const from = query?.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? query.from : undefined;
    const to = query?.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? query.to : undefined;
    const rows = await this.prisma.dailyReflection.findMany({
      where: {
        userId,
        ...(from || to ? { day: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      },
      orderBy: { day: 'desc' },
      take: 60,
    });
    return {
      reflections: rows.map((row) => ({
        id: row.id,
        day: row.day,
        feeling: row.feeling as 'DIFFICULT' | 'NORMAL' | 'GOOD' | null,
        note: row.note,
        deepNote: row.deepNote,
        followUp: row.followUp as 'KEEP' | 'ADJUST_ROUTINE' | 'MORE_SPACE' | null,
        linkedActivityId: row.linkedActivityId,
        linkedPlanId: row.linkedPlanId,
        linkedActionId: row.linkedActionId,
        linkedTerritory: row.linkedTerritory,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  async upsertDailyReflection(
    userId: string,
    body: {
      day?: string;
      feeling?: string | null;
      note?: string | null;
      deepNote?: string | null;
      followUp?: string | null;
      linkedActivityId?: string | null;
      linkedPlanId?: string | null;
      linkedActionId?: string | null;
      linkedTerritory?: string | null;
    },
  ) {
    await this.assertFoundation(userId);
    const today = this.clock.today();
    const verdict = evaluateExecutionDatePolicy(body.day ?? today, today);
    if (!verdict.ok) {
      throw new LifeError(
        verdict.error.code === 'FUTURE_EXECUTION_DATE' ? 'FUTURE_EXECUTION_DATE' : 'VALIDATION',
        verdict.error.message,
      );
    }
    const day = verdict.day;
    const ALLOWED_FEELINGS = new Set(['DIFFICULT', 'NORMAL', 'GOOD']);
    const ALLOWED_FOLLOW_UP = new Set(['KEEP', 'ADJUST_ROUTINE', 'MORE_SPACE']);
    const ALLOWED_TERRITORIES = new Set(['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA']);
    const feeling = body.feeling && ALLOWED_FEELINGS.has(body.feeling) ? body.feeling : null;
    const followUp = body.followUp && ALLOWED_FOLLOW_UP.has(body.followUp) ? body.followUp : null;
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 1500) : null;
    const deepNote = typeof body.deepNote === 'string' && body.deepNote.trim() ? body.deepNote.trim().slice(0, 2000) : null;
    const linkedTerritory = body.linkedTerritory && ALLOWED_TERRITORIES.has(body.linkedTerritory) ? body.linkedTerritory : null;

    let linkedActivityId: string | null = null;
    if (body.linkedActivityId) {
      const act = await this.prisma.lifeActivity.findFirst({ where: { id: body.linkedActivityId, userId }, select: { id: true } });
      if (act) linkedActivityId = act.id;
    }
    let linkedPlanId: string | null = null;
    if (body.linkedPlanId) {
      const plan = await this.prisma.personalPlan.findFirst({ where: { id: body.linkedPlanId, userId }, select: { id: true } });
      if (plan) linkedPlanId = plan.id;
    }
    let linkedActionId: string | null = null;
    if (body.linkedActionId) {
      const action = await this.prisma.planAction.findFirst({ where: { id: body.linkedActionId, plan: { userId } }, select: { id: true } });
      if (action) linkedActionId = action.id;
    }

    if (!feeling && !note && !deepNote && !followUp) {
      throw new LifeError('VALIDATION', 'Escribe una reflexión o elige una opción antes de guardar.');
    }
    const saved = await this.prisma.dailyReflection.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, feeling, note, deepNote, followUp, linkedActivityId, linkedPlanId, linkedActionId, linkedTerritory },
      update: { feeling, note, deepNote, followUp, linkedActivityId, linkedPlanId, linkedActionId, linkedTerritory },
    });
    return {
      reflection: {
        id: saved.id,
        day: saved.day,
        feeling: saved.feeling as 'DIFFICULT' | 'NORMAL' | 'GOOD' | null,
        note: saved.note,
        deepNote: saved.deepNote,
        followUp: saved.followUp as 'KEEP' | 'ADJUST_ROUTINE' | 'MORE_SPACE' | null,
        linkedActivityId: saved.linkedActivityId,
        linkedPlanId: saved.linkedPlanId,
        linkedActionId: saved.linkedActionId,
        linkedTerritory: saved.linkedTerritory,
        createdAt: saved.createdAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
      },
    };
  }

  async deleteDailyReflection(userId: string, day: string) {
    await this.assertFoundation(userId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new LifeError('VALIDATION', 'Fecha no válida.');
    }
    await this.prisma.dailyReflection.deleteMany({
      where: { userId, day },
    });
    return { deleted: true, day };
  }

  async listActivityLogs(userId: string, query?: { from?: string; to?: string }) {
    await this.assertFoundation(userId);
    const from = query?.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? query.from : undefined;
    const to = query?.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? query.to : undefined;
    const rows = await this.prisma.lifeActivityLog.findMany({
      where: {
        userId,
        ...(from || to ? { day: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      },
      orderBy: [{ day: 'desc' }, { createdAt: 'desc' }],
      take: 120,
    });
    return {
      logs: rows.map((row) => ({
        id: row.id,
        day: row.day,
        source: row.source as 'HABITUAL' | 'SPONTANEOUS',
        lifeActivityId: row.lifeActivityId,
        occurrenceId: row.occurrenceId,
        title: row.title,
        status: row.status as 'DONE' | 'PARTIAL' | 'SKIPPED',
        actualMinutes: row.actualMinutes,
        start: row.start,
        note: row.note,
        linkedActionId: row.linkedActionId,
        linkedPlanId: row.linkedPlanId,
        revision: row.revision,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  async upsertActivityLog(
    userId: string,
    body: {
      id?: string;
      day?: string;
      source: 'HABITUAL' | 'SPONTANEOUS';
      lifeActivityId?: string | null;
      occurrenceId?: string | null;
      title: string;
      status?: string;
      actualMinutes?: number | null;
      start?: string | null;
      note?: string | null;
      linkedActionId?: string | null;
      linkedPlanId?: string | null;
      expectedRevision?: number;
    },
  ) {
    await this.assertFoundation(userId);
    const today = this.clock.today();
    const verdict = evaluateExecutionDatePolicy(body.day ?? today, today);
    if (!verdict.ok) {
      throw new LifeError(
        verdict.error.code === 'FUTURE_EXECUTION_DATE' ? 'FUTURE_EXECUTION_DATE' : 'VALIDATION',
        verdict.error.message,
      );
    }
    const day = verdict.day;
    const title = body.title.trim().slice(0, 140);
    if (!title) {
      throw new LifeError('VALIDATION', 'Indica qué actividad realizaste.');
    }
    const ALLOWED_STATUS = new Set(['DONE', 'PARTIAL', 'SKIPPED']);
    const status = body.status && ALLOWED_STATUS.has(body.status) ? body.status : 'DONE';
    const actualMinutes =
      body.actualMinutes === null || body.actualMinutes === undefined
        ? null
        : Number.isInteger(body.actualMinutes) && body.actualMinutes >= 1 && body.actualMinutes <= 1440
          ? body.actualMinutes
          : (() => {
              throw new LifeError('DURATION_INVALID', 'La duración observada debe ser positiva.');
            })();
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 1500) : null;
    let start: string | null | undefined;
    if (body.start === null) start = null;
    else if (typeof body.start === 'string' && body.start.trim()) {
      const clock = body.start.trim();
      if (parseClock(clock) === null) {
        throw new LifeError('VALIDATION', 'Indica una hora de inicio válida.');
      }
      start = clock;
    }

    let lifeActivityId: string | null = null;
    if (body.lifeActivityId) {
      const act = await this.prisma.lifeActivity.findFirst({ where: { id: body.lifeActivityId, userId }, select: { id: true } });
      if (!act) throw new LifeError('NOT_FOUND', 'No se encontró esa actividad habitual.');
      lifeActivityId = act.id;
    }
    let linkedPlanId: string | null = null;
    if (body.linkedPlanId) {
      const plan = await this.prisma.personalPlan.findFirst({ where: { id: body.linkedPlanId, userId }, select: { id: true } });
      if (plan) linkedPlanId = plan.id;
    }
    let linkedActionId: string | null = null;
    if (body.linkedActionId) {
      const action = await this.prisma.planAction.findFirst({ where: { id: body.linkedActionId, plan: { userId } }, select: { id: true, planId: true } });
      if (action) {
        linkedActionId = action.id;
        linkedPlanId = linkedPlanId ?? action.planId;
      }
    }

    if (body.occurrenceId) {
      const occ = await this.prisma.lifeOccurrence.findFirst({
        where: { id: body.occurrenceId, activity: { userId } },
        select: { plannedDay: true },
      });
      if (!occ) throw new LifeError('NOT_FOUND', 'No se encontró esa sesión.');
      if (occ.plannedDay && occ.plannedDay > today) {
        throw new LifeError('FUTURE_EXECUTION_DATE', 'Podrás registrar lo ocurrido cuando llegue este día.');
      }
    }

    let logId = body.id;
    let expectedRevision = body.expectedRevision;
    if (!logId && body.occurrenceId) {
      const prior = await this.prisma.lifeActivityLog.findFirst({
        where: { userId, occurrenceId: body.occurrenceId },
        orderBy: { updatedAt: 'desc' },
      });
      if (prior) {
        if (prior.day !== day) {
          throw new LifeError('VALIDATION', 'Esa sesión ya quedó registrada otro día.');
        }
        logId = prior.id;
        expectedRevision = expectedRevision ?? prior.revision;
      }
    }

    if (logId) {
      const existing = await this.prisma.lifeActivityLog.findFirst({ where: { id: logId, userId } });
      if (!existing) throw new LifeError('NOT_FOUND', 'No se encontró ese registro.');
      if (typeof expectedRevision === 'number' && existing.revision !== expectedRevision) {
        throw new LifeError('CONFLICT_REVISION', 'Este registro cambió en otra ventana. Recarga antes de guardar.');
      }
      const updated = await this.prisma.lifeActivityLog.update({
        where: { id: existing.id },
        data: {
          day,
          title,
          status,
          actualMinutes,
          ...(start !== undefined ? { start } : {}),
          note,
          linkedActionId,
          linkedPlanId,
          revision: { increment: 1 },
        },
      });
      return {
        log: {
          ...updated,
          source: updated.source as 'HABITUAL' | 'SPONTANEOUS',
          status: updated.status as 'DONE' | 'PARTIAL' | 'SKIPPED',
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      };
    }

    const created = await this.prisma.lifeActivityLog.create({
      data: {
        userId,
        day,
        source: body.source === 'HABITUAL' && lifeActivityId ? 'HABITUAL' : 'SPONTANEOUS',
        lifeActivityId,
        occurrenceId: body.occurrenceId ?? null,
        title,
        status,
        actualMinutes,
        start: start ?? null,
        note,
        linkedActionId,
        linkedPlanId,
      },
    });
    return {
      log: {
        ...created,
        source: created.source as 'HABITUAL' | 'SPONTANEOUS',
        status: created.status as 'DONE' | 'PARTIAL' | 'SKIPPED',
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      },
    };
  }

  async deleteActivityLog(userId: string, logId: string) {
    await this.assertFoundation(userId);
    const deleted = await this.prisma.lifeActivityLog.deleteMany({ where: { id: logId, userId } });
    return { deleted: deleted.count > 0, id: logId };
  }

  async listLifeWeekReviews(userId: string, weekStart?: string) {
    await this.assertFoundation(userId);
    const filterWeek = weekStart && /^\d{4}-\d{2}-\d{2}$/.test(weekStart) ? weekStart : undefined;
    const rows = await this.prisma.lifeWeekReview.findMany({
      where: { userId, ...(filterWeek ? { weekStart: filterWeek } : {}) },
      orderBy: { weekStart: 'desc' },
      take: 24,
    });
    return {
      reviews: rows.map((row) => ({
        id: row.id,
        weekStart: row.weekStart,
        note: row.note,
        decision: row.decision as 'KEEP' | 'ADJUST_NEXT_WEEK' | 'ADJUST_ROUTINE' | 'REVIEW_PLAN' | 'NO_CHANGE' | null,
        adjustmentSummary: row.adjustmentSummary,
        appliedScope: row.appliedScope as 'NEXT_WEEK' | 'ROUTINE' | 'NONE' | null,
        savedAt: row.savedAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  async upsertLifeWeekReview(
    userId: string,
    body: {
      weekStart: string;
      note?: string | null;
      decision?: string | null;
      adjustmentSummary?: string | null;
      appliedScope?: string | null;
    },
  ) {
    await this.assertFoundation(userId);
    const weekStart = body.weekStart.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
      throw new LifeError('VALIDATION', 'Indica una semana válida (YYYY-MM-DD).');
    }
    const ALLOWED_DECISIONS = new Set(['KEEP', 'ADJUST_NEXT_WEEK', 'ADJUST_ROUTINE', 'REVIEW_PLAN', 'NO_CHANGE']);
    const ALLOWED_SCOPES = new Set(['NEXT_WEEK', 'ROUTINE', 'NONE']);
    const decision = body.decision && ALLOWED_DECISIONS.has(body.decision) ? body.decision : null;
    const appliedScope = body.appliedScope && ALLOWED_SCOPES.has(body.appliedScope) ? body.appliedScope : null;
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 2000) : null;
    const adjustmentSummary =
      typeof body.adjustmentSummary === 'string' && body.adjustmentSummary.trim()
        ? body.adjustmentSummary.trim().slice(0, 500)
        : null;
    if (!note && !decision && !adjustmentSummary) {
      throw new LifeError('VALIDATION', 'Escribe una nota o elige cómo seguir antes de guardar.');
    }
    const saved = await this.prisma.lifeWeekReview.upsert({
      where: { userId_weekStart: { userId, weekStart } },
      create: { userId, weekStart, note, decision, adjustmentSummary, appliedScope },
      update: { note, decision, adjustmentSummary, appliedScope },
    });
    return {
      review: {
        id: saved.id,
        weekStart: saved.weekStart,
        note: saved.note,
        decision: saved.decision as 'KEEP' | 'ADJUST_NEXT_WEEK' | 'ADJUST_ROUTINE' | 'REVIEW_PLAN' | 'NO_CHANGE' | null,
        adjustmentSummary: saved.adjustmentSummary,
        appliedScope: saved.appliedScope as 'NEXT_WEEK' | 'ROUTINE' | 'NONE' | null,
        savedAt: saved.savedAt.toISOString(),
        updatedAt: saved.updatedAt.toISOString(),
      },
    };
  }

  /**
   * Lists immutable routine template snapshots belonging exclusively to this member.
   * Read-only: NEVER writes, materializes, or backfills historical snapshots on GET.
   */
  async listRoutineSnapshots(userId: string, rawLimit?: number) {
    await this.assertFoundation(userId);
    const take = Math.min(Math.max(Number.isFinite(rawLimit) ? Number(rawLimit) : 20, 1), 50);
    const rows = await this.prisma.lifeRoutineSnapshot.findMany({
      where: { userId },
      orderBy: [{ capturedAt: 'desc' }, { id: 'desc' }],
      take,
    });
    return {
      snapshots: rows.map(mapRoutineSnapshot),
    };
  }

  /**
   * Reads a single routine snapshot with strict member ownership isolation.
   */
  async getRoutineSnapshot(userId: string, snapshotId: string) {
    await this.assertFoundation(userId);
    const row = await this.prisma.lifeRoutineSnapshot.findFirst({
      where: { id: snapshotId, userId },
    });
    if (!row) throw new LifeError('NOT_FOUND', 'No se encontró esa versión de rutina.');
    return {
      snapshot: mapRoutineSnapshot(row),
    };
  }

  /**
   * V10.1 Batched, non-mutating calendar summary over an inclusive civil date range (max 45 days).
   * Strictly separates planning markers from execution states, never materializes ABSENT/FORECAST weeks,
   * never shows execution states on future days, and avoids double-counting linked PlanAction + LifeActivity.
   */
  async getCalendarSummary(
    userId: string,
    query: { from?: string; to?: string; planId?: string },
  ) {
    await this.assertFoundation(userId);
    const today = this.clock.today();
    const currentWeek = weekStartMonday(today);
    const from = query.from && isValidCivilDate(query.from) ? query.from.trim() : currentWeek;
    const to = query.to && isValidCivilDate(query.to) ? query.to.trim() : addIsoDays(from, 6);
    const dates = enumerateCivilDays(from, to, 45);
    if (dates.length === 0) {
      throw new LifeError('VALIDATION', 'Indica un rango de fechas válido (from <= to).');
    }
    const rangeStart = dates[0];
    const rangeEnd = dates[dates.length - 1];
    const planFilter = query.planId?.trim() || null;

    // Collect distinct Monday weekStarts overlapping [rangeStart, rangeEnd]
    const weekStarts = [...new Set(dates.map((d) => weekStartMonday(d)))];

    const [realizations, activities, plans, actionLinks, logs, reflections] = await Promise.all([
      this.prisma.lifeWeekRealization.findMany({
        where: { userId, weekStart: { in: weekStarts } },
        select: { weekStart: true },
      }),
      this.prisma.lifeActivity.findMany({
        where: { userId },
        include: {
          policies: { orderBy: { effectiveFrom: 'asc' } },
          occurrences: { where: { weekStart: { in: weekStarts } } },
        },
      }),
      this.prisma.personalPlan.findMany({
        where: {
          userId,
          ...(planFilter ? { id: planFilter } : {}),
        },
        include: { actions: true },
      }),
      this.prisma.planActionActivityLink.findMany({
        where: { userId, unlinkedAt: null },
      }),
      planFilter
        ? Promise.resolve([])
        : this.prisma.lifeActivityLog.findMany({
            where: { userId, day: { gte: rangeStart, lte: rangeEnd } },
          }),
      planFilter
        ? this.prisma.dailyReflection.findMany({
            where: { userId, linkedPlanId: planFilter, day: { gte: rangeStart, lte: rangeEnd } },
          })
        : this.prisma.dailyReflection.findMany({
            where: { userId, day: { gte: rangeStart, lte: rangeEnd } },
          }),
    ]);

    const actionIds = plans.flatMap((p) => p.actions.map((a) => a.id));
    const records = actionIds.length
      ? await this.prisma.actionRecord.findMany({
          where: {
            actionId: { in: actionIds },
            day: { gte: rangeStart, lte: rangeEnd },
          },
        })
      : [];

    const realizedWeeks = new Set(realizations.map((r) => r.weekStart));
    const linkByActivityId = new Map<string, string>();
    const linkedActivityIdsForPlan = new Set<string>();
    const planActionIdSet = new Set(actionIds);
    for (const lk of actionLinks) {
      if (planActionIdSet.has(lk.planActionId)) {
        linkByActivityId.set(lk.lifeActivityId, lk.planActionId);
        linkedActivityIdsForPlan.add(lk.lifeActivityId);
      }
    }

    type Bucket = {
      date: string;
      planningKind: 'REALIZED' | 'FORECAST' | 'NONE';
      plannedCount: number;
      categories: Set<string>;
      completedCount: number;
      partialCount: number;
      skippedCount: number;
      notApplicableCount: number;
      unrecordedCount: number;
      spontaneousCount: number;
      reflectionCount: number;
      canRecord: boolean;
      plannedActivityDays: Set<string>;
      recordedActionDays: Set<string>;
    };

    const byDay = new Map<string, Bucket>();
    for (const d of dates) {
      const ws = weekStartMonday(d);
      byDay.set(d, {
        date: d,
        planningKind: realizedWeeks.has(ws) ? 'REALIZED' : 'NONE',
        plannedCount: 0,
        categories: new Set(),
        completedCount: 0,
        partialCount: 0,
        skippedCount: 0,
        notApplicableCount: 0,
        unrecordedCount: 0,
        spontaneousCount: 0,
        reflectionCount: 0,
        canRecord: d <= today,
        plannedActivityDays: new Set(),
        recordedActionDays: new Set(),
      });
    }

    // 1. Concrete Life routine occurrences (realized or non-mutating forecast; NEVER unquantified without days)
    for (const act of activities) {
      if (planFilter && !linkedActivityIdsForPlan.has(act.id)) continue;
      const policies = act.policies.map((p) => this.mapPolicy(p));
      const latestPol = policies[policies.length - 1];
      const cat = latestPol?.typeKey ?? 'other';

      for (const ws of weekStarts) {
        if (realizedWeeks.has(ws)) {
          for (const occ of act.occurrences) {
            if (occ.weekStart !== ws || occ.status === 'CANCELLED' || !occ.plannedDay) continue;
            const bucket = byDay.get(occ.plannedDay);
            if (!bucket) continue;
            bucket.plannedCount += 1;
            bucket.categories.add(cat);
            bucket.plannedActivityDays.add(act.id);
          }
        } else {
          // Non-mutating forecast from policy covering ws (skip past weeks before policy effectiveFrom)
          const weekEnd = addDaysCompareIso(ws, 6);
          const covers = policies.some(
            (p) => p.effectiveFrom <= weekEnd && (p.effectiveTo === null || p.effectiveTo > ws),
          );
          if (!covers) continue;
          const virtual = virtualWeekItems({ weekStart: ws, activityId: act.id, policies });
          for (const item of virtual) {
            if (!item.plannedDay) continue;
            const bucket = byDay.get(item.plannedDay);
            if (!bucket) continue;
            if (bucket.planningKind === 'NONE') bucket.planningKind = 'FORECAST';
            bucket.plannedCount += 1;
            bucket.categories.add(cat);
            bucket.plannedActivityDays.add(act.id);
          }
        }
      }
    }

    // 2. Plan action explicit weekdays (when not already counted via a linked LifeActivity on that day)
    for (const plan of plans) {
      const stage = plan.stage ?? plan.status;
      if (stage === 'PAUSED' || stage === 'CLOSED' || stage === 'ARCHIVED') continue;
      for (const action of plan.actions) {
        if (!action.active || action.weekday == null) continue;
        const linkedActId = actionLinks.find((l) => l.planActionId === action.id)?.lifeActivityId ?? null;
        for (const d of dates) {
          const [y, m, dd] = d.split('-').map(Number);
          const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay() || 7;
          if (wd !== action.weekday) continue;
          const bucket = byDay.get(d);
          if (!bucket) continue;
          if (linkedActId && bucket.plannedActivityDays.has(linkedActId)) continue;
          bucket.plannedCount += 1;
          bucket.categories.add(plan.territory?.toLowerCase() ?? 'plan');
          if (bucket.planningKind === 'NONE') bucket.planningKind = 'FORECAST';
        }
      }
    }

    // 3. Execution records (strictly for date <= today — never show execution states on future dates)
    for (const rec of records) {
      if (rec.day > today) continue;
      const bucket = byDay.get(rec.day);
      if (!bucket) continue;
      if (rec.status === 'DONE') {
        bucket.completedCount += 1;
        bucket.recordedActionDays.add(rec.actionId);
      } else if (rec.status === 'PARTIAL') {
        bucket.partialCount += 1;
        bucket.recordedActionDays.add(rec.actionId);
      } else if (rec.status === 'SKIPPED') {
        bucket.skippedCount += 1;
        bucket.recordedActionDays.add(rec.actionId);
      } else if (rec.status === 'NOT_APPLICABLE') {
        bucket.notApplicableCount += 1;
        bucket.recordedActionDays.add(rec.actionId);
      }
    }

    // 4. LifeActivityLogs (habitual & spontaneous, strictly date <= today, deduplicated if linked action already recorded)
    for (const log of logs) {
      if (log.day > today) continue;
      const bucket = byDay.get(log.day);
      if (!bucket) continue;
      const linkedActionId = log.lifeActivityId ? linkByActivityId.get(log.lifeActivityId) : undefined;
      if (linkedActionId && bucket.recordedActionDays.has(linkedActionId)) continue;
      if (log.source === 'SPONTANEOUS') {
        bucket.spontaneousCount += 1;
      }
      if (log.status === 'DONE') bucket.completedCount += 1;
      else if (log.status === 'PARTIAL') bucket.partialCount += 1;
      else if (log.status === 'SKIPPED') bucket.skippedCount += 1;
    }

    // 5. DailyReflections (strictly date <= today)
    for (const ref of reflections) {
      if (ref.day > today) continue;
      const bucket = byDay.get(ref.day);
      if (!bucket) continue;
      if (ref.note?.trim() || ref.deepNote?.trim() || ref.feeling) {
        bucket.reflectionCount += 1;
      }
    }

    // Compute unrecordedCount honestly for past/today days where concrete planned items exist
    const days = dates.map((d) => {
      const b = byDay.get(d)!;
      const recordedTotal = b.completedCount + b.partialCount + b.skippedCount + b.notApplicableCount;
      const unrecordedCount = b.canRecord ? Math.max(0, b.plannedCount - recordedTotal) : 0;
      return {
        date: b.date,
        planningKind: b.planningKind,
        plannedCount: b.plannedCount,
        plannedCategories: Array.from(b.categories).slice(0, 3),
        completedCount: b.completedCount,
        partialCount: b.partialCount,
        skippedCount: b.skippedCount,
        notApplicableCount: b.notApplicableCount,
        unrecordedCount,
        spontaneousCount: b.spontaneousCount,
        reflectionCount: b.reflectionCount,
        canRecord: b.canRecord,
      };
    });

    return { today, from: rangeStart, to: rangeEnd, days };
  }
}

function addDaysCompareIso(weekStart: string, offset: number): string {
  const [y, m, d] = weekStart.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

export type { ActivityRow };
