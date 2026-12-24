import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient, Role } from '@prisma/client';

export const BOOTSTRAP_ACTOR_ID = 'system:bootstrap_super_admin' as const;
const ALLOWED_BOOTSTRAP_ENVS = new Set(['local', 'staging', 'beta', 'production']);

export type BootstrapSuperAdminInput = {
  email: string;
  env: string;
  expectedDatabase: string;
  databaseUrl: string;
  requestId?: string;
};

export type BootstrapSuperAdminResult =
  | {
      status: 'promoted';
      userId: string;
      email: string;
      previousRole: Role;
      newRole: Role;
      requestId: string;
    }
  | {
      status: 'already_super_admin';
      userId: string;
      email: string;
    };

export function parseDatabaseName(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.replace(/^\//, '')).split('/')[0] || null;
  } catch {
    return null;
  }
}

/**
 * Explicit, manual, idempotent bootstrap of the FIRST SUPER_ADMIN account.
 *
 * Guarantees:
 * - Requires explicit email, environment identifier, and exact database name match.
 * - Never creates a user or password.
 * - Idempotent for the same account if it is already SUPER_ADMIN.
 * - Refuses to promote a second account once another SUPER_ADMIN exists.
 * - Serializes concurrent bootstrap attempts via advisory transaction lock.
 * - Records an atomic audit entry attributed to BOOTSTRAP_ACTOR_ID (never to the target user).
 */
export async function bootstrapFirstSuperAdmin(
  prisma: Pick<PrismaClient, '$transaction'>,
  input: BootstrapSuperAdminInput,
): Promise<BootstrapSuperAdminResult> {
  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('INVALID_EMAIL: MK_SUPER_ADMIN_EMAIL must be a valid email address.');
  }

  const env = input.env.trim().toLowerCase();
  if (!ALLOWED_BOOTSTRAP_ENVS.has(env)) {
    throw new Error(
      `INVALID_BOOTSTRAP_ENV: MK_BOOTSTRAP_ENV must be one of ${[...ALLOWED_BOOTSTRAP_ENVS].join(', ')}.`,
    );
  }

  const expectedDatabase = input.expectedDatabase.trim();
  const actualDatabase = parseDatabaseName(input.databaseUrl);
  if (!expectedDatabase || !actualDatabase || expectedDatabase !== actualDatabase) {
    throw new Error(
      `DATABASE_MISMATCH: MK_BOOTSTRAP_DATABASE (${expectedDatabase || 'empty'}) must exactly match DATABASE_URL database (${actualDatabase || 'unknown'}).`,
    );
  }

  const requestId = input.requestId?.trim() || randomUUID();

  return prisma.$transaction(
    async (tx) => {
      if (typeof tx.$executeRaw === 'function') {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('mk:bootstrap_super_admin'))`;
      }

      const target = await tx.user.findUnique({
        where: { email },
        select: { id: true, email: true, role: true },
      });

      if (!target) {
        throw new Error(
          `ACCOUNT_NOT_FOUND: No existing account found for ${email}. Create the account normally first; bootstrap never creates accounts or passwords.`,
        );
      }

      const existingSuperAdmins = await tx.user.findMany({
        where: { role: Role.SUPER_ADMIN },
        select: { id: true, email: true },
      });

      if (target.role === Role.SUPER_ADMIN) {
        return {
          status: 'already_super_admin' as const,
          userId: target.id,
          email: target.email,
        };
      }

      const otherSuperAdmin = existingSuperAdmins.find((u) => u.id !== target.id);
      if (otherSuperAdmin) {
        throw new Error(
          'SUPER_ADMIN_ALREADY_EXISTS: A SUPER_ADMIN already exists in this database. Bootstrap is only for initial setup; use SUPER_ADMIN role management for additional operators.',
        );
      }

      const previousRole = target.role;

      await tx.user.update({
        where: { id: target.id },
        data: { role: Role.SUPER_ADMIN },
      });

      await tx.adminAccessLog.create({
        data: {
          actorId: BOOTSTRAP_ACTOR_ID,
          targetUserId: target.id,
          resource: 'role_bootstrap',
          resourceId: target.id,
          requestId,
          meta: {
            operation: 'BOOTSTRAP_SUPER_ADMIN',
            mechanism: 'bootstrap_script',
            previousRole,
            newRole: Role.SUPER_ADMIN,
            env,
          },
        },
      });

      return {
        status: 'promoted' as const,
        userId: target.id,
        email: target.email,
        previousRole,
        newRole: Role.SUPER_ADMIN,
        requestId,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

async function main() {
  const { PrismaClient: Client } = await import('@prisma/client');
  const prisma = new Client();
  try {
    const result = await bootstrapFirstSuperAdmin(prisma, {
      email: process.env.MK_SUPER_ADMIN_EMAIL ?? '',
      env: process.env.MK_BOOTSTRAP_ENV ?? '',
      expectedDatabase: process.env.MK_BOOTSTRAP_DATABASE ?? '',
      databaseUrl: process.env.DATABASE_URL ?? '',
    });
    if (result.status === 'already_super_admin') {
      process.stdout.write(`Bootstrap idempotent: ${result.email} is already SUPER_ADMIN.\n`);
    } else {
      process.stdout.write(
        `Bootstrap complete: promoted ${result.email} (${result.previousRole} -> ${result.newRole}), requestId=${result.requestId}.\n`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
