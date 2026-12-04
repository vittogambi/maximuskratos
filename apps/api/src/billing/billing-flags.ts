import { isEarlyAccessMode } from '../product-phase';

/**
 * Commercial switches. A missing, unknown or contradictory flag fails closed.
 * NODE_ENV is never enough to allow sandbox. Production (NODE_ENV or MK_APP_ENV)
 * always refuses simulation, even if both sandbox flags are set.
 * The real Mercado Pago adapter is not implemented. Asking for it does not enable charges.
 */
export const REAL_PROVIDER_STATUS = 'NOT_IMPLEMENTED' as const;

export type BillingConfiguration = {
  billingEnabled: boolean;
  sandboxEnabled: boolean;
  webhookEnabled: boolean;
  commercialDecisionApproved: boolean;
  earlyAccess: boolean;
  realProvider: typeof REAL_PROVIDER_STATUS;
  misconfigured: string | null;
};

const KNOWN = ['true', 'false'] as const;

function readFlag(env: NodeJS.ProcessEnv, name: string): 'absent' | 'true' | 'false' | 'invalid' {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return 'absent';
  if ((KNOWN as readonly string[]).includes(raw.trim())) return raw.trim() as 'true' | 'false';
  return 'invalid';
}

export function isCommercialEarlyAccess(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.MK_TEST_ENTITLEMENTS === 'true' && env.MK_EARLY_ACCESS === 'false') return false;
  return isEarlyAccessMode();
}

export function readBillingConfiguration(env: NodeJS.ProcessEnv = process.env): BillingConfiguration {
  const billing = readFlag(env, 'MK_BILLING_ENABLED');
  const real = readFlag(env, 'MK_BILLING_REAL_ENABLED');
  const sandbox = readFlag(env, 'MK_BILLING_SANDBOX_ENABLED');
  const sandboxAck = readFlag(env, 'MK_BILLING_SANDBOX_ACK');
  const webhook = readFlag(env, 'MK_BILLING_WEBHOOK_ENABLED');
  const decision = readFlag(env, 'MK_COMMERCIAL_DECISION_APPROVED');
  const production = env.NODE_ENV === 'production' || env.MK_APP_ENV === 'production';
  const invalid = [billing, real, sandbox, sandboxAck, webhook, decision].includes('invalid');
  const sandboxTouched = sandbox === 'true' || sandboxAck === 'true';
  const sandboxPair = sandbox === 'true' && sandboxAck === 'true';

  let misconfigured: string | null = null;
  if (invalid) misconfigured = 'FLAGS_INVALID';
  else if (real === 'true') misconfigured = 'REAL_PROVIDER_NOT_IMPLEMENTED';
  else if (sandboxTouched && !sandboxPair) misconfigured = 'SANDBOX_FLAGS_INCOMPLETE';
  else if (sandboxPair && production) misconfigured = 'SANDBOX_BLOCKED_IN_PRODUCTION';
  else if (billing === 'true' && decision !== 'true') misconfigured = 'COMMERCIAL_DECISION_MISSING';

  const earlyAccess = isCommercialEarlyAccess(env);
  const decisionApproved = decision === 'true' && !invalid;
  const billingEnabled = billing === 'true' && decisionApproved && real !== 'true' && !invalid;
  const sandboxEnabled = sandboxPair && !production && !invalid && real !== 'true';
  const webhookEnabled = webhook === 'true' && Boolean(env.MP_WEBHOOK_SECRET?.trim()) && real !== 'true' && !invalid;

  return {
    billingEnabled,
    sandboxEnabled,
    webhookEnabled,
    commercialDecisionApproved: decisionApproved,
    earlyAccess,
    realProvider: REAL_PROVIDER_STATUS,
    misconfigured,
  };
}

/** 30 civil days after an explicit start. Not applied to existing members. */
export function plannedTrialEnd(start: Date, days = 30): Date {
  const end = new Date(start.getTime());
  end.setUTCDate(end.getUTCDate() + days);
  return end;
}
