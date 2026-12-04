import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JourneyModule } from '../journey/journey.module';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsWorker } from './notifications.worker';

@Module({
  imports: [AuthModule, JourneyModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsWorker],
  exports: [NotificationsService, NotificationsWorker],
})
export class NotificationsModule {}
