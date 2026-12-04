import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BillingService } from './billing.service';
import { readBillingConfiguration, plannedTrialEnd, type BillingConfiguration } from './billing-flags';
import { providerEventIsNewer } from './billing-calendar';
import { resolveCommercialEntitlement, type CommercialEntitlement } from './entitlements';
import { FakeMercadoPagoAdapter, normalizeWebhookDataId, verifyMercadoPagoSignature } from './mercadopago.adapter';

const OPEN_SLOT = 'OPEN';
const WEBHOOK_ATTEMPT_LIMIT = 8;
const LEASE_MS = 60_000;

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function isUniqueConflict(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002';
}

function requestHash(planCode: string, amount: number, currency: string): string {
  return createHash('sha256').update(`${planCode}|${amount}|${currency}`).digest('hex');
}

export type CommercialDisplay = {
  phase: 'EARLY_ACCESS' | 'COMMERCIAL';
  provider: 'NOT_IMPLEMENTED';
  showNextCharge: boolean;
  showContractedAmount: boolean;
  showPayments: boolean;
  showCancel: boolean;
  showReactivate: boolean;
  showCheckout: boolean;
  showSandbox: boolean;
};

@Injectable()
export class BillingCommercialService {
  readonly adapter = new FakeMercadoPagoAdapter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
  ) {}

  configuration(env: NodeJS.ProcessEnv = process.env): BillingConfiguration {
    return readBillingConfiguration(env);
  }

  /**
   * Prepared, not executed. Existing members stay on early access until an
   * explicit start date and the apply flag are both approved.
   */
  assertTrialTransitionAllowed(env: NodeJS.ProcessEnv = process.env): never {
    const config = this.configuration(env);
    if (!config.commercialDecisionApproved || env.MK_APPLY_TRIAL_TRANSITION !== 'true') {
      throw new ForbiddenException('La transición a la prueba de 30 días no está aprobada. No se modifican las cuentas actuales.');
    }
    throw new ForbiddenException('La fecha de inicio de la prueba todavía no está aprobada. La transición no se ejecuta.');
  }

  plannedTrial(start: Date): string {
    return plannedTrialEnd(start, 30).toISOString();
  }

  async getMyMembership(userId: string) {
    const config = this.configuration();
    const [sub, catalog, attempts, payments] = await Promise.all([
      this.prisma.subscription.findUnique({ where: { userId } }),
      this.billing.getPublicPlans(),
      this.prisma.billingAttempt.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.billingPayment.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);
    const entitlement = this.entitlementFor(config, sub);
    const display = this.displayFor(config, entitlement, sub, payments.length);
    return {
      billingEnabled: config.billingEnabled,
      sandboxMode: config.sandboxEnabled,
      earlyAccess: config.earlyAccess || entitlement.state === 'EARLY_ACCESS',
      provider: config.realProvider,
      configuration: { misconfigured: config.misconfigured, webhookEnabled: config.webhookEnabled },
      entitlement,
      display,
      subscription: sub
        ? {
            id: sub.id,
            status: sub.status,
            planCode: sub.planCode,
            trialEnd: sub.trialEnd?.toISOString() ?? null,
            currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            canceledAt: sub.canceledAt?.toISOString() ?? null,
            lastPaymentStatus: sub.lastPaymentStatus,
            priceSnapshotAmount: sub.priceSnapshotAmount,
            priceSnapshotCurrency: sub.priceSnapshotCurrency,
          }
        : null,
      catalog,
      payments: display.showPayments
        ? payments.map((p) => ({
            id: p.id,
            remotePaymentId: p.remotePaymentId,
            amount: p.amount,
            currency: p.currency,
            status: p.status,
            paidAt: p.paidAt?.toISOString() ?? null,
            createdAt: p.createdAt.toISOString(),
          }))
        : [],
      recentAttempts: attempts.map((a) => ({
        id: a.id,
        planCode: a.planCode,
        amount: a.amount,
        currency: a.currency,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  async createCheckoutAttempt(userId: string, input: { planCode: string; idempotencyKey: string }) {
    const config = this.configuration();
    if (!config.sandboxEnabled) {
      throw new ForbiddenException('La contratación real no está implementada. No hay un init_point de Mercado Pago.');
    }
    const idempotencyKey = input.idempotencyKey?.trim();
    if (!idempotencyKey) throw new BadRequestException('Se requiere idempotencyKey.');

    const plan = await this.prisma.plan.findUnique({ where: { code: input.planCode } });
    if (!plan || !plan.active) throw new NotFoundException('Periodicidad no disponible.');
    const hash = requestHash(plan.code, plan.priceAmount, plan.currency);

    const existing = await this.prisma.billingAttempt.findUnique({ where: { idempotencyKey } });
    if (existing) return this.repeatOrConflict(existing, userId, hash);

    const open = await this.prisma.billingAttempt.findFirst({
      where: { userId, openSlot: OPEN_SLOT },
    });
    if (open) {
      if (open.idempotencyKey === idempotencyKey) return this.repeatOrConflict(open, userId, hash);
      throw new ConflictException('Ya tienes una contratación abierta.');
    }

    let attempt;
    try {
      attempt = await this.prisma.billingAttempt.create({
        data: {
          userId,
          planCode: plan.code,
          idempotencyKey,
          provider: 'sandbox',
          amount: plan.priceAmount,
          currency: plan.currency,
          status: 'RESERVED',
          requestHash: hash,
          openSlot: OPEN_SLOT,
          checkoutUrl: null,
        },
      });
    } catch (err) {
      if (!isUniqueConflict(err)) throw err;
      const raced = await this.prisma.billingAttempt.findUnique({ where: { idempotencyKey } });
      if (raced) return this.repeatOrConflict(raced, userId, hash);
      throw new ConflictException('Ya tienes una contratación abierta.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    try {
      const remote = await this.adapter.createPreapproval({
        userId,
        payerEmail: user.email,
        planCode: plan.code,
        planName: plan.name,
        amount: plan.priceAmount,
        currency: plan.currency,
        periodMonths: plan.periodMonths,
        idempotencyKey,
        backUrl: '/cuenta/membresia',
      });
      const updated = await this.prisma.billingAttempt.update({
        where: { id: attempt.id },
        data: { remoteId: remote.id, status: 'PENDING', checkoutUrl: null },
      });
      return { attempt: updated, repeated: false, provider: 'NOT_IMPLEMENTED' as const, uncertain: false };
    } catch {
      const uncertain = await this.prisma.billingAttempt.update({
        where: { id: attempt.id },
        data: { status: 'UNCERTAIN' },
      });
      return { attempt: uncertain, repeated: false, provider: 'NOT_IMPLEMENTED' as const, uncertain: true };
    }
  }

  async handleMercadoPagoWebhook(input: {
    remoteEventId: string;
    topic: string;
    dataId: string;
    xSignature: string | undefined;
    xRequestId: string | undefined;
    payload: unknown;
  }) {
    const config = this.configuration();
    if (!config.webhookEnabled) {
      throw new UnauthorizedException('El webhook comercial está deshabilitado.');
    }
    const secret = process.env.MP_WEBHOOK_SECRET?.trim() ?? '';
    const dataId = normalizeWebhookDataId(input.dataId);
    const signatureValid = verifyMercadoPagoSignature({
      secret,
      xSignature: input.xSignature,
      xRequestId: input.xRequestId,
      dataId,
    });
    if (!signatureValid) throw new UnauthorizedException('Firma de webhook inválida.');
    if (!input.remoteEventId.trim()) throw new BadRequestException('Falta el id de la notificación.');

    const existing = await this.prisma.billingWebhookEvent.findUnique({
      where: { remoteEventId: input.remoteEventId },
    });
    if (existing) return { ok: true, duplicate: true, status: existing.status };

    const providerEventAt = signatureTimestamp(input.xSignature);
    let evt;
    try {
      evt = await this.prisma.billingWebhookEvent.create({
        data: {
          provider: 'mercadopago',
          remoteEventId: input.remoteEventId,
          topic: input.topic,
          dataId,
          providerEventAt,
          signatureValid: true,
          payload: asJson(input.payload),
          status: 'PENDING',
        },
      });
    } catch (err) {
      if (!isUniqueConflict(err)) throw err;
      const raced = await this.prisma.billingWebhookEvent.findUnique({ where: { remoteEventId: input.remoteEventId } });
      return { ok: true, duplicate: true, status: raced?.status ?? 'PENDING' };
    }

    await this.reconcileStoredEvent(evt.id);
    const stored = await this.prisma.billingWebhookEvent.findUnique({ where: { id: evt.id } });
    return { ok: true, duplicate: false, status: stored?.status ?? 'PENDING' };
  }

  async recoverPendingWebhooks(): Promise<{ claimed: number }> {
    const due = await this.prisma.billingWebhookEvent.findMany({
      where: {
        status: 'PENDING',
        attempts: { lt: WEBHOOK_ATTEMPT_LIMIT },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
      },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });
    let claimed = 0;
    for (const row of due) {
      const lease = new Date(Date.now() + LEASE_MS);
      const updated = await this.prisma.billingWebhookEvent.updateMany({
        where: {
          id: row.id,
          status: 'PENDING',
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
        },
        data: { lockedUntil: lease, attempts: { increment: 1 } },
      });
      if (updated.count !== 1) continue;
      claimed += 1;
      await this.reconcileStoredEvent(row.id);
    }
    return { claimed };
  }

  async reconcileStoredEvent(webhookEventId: string) {
    const evt = await this.prisma.billingWebhookEvent.findUnique({ where: { id: webhookEventId } });
    if (!evt || evt.status === 'PROCESSED' || evt.status === 'STALE') return { ok: true, status: evt?.status ?? 'MISSING' };
    const remoteId = evt.dataId ?? '';
    try {
      const result = await this.reconcilePreapproval(remoteId, evt.id, evt.providerEventAt);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 200) : 'RECONCILE_FAILED';
      const current = await this.prisma.billingWebhookEvent.findUnique({ where: { id: evt.id } });
      const exhausted = (current?.attempts ?? 0) >= WEBHOOK_ATTEMPT_LIMIT;
      await this.prisma.billingWebhookEvent.update({
        where: { id: evt.id },
        data: {
          status: exhausted ? 'FAILED' : 'PENDING',
          lastError: message,
          lockedUntil: exhausted ? null : new Date(Date.now() + LEASE_MS),
        },
      });
      return { ok: false, reason: message };
    }
  }

  async reconcilePreapproval(remoteId: string, webhookEventId?: string, eventAt?: Date | null) {
    const remote = await this.adapter.fetchPreapproval(remoteId);
    const attempt = remoteId
      ? await this.prisma.billingAttempt.findFirst({ where: { remoteId }, orderBy: { createdAt: 'desc' } })
      : null;
    if (!remote || !attempt) {
      if (webhookEventId) {
        await this.prisma.billingWebhookEvent.update({
          where: { id: webhookEventId },
          data: { status: 'PENDING', lastError: 'REMOTE_OR_ATTEMPT_NOT_FOUND' },
        });
      }
      return { ok: false, reason: 'REMOTE_OR_ATTEMPT_NOT_FOUND' };
    }
    if (remote.externalReference !== attempt.userId) {
      await this.finishEvent(webhookEventId, 'REJECTED', 'USER_MISMATCH');
      return { ok: false, reason: 'USER_MISMATCH' };
    }
    if (remote.amount !== attempt.amount || remote.currency !== attempt.currency || remote.planCode !== attempt.planCode) {
      await this.finishEvent(webhookEventId, 'REJECTED', 'AMOUNT_OR_CURRENCY_MISMATCH');
      return { ok: false, reason: 'AMOUNT_OR_CURRENCY_MISMATCH' };
    }

    const current = await this.prisma.subscription.findUnique({ where: { userId: attempt.userId } });
    if (current?.mpSubscriptionId && current.mpSubscriptionId !== remote.id && current.lastPaymentStatus === 'APPROVED') {
      await this.finishEvent(webhookEventId, 'STALE', 'OTHER_CONTRACT');
      return { ok: true, stale: true, subscriptionStatus: current.status };
    }
    if (!providerEventIsNewer(current?.lastProviderEventAt ?? null, eventAt ?? null)) {
      await this.finishEvent(webhookEventId, 'STALE', 'STALE_EVENT');
      return { ok: true, stale: true, subscriptionStatus: current?.status ?? null };
    }

    const nextStatus = remote.status === 'authorized' ? 'ACTIVE' : remote.status === 'cancelled' ? 'CANCELLED' : 'TRIAL';
    const sub = await this.prisma.subscription.upsert({
      where: { userId: attempt.userId },
      create: {
        userId: attempt.userId,
        mpSubscriptionId: remote.id,
        planCode: attempt.planCode,
        status: nextStatus,
        currentPeriodEnd: remote.nextPaymentDate ? new Date(remote.nextPaymentDate) : null,
        lastPaymentStatus: remote.lastPaymentStatus,
        priceSnapshotAmount: attempt.amount,
        priceSnapshotCurrency: attempt.currency,
        lastProviderEventAt: eventAt,
      },
      update: {
        mpSubscriptionId: remote.id,
        planCode: attempt.planCode,
        status: nextStatus,
        currentPeriodEnd: remote.nextPaymentDate ? new Date(remote.nextPaymentDate) : undefined,
        lastPaymentStatus: remote.lastPaymentStatus,
        priceSnapshotAmount: attempt.amount,
        priceSnapshotCurrency: attempt.currency,
        lastProviderEventAt: eventAt,
        cancelAtPeriodEnd: remote.status === 'cancelled',
        canceledAt: remote.status === 'cancelled' ? new Date() : null,
      },
    });

    await this.prisma.billingAttempt.update({
      where: { id: attempt.id },
      data: {
        status: remote.status === 'authorized' ? 'AUTHORIZED' : remote.status.toUpperCase(),
        openSlot: remote.status === 'pending' ? OPEN_SLOT : null,
      },
    });

    if (remote.lastPaymentStatus) {
      const paymentId = `${remote.id}:${remote.lastPaymentStatus}:${eventAt?.toISOString() ?? webhookEventId ?? 'sandbox'}`;
      await this.prisma.billingPayment.upsert({
        where: { remotePaymentId: paymentId },
        create: {
          userId: attempt.userId,
          subscriptionId: sub.id,
          remotePaymentId: paymentId,
          amount: attempt.amount,
          currency: attempt.currency,
          status: remote.lastPaymentStatus,
          paidAt: remote.lastPaymentStatus === 'APPROVED' ? new Date() : null,
        },
        update: { status: remote.lastPaymentStatus },
      });
    }

    await this.finishEvent(webhookEventId, 'PROCESSED', null);
    return { ok: true, subscriptionStatus: sub.status, lastPaymentStatus: sub.lastPaymentStatus };
  }

  async cancelMySubscription(userId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    if (!sub) throw new NotFoundException('No tienes una suscripción registrada.');
    if (sub.mpSubscriptionId && this.configuration().sandboxEnabled) {
      await this.adapter.cancelPreapproval(sub.mpSubscriptionId);
    }
    const inPeriod = Boolean(sub.currentPeriodEnd && sub.currentPeriodEnd > new Date() && sub.lastPaymentStatus === 'APPROVED');
    return this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: true,
        canceledAt: new Date(),
        status: inPeriod ? 'ACTIVE' : 'CANCELLED',
      },
    });
  }

  async reactivateMySubscription(userId: string) {
    const config = this.configuration();
    if (!config.sandboxEnabled) {
      throw new ForbiddenException('Reactivar contra Mercado Pago no está implementado.');
    }
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    if (!sub) throw new NotFoundException('No tienes una suscripción registrada.');
    if (sub.lastPaymentStatus !== 'APPROVED') {
      throw new ConflictException('No se puede reactivar sin un pago aprobado de este período.');
    }
    return this.prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: false, canceledAt: null, status: 'ACTIVE' },
    });
  }

  async simulateSandboxAction(userId: string, action: 'APPROVE' | 'PAYMENT_FAILED' | 'RECOVER' | 'CANCEL' | 'EXPIRE' | 'REFUND' | 'CHARGEBACK') {
    if (!this.configuration().sandboxEnabled) {
      throw new ForbiddenException('Simulación sandbox deshabilitada.');
    }
    const attempt = await this.prisma.billingAttempt.findFirst({
      where: { userId, remoteId: { not: null } },
      orderBy: { createdAt: 'desc' },
    });
    if (action === 'EXPIRE') {
      const past = new Date(Date.now() - 86_400_000);
      await this.prisma.subscription.upsert({
        where: { userId },
        create: { userId, status: 'EXPIRED', trialEnd: past, currentPeriodEnd: past, lastProviderEventAt: new Date() },
        update: { status: 'EXPIRED', currentPeriodEnd: past, lastProviderEventAt: new Date() },
      });
      return { ok: true, subscriptionStatus: 'EXPIRED' };
    }
    if (!attempt?.remoteId) throw new BadRequestException('Crea un intento de checkout sandbox primero.');
    if (action === 'CANCEL') return this.cancelMySubscription(userId);
    const payment = action === 'PAYMENT_FAILED' ? 'REJECTED' : action === 'REFUND' ? 'REFUNDED' : action === 'CHARGEBACK' ? 'CHARGEBACK' : 'APPROVED';
    this.adapter.setRemoteState(attempt.remoteId, { status: 'authorized', lastPaymentStatus: payment });
    return this.reconcilePreapproval(attempt.remoteId, undefined, new Date());
  }

  private entitlementFor(config: BillingConfiguration, sub: {
    status: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
    trialEnd: Date | null;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
    lastPaymentStatus: string | null;
  } | null): CommercialEntitlement {
    return resolveCommercialEntitlement({
      billingEnabled: config.billingEnabled,
      earlyAccess: config.earlyAccess,
      commercialDecisionApproved: config.commercialDecisionApproved,
      nowIso: new Date().toISOString(),
      subscription: sub
        ? {
            status: sub.status,
            trialEnd: sub.trialEnd?.toISOString() ?? null,
            currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            lastPaymentStatus: sub.lastPaymentStatus,
          }
        : null,
    });
  }

  private displayFor(
    config: BillingConfiguration,
    entitlement: CommercialEntitlement,
    sub: { currentPeriodEnd: Date | null; priceSnapshotAmount: number | null; cancelAtPeriodEnd: boolean; status: string } | null,
    paymentCount: number,
  ): CommercialDisplay {
    const early = entitlement.state === 'EARLY_ACCESS';
    const paidLike = entitlement.state === 'ACTIVE_PAID' || entitlement.state === 'CANCELED_IN_PERIOD' || entitlement.state === 'PAYMENT_ISSUE';
    return {
      phase: early ? 'EARLY_ACCESS' : 'COMMERCIAL',
      provider: 'NOT_IMPLEMENTED',
      showNextCharge: !early && paidLike && Boolean(sub?.currentPeriodEnd),
      showContractedAmount: !early && paidLike && sub?.priceSnapshotAmount != null,
      showPayments: !early && paymentCount > 0,
      showCancel: !early && sub?.status === 'ACTIVE' && !sub.cancelAtPeriodEnd && paidLike,
      showReactivate: !early && Boolean(sub?.cancelAtPeriodEnd) && entitlement.state === 'CANCELED_IN_PERIOD',
      showCheckout: false,
      showSandbox: config.sandboxEnabled,
    };
  }

  private repeatOrConflict(
    existing: { userId: string; requestHash: string; id: string },
    userId: string,
    hash: string,
  ) {
    if (existing.userId !== userId) throw new ForbiddenException('Clave de intento perteneciente a otra cuenta.');
    if (existing.requestHash !== hash) throw new ConflictException('La clave de idempotencia ya se usó con otra periodicidad o monto.');
    return { attempt: existing, repeated: true, provider: 'NOT_IMPLEMENTED' as const, uncertain: false };
  }

  private async finishEvent(id: string | undefined, status: string, lastError: string | null) {
    if (!id) return;
    await this.prisma.billingWebhookEvent.update({
      where: { id },
      data: {
        status,
        lastError,
        processedAt: status === 'PROCESSED' || status === 'STALE' || status === 'REJECTED' ? new Date() : null,
        lockedUntil: null,
      },
    });
  }
}

function signatureTimestamp(header: string | undefined): Date | null {
  if (!header) return null;
  const ts = header.split(',').map((part) => part.trim()).find((part) => part.startsWith('ts='))?.slice(3);
  const value = Number(ts);
  if (!Number.isFinite(value)) return null;
  return new Date(value < 1e12 ? value * 1000 : value);
}
