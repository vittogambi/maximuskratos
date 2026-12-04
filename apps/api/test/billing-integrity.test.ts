import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addCalendarMonths, providerEventIsNewer } from '../src/billing/billing-calendar';
import { plannedTrialEnd, readBillingConfiguration } from '../src/billing/billing-flags';
import { resolveCommercialEntitlement } from '../src/billing/entitlements';
import { verifyMercadoPagoSignature } from '../src/billing/mercadopago.adapter';

const now = '2026-12-01T12:00:00.000Z';
const future = '2026-12-31T00:00:00.000Z';

describe('M5B commercial integrity', () => {
  it('fails closed when flags are incomplete, contradictory or ask for the missing provider', () => {
    expect(readBillingConfiguration({ NODE_ENV: 'development' }).sandboxEnabled).toBe(false);
    expect(readBillingConfiguration({ NODE_ENV: 'development', MK_BILLING_SANDBOX_ENABLED: 'true' }).misconfigured).toBe('SANDBOX_FLAGS_INCOMPLETE');
    expect(readBillingConfiguration({
      NODE_ENV: 'production',
      MK_BILLING_SANDBOX_ENABLED: 'true',
      MK_BILLING_SANDBOX_ACK: 'true',
    }).sandboxEnabled).toBe(false);
    expect(readBillingConfiguration({
      NODE_ENV: 'development',
      MK_BILLING_SANDBOX_ENABLED: 'true',
      MK_BILLING_SANDBOX_ACK: 'true',
    }).sandboxEnabled).toBe(true);
    const real = readBillingConfiguration({ MK_BILLING_REAL_ENABLED: 'true', MK_BILLING_ENABLED: 'true', MK_COMMERCIAL_DECISION_APPROVED: 'true' });
    expect(real.billingEnabled).toBe(false);
    expect(real.realProvider).toBe('NOT_IMPLEMENTED');
    expect(readBillingConfiguration({ MK_BILLING_ENABLED: 'true' }).misconfigured).toBe('COMMERCIAL_DECISION_MISSING');
    expect(readBillingConfiguration({ MK_BILLING_ENABLED: 'yes' }).misconfigured).toBe('FLAGS_INVALID');
  });

  it('does not treat a null trial end as an open trial once commerce is on', () => {
    const ent = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: false,
      commercialDecisionApproved: true,
      nowIso: now,
      subscription: { status: 'TRIAL', trialEnd: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, lastPaymentStatus: null },
    });
    expect(ent.state).toBe('EXPIRED');
    expect(ent.canWritePlansAndRecords).toBe(false);
    expect(plannedTrialEnd(new Date('2026-12-01T00:00:00.000Z')).toISOString().slice(0, 10)).toBe('2026-12-31');
  });

  it('separates authorization, payment, refund and chargeback', () => {
    const base = { status: 'ACTIVE' as const, trialEnd: null, currentPeriodEnd: future, cancelAtPeriodEnd: false };
    expect(resolveCommercialEntitlement({ billingEnabled: true, earlyAccess: false, nowIso: now, subscription: { ...base, lastPaymentStatus: null } }).state).toBe('AUTHORIZED_UNPAID');
    expect(resolveCommercialEntitlement({ billingEnabled: true, earlyAccess: false, nowIso: now, subscription: { ...base, lastPaymentStatus: 'APPROVED' } }).state).toBe('ACTIVE_PAID');
    expect(resolveCommercialEntitlement({ billingEnabled: true, earlyAccess: false, nowIso: now, subscription: { ...base, lastPaymentStatus: 'REFUNDED' } }).state).toBe('REFUNDED');
    expect(resolveCommercialEntitlement({ billingEnabled: true, earlyAccess: false, nowIso: now, subscription: { ...base, lastPaymentStatus: 'CHARGEBACK' } }).canWritePlansAndRecords).toBe(false);
  });

  it('keeps early access open even when the stored row is expired', () => {
    const ent = resolveCommercialEntitlement({
      billingEnabled: true,
      earlyAccess: true,
      nowIso: now,
      subscription: { status: 'EXPIRED', trialEnd: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, lastPaymentStatus: 'REJECTED' },
    });
    expect(ent.state).toBe('EARLY_ACCESS');
    expect(ent.canWritePlansAndRecords).toBe(true);
  });

  it('uses calendar months, including month end and a leap day', () => {
    expect(addCalendarMonths(new Date('2026-01-31T12:00:00.000Z'), 1).toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(addCalendarMonths(new Date('2024-01-31T12:00:00.000Z'), 1).toISOString().slice(0, 10)).toBe('2024-02-29');
    expect(addCalendarMonths(new Date('2024-02-29T12:00:00.000Z'), 12).toISOString().slice(0, 10)).toBe('2025-02-28');
  });

  it('rejects a missing secret and an old signature, and ignores an older provider event', () => {
    expect(verifyMercadoPagoSignature({ secret: '', xSignature: 'ts=1,v1=aa', xRequestId: 'r', dataId: 'abc' })).toBe(false);
    const ts = String(Math.floor(Date.now() / 1000) - 48 * 60 * 60);
    const v1 = createHmac('sha256', 'secret').update(`id:abc;request-id:r;ts:${ts};`).digest('hex');
    expect(verifyMercadoPagoSignature({ secret: 'secret', xSignature: `ts=${ts},v1=${v1}`, xRequestId: 'r', dataId: 'abc' })).toBe(false);
    expect(providerEventIsNewer(new Date('2026-12-02T00:00:00.000Z'), new Date('2026-12-01T00:00:00.000Z'))).toBe(false);
    expect(providerEventIsNewer(null, new Date('2026-12-01T00:00:00.000Z'))).toBe(true);
  });
});
