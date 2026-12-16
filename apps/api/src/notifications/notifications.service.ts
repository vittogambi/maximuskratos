import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JourneyService } from '../journey/journey.service';
import {
  SandboxEmailProvider,
  SandboxWebPushProvider,
  deliveryBackoff,
  isValidTimeZone,
  isWithinQuietHours,
  lockScreenSafeCopy,
  zonedClock,
  zonedDateTimeToUtc,
} from './notifications.providers';
import { validatePushEndpointLive } from './notifications.templates';

const DEFAULT_KINDS = [
  'ORGANIZATION_REVIEW_DUE',
  'WEEK_REVIEW_DUE',
  'OUTCOME_CHECK_DUE',
  'POSTPONED_RECOMMENDATION_DUE',
  'SCHEDULED_ACTION_TODAY',
] as const;
const ALL_KINDS = [...DEFAULT_KINDS, 'REEVALUATION_ELIGIBLE'] as const;

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

@Injectable()
export class NotificationsService {
  readonly pushProvider = new SandboxWebPushProvider();
  readonly emailProvider = new SandboxEmailProvider();

  constructor(
    private readonly prisma: PrismaService,
    private readonly journey: JourneyService,
  ) {}

  async getPreferences(userId: string) {
    try {
      return await this.prisma.notificationPreference.upsert({
        where: { userId },
        update: {},
        create: {
          userId,
          enabled: true,
          inAppEnabled: true,
          webPushEnabled: false,
          emailEnabled: false,
          quietStart: '22:00',
          quietEnd: '08:00',
          timezone: 'America/Santiago',
          enabledKinds: [...DEFAULT_KINDS],
        },
      });
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === 'P2002') {
        return this.prisma.notificationPreference.findUniqueOrThrow({ where: { userId } });
      }
      throw err;
    }
  }

  async updatePreferences(
    userId: string,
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
    if (body.quietStart !== undefined && !CLOCK_RE.test(body.quietStart)) {
      throw new BadRequestException('quietStart debe tener formato HH:MM.');
    }
    if (body.quietEnd !== undefined && !CLOCK_RE.test(body.quietEnd)) {
      throw new BadRequestException('quietEnd debe tener formato HH:MM.');
    }
    if (body.timezone !== undefined && !isValidTimeZone(body.timezone.trim())) {
      throw new BadRequestException('La zona horaria no es un identificador IANA válido.');
    }
    if (body.leadMinutes !== undefined && (!Number.isInteger(body.leadMinutes) || body.leadMinutes < 0 || body.leadMinutes > 24 * 60)) {
      throw new BadRequestException('La anticipación debe ser un número de minutos entre 0 y 1440.');
    }
    const filteredKinds = Array.isArray(body.enabledKinds)
      ? body.enabledKinds.filter((k) => (ALL_KINDS as readonly string[]).includes(k))
      : undefined;

    await this.getPreferences(userId);
    return this.prisma.notificationPreference.update({
      where: { userId },
      data: {
        ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
        ...(body.inAppEnabled !== undefined ? { inAppEnabled: Boolean(body.inAppEnabled) } : {}),
        ...(body.webPushEnabled !== undefined ? { webPushEnabled: Boolean(body.webPushEnabled) } : {}),
        ...(body.emailEnabled !== undefined ? { emailEnabled: Boolean(body.emailEnabled) } : {}),
        ...(body.quietStart !== undefined ? { quietStart: body.quietStart } : {}),
        ...(body.quietEnd !== undefined ? { quietEnd: body.quietEnd } : {}),
        ...(body.timezone !== undefined && body.timezone.trim() ? { timezone: body.timezone.trim().slice(0, 64) } : {}),
        ...(body.leadMinutes !== undefined ? { leadMinutes: body.leadMinutes } : {}),
        ...(filteredKinds !== undefined ? { enabledKinds: filteredKinds } : {}),
      },
    });
  }

  /**
   * Synchronizes real domain pending events into persistent NotificationItem rows:
   * - Reuses `memberDashboard().pendingEvents` without duplicating continuity rules.
   * - Deduplicates strictly via `@@unique([userId, dedupKey])`.
   * - Revalidates vigencia: marks obsolete PENDING/DELIVERED items as EXPIRED when their event disappears.
   * - Never stores sensitive user notes inside notification titles/bodies.
   */
  async syncAndListInbox(userId: string) {
    const [prefs, dashboard] = await Promise.all([
      this.getPreferences(userId),
      this.journey.memberDashboard(userId),
    ]);

    const enabledKinds = new Set(
      Array.isArray(prefs.enabledKinds) ? (prefs.enabledKinds as string[]) : [...DEFAULT_KINDS],
    );

    const events = [...(dashboard.pendingEvents ?? [])];

    // Add real scheduled action today if focus plan has upcoming/today pending occasions without inventing schedules
    const activeDedupKeys = new Set<string>();
    if (prefs.enabled && prefs.inAppEnabled) {
      for (const evt of events) {
        if (!enabledKinds.has(evt.kind)) continue;
        const dedupKey = `${evt.id}:${evt.expiresDigest}`;
        activeDedupKeys.add(dedupKey);
        const safe = lockScreenSafeCopy(evt.kind);
        const existing = await this.prisma.notificationItem.findUnique({
          where: { userId_dedupKey: { userId, dedupKey } },
        });
        if (!existing) {
          await this.prisma.notificationItem.create({
            data: {
              userId,
              dedupKey,
              kind: evt.kind,
              title: evt.title,
              body: safe.body,
              href: evt.href,
              expiresDigest: evt.expiresDigest,
              channel: 'IN_APP',
              status: 'DELIVERED',
            },
          });
        } else if (existing.status !== 'DISMISSED') {
          await this.prisma.notificationItem.update({
            where: { id: existing.id },
            data: {
              title: evt.title,
              href: evt.href,
              ...(existing.status === 'EXPIRED' ? { status: 'DELIVERED', readAt: null } : {}),
            },
          });
        }
      }
    }

    // Revalidate vigencia: expire any open or previously read IN_APP items whose dedupKey is no longer active
    const existingOpen = await this.prisma.notificationItem.findMany({
      where: {
        userId,
        channel: 'IN_APP',
        status: { in: ['PENDING', 'DELIVERED', 'READ'] },
      },
    });
    const staleIds = existingOpen
      .filter((row) => !activeDedupKeys.has(row.dedupKey))
      .map((row) => row.id);
    if (staleIds.length > 0) {
      await this.prisma.notificationItem.updateMany({
        where: { id: { in: staleIds }, userId },
        data: { status: 'EXPIRED' },
      });
    }

    const items = await this.prisma.notificationItem.findMany({
      where: {
        userId,
        channel: 'IN_APP',
        status: { in: ['DELIVERED', 'READ'] },
      },
      orderBy: [{ readAt: 'asc' }, { createdAt: 'desc' }],
      take: 20,
    });
    const unreadCount = items.filter((item) => item.status === 'DELIVERED' && !item.readAt).length;

    return {
      items,
      unreadCount,
      preferences: prefs,
      sandboxMode: true,
    };
  }

  async markRead(userId: string, id: string) {
    const row = await this.prisma.notificationItem.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Notificación no encontrada.');
    return this.prisma.notificationItem.update({
      where: { id: row.id },
      data: { status: 'READ', readAt: new Date() },
    });
  }

  async dismiss(userId: string, id: string) {
    const row = await this.prisma.notificationItem.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Notificación no encontrada.');
    return this.prisma.notificationItem.update({
      where: { id: row.id },
      data: { status: 'DISMISSED', dismissedAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    const res = await this.prisma.notificationItem.updateMany({
      where: { userId, channel: 'IN_APP', status: 'DELIVERED', readAt: null },
      data: { status: 'READ', readAt: new Date() },
    });
    return { updated: res.count };
  }

  /** Lightweight unread count without recomputing the full dashboard on every navigation. */
  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const unreadCount = await this.prisma.notificationItem.count({
      where: { userId, channel: 'IN_APP', status: 'DELIVERED', readAt: null },
    });
    return { unreadCount };
  }

  async registerPushSubscription(
    userId: string,
    body: { endpoint: string; p256dh: string; auth: string; userAgent?: string | null },
  ) {
    const check = await validatePushEndpointLive(body.endpoint ?? '');
    if (!check.ok || !body.p256dh?.trim() || !body.auth?.trim()) {
      throw new BadRequestException(check.reason ?? 'Suscripción push inválida.');
    }
    await this.prisma.pushSubscriptionRecord.updateMany({
      where: { endpoint: body.endpoint, revokedAt: null, NOT: { userId } },
      data: { revokedAt: new Date() },
    });
    return this.prisma.pushSubscriptionRecord.upsert({
      where: { userId_endpoint: { userId, endpoint: body.endpoint } },
      create: {
        userId,
        endpoint: body.endpoint,
        p256dh: body.p256dh.trim(),
        auth: body.auth.trim(),
        userAgent: body.userAgent?.slice(0, 200) ?? null,
        revokedAt: null,
      },
      update: {
        p256dh: body.p256dh.trim(),
        auth: body.auth.trim(),
        userAgent: body.userAgent?.slice(0, 200) ?? null,
        revokedAt: null,
      },
    });
  }

  async revokePushSubscription(userId: string, endpoint: string) {
    const res = await this.prisma.pushSubscriptionRecord.updateMany({
      where: { userId, endpoint, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { revoked: res.count };
  }

  /**
   * Creates at most one external delivery per notice and channel.
   * A day-only event is not given an invented clock. Lead time applies only when dueTime exists.
   * Real providers are not called here.
   */
  async ensureExternalDeliveries(userId: string, now: Date) {
    const [prefs, user, subs, dashboard] = await Promise.all([
      this.getPreferences(userId),
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      this.prisma.pushSubscriptionRecord.findMany({ where: { userId, revokedAt: null } }),
      this.journey.memberDashboard(userId),
    ]);
    if (!prefs.enabled) return { created: 0 };
    const enabledKinds = new Set(Array.isArray(prefs.enabledKinds) ? (prefs.enabledKinds as string[]) : [...DEFAULT_KINDS]);
    let created = 0;
    for (const evt of dashboard.pendingEvents ?? []) {
      if (!enabledKinds.has(evt.kind)) continue;
      const dedupKey = `${evt.id}:${evt.expiresDigest}`;
      const item = await this.prisma.notificationItem.findUnique({ where: { userId_dedupKey: { userId, dedupKey } } });
      if (!item || item.status === 'DISMISSED') continue;
      const scheduledAt = scheduleFor(evt.dueAt, evt.dueTime ?? null, prefs.leadMinutes, prefs.timezone, now);
      const expiresAt = new Date(scheduledAt.getTime() + 24 * 60 * 60 * 1000);
      const channels: Array<{ channel: string; recipient: string }> = [];
      if (prefs.webPushEnabled && subs[0]) channels.push({ channel: 'WEB_PUSH', recipient: subs[0].endpoint });
      if (prefs.emailEnabled && user?.email) channels.push({ channel: 'EMAIL', recipient: user.email });
      for (const channel of channels) {
        await this.prisma.notificationDelivery.upsert({
          where: { notificationId_channel: { notificationId: item.id, channel: channel.channel } },
          create: {
            notificationId: item.id,
            channel: channel.channel,
            recipient: channel.recipient,
            scheduledAt,
            nextAttemptAt: scheduledAt,
            expiresAt,
            status: expiresAt < now ? 'EXPIRED' : 'PENDING',
          },
          update: { recipient: channel.recipient },
        });
        created += 1;
      }
    }
    const openIds = new Set((dashboard.pendingEvents ?? []).map((evt) => `${evt.id}:${evt.expiresDigest}`));
    const pending = await this.prisma.notificationDelivery.findMany({
      where: { status: 'PENDING', notification: { userId } },
      include: { notification: true },
    });
    const obsolete = pending.filter((row) => !openIds.has(row.notification.dedupKey)).map((row) => row.id);
    if (obsolete.length > 0) {
      await this.prisma.notificationDelivery.updateMany({
        where: { id: { in: obsolete } },
        data: { status: 'CANCELLED', providerResult: 'OBLIGATION_GONE' },
      });
    }
    return { created };
  }

  /**
   * Atomic claim across processes. A lost response stays retryable with the same delivery id.
   * Exactly-once is not claimed: the sandbox provider treats a repeated id as the same send.
   */
  async claimDueDeliveries(now: Date): Promise<{ sent: number }> {
    const due = await this.prisma.notificationDelivery.findMany({
      where: {
        status: 'PENDING',
        nextAttemptAt: { lte: now },
        attempts: { lt: 5 },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
      },
      orderBy: { nextAttemptAt: 'asc' },
      take: 30,
      include: { notification: true },
    });
    let sent = 0;
    for (const row of due) {
      const lease = new Date(now.getTime() + 60_000);
      const claimed = await this.prisma.notificationDelivery.updateMany({
        where: {
          id: row.id,
          status: 'PENDING',
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
        },
        data: { status: 'PROCESSING', lockedUntil: lease },
      });
      if (claimed.count !== 1) continue;
      if (row.expiresAt < now) {
        await this.prisma.notificationDelivery.update({
          where: { id: row.id },
          data: { status: 'EXPIRED', lockedUntil: null, providerResult: 'EXPIRED_BEFORE_DELIVERY' },
        });
        continue;
      }
      const prefs = await this.getPreferences(row.notification.userId);
      const clock = zonedClock(now, prefs.timezone);
      if (!prefs.enabled || isWithinQuietHours(clock, prefs.quietStart, prefs.quietEnd)) {
        await this.prisma.notificationDelivery.update({
          where: { id: row.id },
          data: { status: 'PENDING', lockedUntil: null, nextAttemptAt: new Date(now.getTime() + 15 * 60_000) },
        });
        continue;
      }
      const safe = lockScreenSafeCopy(row.notification.kind);
      const payload = {
        notificationId: row.id,
        userId: row.notification.userId,
        kind: row.notification.kind,
        safeTitle: safe.title,
        safeBody: safe.body,
        href: row.notification.href.startsWith('/') && !row.notification.href.startsWith('//') ? row.notification.href : '/panel',
      };
      if (row.channel === 'WEB_PUSH') {
        const live = await validatePushEndpointLive(row.recipient);
        if (!live.ok) {
          await this.prisma.notificationDelivery.update({
            where: { id: row.id },
            data: { status: 'FAILED', lockedUntil: null, lastError: live.reason ?? 'ENDPOINT_REJECTED', attempts: { increment: 1 } },
          });
          continue;
        }
      }
      const result = row.channel === 'EMAIL'
        ? await this.emailProvider.send(payload, row.recipient)
        : await this.pushProvider.send(payload, row.recipient);
      if (result.ok) {
        sent += 1;
        await this.prisma.notificationDelivery.update({
          where: { id: row.id },
          data: { status: 'SENT', lockedUntil: null, providerResult: 'SANDBOX_ACCEPTED', attempts: { increment: 1 } },
        });
        continue;
      }
      const temporary = result.temporary !== false && result.error !== 'PERMANENT';
      const attempts = row.attempts + 1;
      await this.prisma.notificationDelivery.update({
        where: { id: row.id },
        data: {
          status: temporary && attempts < 5 ? 'PENDING' : 'FAILED',
          lockedUntil: null,
          attempts,
          lastError: result.error ?? 'DELIVERY_FAILED',
          nextAttemptAt: deliveryBackoff(attempts, result.retryAfterSeconds),
          providerResult: result.error === 'AMBIGUOUS' ? 'AMBIGUOUS_RETRY_SAME_ID' : result.error ?? null,
        },
      });
    }
    return { sent };
  }
}

function scheduleFor(dueAt: string, dueTime: string | null, leadMinutes: number, timeZone: string, now: Date): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueAt)) return now;
  if (dueTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(dueTime)) {
    const instant = zonedDateTimeToUtc(dueAt, dueTime, timeZone);
    instant.setUTCMinutes(instant.getUTCMinutes() - Math.max(0, leadMinutes));
    return instant;
  }
  return zonedDateTimeToUtc(dueAt, '00:00', timeZone);
}
