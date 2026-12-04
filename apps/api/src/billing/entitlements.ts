/**
 * Commercial entitlement. Early access and a missing commercial decision never block
 * current members. A null trial end is not an open-ended trial once commerce is on.
 * Authorization of a debit is not an approved payment. Refunds and chargebacks are explicit.
 * Cancelling or expiring does not delete personal data.
 */

export type CommercialState =
  | 'EARLY_ACCESS'
  | 'TRIAL'
  | 'AUTHORIZED_UNPAID'
  | 'ACTIVE_PAID'
  | 'PAYMENT_ISSUE'
  | 'REFUNDED'
  | 'CHARGEBACK'
  | 'CANCELED_IN_PERIOD'
  | 'EXPIRED';

export type CommercialEntitlement = {
  state: CommercialState;
  billingEnabled: boolean;
  canAccessMemberApp: boolean;
  canWritePlansAndRecords: boolean;
  canReadOwnHistory: boolean;
  canManageAccountAndPrivacy: boolean;
  requiresPaymentAction: boolean;
  reason: string;
};

type SubscriptionFact = {
  status: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  trialEnd: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  lastPaymentStatus: string | null;
};

const kept = {
  canReadOwnHistory: true,
  canManageAccountAndPrivacy: true,
} as const;

function open(state: CommercialState, billingEnabled: boolean, reason: string, payment = false): CommercialEntitlement {
  return {
    state,
    billingEnabled,
    canAccessMemberApp: true,
    canWritePlansAndRecords: true,
    requiresPaymentAction: payment,
    reason,
    ...kept,
  };
}

function closed(state: CommercialState, reason: string): CommercialEntitlement {
  return {
    state,
    billingEnabled: true,
    canAccessMemberApp: false,
    canWritePlansAndRecords: false,
    requiresPaymentAction: true,
    reason,
    ...kept,
  };
}

export function resolveCommercialEntitlement(input: {
  billingEnabled: boolean;
  earlyAccess: boolean;
  commercialDecisionApproved?: boolean;
  nowIso: string;
  subscription: SubscriptionFact | null;
}): CommercialEntitlement {
  const decisionOk = input.commercialDecisionApproved !== false;
  if (!input.billingEnabled || input.earlyAccess || !decisionOk) {
    return open('EARLY_ACCESS', input.billingEnabled, 'Acceso anticipado activo sin cobros.');
  }

  const sub = input.subscription;
  if (!sub) {
    return closed('EXPIRED', 'Sin suscripción activa. Tus datos y memoria se conservan intactos.');
  }

  if (sub.status === 'TRIAL') {
    if (!sub.trialEnd) {
      return closed('EXPIRED', 'No hay una prueba con fecha de término. Eso no otorga acceso indefinido.');
    }
    if (sub.trialEnd >= input.nowIso) {
      return open('TRIAL', true, 'Período de prueba activo.');
    }
    return closed('EXPIRED', 'Tu período de prueba finalizó. Tus datos se conservan.');
  }

  if (sub.status === 'ACTIVE') {
    if (sub.lastPaymentStatus === 'REFUNDED') {
      return closed('REFUNDED', 'El pago de este período fue reembolsado. Tus datos se conservan.');
    }
    if (sub.lastPaymentStatus === 'CHARGEBACK') {
      return closed('CHARGEBACK', 'Este período tiene un contracargo. Tus datos se conservan.');
    }
    if (sub.lastPaymentStatus === 'REJECTED' || sub.lastPaymentStatus === 'PAYMENT_ISSUE') {
      return open('PAYMENT_ISSUE', true, 'Tu último cobro no pudo completarse. Actualiza tu medio de pago para mantener la continuidad.', true);
    }
    if (sub.lastPaymentStatus !== 'APPROVED') {
      return closed('AUTHORIZED_UNPAID', 'La suscripción está autorizada y el pago de este período todavía no está confirmado.');
    }
    if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd && sub.currentPeriodEnd >= input.nowIso) {
      return open('CANCELED_IN_PERIOD', true, 'Tu suscripción está cancelada y mantienes acceso hasta el cierre del período pagado.');
    }
    if (sub.currentPeriodEnd && sub.currentPeriodEnd < input.nowIso) {
      return closed('EXPIRED', 'Tu período de acceso venció. Conservamos íntegramente tus datos y planes.');
    }
    return open('ACTIVE_PAID', true, 'Membresía activa.');
  }

  if (sub.status === 'CANCELLED' && sub.currentPeriodEnd && sub.currentPeriodEnd >= input.nowIso && sub.lastPaymentStatus === 'APPROVED') {
    return open('CANCELED_IN_PERIOD', true, 'Suscripción cancelada con acceso vigente hasta el fin del período ya pagado.');
  }

  return closed('EXPIRED', 'Tu membresía no está activa. Tus respuestas, planes y memoria se conservan.');
}
