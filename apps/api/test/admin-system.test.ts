import { describe, expect, it, vi } from 'vitest';
import { AdminSystemService } from '../src/admin/admin-system.service';

describe('BETA-04E: system health presentation', () => {
  it('returns human labels, separated queues, and a secret-free technical whitelist', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      workerHeartbeat: {
        findUnique: vi.fn().mockResolvedValue({
          lastRunAt: new Date('2026-12-24T18:00:00.000Z'),
          status: 'OK',
          processedCount: 4,
          failedCount: 1,
        }),
      },
      notificationItem: {
        count: vi.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(1),
      },
      billingWebhookEvent: {
        count: vi.fn().mockResolvedValue(0),
      },
    };

    const service = new AdminSystemService(prisma as never);
    const health = await service.systemHealth();

    expect(health.integrations.find((item) => item.id === 'life_slice')?.label).toBe('Fundación y Semana');
    expect(health.integrations.find((item) => item.id === 'mail_recovery')?.detail).not.toMatch(/RESEND_API_KEY/);
    expect(health.integrations.find((item) => item.id === 'commercial')?.detail).toMatch(/No hay cobros reales/);
    expect(health.integrations.find((item) => item.id === 'notification_channels')?.detail).toMatch(/dentro de la aplicación/);
    expect(health.queues).toEqual({
      pendingNotifications: 2,
      failedNotifications: 1,
      pendingWebhooks: 0,
    });
    expect(health.build.commit).toBeTruthy();
    expect(typeof health.build.dirty).toBe('boolean');
    expect(JSON.stringify(health)).not.toMatch(/RESEND_API_KEY|JWT_|password|secret/i);
    expect(health.technical.every((row) => row.label && typeof row.value === 'string')).toBe(true);
  });
});
