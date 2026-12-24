import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma, SubscriptionStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { MailService, type MailDeliveryStatus } from '../mail/mail.service';
import { publicWebUrl } from '../mail/public-web-url';
import { PrismaService } from '../prisma/prisma.service';
import { PRIVATE_BETA_INVITE_TTL_MS, isPrivateBetaEnabled } from './private-beta';

export type BetaInvitationStatus = 'PENDING' | 'REGISTERED' | 'REVOKED' | 'EXPIRED';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function invitationStatus(row: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}): BetaInvitationStatus {
  if (row.acceptedAt) return 'REGISTERED';
  if (row.revokedAt) return 'REVOKED';
  if (row.expiresAt.getTime() <= Date.now()) return 'EXPIRED';
  return 'PENDING';
}

@Injectable()
export class BetaInvitationService {
  private readonly logger = new Logger(BetaInvitationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  admissionMode() {
    return { invitationRequired: isPrivateBetaEnabled() };
  }

  async acceptInvitation(input: {
    email: string;
    password: string;
    inviteToken: string;
  }) {
    const email = normalizeEmail(input.email);
    const token = input.inviteToken.trim();
    if (!token) {
      throw new ForbiddenException('El registro está disponible por invitación.');
    }
    const tokenHash = hashToken(token);
    const passwordHash = await bcrypt.hash(input.password, 12);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const invitation = await tx.betaInvitation.findUnique({ where: { tokenHash } });
          if (
            !invitation ||
            invitation.revokedAt ||
            invitation.acceptedAt ||
            invitation.expiresAt.getTime() <= Date.now() ||
            invitation.email !== email
          ) {
            throw new ForbiddenException('Esta invitación no es válida o ya no está disponible.');
          }
          const existing = await tx.user.findUnique({ where: { email } });
          if (existing) {
            throw new ConflictException('No pudimos crear la cuenta con esos datos.');
          }
          const user = await tx.user.create({
            data: {
              email,
              passwordHash,
              subscription: {
                create: { status: SubscriptionStatus.TRIAL, trialEnd: null },
              },
            },
          });
          const consumed = await tx.betaInvitation.updateMany({
            where: {
              id: invitation.id,
              tokenHash,
              acceptedAt: null,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            data: { acceptedAt: new Date(), acceptedUserId: user.id },
          });
          if (consumed.count !== 1) {
            throw new ForbiddenException('Esta invitación no es válida o ya no está disponible.');
          }
          return user;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (err) {
      if (err instanceof ForbiddenException || err instanceof ConflictException) throw err;
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('No pudimos crear la cuenta con esos datos.');
      }
      throw err;
    }
  }

  async list(query: { q?: string; status?: string; page?: string; pageSize?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const q = query.q?.trim().toLowerCase();
    const where: Prisma.BetaInvitationWhereInput = {};
    if (q) where.email = { contains: q };
    const now = new Date();
    if (query.status === 'PENDING') {
      where.acceptedAt = null;
      where.revokedAt = null;
      where.expiresAt = { gt: now };
    } else if (query.status === 'REGISTERED') {
      where.acceptedAt = { not: null };
    } else if (query.status === 'REVOKED') {
      where.revokedAt = { not: null };
      where.acceptedAt = null;
    } else if (query.status === 'EXPIRED') {
      where.acceptedAt = null;
      where.revokedAt = null;
      where.expiresAt = { lte: now };
    }
    const [total, rows] = await Promise.all([
      this.prisma.betaInvitation.count({ where }),
      this.prisma.betaInvitation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const emails = rows.map((row) => row.email);
    const users = emails.length
      ? await this.prisma.user.findMany({
          where: { email: { in: emails } },
          select: { id: true, email: true },
        })
      : [];
    const userByEmail = new Map(users.map((user) => [user.email, user.id]));
    return {
      page,
      pageSize,
      total,
      items: rows.map((row) => ({
        id: row.id,
        email: row.email,
        status: invitationStatus(row),
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        acceptedAt: row.acceptedAt?.toISOString() ?? null,
        revokedAt: row.revokedAt?.toISOString() ?? null,
        memberId: row.acceptedUserId ?? userByEmail.get(row.email) ?? null,
        mailStatus: row.lastMailStatus,
        mailAt: row.lastMailAt?.toISOString() ?? null,
      })),
    };
  }

  async authorize(actorId: string, emailRaw: string, requestId: string, requestOrigin?: string) {
    const email = normalizeEmail(emailRaw);
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Indica un correo válido.');
    }
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PRIVATE_BETA_INVITE_TTL_MS);

    const prepared = await this.prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({ where: { email }, select: { id: true } });
      const current = await tx.betaInvitation.findUnique({ where: { email } });
      if (current?.acceptedAt || existingUser) {
        return {
          kind: 'registered' as const,
          id: current?.id ?? null,
          memberId: existingUser?.id ?? current?.acceptedUserId ?? null,
          mailStatus: current?.lastMailStatus ?? null,
        };
      }
      const invitation = current
        ? await tx.betaInvitation.update({
            where: { id: current.id },
            data: {
              tokenHash,
              expiresAt,
              revokedAt: null,
              revokedById: null,
              createdById: actorId,
              createdBySystem: null,
            },
          })
        : await tx.betaInvitation.create({
            data: {
              email,
              tokenHash,
              expiresAt,
              createdById: actorId,
            },
          });
      return { kind: 'pending' as const, invitation, reissue: Boolean(current) };
    });

    if (prepared.kind === 'registered') {
      return {
        id: prepared.id,
        email,
        status: 'REGISTERED' as const,
        memberId: prepared.memberId,
        mailStatus: prepared.mailStatus,
      };
    }

    const mailStatus = await this.sendInvite(email, rawToken, requestOrigin);
    await this.prisma.betaInvitation.update({
      where: { id: prepared.invitation.id },
      data: { lastMailStatus: mailStatus, lastMailAt: new Date() },
    });
    await this.audit(actorId, prepared.invitation.id, requestId, prepared.reissue ? 'reissue' : 'authorize');
    return {
      id: prepared.invitation.id,
      email,
      status: 'PENDING' as const,
      memberId: null,
      mailStatus,
    };
  }

  async revoke(actorId: string, id: string, requestId: string) {
    const invitation = await this.prisma.betaInvitation.findUnique({ where: { id } });
    if (!invitation) throw new BadRequestException('No encontramos esa autorización.');
    if (invitation.acceptedAt) {
      throw new BadRequestException('Esa invitación ya se usó para crear una cuenta.');
    }
    if (!invitation.revokedAt) {
      await this.prisma.betaInvitation.update({
        where: { id },
        data: {
          revokedAt: new Date(),
          revokedById: actorId,
          tokenHash: hashToken(randomBytes(32).toString('hex')),
        },
      });
    }
    await this.audit(actorId, id, requestId, 'revoke');
    return { id, status: 'REVOKED' as const };
  }

  async reissue(actorId: string, id: string, requestId: string, requestOrigin?: string) {
    const invitation = await this.prisma.betaInvitation.findUnique({ where: { id } });
    if (!invitation) throw new BadRequestException('No encontramos esa autorización.');
    return this.authorize(actorId, invitation.email, requestId, requestOrigin);
  }

  private async sendInvite(email: string, rawToken: string, requestOrigin?: string): Promise<MailDeliveryStatus> {
    const webUrl = publicWebUrl(requestOrigin);
    const inviteUrl = `${webUrl}/invitar#${rawToken}`;
    try {
      return await this.mail.sendBetaInvitationEmailWithStatus(email, inviteUrl);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Invitation email failed: ${message}`);
      return 'provider_error';
    }
  }

  private async audit(actorId: string, invitationId: string, requestId: string, operation: string) {
    await this.prisma.adminAccessLog.create({
      data: {
        actorId,
        targetUserId: actorId,
        resource: 'beta_invitation',
        resourceId: invitationId,
        requestId,
        meta: { operation },
      },
    });
  }
}
