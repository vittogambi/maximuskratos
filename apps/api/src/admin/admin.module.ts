import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { AdminActorGuard } from './admin-actor.guard';
import { AdminController } from './admin.controller';
import { AdminMemberSupportService } from './admin-member-support.service';
import { AdminService } from './admin.service';
import { AdminSystemService } from './admin-system.service';
import { MemberJourneyController } from './member-journey.controller';
import { MemberJourneyService } from './member-journey.service';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [AdminController, MemberJourneyController],
  providers: [AdminService, AdminMemberSupportService, AdminSystemService, MemberJourneyService, AdminActorGuard],
})
export class AdminModule {}
