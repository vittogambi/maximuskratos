import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { API_BUILD_META } from './build-meta';
import { evaluateLifeGate } from '../journey/life/life-slice-gate';
import { civilDateInSantiago, isTestClockAllowed } from '../journey/journey-clock';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  check() {
    return {
      status: 'ok',
      service: 'maximus-kratos-api',
      release: process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT ?? API_BUILD_META.commit,
      builtAt: API_BUILD_META.builtAt,
      catalog: 'formulario-completo',
      methods: ['ia-mk-cuest@0.1', 'profundidad-mk@0.1', 'iad-mk-0.1-borrador', 'cruce-cualitativo@2'],
    };
  }

  /** Local/acceptance build identity (compile-time stamped, zero secrets). */
  @Get('build')
  buildInfo() {
    const gate = evaluateLifeGate(process.env);
    const deterministicClock = Boolean(process.env.MK_CLOCK_DAY && isTestClockAllowed(process.env));
    return {
      service: 'maximus-kratos-api',
      commit: API_BUILD_META.commit,
      branch: API_BUILD_META.branch,
      dirty: API_BUILD_META.dirty,
      builtAt: API_BUILD_META.builtAt,
      lifeProfile: gate.profile,
      lifeEnabled: gate.enabled,
      clockMode: deterministicClock ? 'deterministic' : 'real-santiago',
      civilToday: deterministicClock ? process.env.MK_CLOCK_DAY : civilDateInSantiago(new Date()),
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
