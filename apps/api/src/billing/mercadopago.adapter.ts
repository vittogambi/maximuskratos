import { createHmac, timingSafeEqual } from 'node:crypto';
import { addCalendarMonths } from './billing-calendar';

/**
 * Sandbox preapproval stand-in and Mercado Pago webhook signature check.
 * There is no live Mercado Pago client. MK_BILLING_REAL_ENABLED does not enable charges.
 * The signature follows the documented manifest `id:{data.id};request-id:{x-request-id};ts:{ts};`
 * using the query `data.id`. Alphanumeric ids are lowercased. Timestamps older or newer than
 * WEBHOOK_MAX_AGE_MS are rejected. Mercado Pago retries a notification every 15 minutes and
 * then spaces the attempts out. Each delivery carries its own ts. Twenty-four hours covers
 * clock skew and a delayed retry without accepting a signature indefinitely.
 * Replay of the same notification id is handled by the unique remote event id, not by this window.
 */

export const WEBHOOK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function normalizeWebhookDataId(dataId: string): string {
  const trimmed = dataId.trim();
  return /^[A-Za-z0-9]+$/.test(trimmed) ? trimmed.toLowerCase() : trimmed;
}

export type RemotePreapprovalStatus = 'pending' | 'authorized' | 'paused' | 'cancelled';

export type RemotePreapproval = {
  id: string;
  status: RemotePreapprovalStatus;
  externalReference: string; // userId
  planCode: string;
  amount: number;
  currency: string;
  initPoint: string;
  nextPaymentDate: string | null;
  lastPaymentStatus: 'APPROVED' | 'REJECTED' | 'REFUNDED' | 'CHARGEBACK' | null;
};

export interface MercadoPagoSubscriptionAdapter {
  readonly mode: 'fake' | 'live';
  createPreapproval(input: {
    userId: string;
    payerEmail: string;
    planCode: string;
    planName: string;
    amount: number;
    currency: string;
    periodMonths: number;
    idempotencyKey: string;
    backUrl: string;
  }): Promise<RemotePreapproval>;
  fetchPreapproval(remoteId: string): Promise<RemotePreapproval | null>;
  cancelPreapproval(remoteId: string): Promise<{ ok: boolean; status: RemotePreapprovalStatus }>;
}

/**
 * Official Mercado Pago webhook signature verification (`x-signature: ts=...,v1=...`, `x-request-id`).
 * Manifest format: `id:${dataId};request-id:${requestId};ts:${ts};`
 */
export function verifyMercadoPagoSignature(input: {
  secret: string;
  xSignature: string | undefined;
  xRequestId: string | undefined;
  dataId: string;
  nowMs?: number;
}): boolean {
  if (!input.secret || !input.xSignature || !input.dataId) return false;
  const parts = Object.fromEntries(
    input.xSignature.split(',').map((kv) => {
      const [k, ...rest] = kv.trim().split('=');
      return [k?.trim() ?? '', rest.join('=').trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  const tsNumber = Number(ts);
  if (!Number.isFinite(tsNumber)) return false;
  const tsMs = tsNumber < 1e12 ? tsNumber * 1000 : tsNumber;
  const now = input.nowMs ?? Date.now();
  if (Math.abs(now - tsMs) > WEBHOOK_MAX_AGE_MS) return false;

  const dataId = normalizeWebhookDataId(input.dataId);
  const manifest = `id:${dataId};request-id:${input.xRequestId ?? ''};ts:${ts};`;
  const expected = createHmac('sha256', input.secret).update(manifest).digest('hex');
  try {
    const a = Buffer.from(v1, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export class FakeMercadoPagoAdapter implements MercadoPagoSubscriptionAdapter {
  readonly mode = 'fake' as const;
  private readonly store = new Map<string, RemotePreapproval>();
  private readonly byKey = new Map<string, string>();

  async createPreapproval(input: {
    userId: string;
    payerEmail: string;
    planCode: string;
    planName: string;
    amount: number;
    currency: string;
    periodMonths: number;
    idempotencyKey: string;
    backUrl: string;
  }): Promise<RemotePreapproval> {
    const existingId = this.byKey.get(input.idempotencyKey);
    if (existingId && this.store.has(existingId)) {
      return this.store.get(existingId)!;
    }
    const id = `mp_fake_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nextDate = addCalendarMonths(new Date(), input.periodMonths).toISOString();
    const record: RemotePreapproval = {
      id,
      status: 'pending',
      externalReference: input.userId,
      planCode: input.planCode,
      amount: input.amount,
      currency: input.currency,
      initPoint: '',
      nextPaymentDate: nextDate,
      lastPaymentStatus: null,
    };
    this.store.set(id, record);
    this.byKey.set(input.idempotencyKey, id);
    return record;
  }

  async fetchPreapproval(remoteId: string): Promise<RemotePreapproval | null> {
    return this.store.get(remoteId) ?? null;
  }

  async cancelPreapproval(remoteId: string): Promise<{ ok: boolean; status: RemotePreapprovalStatus }> {
    const rec = this.store.get(remoteId);
    if (rec) rec.status = 'cancelled';
    return { ok: true, status: 'cancelled' };
  }

  /** Test/sandbox helper to transition remote state deterministically without external calls. */
  setRemoteState(
    remoteId: string,
    patch: Partial<Pick<RemotePreapproval, 'status' | 'lastPaymentStatus' | 'amount' | 'currency' | 'externalReference' | 'nextPaymentDate'>>,
  ): RemotePreapproval | null {
    const rec = this.store.get(remoteId);
    if (!rec) return null;
    Object.assign(rec, patch);
    return rec;
  }
}
