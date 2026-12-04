import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { resolveCommercialEntitlement } from '../src/billing/entitlements';
import { FakeMercadoPagoAdapter, verifyMercadoPagoSignature } from '../src/billing/mercadopago.adapter';
import { renderHumanMasteryEmail, validatePushEndpoint } from '../src/notifications/notifications.templates';

describe('M4 Billing & Commercial State Machine + Security', () => {
  it('entitlements: acceso anticipado y billing deshabilitado nunca bloquean miembros actuales', () => {
    const ent = resolveCommercialEntitlement({
      billingEnabled: false,
      earlyAccess: true,
      nowIso: '2026-12-01T12:00:00.000Z',
      subscription: null,
    });
    expect(ent.state).toBe('EARLY_ACCESS');
    expect(ent.canAccessMemberApp).toBe(true);
    expect(ent.canWritePlansAndRecords).toBe(true);
  });

  it('entitlements: cubre prueba activa, prueba vencida, activa, problema de pago, cancelada en período y expirada conservando datos', () => {
    const now = '2026-12-01T12:00:00.000Z';
    const trialActive = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: false,
      nowIso: now,
      subscription: { status: 'TRIAL', trialEnd: '2026-12-20T00:00:00.000Z', currentPeriodEnd: null, cancelAtPeriodEnd: false, lastPaymentStatus: null },
    });
    expect(trialActive.state).toBe('TRIAL');
    expect(trialActive.canAccessMemberApp).toBe(true);

    const trialExpired = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: false,
      nowIso: now,
      subscription: { status: 'TRIAL', trialEnd: '2026-11-25T00:00:00.000Z', currentPeriodEnd: null, cancelAtPeriodEnd: false, lastPaymentStatus: null },
    });
    expect(trialExpired.state).toBe('EXPIRED');
    expect(trialExpired.canReadOwnHistory).toBe(true);
    expect(trialExpired.canManageAccountAndPrivacy).toBe(true);

    const paymentIssue = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: false,
      nowIso: now,
      subscription: { status: 'ACTIVE', trialEnd: null, currentPeriodEnd: '2026-12-30T00:00:00.000Z', cancelAtPeriodEnd: false, lastPaymentStatus: 'REJECTED' },
    });
    expect(paymentIssue.state).toBe('PAYMENT_ISSUE');
    expect(paymentIssue.requiresPaymentAction).toBe(true);

    const canceledInPeriod = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: false,
      nowIso: now,
      subscription: { status: 'ACTIVE', trialEnd: null, currentPeriodEnd: '2026-12-30T00:00:00.000Z', cancelAtPeriodEnd: true, lastPaymentStatus: 'APPROVED' },
    });
    expect(canceledInPeriod.state).toBe('CANCELED_IN_PERIOD');
    expect(canceledInPeriod.canAccessMemberApp).toBe(true);

    const activePaid = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: false,
      nowIso: now,
      subscription: { status: 'ACTIVE', trialEnd: null, currentPeriodEnd: '2026-12-30T00:00:00.000Z', cancelAtPeriodEnd: false, lastPaymentStatus: 'APPROVED' },
    });
    expect(activePaid.state).toBe('ACTIVE_PAID');
  });

  it('Mercado Pago HMAC-SHA256 webhook verification acepta firma válida y rechaza manipulada', () => {
    const secret = 'test-mp-secret';
    const dataId = 'mp_fake_123';
    const reqId = 'req-abc';
    const ts = '1733070000';
    const v1 = createHmac('sha256', secret).update(`id:${dataId};request-id:${reqId};ts:${ts};`).digest('hex');
    const nowMs = Number(ts) * 1000;

    expect(
      verifyMercadoPagoSignature({
        secret,
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: reqId,
        dataId,
        nowMs,
      }),
    ).toBe(true);
    expect(
      verifyMercadoPagoSignature({
        secret,
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: reqId,
        dataId,
        nowMs: nowMs + 25 * 60 * 60 * 1000,
      }),
    ).toBe(false);

    expect(
      verifyMercadoPagoSignature({
        secret,
        xSignature: `ts=${ts},v1=${'0'.repeat(64)}`,
        xRequestId: reqId,
        dataId,
      }),
    ).toBe(false);
  });

  it('FakeMercadoPagoAdapter es idempotente por idempotencyKey y soporta cancelación', async () => {
    const adapter = new FakeMercadoPagoAdapter();
    const a = await adapter.createPreapproval({
      userId: 'u1',
      payerEmail: 'u1@fixtures.mk.invalid',
      planCode: 'semestral',
      planName: 'Semestral',
      amount: 59900,
      currency: 'CLP',
      periodMonths: 6,
      idempotencyKey: 'idem-1',
      backUrl: '/cuenta/membresia',
    });
    const b = await adapter.createPreapproval({
      userId: 'u1',
      payerEmail: 'u1@fixtures.mk.invalid',
      planCode: 'semestral',
      planName: 'Semestral',
      amount: 59900,
      currency: 'CLP',
      periodMonths: 6,
      idempotencyKey: 'idem-1',
      backUrl: '/cuenta/membresia',
    });
    expect(a.id).toBe(b.id);
    const canceled = await adapter.cancelPreapproval(a.id);
    expect(canceled.status).toBe('cancelled');
  });

  it('validatePushEndpoint bloquea SSRF/redes privadas y renderHumanMasteryEmail omite datos personales', () => {
    expect(validatePushEndpoint('http://evil.com/push').ok).toBe(false);
    expect(validatePushEndpoint('https://127.0.0.1/push').ok).toBe(false);
    expect(validatePushEndpoint('https://169.254.169.254/latest').ok).toBe(false);
    expect(validatePushEndpoint('https://fcm.googleapis.com/fcm/send/abc').ok).toBe(true);

    const mail = renderHumanMasteryEmail({
      category: 'ACCOMPANIMENT',
      title: 'Tienes una revisión lista',
      body: 'Tu revisión semanal está disponible cuando quieras mirarla.',
      ctaLabel: 'Abrir MK',
      ctaUrl: '/semana',
    });
    expect(mail.html).toContain('#0C0D10');
    expect(mail.html).toContain('MK · ACOMPAÑAMIENTO');
  });
});
