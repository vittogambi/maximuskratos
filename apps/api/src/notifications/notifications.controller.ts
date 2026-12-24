import { Body, Controller, Delete, Get, Param, Patch, Post, Request, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../admin/no-store.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { MemberOnlyGuard } from '../auth/member-only.guard';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard, MemberOnlyGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
@SkipThrottle({ auth: true })
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('unread-count')
  unreadCount(@Request() req: AuthenticatedRequest) {
    return this.notifications.getUnreadCount(req.user.sub);
  }

  @Get()
  inbox(@Request() req: AuthenticatedRequest) {
    return this.notifications.syncAndListInbox(req.user.sub);
  }

  @Patch('preferences')
  updatePreferences(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: {
      enabled?: boolean;
      inAppEnabled?: boolean;
      webPushEnabled?: boolean;
      emailEnabled?: boolean;
      quietStart?: string;
      quietEnd?: string;
      timezone?: string;
      leadMinutes?: number;
      enabledKinds?: string[];
    },
  ) {
    return this.notifications.updatePreferences(req.user.sub, body);
  }

  @Post('read-all')
  readAll(@Request() req: AuthenticatedRequest) {
    return this.notifications.markAllRead(req.user.sub);
  }

  @Post(':id/read')
  markRead(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.notifications.markRead(req.user.sub, id);
  }

  @Post(':id/dismiss')
  dismiss(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.notifications.dismiss(req.user.sub, id);
  }

  @Post('push-subscriptions')
  registerPush(
    @Request() req: AuthenticatedRequest,
    @Body() body: { endpoint: string; p256dh: string; auth: string; userAgent?: string | null },
  ) {
    return this.notifications.registerPushSubscription(req.user.sub, body);
  }

  @Delete('push-subscriptions')
  revokePush(@Request() req: AuthenticatedRequest, @Body() body: { endpoint: string }) {
    return this.notifications.revokePushSubscription(req.user.sub, body.endpoint);
  }
}
