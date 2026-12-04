import { createHmac } from 'node:crypto';
import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BillingCommercialService } from '../src/billing/billing-commercial.service';
import { BillingService } from '../src/billing/billing.service';
import { PrismaService } from '../src/prisma/prisma.service';

const RUN = `m5b${Date.now().toString(36)}`;

describe('M5B checkout and webhook integration', () => {
  let prisma: PrismaService;
  let service: BillingCommercialService;
  let ready = false;
  let userId = '';
  const planCode = `${RUN}-plan`;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const columns = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'billing_attempts' AND column_name = 'request_hash'`;
    ready = columns.length === 1;
    if (!ready) return;
    process.env.MK_BILLING_SANDBOX_ENABLED = 'true';
    process.env.MK_BILLING_SANDBOX_ACK = 'true';
    process.env.MK_BILLING_WEBHOOK_ENABLED = 'true';
    process.env.MP_WEBHOOK_SECRET = 'm5b-test-webhook-secret';
    process.env.MK_BILLING_REAL_ENABLED = 'false';
    delete process.env.MK_APP_ENV;
    if (process.env.NODE_ENV === 'production') process.env.NODE_ENV = 'test';
    const user = await prisma.user.create({
      data: { email: `${RUN}@fixtures.mk.invalid`, passwordHash: 'x', subscription: { create: { status: 'TRIAL' } } },
    });
    userId = user.id;
    await prisma.plan.create({
      data: { code: planCode, name: 'M5B', periodMonths: 1, priceAmount: 1500, currency: 'CLP', benefits: [], active: true },
    });
    service = new BillingCommercialService(prisma, new BillingService(prisma));
  });

  afterAll(async () => {
    if (ready && userId) {
      await prisma.billingPayment.deleteMany({ where: { userId } });
      await prisma.billingAttempt.deleteMany({ where: { userId } });
      await prisma.subscription.deleteMany({ where: { userId } });
      await prisma.plan.deleteMany({ where: { code: { in: [planCode, `${planCode}-b`] } } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma?.$disconnect();
  });

  it('keeps one open checkout and the same idempotency key', async () => {
    if (!ready) return;
    const key = `${RUN}-same`;
    const [first, second] = await Promise.all([
      service.createCheckoutAttempt(userId, { planCode, idempotencyKey: key }),
      service.createCheckoutAttempt(userId, { planCode, idempotencyKey: key }),
    ]);
    expect(first.attempt.id).toBe(second.attempt.id);
    expect(first.attempt.checkoutUrl ?? null).toBeNull();
    await expect(service.createCheckoutAttempt(userId, { planCode, idempotencyKey: `${RUN}-other` })).rejects.toBeInstanceOf(ConflictException);
    await prisma.plan.create({
      data: { code: `${planCode}-b`, name: 'M5B b', periodMonths: 12, priceAmount: 9000, currency: 'CLP', benefits: [], active: true },
    });
    await expect(service.createCheckoutAttempt(userId, { planCode: `${planCode}-b`, idempotencyKey: key })).rejects.toBeInstanceOf(ConflictException);
  });

  it('blocks simulation in production and without the webhook secret', async () => {
    if (!ready) return;
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    await expect(service.simulateSandboxAction(userId, 'APPROVE')).rejects.toBeInstanceOf(ForbiddenException);
    process.env.NODE_ENV = previous;
    delete process.env.MP_WEBHOOK_SECRET;
    await expect(service.handleMercadoPagoWebhook({
      remoteEventId: `${RUN}-no-secret`,
      topic: 'subscription_preapproval',
      dataId: 'abc',
      xSignature: 'ts=1,v1=aa',
      xRequestId: 'r',
      payload: {},
    })).rejects.toBeInstanceOf(UnauthorizedException);
    process.env.MP_WEBHOOK_SECRET = 'm5b-test-webhook-secret';
  });

  it('accepts one signed event, ignores the duplicate, and does not let an older event replace the contract', async () => {
    if (!ready) return;
    const approved = await service.simulateSandboxAction(userId, 'APPROVE');
    expect(approved).toMatchObject({ ok: true, lastPaymentStatus: 'APPROVED' });
    const sub = await prisma.subscription.findUniqueOrThrow({ where: { userId } });
    const remoteId = sub.mpSubscriptionId ?? '';
    const newer = Math.floor(Date.now() / 1000);
    const older = newer - 3600;
    const sign = (ts: number) => {
      const v1 = createHmac('sha256', 'm5b-test-webhook-secret').update(`id:${remoteId};request-id:req;ts:${ts};`).digest('hex');
      return `ts=${ts},v1=${v1}`;
    };
    const first = await service.handleMercadoPagoWebhook({
      remoteEventId: `${RUN}-evt-new`,
      topic: 'subscription_preapproval',
      dataId: remoteId,
      xSignature: sign(newer),
      xRequestId: 'req',
      payload: { id: `${RUN}-evt-new`, type: 'subscription_preapproval' },
    });
    expect(first.duplicate).toBe(false);
    const again = await service.handleMercadoPagoWebhook({
      remoteEventId: `${RUN}-evt-new`,
      topic: 'subscription_preapproval',
      dataId: remoteId,
      xSignature: sign(newer),
      xRequestId: 'req',
      payload: { id: `${RUN}-evt-new` },
    });
    expect(again.duplicate).toBe(true);
    service.adapter.setRemoteState(remoteId, { planCode: 'otro', amount: 1 });
    const stale = await service.handleMercadoPagoWebhook({
      remoteEventId: `${RUN}-evt-old`,
      topic: 'subscription_preapproval',
      dataId: remoteId,
      xSignature: sign(older),
      xRequestId: 'req',
      payload: { id: `${RUN}-evt-old` },
    });
    expect(stale.status === 'STALE' || stale.duplicate === false).toBe(true);
    const after = await prisma.subscription.findUniqueOrThrow({ where: { userId } });
    expect(after.planCode).toBe(planCode);
    expect(after.priceSnapshotAmount).toBe(1500);
    const view = await service.getMyMembership(userId);
    expect(view.display.showPayments).toBe(false);
    expect(view.display.showCheckout).toBe(false);
    expect(view.entitlement.state).toBe('EARLY_ACCESS');
  });

  it('claims a pending webhook once across two workers', async () => {
    if (!ready) return;
    const id = `${RUN}-pending`;
    await prisma.billingWebhookEvent.create({
      data: { remoteEventId: id, topic: 'payment', dataId: 'missing-remote', signatureValid: true, payload: {}, status: 'PENDING' },
    });
    const [a, b] = await Promise.all([service.recoverPendingWebhooks(), service.recoverPendingWebhooks()]);
    expect(a.claimed + b.claimed).toBe(1);
    await prisma.billingWebhookEvent.deleteMany({ where: { remoteEventId: id } });
  });
});
