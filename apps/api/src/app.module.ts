import { existsSync } from 'fs';
import { join } from 'path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

function resolveApiEnvFile(): string | undefined {
  const candidates = [
    join(__dirname, '..', '.env'),
    join(process.cwd(), 'apps/api/.env'),
    join(process.cwd(), '.env'),
  ];
  return candidates.find((p) => existsSync(p));
}
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { DiagnosticModule } from './diagnostic/diagnostic.module';
import { JourneyModule } from './journey/journey.module';
import { LabModule } from './lab/lab.module';
import { IkigaiModule } from './ikigai/ikigai.module';
import { HealthController } from './health/health.controller';
import { LeadsModule } from './leads/leads.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolveApiEnvFile(),
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: Number(process.env.MK_THROTTLE_DEFAULT_LIMIT ?? 100) || 100,
      },
      {
        name: 'auth',
        ttl: 60_000,
        limit: 30,
      },
    ]),
    PrismaModule,
    MailModule,
    AuthModule,
    LeadsModule,
    AdminModule,
    BillingModule,
    DiagnosticModule,
    JourneyModule,
    NotificationsModule,
    LabModule,
    IkigaiModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
