import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

const WORKER_NAME = 'notifications-dispatcher';
const MAX_STALE_HOURS = 24;

/**
 * Autonomous Postgres-backed notification worker (no Redis required).
 * - Runs on schedule without users browsing the app.
 * - Uses atomic conditional claim (`status: 'PENDING' -> 'PROCESSING'`) to prevent duplicate delivery across workers.
 * - Expires stale queued items older than 24h so an outage never triggers a retrospective avalanche.
 * - Records `WorkerHeartbeat` for operational readiness observability.
 */
@Injectable()
export class NotificationsWorker {
  private readonly logger = new Logger(NotificationsWorker.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('*/5 * * * *')
  async scheduledTick() {
    if (process.env.MK_WORKER_DISABLED === 'true') return;
    await this.runOnce();
  }

  async runOnce(now: Date = new Date()): Promise<{
    processed: number;
    expired: number;
    failed: number;
  }> {
    if (this.running) return { processed: 0, expired: 0, failed: 0 };
    this.running = true;
    let processed = 0;
    let expired = 0;
    let failed = 0;
    let lastError: string | null = null;

    try {
      const cutoff = new Date(Date.now() - MAX_STALE_HOURS * 3_600_000);
      // Anti-avalanche: expire stale pending external jobs older than 24h
      const expiredRes = await this.prisma.notificationItem.updateMany({
        where: {
          channel: { in: ['WEB_PUSH', 'EMAIL'] },
          status: 'PENDING',
          createdAt: { lt: cutoff },
        },
        data: { status: 'EXPIRED', lastError: 'EXPIRED_BEFORE_DELIVERY' },
      });
      expired = expiredRes.count;

      const beat = await this.prisma.workerHeartbeat.findUnique({ where: { workerName: WORKER_NAME } });
      const cursor = beat?.cursor ?? '';
      const activePrefs = await this.prisma.notificationPreference.findMany({
        where: { enabled: true, userId: cursor ? { gt: cursor } : undefined },
        select: { userId: true },
        orderBy: { userId: 'asc' },
        take: 50,
      });
      const nextCursor = activePrefs.length < 50 ? '' : activePrefs[activePrefs.length - 1]?.userId ?? '';

      for (const pref of activePrefs) {
        try {
          await this.notifications.syncAndListInbox(pref.userId);
          await this.notifications.ensureExternalDeliveries(pref.userId, now);
        } catch (err) {
          failed += 1;
          lastError = err instanceof Error ? err.message.slice(0, 200) : 'WORKER_USER_ERROR';
        }
      }
      const dispatched = await this.notifications.claimDueDeliveries(now);
      processed += dispatched.sent;

      await this.prisma.workerHeartbeat.upsert({
        where: { workerName: WORKER_NAME },
        create: {
          workerName: WORKER_NAME,
          lastRunAt: new Date(),
          status: failed > 0 ? 'DEGRADED' : 'OK',
          processedCount: processed,
          failedCount: failed,
          lastError,
          cursor: nextCursor,
        },
        update: {
          lastRunAt: new Date(),
          status: failed > 0 ? 'DEGRADED' : 'OK',
          processedCount: processed,
          failedCount: failed,
          lastError,
          cursor: nextCursor,
        },
      });
    } catch (err) {
      this.logger.warn(`NotificationsWorker error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }

    return { processed, expired, failed };
  }
}
