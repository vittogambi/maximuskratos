import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isAdminRole } from '../../auth/admin-roles';
import { PrismaService } from '../../prisma/prisma.service';
import { JourneyClock } from '../journey-clock';
import { payloadHash } from './command';
import { LifeError } from './errors';
import { captureRoutineSnapshot } from './routine-snapshot';
import { docToV4Schedule, v4ScheduleToDoc } from './foundation-bridge';
import {
  DRAFT_SCHEMA_VERSION,
  emptyPayload,
  evaluateDraft,
  parseDraftPayload,
  toTemporal,
  type DraftActivity,
  type DraftPayload,
} from './foundation-draft';
import { skipOpenWelcome } from '../../auth/welcome.store';
import { lifeSliceEnabled } from './life-slice-gate';
import { parseSchedule } from './schedule';

const TX = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  timeout: 60_000,
  maxWait: 10_000,
} as const;

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function dateIso(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export type ConfirmFailAfter = 'activities' | 'metrics' | null;

@Injectable()
export class FoundationService {
  failConfirmAfter: ConfirmFailAfter = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: JourneyClock,
  ) {}

  private guard(): void {
    if (!lifeSliceEnabled()) throw new LifeError('NOT_IN_PHASE', 'Este corte no está disponible.');
  }

  private async lock(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`life:${userId}`}))`;
  }

  private async run<T>(userId: string, commandKey: string, payload: unknown, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    this.guard();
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

  async access(userId: string) {
    this.guard();
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) throw new LifeError('NOT_FOUND', 'No encontramos esa cuenta.');
    if (isAdminRole(user.role)) {
      return { allowed: true, reason: 'admin' as const, role: user.role, confirmed: true };
    }
    const foundation = await this.prisma.lifeFoundation.findUnique({ where: { userId } });
    if (foundation) {
      return { allowed: true, reason: 'confirmed' as const, role: user.role, confirmed: true };
    }
    return { allowed: false, reason: 'foundation' as const, role: user.role, confirmed: false };
  }

  read(userId: string) {
    this.guard();
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      return this.snapshot(tx, userId);
    }, TX);
  }

  save(userId: string, body: { expectedRevision: number; payload: unknown }) {
    this.guard();
    if (!Number.isInteger(body.expectedRevision) || body.expectedRevision < 0) {
      throw new LifeError('VALIDATION', 'Indica la revisión del borrador.');
    }
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const confirmed = await tx.lifeFoundation.findUnique({ where: { userId } });
      if (confirmed) throw new LifeError('FOUNDATION_CONFIRMED', 'La fundación ya está confirmada.');
      const parsed = parseDraftPayload(body.payload);
      const evaluated = evaluateDraft(parsed);
      const current = await this.ensureDraft(tx, userId);
      if (current.revision !== body.expectedRevision) {
        throw new LifeError('CONFLICT_REVISION', 'Ese borrador cambió en otra sesión.');
      }
      const saved = await tx.lifeFoundationDraft.update({
        where: { userId },
        data: {
          revision: current.revision + 1,
          schemaVersion: DRAFT_SCHEMA_VERSION,
          payload: asJson(evaluated.payload),
        },
      });
      return this.view(saved, evaluated);
    }, TX);
  }

  confirm(userId: string, body: { commandKey: string; expectedRevision: number }) {
    return this.run(userId, body.commandKey, { op: 'confirmFoundation', expectedRevision: body.expectedRevision }, async (tx) => {
      const existing = await tx.lifeFoundation.findUnique({ where: { userId } });
      if (existing) {
        await skipOpenWelcome(tx, userId);
        return this.confirmedView(existing);
      }
      const draft = await tx.lifeFoundationDraft.findUnique({ where: { userId } });
      if (!draft) throw new LifeError('VALIDATION', 'No hay un borrador para confirmar.');
      if (draft.revision !== body.expectedRevision) {
        throw new LifeError('CONFLICT_REVISION', 'Ese borrador cambió en otra sesión.');
      }
      const evaluated = evaluateDraft(parseDraftPayload(draft.payload));
      const hard = evaluated.blockers.filter((row) => row.code !== 'overload');
      if (hard.length > 0) {
        throw new LifeError('FOUNDATION_INSUFFICIENT', hard[0].text);
      }
      if (evaluated.blockers.some((row) => row.code === 'overload')) {
        throw new LifeError('OVERLOAD_UNACKED', evaluated.blockers.find((row) => row.code === 'overload')!.text);
      }
      const today = this.clock.today();
      const mapping: Record<string, { type: 'activity' | 'metric'; id: string }> = {};
      const existingActivities = await tx.lifeActivity.findMany({
        where: { userId, archivedAt: null },
        include: { policies: true },
      });
      for (const activity of evaluated.payload.activities) {
        const temporal = toTemporal(activity);
        const schedule = temporal.schedule.lines.length > 0 ? parseSchedule(temporal.schedule) : v4ScheduleToDoc(activity.schedule);
        const already =
          (activity.existingActivityId
            ? existingActivities.find((row) => row.id === activity.existingActivityId)
            : null) ??
          (activity.catalogKey
            ? existingActivities.find((row) => row.catalogKey === activity.catalogKey)
            : null);
        if (already) {
          mapping[activity.id] = { type: 'activity', id: already.id };
          continue;
        }
        if (activity.incorporation === 'INCORPORATED' && schedule.lines.length === 0) {
          throw new LifeError('FOUNDATION_INSUFFICIENT', 'Hay una actividad habitual seleccionada sin tiempo.');
        }
        const created = await tx.lifeActivity.create({
          data: {
            userId,
            kind: 'BLOCK',
            catalogKey: activity.catalogKey,
            policyRevision: 1,
          },
        });
        await tx.lifePolicyVersion.create({
          data: {
            activityId: created.id,
            revision: 1,
            effectiveFrom: dateIso(today),
            title: activity.name,
            typeKey: activity.typeKey,
            territory: activity.territory,
            commitment: activity.commitment,
            tracking: activity.tracking,
            incorporation: activity.incorporation,
            exclusive: activity.exclusive,
            schedule: asJson(schedule.lines.length > 0 ? schedule : { version: 1, lines: [{ key: 'wish', kind: 'COUNT', count: 1, minutesEach: 60, dayConstraint: 'ANY', days: [], moment: null }] }),
          },
        });
        mapping[activity.id] = { type: 'activity', id: created.id };
      }
      // Translate bilateral draft compatibleWith pairs to final LifeActivity IDs inside the same transaction.
      const compatByActivityId = new Map<string, Set<string>>();
      for (const a of evaluated.payload.activities) {
        const mappedA = mapping[a.id]?.type === 'activity' ? mapping[a.id].id : null;
        if (!mappedA) continue;
        for (const otherDraftId of a.compatibleWith) {
          const b = evaluated.payload.activities.find((row) => row.id === otherDraftId);
          if (!b || !b.compatibleWith.includes(a.id)) continue;
          const mappedB = mapping[b.id]?.type === 'activity' ? mapping[b.id].id : null;
          if (!mappedB || mappedB === mappedA) continue;
          if (!compatByActivityId.has(mappedA)) compatByActivityId.set(mappedA, new Set());
          if (!compatByActivityId.has(mappedB)) compatByActivityId.set(mappedB, new Set());
          compatByActivityId.get(mappedA)!.add(mappedB);
          compatByActivityId.get(mappedB)!.add(mappedA);
        }
      }
      for (const [lifeActivityId, ids] of compatByActivityId.entries()) {
        if (ids.size === 0) continue;
        const openPolicy = await tx.lifePolicyVersion.findFirst({
          where: { activityId: lifeActivityId, effectiveTo: null },
          orderBy: { effectiveFrom: 'desc' },
        });
        if (!openPolicy) continue;
        const parsed = parseSchedule(openPolicy.schedule);
        const merged = [...new Set([...(parsed.compatibleActivityIds ?? []), ...ids])].filter((id) => id !== lifeActivityId).sort();
        const nextDoc = parseSchedule({ ...parsed, compatibleActivityIds: merged });
        await tx.lifePolicyVersion.update({
          where: { id: openPolicy.id },
          data: { schedule: asJson(nextDoc) },
        });
      }
      if (this.failConfirmAfter === 'activities') {
        throw new LifeError('VALIDATION', 'Fallo forzado después de las actividades.');
      }
      for (const metric of evaluated.payload.metrics) {
        const created = await tx.lifeMetricConfig.create({
          data: {
            userId,
            catalogKey: metric.catalogKey,
            title: metric.title,
            unit: metric.unit,
            aggregation: metric.aggregation,
            period: metric.period,
            targetOp: metric.targetOp,
            targetValue: metric.targetValue,
            tracking: metric.tracking,
          },
        });
        mapping[metric.id] = { type: 'metric', id: created.id };
      }
      if (this.failConfirmAfter === 'metrics') {
        throw new LifeError('VALIDATION', 'Fallo forzado después de los indicadores.');
      }
      const foundation = await tx.lifeFoundation.create({
        data: {
          userId,
          confirmedAt: new Date(),
          draftRevision: draft.revision,
          mapping: asJson(mapping),
        },
      });
      await captureRoutineSnapshot(tx, userId, 'FOUNDATION_CONFIRMED', body.commandKey);
      await skipOpenWelcome(tx, userId);
      const realizations = await tx.lifeWeekRealization.count({ where: { userId } });
      const occurrences = await tx.lifeOccurrence.count({ where: { activity: { userId } } });
      return {
        ...this.confirmedView(foundation),
        mapping,
        figures: evaluated.figures,
        realizationCount: realizations,
        occurrenceCount: occurrences,
      };
    });
  }

  private confirmedView(row: { id: string; userId: string; confirmedAt: Date; draftRevision: number; mapping: Prisma.JsonValue }) {
    return {
      confirmed: true as const,
      foundationId: row.id,
      confirmedAt: row.confirmedAt.toISOString(),
      draftRevision: row.draftRevision,
      mapping: row.mapping,
    };
  }

  private view(
    row: { revision: number; schemaVersion: number; updatedAt: Date; payload: Prisma.JsonValue },
    evaluated: ReturnType<typeof evaluateDraft>,
  ) {
    return {
      confirmed: false as const,
      revision: row.revision,
      schemaVersion: row.schemaVersion,
      updatedAt: row.updatedAt.toISOString(),
      payload: evaluated.payload,
      figures: evaluated.figures,
      blockers: evaluated.blockers,
      planningHash: evaluated.planningHash,
      realizationCount: 0,
      occurrenceCount: 0,
    };
  }

  private async snapshot(tx: Prisma.TransactionClient, userId: string) {
    const foundation = await tx.lifeFoundation.findUnique({ where: { userId } });
    if (foundation) {
      return { ...this.confirmedView(foundation), draft: null };
    }
    const draft = await this.ensureDraft(tx, userId);
    const evaluated = evaluateDraft(parseDraftPayload(draft.payload));
    const realizations = await tx.lifeWeekRealization.count({ where: { userId } });
    const occurrences = await tx.lifeOccurrence.count({ where: { activity: { userId } } });
    return { ...this.view(draft, evaluated), realizationCount: realizations, occurrenceCount: occurrences };
  }

  private async ensureDraft(tx: Prisma.TransactionClient, userId: string) {
    const existing = await tx.lifeFoundationDraft.findUnique({ where: { userId } });
    if (existing) return existing;
    const payload = await this.importExisting(tx, userId);
    return tx.lifeFoundationDraft.create({
      data: {
        userId,
        schemaVersion: DRAFT_SCHEMA_VERSION,
        revision: 0,
        payload: asJson(payload),
      },
    });
  }

  private async importExisting(tx: Prisma.TransactionClient, userId: string): Promise<DraftPayload> {
    const rows = await tx.lifeActivity.findMany({
      where: { userId, archivedAt: null },
      include: { policies: true },
    });
    if (rows.length === 0) return emptyPayload();
    const draftIdByLifeId = new Map<string, string>();
    const openByLifeId = new Map<string, ReturnType<typeof parseSchedule>>();
    for (const row of rows) {
      const open = row.policies.find((policy) => policy.effectiveTo === null);
      if (!open) continue;
      draftIdByLifeId.set(row.id, randomUUID());
      openByLifeId.set(row.id, parseSchedule(open.schedule));
    }
    const activities = rows.flatMap((row) => {
      const open = row.policies.find((policy) => policy.effectiveTo === null);
      const draftId = draftIdByLifeId.get(row.id);
      const schedule = openByLifeId.get(row.id);
      if (!open || !draftId || !schedule) return [];
      const compatibleWith = (schedule.compatibleActivityIds ?? [])
        .map((otherLifeId) => draftIdByLifeId.get(otherLifeId))
        .filter((id): id is string => Boolean(id && id !== draftId));
      return [
        {
          id: draftId,
          catalogKey: row.catalogKey,
          name: open.title,
          typeKey: open.typeKey,
          reviewGroup: 'transit_other',
          placement: 'flex',
          role: (open.typeKey === 'sleep' ? 'rest' : 'life') as DraftActivity['role'],
          commitment: open.commitment,
          tracking: open.tracking,
          incorporation: open.incorporation,
          exclusive: open.exclusive,
          compatibleWith,
          territory: open.territory,
          configured: true,
          existingActivityId: row.id,
          schedule: docToV4Schedule(schedule),
        },
      ];
    });
    const metrics = await tx.lifeMetricConfig.findMany({ where: { userId } });
    return {
      ...emptyPayload(),
      activities,
      metrics: metrics.map((row) => ({
        id: row.id,
        catalogKey: row.catalogKey as DraftPayload['metrics'][number]['catalogKey'],
        title: row.title,
        unit: row.unit,
        aggregation: row.aggregation as 'sum' | 'replace',
        period: 'daily',
        targetOp: (row.targetOp as 'at_least' | 'at_most' | null) ?? null,
        targetValue: row.targetValue,
        tracking: row.tracking,
      })),
    };
  }
}
