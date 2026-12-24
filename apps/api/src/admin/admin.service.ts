import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Owner accounts excluded from admin member lists and stats. */
const HIDDEN_FROM_ADMIN_UI = new Set(
  ['vittogambi14@gmail.com'].map((email) => email.toLowerCase()),
);

const MAX_PAGE_SIZE = 100;
const ACTIVE_PLAN_STAGES = ['ACTIVE', 'MAINTENANCE'];

function clampInt(raw: string | number | undefined, fallback: number, min: number, max: number): number {
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export type AdminUsersQuery = {
  q?: string;
  role?: string;
  foundation?: string;
  plans?: string;
  scope?: string;
  sort?: string;
  dir?: string;
  page?: string;
  pageSize?: string;
};

export type AdminLeadsQuery = {
  q?: string;
  source?: string;
  sort?: string;
  dir?: string;
  page?: string;
  pageSize?: string;
};

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  private get hiddenEmailFilter(): Prisma.UserWhereInput {
    return { email: { notIn: [...HIDDEN_FROM_ADMIN_UI] } };
  }

  private buildUsersWhere(query: AdminUsersQuery = {}): Prisma.UserWhereInput {
    const and: Prisma.UserWhereInput[] = [this.hiddenEmailFilter];

    const role = query.role?.trim().toUpperCase();
    const scope = query.scope?.trim().toLowerCase();
    if (role === 'USER' || role === 'ADMIN' || role === 'SUPER_ADMIN') {
      and.push({ role: role as Role });
    } else if (scope !== 'all') {
      // Operational member directory defaults to USER members; operators live in BETA-04.
      and.push({ role: Role.USER });
    }

    const q = query.q?.trim();
    if (q) {
      and.push({
        email: { contains: q, mode: 'insensitive' },
      });
    }

    const foundation = query.foundation?.trim().toLowerCase();
    if (foundation === 'confirmed') {
      and.push({ lifeFoundation: { isNot: null } });
    } else if (foundation === 'pending') {
      and.push({ lifeFoundation: { is: null } });
    }

    const plans = query.plans?.trim().toLowerCase();
    if (plans === 'active') {
      and.push({
        personalPlans: {
          some: {
            OR: [
              { stage: { in: ACTIVE_PLAN_STAGES } },
              { stage: null, status: 'ACTIVE' },
            ],
          },
        },
      });
    } else if (plans === 'none') {
      and.push({
        personalPlans: {
          none: {
            OR: [
              { stage: { in: ACTIVE_PLAN_STAGES } },
              { stage: null, status: 'ACTIVE' },
            ],
          },
        },
      });
    }

    return { AND: and };
  }

  private buildUsersOrderBy(sortRaw?: string, dirRaw?: string): Prisma.UserOrderByWithRelationInput[] {
    const dir: Prisma.SortOrder = dirRaw?.toLowerCase() === 'asc' ? 'asc' : 'desc';
    if (sortRaw === 'email') {
      return [{ email: dir }, { id: 'asc' }];
    }
    return [{ createdAt: dir }, { id: 'asc' }];
  }

  async listUsersPaginated(query: AdminUsersQuery = {}) {
    const where = this.buildUsersWhere(query);
    const page = clampInt(query.page, 1, 1, 1000);
    const pageSize = clampInt(query.pageSize, 20, 1, MAX_PAGE_SIZE);
    const orderBy = this.buildUsersOrderBy(query.sort, query.dir);

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          email: true,
          role: true,
          onboardingStep: true,
          createdAt: true,
          subscription: {
            select: { status: true, trialEnd: true, currentPeriodEnd: true },
          },
          lifeFoundation: {
            select: { confirmedAt: true },
          },
          personalPlans: {
            where: {
              OR: [
                { stage: { in: ACTIVE_PLAN_STAGES } },
                { stage: null, status: 'ACTIVE' },
              ],
            },
            select: { id: true },
          },
          diagnosticSessions: {
            orderBy: { startedAt: 'desc' },
            take: 1,
            select: { status: true, _count: { select: { responses: true } } },
          },
        },
      }),
    ]);

    const items = users.map((u) => {
      const latestDiag = u.diagnosticSessions[0];
      const diagnosticState = !latestDiag
        ? 'NOT_STARTED'
        : latestDiag.status === 'COMPLETED'
          ? 'COMPLETED'
          : latestDiag._count.responses > 0
            ? 'IN_PROGRESS'
            : 'NOT_STARTED';
      return {
        id: u.id,
        email: u.email,
        role: u.role,
        onboardingStep: u.onboardingStep,
        createdAt: u.createdAt,
        subscriptionStatus: u.subscription?.status ?? null,
        trialEnd: u.subscription?.trialEnd ?? null,
        currentPeriodEnd: u.subscription?.currentPeriodEnd ?? null,
        foundationConfirmed: Boolean(u.lifeFoundation),
        foundationConfirmedAt: u.lifeFoundation?.confirmedAt ?? null,
        activePlansCount: u.personalPlans.length,
        diagnosticState,
      };
    });

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  private buildLeadsWhere(query: AdminLeadsQuery = {}): Prisma.LeadWhereInput {
    const and: Prisma.LeadWhereInput[] = [];
    const source = query.source?.trim();
    if (source && source !== 'ALL') {
      and.push({ source });
    }
    const q = query.q?.trim();
    if (q) {
      and.push({
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
          { message: { contains: q, mode: 'insensitive' } },
          { source: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    return and.length > 0 ? { AND: and } : {};
  }

  private buildLeadsOrderBy(sortRaw?: string, dirRaw?: string): Prisma.LeadOrderByWithRelationInput[] {
    const dir: Prisma.SortOrder = dirRaw?.toLowerCase() === 'asc' ? 'asc' : 'desc';
    if (sortRaw === 'email') {
      return [{ email: dir }, { id: 'asc' }];
    }
    return [{ createdAt: dir }, { id: 'asc' }];
  }

  async listLeadsPaginated(query: AdminLeadsQuery = {}) {
    const where = this.buildLeadsWhere(query);
    const page = clampInt(query.page, 1, 1, 1000);
    const pageSize = clampInt(query.pageSize, 20, 1, MAX_PAGE_SIZE);
    const orderBy = this.buildLeadsOrderBy(query.sort, query.dir);

    const [total, items, sourcesRaw] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          email: true,
          name: true,
          message: true,
          source: true,
          createdAt: true,
        },
      }),
      this.prisma.lead.findMany({
        distinct: ['source'],
        select: { source: true },
        orderBy: { source: 'asc' },
      }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      sources: sourcesRaw.map((s) => s.source).filter((s): s is string => Boolean(s)),
    };
  }

  async exportLeadsCsv(query: AdminLeadsQuery = {}) {
    const where = this.buildLeadsWhere(query);
    const orderBy = this.buildLeadsOrderBy(query.sort, query.dir);
    const leads = await this.prisma.lead.findMany({
      where,
      orderBy,
      select: {
        id: true,
        email: true,
        name: true,
        message: true,
        source: true,
        createdAt: true,
      },
    });
    const header = 'id,email,name,message,source,created_at';
    const rows = leads.map((l) => {
      const esc = (v: string | null | undefined) => {
        let s = v ?? '';
        // OWASP CSV/formula injection mitigation (including leading tab/CR).
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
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

  /**
   * Verifiable operational indicators for USER members (operators excluded).
   * Zero N+1 queries; all counts execute in parallel.
   */
  async stats() {
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const memberWhere: Prisma.UserWhereInput = {
      AND: [this.hiddenEmailFilter, { role: Role.USER }],
    };

    const [
      membersTotal,
      membersLast7d,
      membersWithFoundation,
      membersWithActivePlans,
      alertsPending,
      leadsTotal,
      leadsLast7d,
    ] = await Promise.all([
      this.prisma.user.count({ where: memberWhere }),
      this.prisma.user.count({
        where: { AND: [memberWhere, { createdAt: { gte: since7d } }] },
      }),
      this.prisma.user.count({
        where: { AND: [memberWhere, { lifeFoundation: { isNot: null } }] },
      }),
      this.prisma.user.count({
        where: {
          AND: [
            memberWhere,
            {
              personalPlans: {
                some: {
                  OR: [
                    { stage: { in: ACTIVE_PLAN_STAGES } },
                    { stage: null, status: 'ACTIVE' },
                  ],
                },
              },
            },
          ],
        },
      }),
      this.prisma.questionnaireAlert.count(),
      this.prisma.lead.count(),
      this.prisma.lead.count({ where: { createdAt: { gte: since7d } } }),
    ]);

    return {
      timezone: 'America/Santiago',
      members: {
        total: membersTotal,
        last7Days: membersLast7d,
        withFoundation: membersWithFoundation,
        withActivePlans: membersWithActivePlans,
      },
      alerts: {
        pending: alertsPending,
      },
      leads: {
        total: leadsTotal,
        last7Days: leadsLast7d,
      },
      // Compatibility alias for existing callers
      users: {
        total: membersTotal,
        last7Days: membersLast7d,
      },
    };
  }

  /** Lists accounts holding administrative roles (explicit projection, no personal data). */
  async listOperators(query: { q?: string; role?: string } = {}) {
    const and: Prisma.UserWhereInput[] = [];
    const roleFilter = query.role?.trim().toUpperCase();
    if (roleFilter === 'ADMIN' || roleFilter === 'SUPER_ADMIN') {
      and.push({ role: roleFilter as Role });
    } else {
      and.push({ role: { in: [Role.ADMIN, Role.SUPER_ADMIN] } });
    }
    const q = query.q?.trim();
    if (q) {
      and.push({ email: { contains: q, mode: 'insensitive' } });
    }
    return this.prisma.user.findMany({
      where: { AND: and },
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });
  }

  /**
   * Limited, paginated search of existing USER accounts eligible for ADMIN promotion.
   * Never returns operators or personal journey data.
   */
  async listOperatorCandidates(query: { q?: string; page?: string; pageSize?: string } = {}) {
    const q = query.q?.trim() ?? '';
    const page = clampInt(query.page, 1, 1, 200);
    const pageSize = clampInt(query.pageSize, 10, 1, 20);
    const where: Prisma.UserWhereInput = {
      AND: [
        this.hiddenEmailFilter,
        { role: Role.USER },
        ...(q ? [{ email: { contains: q, mode: 'insensitive' as const } }] : []),
      ],
    };

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, email: true, createdAt: true },
      }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /**
   * Promotes USER -> ADMIN or demotes ADMIN -> USER atomically with audit logging.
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
