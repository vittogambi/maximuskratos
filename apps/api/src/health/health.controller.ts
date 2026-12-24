import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { getApiBuildIdentity } from './build-identity';
import { AUDIT_DATABASE, evaluateLifeGate, isDeclaredAuditDatabase } from '../journey/life/life-slice-gate';
import { civilDateInSantiago, isReleaseRuntime, isTestClockAllowed } from '../journey/journey-clock';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  check() {
    const build = getApiBuildIdentity();
    return {
      status: 'ok',
      service: 'maximus-kratos-api',
      release: process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT ?? build.commit,
      builtAt: build.builtAt,
      catalog: 'formulario-completo',
      methods: ['ia-mk-cuest@0.1', 'profundidad-mk@0.1', 'iad-mk-0.1-borrador', 'cruce-cualitativo@2'],
    };
  }

  /** Local/acceptance build identity (runtime in development, stamped artifact in production, zero secrets). */
  @Get('build')
  async buildInfo() {
    const gate = evaluateLifeGate(process.env);
    const deterministicClock = Boolean(process.env.MK_CLOCK_DAY && isTestClockAllowed(process.env));
    const declaredAudit = isDeclaredAuditDatabase(process.env) && !isReleaseRuntime(process.env);
    let liveAudit = false;
    if (declaredAudit) {
      try {
        const rows = await this.prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
        liveAudit = rows[0]?.name === AUDIT_DATABASE;
      } catch {
        liveAudit = false;
      }
    }
    const build = getApiBuildIdentity();
    return {
      service: 'maximus-kratos-api',
      commit: build.commit,
      branch: build.branch,
      dirty: build.dirty,
      builtAt: build.builtAt,
      lifeProfile: gate.profile,
      lifeEnabled: gate.enabled,
      clockMode: deterministicClock ? 'deterministic' : 'real-santiago',
      civilToday: deterministicClock ? process.env.MK_CLOCK_DAY : civilDateInSantiago(new Date()),
      auditStack: declaredAudit && liveAudit && gate.enabled,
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
