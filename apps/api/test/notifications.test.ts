import { describe, expect, it } from 'vitest';
import {
  SandboxEmailProvider,
  SandboxWebPushProvider,
  isWithinQuietHours,
  lockScreenSafeCopy,
  zonedClock,
} from '../src/notifications/notifications.providers';
import { isPrivateAddress, validatePushEndpoint } from '../src/notifications/notifications.templates';

describe('M3 Notifications — privacidad, horas de silencio y proveedores sandbox', () => {
  it('respeta horas de silencio que cruzan medianoche (22:00 a 08:00)', () => {
    expect(isWithinQuietHours('23:30', '22:00', '08:00')).toBe(true);
    expect(isWithinQuietHours('06:15', '22:00', '08:00')).toBe(true);
    expect(isWithinQuietHours('08:00', '22:00', '08:00')).toBe(false);
    expect(isWithinQuietHours('14:00', '22:00', '08:00')).toBe(false);
    const santiago = zonedClock(new Date('2026-12-01T15:30:00.000Z'), 'America/Santiago');
    expect(santiago).toBe('12:30');
    expect(isWithinQuietHours(santiago, '22:00', '08:00')).toBe(false);
    expect(validatePushEndpoint('https://127.0.0.1.nip.io/push').ok).toBe(false);
    expect(isPrivateAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
  });

  it('genera copy seguro para pantalla bloqueada sin filtrar datos privados', () => {
    const copy = lockScreenSafeCopy('OUTCOME_CHECK_DUE');
    expect(copy.title).toBe('Maximus Kratos');
    expect(copy.body).not.toMatch(/deuda|peso|pareja|salario/i);
  });

  it('SandboxWebPushProvider y SandboxEmailProvider simulan entrega y fallos sin tráfico externo', async () => {
    const push = new SandboxWebPushProvider();
    const okPush = await push.send(
      { notificationId: 'n1', userId: 'u1', kind: 'WEEK_REVIEW_DUE', safeTitle: 'MK', safeBody: 'Revisión', href: '/semana' },
      'https://push.sandbox.invalid/sub-1',
    );
    expect(okPush.ok).toBe(true);
    expect(okPush.sandbox).toBe(true);
    expect(push.sentLog.length).toBe(1);

    const failPush = await push.send(
      { notificationId: 'n2', userId: 'u1', kind: 'WEEK_REVIEW_DUE', safeTitle: 'MK', safeBody: 'Revisión', href: '/semana' },
      'https://push.sandbox.invalid/fail-test',
    );
    expect(failPush.ok).toBe(false);
    expect(failPush.error).toBe('PERMANENT');

    const mail = new SandboxEmailProvider();
    const okMail = await mail.send(
      { notificationId: 'n3', userId: 'u1', kind: 'WEEK_REVIEW_DUE', safeTitle: 'MK', safeBody: 'Revisión', href: '/semana' },
      'lucas@fixtures.mk.invalid',
    );
    expect(okMail.ok).toBe(true);
    const failMail = await mail.send(
      { notificationId: 'n4', userId: 'u1', kind: 'WEEK_REVIEW_DUE', safeTitle: 'MK', safeBody: 'Revisión', href: '/semana' },
      'fail-test@fixtures.mk.invalid',
    );
    expect(failMail.ok).toBe(false);
  });
});
