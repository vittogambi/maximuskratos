import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Owner accounts excluded from admin user lists and stats. */
const HIDDEN_FROM_ADMIN_UI = new Set(
  ['vittogambi14@gmail.com'].map((email) => email.toLowerCase()),
);

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  private get hiddenEmailFilter() {
    return { email: { notIn: [...HIDDEN_FROM_ADMIN_UI] } };
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      where: this.hiddenEmailFilter,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        role: true,
        onboardingStep: true,
        createdAt: true,
        subscription: {
          select: { status: true, trialEnd: true, currentPeriodEnd: true },
        },
      },
    });
    return users.map(({ subscription, ...u }) => ({
      id: u.id,
      email: u.email,
      role: u.role,
      onboardingStep: u.onboardingStep,
      createdAt: u.createdAt,
      subscriptionStatus: subscription?.status ?? null,
      trialEnd: subscription?.trialEnd ?? null,
      currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
    }));
  }

  async listLeads() {
    return this.prisma.lead.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async exportLeadsCsv() {
    const leads = await this.listLeads();
    const header = 'id,email,name,message,source,created_at';
    const rows = leads.map((l) => {
      const esc = (v: string | null | undefined) => {
        let s = v ?? '';
        // CSV/formula injection: a field starting with = + - @ is executed as
        // a formula by Excel/Sheets on open. These fields come from public,
        // unauthenticated form submissions. Prefixing with a single quote is
        // the standard OWASP mitigation and is invisible once quoted in CSV.
        if (/^[=+\-@]/.test(s)) s = `'${s}`;
        return `"${s.replace(/"/g, '""')}"`;
      };
      return [
        l.id,
        esc(l.email),
        esc(l.name),
        esc(l.message),
        esc(l.source),
        l.createdAt.toISOString(),
      ].join(',');
    });
    return { csv: [header, ...rows].join('\n') };
  }

  async stats() {
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [userCount, leadCount, usersLast7d, leadsLast7d] = await Promise.all([
      this.prisma.user.count({ where: this.hiddenEmailFilter }),
      this.prisma.lead.count(),
      this.prisma.user.count({
        where: {
          ...this.hiddenEmailFilter,
          createdAt: { gte: since7d },
        },
      }),
      this.prisma.lead.count({
        where: {
          createdAt: { gte: since7d },
        },
      }),
    ]);

    return {
      users: { total: userCount, last7Days: usersLast7d },
      leads: { total: leadCount, last7Days: leadsLast7d },
    };
  }

  /** Lists accounts holding administrative roles (explicit projection, no personal data). */
  async listOperators() {
    return this.prisma.user.findMany({
      where: { role: { in: [Role.ADMIN, Role.SUPER_ADMIN] } },
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
  }

  /**
   * Promotes USER -> ADMIN or demotes ADMIN -> USER atomically with audit logging.
   *
   * Safeguards:
   * - Only SUPER_ADMIN actors (enforced by guard + verified inside transaction).
   * - Rejects self-change (prevents self-demotion and self-elevation).
   * - Rejects assigning SUPER_ADMIN via ordinary role management.
   * - Rejects modifying any SUPER_ADMIN account and protects the last SUPER_ADMIN invariant.
   * - Serializes concurrent role writes via advisory lock + Serializable isolation.
   * - Updates only `role` and writes `AdminAccessLog` atomically.
   */
  async updateUserRole(
    actorId: string,
    targetUserId: string,
    nextRole: 'USER' | 'ADMIN',
    requestId: string,
  ) {
    if (nextRole !== Role.USER && nextRole !== Role.ADMIN) {
      throw new BadRequestException('Invalid target role');
    }
    if (actorId === targetUserId) {
      throw new ForbiddenException('Cannot change your own role');
    }

    return this.prisma.$transaction(
      async (tx) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('mk:admin_role_change'))`;
        }

        const actor = await tx.user.findUnique({
          where: { id: actorId },
          select: { id: true, role: true },
        });
        if (actor?.role !== Role.SUPER_ADMIN) {
          throw new ForbiddenException('Insufficient permissions');
        }

        const target = await tx.user.findUnique({
          where: { id: targetUserId },
          select: { id: true, email: true, role: true, createdAt: true },
        });
        if (!target) {
          throw new NotFoundException('Account not found');
        }

        if (target.role === Role.SUPER_ADMIN) {
          const superAdminCount = await tx.user.count({
            where: { role: Role.SUPER_ADMIN },
          });
          if (superAdminCount <= 1) {
            throw new ForbiddenException('Cannot remove the last SUPER_ADMIN');
          }
          throw new ForbiddenException('Cannot modify a SUPER_ADMIN role through this endpoint');
        }

        const previousRole = target.role;
        if (previousRole === nextRole) {
          return {
            id: target.id,
            email: target.email,
            role: target.role,
            previousRole,
            changed: false,
          };
        }

        const updated = await tx.user.update({
          where: { id: target.id },
          data: { role: nextRole },
          select: { id: true, email: true, role: true },
        });

        await tx.adminAccessLog.create({
          data: {
            actorId,
            targetUserId: target.id,
            resource: 'role_change',
            resourceId: target.id,
            requestId,
            meta: {
              operation: nextRole === Role.ADMIN ? 'PROMOTE_TO_ADMIN' : 'DEMOTE_TO_USER',
              mechanism: 'admin_api',
              previousRole,
              newRole: nextRole,
            },
          },
        });

        return {
          id: updated.id,
          email: updated.email,
          role: updated.role,
          previousRole,
          changed: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
