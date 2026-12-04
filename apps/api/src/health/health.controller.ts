import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  check() {
    return {
      status: 'ok',
      service: 'maximus-kratos-api',
      release: process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT ?? null,
      catalog: 'formulario-completo',
      methods: ['ia-mk-cuest@0.1', 'profundidad-mk@0.1', 'iad-mk-0.1-borrador', 'cruce-cualitativo@2'],
    };
  }

  @Get('live')
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const [heartbeat, pendingNotifs, failedNotifs, pendingWebhooks] = await Promise.all([
        this.prisma.workerHeartbeat.findUnique({ where: { workerName: 'notifications-dispatcher' } }),
        this.prisma.notificationItem.count({ where: { status: 'PENDING' } }),
        this.prisma.notificationItem.count({ where: { status: 'FAILED' } }),
        this.prisma.billingWebhookEvent.count({ where: { status: 'PENDING' } }),
      ]);
      return {
        status: 'ready',
        db: 'ok',
        worker: heartbeat
          ? {
              status: heartbeat.status,
              lastRunAt: heartbeat.lastRunAt.toISOString(),
              processedCount: heartbeat.processedCount,
              failedCount: heartbeat.failedCount,
            }
          : { status: 'NOT_YET_RUN' },
        queues: {
          pendingNotifications: pendingNotifs,
          failedNotifications: failedNotifs,
          pendingWebhooks,
        },
      };
    } catch {
      return { status: 'not_ready', db: 'error' };
    }
  }
}
