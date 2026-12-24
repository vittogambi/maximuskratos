import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminActorGuard } from './admin-actor.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { MemberAccessService } from './member-access';
import { MemberOnlyGuard } from './member-only.guard';
import { RolesGuard } from './roles.guard';
import { SubscriptionGuard } from './subscription.guard';
import { MailModule } from '../mail/mail.module';
import { BetaInvitationService } from './beta-invitation.service';

@Module({
  imports: [
    MailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, BetaInvitationService, JwtAuthGuard, SubscriptionGuard, RolesGuard, AdminActorGuard, MemberOnlyGuard, MemberAccessService],
  exports: [
    AuthService,
    BetaInvitationService,
    JwtAuthGuard,
    SubscriptionGuard,
    RolesGuard,
    AdminActorGuard,
    MemberOnlyGuard,
    MemberAccessService,
    JwtModule,
  ],
})
export class AuthModule {}
