import { fetchAuthed } from '@/lib/api';

export type CommercialPlan = {
  id: string;
  code: string;
  name: string;
  periodMonths: number;
  priceAmount: number;
  currency: string;
  discountPct: number | null;
  highlightLabel: string | null;
  promoText: string | null;
  trialDaysOverride: number | null;
};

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

export type MembershipView = {
  billingEnabled: boolean;
  sandboxMode: boolean;
  earlyAccess: boolean;
  provider: 'NOT_IMPLEMENTED';
  display: CommercialDisplay;
  entitlement: {
    state: 'EARLY_ACCESS' | 'TRIAL' | 'AUTHORIZED_UNPAID' | 'ACTIVE_PAID' | 'PAYMENT_ISSUE' | 'REFUNDED' | 'CHARGEBACK' | 'CANCELED_IN_PERIOD' | 'EXPIRED';
    billingEnabled: boolean;
    canAccessMemberApp: boolean;
    canWritePlansAndRecords: boolean;
    canReadOwnHistory: boolean;
    canManageAccountAndPrivacy: boolean;
    requiresPaymentAction: boolean;
    reason: string;
  };
  subscription: {
    id: string;
    status: string;
    planCode: string | null;
    trialEnd: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    canceledAt: string | null;
    lastPaymentStatus: string | null;
    priceSnapshotAmount: number | null;
    priceSnapshotCurrency: string | null;
  } | null;
  catalog: {
    trialDays: number;
    plans: CommercialPlan[];
  };
  payments: Array<{
    id: string;
    remotePaymentId: string;
    amount: number;
    currency: string;
    status: string;
    paidAt: string | null;
    createdAt: string;
  }>;
  recentAttempts: Array<{
    id: string;
    planCode: string;
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
  }>;
};

async function req<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetchAuthed(token, path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const fetchMyMembership = (token: string) => req<MembershipView>('/api/v1/billing/me', token);

export const createBillingCheckout = (
  token: string,
  body: { planCode: string; idempotencyKey: string },
) => req<{ attempt: { id: string; checkoutUrl: string | null }; repeated: boolean }>('/api/v1/billing/checkout', token, {
  method: 'POST',
  body: JSON.stringify(body),
});

export const cancelMyMembership = (token: string) =>
  req('/api/v1/billing/cancel', token, { method: 'POST' });

export const reactivateMyMembership = (token: string) =>
  req('/api/v1/billing/reactivate', token, { method: 'POST' });

export const simulateBillingSandbox = (
  token: string,
  action: 'APPROVE' | 'PAYMENT_FAILED' | 'RECOVER' | 'CANCEL' | 'EXPIRE' | 'REFUND' | 'CHARGEBACK',
) =>
  req('/api/v1/billing/sandbox/simulate', token, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
