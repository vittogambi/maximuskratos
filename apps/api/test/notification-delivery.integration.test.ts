import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PrismaService } from '../src/prisma/prisma.service';
import type { JourneyService } from '../src/journey/journey.service';

describe('M5C delivery claim', () => {
  let prisma: PrismaService;
  let ready = false;
  const userId = `m5c-${Date.now().toString(36)}`;
  const itemId = `${userId}-item`;
  const deliveryId = `${userId}-delivery`;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const rows = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name FROM information_schema.tables WHERE table_name = 'notification_deliveries'`;
    ready = rows.length === 1;
    if (!ready) return;
    await prisma.user.create({ data: { id: userId, email: `${userId}@fixtures.mk.invalid`, passwordHash: 'x' } });
    await prisma.notificationPreference.create({
      data: {
        userId,
        enabled: true,
        quietStart: '03:00',
        quietEnd: '03:00',
        timezone: 'America/Santiago',
      },
    });
    await prisma.notificationItem.create({
      data: {
        id: itemId,
        userId,
        dedupKey: 'probe',
        kind: 'ORGANIZATION_REVIEW_DUE',
        title: 'Revisión',
        body: 'Aviso genérico',
        href: '/semana/organizacion',
        expiresDigest: 'probe',
        channel: 'IN_APP',
        status: 'DELIVERED',
      },
    });
    await prisma.notificationDelivery.create({
      data: {
        id: deliveryId,
        notificationId: itemId,
        channel: 'WEB_PUSH',
        recipient: 'https://fcm.googleapis.com/fcm/send/m5c-probe',
        scheduledAt: new Date(Date.now() - 60_000),
        nextAttemptAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() + 60 * 60_000),
        status: 'PENDING',
      },
    });
  });

  afterAll(async () => {
    if (ready) {
      await prisma.notificationDelivery.deleteMany({ where: { id: deliveryId } });
      await prisma.notificationItem.deleteMany({ where: { id: itemId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma?.$disconnect();
  });

  it('lets only one of two workers claim the same delivery', async () => {
    if (!ready) return;
    const journey = { memberDashboard: async () => ({ pendingEvents: [] }) } as unknown as JourneyService;
    const a = new NotificationsService(prisma, journey);
    const b = new NotificationsService(prisma, journey);
    const [left, right] = await Promise.all([
      a.claimDueDeliveries(new Date()),
      b.claimDueDeliveries(new Date()),
    ]);
    expect(left.sent + right.sent).toBe(1);
    const row = await prisma.notificationDelivery.findUniqueOrThrow({ where: { id: deliveryId } });
    expect(row.status).toBe('SENT');
    expect(row.attempts).toBe(1);
  });
});
