import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma, Role } from '@prisma/client';
import { isAdminRole } from '../auth/admin-roles';
import { civilDateInSantiago } from '../journey/journey-clock';
import { MailService, type MailDeliveryStatus } from '../mail/mail.service';
import { publicWebUrl } from '../mail/public-web-url';
import { PrismaService } from '../prisma/prisma.service';

const NOTE_MAX_LEN = 2000;
const RESET_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes per target account
const ACTIVE_PLAN_STAGES = ['ACTIVE', 'MAINTENANCE'];

function mondayOfIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export type AdminPasswordResetOutcome =
  | 'accepted'
  | 'not_configured'
  | 'provider_error'
  | 'network_error'
  | 'fixture_skipped';

function resetOutcomeMessage(status: MailDeliveryStatus): string {
  switch (status) {
    case 'accepted':
      return 'Solicitud aceptada por el proveedor de correo. La entrega depende del buzón destinatario.';
    case 'not_configured':
      return 'El envío de correo no está configurado en este entorno (falta RESEND_API_KEY). No se envió el enlace.';
    case 'fixture_skipped':
      return 'Cuenta de prueba protegida: no se envían correos reales a direcciones de prueba.';
    case 'provider_error':
      return 'El proveedor de correo rechazó la solicitud. Revisa la configuración e intenta nuevamente.';
    case 'network_error':
      return 'No pudimos conectar con el proveedor de correo. Intenta nuevamente en unos momentos.';
  }
}

/**
 * Strictly read-only administrative projections for a member account plus
 * authorized support actions (internal notes and password recovery request).
 *
 * Guarantees:
 * - Explicit Prisma `select` projections only (no password hashes, tokens, or private reflections).
 * - Opening any read endpoint NEVER materializes weeks, occurrences, or reviews.
 * - Sensitive reads and writes are audited in `AdminAccessLog` without logging note bodies or tokens.
 */
@Injectable()
export class AdminMemberSupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  private async logAccess(
    actorId: string,
    targetUserId: string,
    resource: string,
    requestId: string,
    resourceId?: string | null,
    meta?: Prisma.InputJsonValue,
  ) {
    await this.prisma.adminAccessLog.create({
      data: {
        actorId,
        targetUserId,
        resource,
        resourceId: resourceId ?? targetUserId,
        requestId,
        ...(meta !== undefined ? { meta } : {}),
      },
    });
  }

  private async requireTargetAccount(targetUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        email: true,
        role: true,
        onboardingStep: true,
        createdAt: true,
        subscription: {
          select: { status: true, trialEnd: true, currentPeriodEnd: true },
        },
      },
    });
    if (!user) throw new NotFoundException('Cuenta no encontrada.');
    return user;
  }

  async overview(actorId: string, targetUserId: string, requestId: string) {
    const user = await this.requireTargetAccount(targetUserId);

    const [
      foundation,
      foundationDraft,
      habitualActivitiesCount,
      plans,
      diagnosticSessions,
      alertsCount,
      notesCount,
      weekReviewsCount,
    ] = await Promise.all([
      this.prisma.lifeFoundation.findUnique({
        where: { userId: targetUserId },
        select: { confirmedAt: true },
      }),
      this.prisma.lifeFoundationDraft.findUnique({
        where: { userId: targetUserId },
        select: { updatedAt: true, revision: true },
      }),
      this.prisma.lifeActivity.count({
        where: { userId: targetUserId, archivedAt: null },
      }),
      this.prisma.personalPlan.findMany({
        where: { userId: targetUserId },
        select: { id: true, stage: true, status: true, territory: true, isFocus: true },
      }),
      this.prisma.diagnosticSession.findMany({
        where: { userId: targetUserId },
        orderBy: { startedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          status: true,
          startedAt: true,
          completedAt: true,
          _count: { select: { responses: true } },
        },
      }),
      this.prisma.questionnaireAlert.count({
        where: { userId: targetUserId },
      }),
      this.prisma.adminAccountNote.count({
        where: { targetUserId },
      }),
      this.prisma.weekReview.count({
        where: { userId: targetUserId },
      }),
    ]);

    const activePlansCount = plans.filter(
      (p) => (p.stage && ACTIVE_PLAN_STAGES.includes(p.stage)) || (!p.stage && p.status === 'ACTIVE'),
    ).length;
    const preparingPlansCount = plans.filter(
      (p) => p.stage === 'PREPARING' || (!p.stage && p.status === 'DRAFT'),
    ).length;
    const completedDiagnostics = diagnosticSessions.filter((s) => s.status === 'COMPLETED').length;
    const totalResponses = diagnosticSessions.reduce((acc, s) => acc + s._count.responses, 0);

    await this.logAccess(actorId, targetUserId, 'member_overview', requestId);

    return {
      account: {
        id: user.id,
        email: user.email,
        role: user.role,
        onboardingStep: user.onboardingStep,
        createdAt: user.createdAt.toISOString(),
        subscriptionStatus: user.subscription?.status ?? null,
        trialEnd: user.subscription?.trialEnd?.toISOString() ?? null,
        currentPeriodEnd: user.subscription?.currentPeriodEnd?.toISOString() ?? null,
      },
      summary: {
        foundation: {
          confirmed: Boolean(foundation),
          confirmedAt: foundation?.confirmedAt.toISOString() ?? null,
          hasDraft: Boolean(foundationDraft),
          draftUpdatedAt: foundationDraft?.updatedAt.toISOString() ?? null,
        },
        habitualActivitiesCount,
        plans: {
          total: plans.length,
          active: activePlansCount,
          preparing: preparingPlansCount,
        },
        exploration: {
          sessionsCount: diagnosticSessions.length,
          completedSessionsCount: completedDiagnostics,
          responsesCount: totalResponses,
          state:
            completedDiagnostics > 0
              ? 'COMPLETED'
              : totalResponses > 0
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
        },
        alertsCount,
        notesCount,
        weekReviewsCount,
      },
    };
  }

  async life(
    actorId: string,
    targetUserId: string,
    weekStartRaw: string | undefined,
    requestId: string,
  ) {
    await this.requireTargetAccount(targetUserId);

    const today = civilDateInSantiago(new Date());
    const weekStart = isIsoDate(weekStartRaw) ? mondayOfIsoDate(weekStartRaw) : mondayOfIsoDate(today);

    const [foundation, draft, activities, realization, occurrences] = await Promise.all([
      this.prisma.lifeFoundation.findUnique({
        where: { userId: targetUserId },
        select: { confirmedAt: true },
      }),
      this.prisma.lifeFoundationDraft.findUnique({
        where: { userId: targetUserId },
        select: { updatedAt: true },
      }),
      this.prisma.lifeActivity.findMany({
        where: { userId: targetUserId, archivedAt: null },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          kind: true,
          catalogKey: true,
          policies: {
            where: { effectiveTo: null },
            orderBy: { revision: 'desc' },
            take: 1,
            select: {
              title: true,
              typeKey: true,
              territory: true,
              commitment: true,
              incorporation: true,
              schedule: true,
            },
          },
        },
      }),
      this.prisma.lifeWeekRealization.findUnique({
        where: { userId_weekStart: { userId: targetUserId, weekStart } },
        select: { weekStart: true, createdAt: true },
      }),
      this.prisma.lifeOccurrence.findMany({
        where: {
          weekStart,
          activity: { userId: targetUserId },
        },
        orderBy: [{ plannedDay: 'asc' }, { plannedStart: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          activityId: true,
          plannedDay: true,
          plannedStart: true,
          plannedEnd: true,
          nominalMinutes: true,
          status: true,
          origin: true,
          policy: { select: { title: true, typeKey: true } },
        },
      }),
    ]);

    await this.logAccess(actorId, targetUserId, 'member_life', requestId, weekStart);

    return {
      foundation: {
        confirmed: Boolean(foundation),
        confirmedAt: foundation?.confirmedAt.toISOString() ?? null,
        hasDraft: Boolean(draft),
        draftUpdatedAt: draft?.updatedAt.toISOString() ?? null,
      },
      routine: activities
        .map((act) => {
          const policy = act.policies[0];
          if (!policy) return null;
          return {
            id: act.id,
            kind: act.kind,
            title: policy.title,
            typeKey: policy.typeKey,
            territory: policy.territory,
            commitment: policy.commitment,
            incorporation: policy.incorporation,
            schedule: policy.schedule,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
      week: {
        weekStart,
        today,
        applied: Boolean(realization),
        appliedAt: realization?.createdAt.toISOString() ?? null,
        sessions: occurrences.map((occ) => ({
          id: occ.id,
          activityId: occ.activityId,
          title: occ.policy.title,
          typeKey: occ.policy.typeKey,
          plannedDay: occ.plannedDay,
          plannedStart: occ.plannedStart,
          plannedEnd: occ.plannedEnd,
          nominalMinutes: occ.nominalMinutes,
          status: occ.status,
          origin: occ.origin,
        })),
      },
    };
  }

  async plans(actorId: string, targetUserId: string, requestId: string) {
    await this.requireTargetAccount(targetUserId);

    const [plans, reviews] = await Promise.all([
      this.prisma.personalPlan.findMany({
        where: { userId: targetUserId },
        orderBy: [{ isFocus: 'desc' }, { updatedAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          title: true,
          outcome: true,
          territory: true,
          stage: true,
          status: true,
          criterionText: true,
          reviewAt: true,
          activatedAt: true,
          achievedAt: true,
          closedReason: true,
          isFocus: true,
          createdAt: true,
          actions: {
            orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            select: {
              id: true,
              title: true,
              occasionsPerWeek: true,
              minutesPerOccasion: true,
              effectiveFrom: true,
              effectiveTo: true,
              replacesActionId: true,
              endedReason: true,
            },
          },
        },
      }),
      this.prisma.weekReview.findMany({
        where: { userId: targetUserId },
        orderBy: [{ weekStart: 'desc' }, { id: 'desc' }],
        take: 8,
        select: {
          id: true,
          weekStart: true,
          closedAt: true,
        },
      }),
    ]);

    await this.logAccess(actorId, targetUserId, 'member_plans', requestId);

    return {
      plans: plans.map((plan) => ({
        id: plan.id,
        title: plan.title,
        outcome: plan.outcome,
        territory: plan.territory,
        stage: plan.stage ?? (plan.status === 'ACTIVE' ? 'ACTIVE' : plan.status === 'DRAFT' ? 'PREPARING' : 'CLOSED'),
        criterionText: plan.criterionText,
        reviewAt: plan.reviewAt ? plan.reviewAt.toISOString().slice(0, 10) : null,
        activatedAt: plan.activatedAt?.toISOString() ?? null,
        achievedAt: plan.achievedAt?.toISOString() ?? null,
        closedReason: plan.closedReason,
        isFocus: plan.isFocus,
        createdAt: plan.createdAt.toISOString(),
        actions: plan.actions,
      })),
      recentWeekReviews: reviews.map((r) => ({
        id: r.id,
        weekStart: r.weekStart,
        closedAt: r.closedAt.toISOString(),
      })),
    };
  }

  async timeline(actorId: string, targetUserId: string, requestId: string) {
    const user = await this.requireTargetAccount(targetUserId);

    const [foundation, sessions, transitions, weekReviews] = await Promise.all([
      this.prisma.lifeFoundation.findUnique({
        where: { userId: targetUserId },
        select: { confirmedAt: true },
      }),
      this.prisma.diagnosticSession.findMany({
        where: { userId: targetUserId },
        orderBy: { startedAt: 'desc' },
        take: 10,
        select: { id: true, status: true, startedAt: true, completedAt: true },
      }),
      this.prisma.planTransition.findMany({
        where: { userId: targetUserId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          fromStage: true,
          toStage: true,
          reason: true,
          createdAt: true,
          plan: { select: { title: true, territory: true } },
        },
      }),
      this.prisma.weekReview.findMany({
        where: { userId: targetUserId },
        orderBy: { closedAt: 'desc' },
        take: 12,
        select: { id: true, weekStart: true, closedAt: true },
      }),
    ]);

    type Event = { id: string; kind: string; title: string; detail: string | null; at: string };
    const events: Event[] = [
      {
        id: `account:${user.id}`,
        kind: 'account',
        title: 'Cuenta registrada',
        detail: null,
        at: user.createdAt.toISOString(),
      },
    ];

    if (foundation) {
      events.push({
        id: `foundation:${user.id}`,
        kind: 'foundation',
        title: 'Fundación confirmada',
        detail: 'Rutina habitual inicial guardada.',
        at: foundation.confirmedAt.toISOString(),
      });
    }

    for (const session of sessions) {
      if (session.completedAt) {
        events.push({
          id: `diag-done:${session.id}`,
          kind: 'diagnostic',
          title: 'Sesión de autoconocimiento completada',
          detail: null,
          at: session.completedAt.toISOString(),
        });
      } else {
        events.push({
          id: `diag-start:${session.id}`,
          kind: 'diagnostic',
          title: 'Sesión de autoconocimiento iniciada',
          detail: null,
          at: session.startedAt.toISOString(),
        });
      }
    }

    for (const tr of transitions) {
      events.push({
        id: `plan-tr:${tr.id}`,
        kind: 'plan',
        title: `Plan: ${tr.plan.title}`,
        detail: `${tr.fromStage} → ${tr.toStage}${tr.plan.territory ? ` (${tr.plan.territory})` : ''}`,
        at: tr.createdAt.toISOString(),
      });
    }

    for (const wr of weekReviews) {
      events.push({
        id: `week-review:${wr.id}`,
        kind: 'review',
        title: `Revisión semanal cerrada (${wr.weekStart})`,
        detail: null,
        at: wr.closedAt.toISOString(),
      });
    }

    events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id.localeCompare(b.id)));

    await this.logAccess(actorId, targetUserId, 'member_timeline', requestId);

    return { items: events };
  }

  async listNotes(
    actorId: string,
    targetUserId: string,
    pageRaw: string | undefined,
    pageSizeRaw: string | undefined,
    requestId: string,
  ) {
    await this.requireTargetAccount(targetUserId);
    const page = clampInt(pageRaw, 1, 1, 500);
    const pageSize = clampInt(pageSizeRaw, 20, 1, 50);

    const [total, rows] = await Promise.all([
      this.prisma.adminAccountNote.count({ where: { targetUserId } }),
      this.prisma.adminAccountNote.findMany({
        where: { targetUserId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, authorId: true, body: true, createdAt: true },
      }),
    ]);

    const authorIds = [...new Set(rows.map((r) => r.authorId))];
    const authors =
      authorIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: { id: true, email: true, role: true },
          })
        : [];
    const authorById = new Map(authors.map((a) => [a.id, a]));

    await this.logAccess(actorId, targetUserId, 'member_notes_read', requestId);

    return {
      items: rows.map((row) => ({
        id: row.id,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
        author: {
          id: row.authorId,
          email: authorById.get(row.authorId)?.email ?? 'Operador',
          role: authorById.get(row.authorId)?.role ?? Role.ADMIN,
        },
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async createNote(actorId: string, targetUserId: string, rawBody: string, requestId: string) {
    await this.requireTargetAccount(targetUserId);
    const body = (rawBody ?? '').replace(/\r\n/g, '\n').trim();
    if (!body) {
      throw new BadRequestException('La nota no puede estar vacía.');
    }
    if (body.length > NOTE_MAX_LEN) {
      throw new BadRequestException(`La nota no puede superar ${NOTE_MAX_LEN} caracteres.`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const note = await tx.adminAccountNote.create({
        data: {
          targetUserId,
          authorId: actorId,
          body,
        },
        select: { id: true, authorId: true, body: true, createdAt: true },
      });

      // Never copy note body into technical or audit logs.
      await tx.adminAccessLog.create({
        data: {
          actorId,
          targetUserId,
          resource: 'member_note_create',
          resourceId: note.id,
          requestId,
          meta: { operation: 'CREATE_INTERNAL_NOTE', length: body.length },
        },
      });

      const author = await tx.user.findUnique({
        where: { id: actorId },
        select: { id: true, email: true, role: true },
      });

      return {
        id: note.id,
        body: note.body,
        createdAt: note.createdAt.toISOString(),
        author: {
          id: actorId,
          email: author?.email ?? 'Operador',
          role: author?.role ?? Role.ADMIN,
        },
      };
    });

    return created;
  }

  async requestPasswordReset(
    actorId: string,
    targetUserId: string,
    requestOrigin: string | undefined,
    requestId: string,
  ): Promise<{ status: AdminPasswordResetOutcome; message: string; requestedAt: string }> {
    const target = await this.requireTargetAccount(targetUserId);

    if (isAdminRole(target.role)) {
      throw new ForbiddenException(
        'No se puede enviar recuperación de acceso a cuentas de operadores desde soporte de miembros.',
      );
    }

    // Tokens expire in 60 min; any unexpired token with >55 min left was created <5 min ago.
    const recentExpiryThreshold = new Date(Date.now() + 60 * 60 * 1000 - RESET_COOLDOWN_MS);
    const recentToken = await this.prisma.passwordResetToken.findFirst({
      where: { userId: target.id, expiresAt: { gte: recentExpiryThreshold } },
      select: { id: true, expiresAt: true },
    });
    if (recentToken) {
      throw new HttpException(
        {
          code: 'RESET_RATE_LIMITED',
          message: 'Ya se solicitó un enlace de recuperación hace menos de 5 minutos para esta cuenta.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: target.id,
        tokenHash,
        expiresAt,
      },
    });

    const resetUrl = `${publicWebUrl(requestOrigin)}/reset-password?token=${rawToken}`;
    const deliveryStatus = await this.mail.sendPasswordResetEmailWithStatus(target.email, resetUrl);

    await this.logAccess(actorId, target.id, 'member_password_reset', requestId, target.id, {
      operation: 'ADMIN_PASSWORD_RESET_REQUEST',
      deliveryStatus,
    });

    return {
      status: deliveryStatus,
      message: resetOutcomeMessage(deliveryStatus),
      requestedAt: new Date().toISOString(),
    };
  }
}
