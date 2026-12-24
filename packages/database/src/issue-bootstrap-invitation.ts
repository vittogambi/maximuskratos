import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient, Role } from '@prisma/client';
import {
  BOOTSTRAP_INVITE_ACTOR_ID,
  BOOTSTRAP_INVITE_TTL_MS,
  assertBootstrapTarget,
} from './bootstrap-target';

export type IssueBootstrapInvitationInput = {
  email: string;
  env: string;
  expectedDatabase: string;
  databaseUrl: string;
  reissue?: boolean;
  requestId?: string;
};

export type IssueBootstrapInvitationResult = {
  status: 'issued' | 'reissued';
  invitationId: string;
  email: string;
  expiresAt: Date;
  rawToken: string;
  requestId: string;
};

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Issues the single bootstrap invitation for an empty private-beta database.
 * Never creates a user, password, or SUPER_ADMIN. Never prints the raw token.
 */
export async function issueBootstrapInvitation(
  prisma: Pick<PrismaClient, '$transaction'>,
  input: IssueBootstrapInvitationInput,
): Promise<IssueBootstrapInvitationResult> {
  const { email, env } = assertBootstrapTarget(input);
  const requestId = input.requestId?.trim() || randomUUID();
  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + BOOTSTRAP_INVITE_TTL_MS);

  return prisma.$transaction(
    async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('mk:bootstrap_invite'))`;
      }

      const superAdmin = await tx.user.findFirst({
        where: { role: Role.SUPER_ADMIN },
        select: { id: true },
      });
      if (superAdmin) {
        throw new Error(
          'SUPER_ADMIN_ALREADY_EXISTS: Bootstrap invitations are closed. Use the SUPER_ADMIN invitation panel.',
        );
      }

      const existingUser = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existingUser) {
        throw new Error(
          'ACCOUNT_ALREADY_EXISTS: This email already has an account. Register is not needed; promote that account after verifying ownership.',
        );
      }

      const openBootstrap = await tx.betaInvitation.findMany({
        where: {
          createdBySystem: BOOTSTRAP_INVITE_ACTOR_ID,
          acceptedAt: null,
        },
        select: { id: true, email: true, revokedAt: true, expiresAt: true },
      });
      const otherOpen = openBootstrap.find((row) => row.email !== email && !row.revokedAt);
      if (otherOpen) {
        throw new Error(
          'BOOTSTRAP_INVITE_EXISTS: A bootstrap invitation is already open for another email. Reissue that invitation or wait until it is consumed or revoked.',
        );
      }

      const current = await tx.betaInvitation.findUnique({ where: { email } });
      if (current?.acceptedAt) {
        throw new Error('INVITATION_ALREADY_USED: This bootstrap invitation was already consumed.');
      }
      if (current && !input.reissue && !current.revokedAt && current.expiresAt.getTime() > Date.now()) {
        throw new Error(
          'BOOTSTRAP_INVITE_PENDING: A bootstrap invitation is already pending for this email. Set MK_BOOTSTRAP_REISSUE=1 to rotate the token.',
        );
      }

      const invitation = current
        ? await tx.betaInvitation.update({
            where: { id: current.id },
            data: {
              tokenHash,
              expiresAt,
              revokedAt: null,
              revokedById: null,
              createdById: null,
              createdBySystem: BOOTSTRAP_INVITE_ACTOR_ID,
            },
          })
        : await tx.betaInvitation.create({
            data: {
              email,
              tokenHash,
              expiresAt,
              createdById: null,
              createdBySystem: BOOTSTRAP_INVITE_ACTOR_ID,
            },
          });

      await tx.adminAccessLog.create({
        data: {
          actorId: BOOTSTRAP_INVITE_ACTOR_ID,
          targetUserId: BOOTSTRAP_INVITE_ACTOR_ID,
          resource: 'beta_invitation',
          resourceId: invitation.id,
          requestId,
          meta: {
            operation: current ? 'bootstrap_reissue' : 'bootstrap_authorize',
            mechanism: 'bootstrap_invite_script',
            env,
          },
        },
      });

      return {
        status: current ? ('reissued' as const) : ('issued' as const),
        invitationId: invitation.id,
        email,
        expiresAt,
        rawToken,
        requestId,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
