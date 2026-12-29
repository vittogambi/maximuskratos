/**
 * Sandbox / Fake Notification Providers (M3).
 * Real external delivery is STRICTLY disabled by default (`MK_NOTIFICATIONS_REAL_SEND !== 'true'`).
 * Lock-screen privacy invariant: external push/email payloads MUST use generic safe text
 * and NEVER include intimate user notes, financial figures, health limits, or relationship details.
 */

export type DeliveryPayload = {
  notificationId: string;
  userId: string;
  kind: string;
  /** Lock-screen safe title & body (never intimate personal text). */
  safeTitle: string;
  safeBody: string;
  href: string;
};

export type DeliveryResult = {
  ok: boolean;
  provider: string;
  sandbox: boolean;
  error?: string;
  temporary?: boolean;
  retryAfterSeconds?: number;
};

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Current HH:MM in an IANA zone. Never a fixed noon. */
export function zonedClock(now: Date, timeZone: string): string {
  const zone = isValidTimeZone(timeZone) ? timeZone : 'America/Santiago';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '00';
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00';
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

/** Civil date and clock in an IANA zone, as a UTC instant. */
export function zonedDateTimeToUtc(isoDate: string, hhmm: string, timeZone: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hour, minute] = hhmm.split(':').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const zone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const zoned = new Date(utc.toLocaleString('en-US', { timeZone: zone }));
  const asUtc = new Date(utc.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(utc.getTime() - (zoned.getTime() - asUtc.getTime()));
}

export function deliveryBackoff(attempts: number, retryAfterSeconds?: number): Date {
  const seconds = retryAfterSeconds ?? Math.min(60 * 60, 30 * 2 ** Math.max(0, attempts - 1));
  return new Date(Date.now() + seconds * 1000);
}

const LOCK_SCREEN_SAFE_COPY: Record<string, { title: string; body: string }> = {
  ORGANIZATION_REVIEW_DUE: {
    title: 'Maximus Kratos',
    body: 'Tienes una revisión de organización lista en tu semana.',
  },
  WEEK_REVIEW_DUE: {
    title: 'Maximus Kratos',
    body: 'Tu revisión semanal está disponible cuando quieras mirarla.',
  },
  OUTCOME_CHECK_DUE: {
    title: 'Maximus Kratos',
    body: 'Llegó la fecha de comprobación que fijaste para tu plan.',
  },
  POSTPONED_RECOMMENDATION_DUE: {
    title: 'Maximus Kratos',
    body: 'Tienes un recordatorio pendiente en tu Inicio.',
  },
  SCHEDULED_ACTION_TODAY: {
    title: 'Maximus Kratos',
    body: 'Tienes una acción programada para hoy en tu semana.',
  },
  REEVALUATION_ELIGIBLE: {
    title: 'Maximus Kratos',
    body: 'Si quieres, ya puedes actualizar una parte de tu Perfil Maestro.',
  },
};

export function lockScreenSafeCopy(kind: string): { title: string; body: string } {
  return (
    LOCK_SCREEN_SAFE_COPY[kind] ?? {
      title: 'Maximus Kratos',
      body: 'Tienes una actualización disponible en tu cuenta.',
    }
  );
}

export function isWithinQuietHours(clockHHMM: string, quietStart: string, quietEnd: string): boolean {
  const toMin = (c: string) => {
    const [h, m] = c.split(':').map(Number);
    return h * 60 + m;
  };
  const now = toMin(clockHHMM);
  const start = toMin(quietStart);
  const end = toMin(quietEnd);
  if (start === end) return false;
  if (start < end) return now >= start && now < end;
  // Crosses midnight (e.g. 22:00 -> 08:00)
  return now >= start || now < end;
}

export interface NotificationDeliveryProvider {
  readonly name: string;
  send(payload: DeliveryPayload, target: string): Promise<DeliveryResult>;
}

export class SandboxWebPushProvider implements NotificationDeliveryProvider {
  readonly name = 'sandbox-web-push';
  readonly sentLog: Array<{ payload: DeliveryPayload; endpoint: string }> = [];

  async send(payload: DeliveryPayload, endpoint: string): Promise<DeliveryResult> {
    const prior = this.sentLog.find((row) => row.payload.notificationId === payload.notificationId);
    if (prior) return { ok: true, provider: this.name, sandbox: true };
    if (endpoint.includes('fail-429')) {
      return { ok: false, provider: this.name, sandbox: true, error: '429', temporary: true, retryAfterSeconds: 30 };
    }
    if (endpoint.includes('fail-ambiguous')) {
      return { ok: false, provider: this.name, sandbox: true, error: 'AMBIGUOUS', temporary: true };
    }
    if (endpoint.includes('fail-test')) {
      return { ok: false, provider: this.name, sandbox: true, error: 'PERMANENT', temporary: false };
    }
    this.sentLog.push({ payload, endpoint });
    return { ok: true, provider: this.name, sandbox: true };
  }
}

export class SandboxEmailProvider implements NotificationDeliveryProvider {
  readonly name = 'sandbox-email';
  readonly sentLog: Array<{ payload: DeliveryPayload; email: string }> = [];

  async send(payload: DeliveryPayload, email: string): Promise<DeliveryResult> {
    if (email.includes('fail-test')) {
      return { ok: false, provider: this.name, sandbox: true, error: 'SIMULATED_EMAIL_DELIVERY_FAILURE' };
    }
    this.sentLog.push({ payload, email });
    return { ok: true, provider: this.name, sandbox: true };
  }
}
