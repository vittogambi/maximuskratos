import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { BOOTSTRAP_ACTOR_ID, bootstrapFirstSuperAdmin } from '@mk/database';
import { AdminActorGuard } from '../src/auth/admin-actor.guard';
import { MemberOnlyGuard } from '../src/auth/member-only.guard';
import { AdminService } from '../src/admin/admin.service';

function mockContext(user: { sub?: string; role?: string } | undefined, roles?: string[]): {
  context: ExecutionContext;
  reflector: Reflector;
  req: { user?: { sub?: string; role?: string } };
} {
  const req = { user };
  const handler = () => {};
  const cls = class {};
  const context = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => cls,
  } as unknown as ExecutionContext;
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(roles),
  } as unknown as Reflector;
  return { context, reflector, req };
}

describe('BETA-02B: AdminActorGuard (DB-backed, deny-by-default)', () => {
  it('returns 401 when subject is missing', async () => {
    const prisma = { user: { findUnique: vi.fn() } } as never;
    const { context, reflector } = mockContext(undefined, ['ADMIN', 'SUPER_ADMIN']);
    const guard = new AdminActorGuard(prisma, reflector);
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('denies by default (403) when route has no explicit @Roles metadata', async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ role: Role.SUPER_ADMIN }) },
    } as never;
    const { context, reflector } = mockContext({ sub: 'sa-1', role: 'SUPER_ADMIN' }, undefined);
    const guard = new AdminActorGuard(prisma, reflector);
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('rejects USER with 403 even if stale JWT claims ADMIN', async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ role: Role.USER }) },
    } as never;
    const { context, reflector } = mockContext({ sub: 'u-1', role: 'ADMIN' }, ['ADMIN', 'SUPER_ADMIN']);
    const guard = new AdminActorGuard(prisma, reflector);
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('rejects ADMIN with 403 on SUPER_ADMIN-only routes', async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ role: Role.ADMIN }) },
    } as never;
    const { context, reflector } = mockContext({ sub: 'a-1', role: 'ADMIN' }, ['SUPER_ADMIN']);
    const guard = new AdminActorGuard(prisma, reflector);
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('allows ADMIN on ADMIN+SUPER_ADMIN routes and revokes immediately after DB demotion with same JWT', async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce({ role: Role.ADMIN })
      .mockResolvedValueOnce({ role: Role.USER });
    const prisma = { user: { findUnique } } as never;
    const guard1 = new AdminActorGuard(prisma, mockContext(undefined, ['ADMIN', 'SUPER_ADMIN']).reflector);
    const first = mockContext({ sub: 'a-1', role: 'ADMIN' }, ['ADMIN', 'SUPER_ADMIN']);
    await expect(guard1.canActivate(first.context)).resolves.toBe(true);

    const second = mockContext({ sub: 'a-1', role: 'ADMIN' }, ['ADMIN', 'SUPER_ADMIN']);
    const guard2 = new AdminActorGuard(prisma, second.reflector);
    await expect(guard2.canActivate(second.context)).rejects.toThrow(ForbiddenException);
  });

  it('allows SUPER_ADMIN on SUPER_ADMIN routes and syncs live DB role onto req.user', async () => {
    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ role: Role.SUPER_ADMIN }) },
    } as never;
    const { context, reflector, req } = mockContext({ sub: 'sa-1', role: 'USER' }, ['SUPER_ADMIN']);
    const guard = new AdminActorGuard(prisma, reflector);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.user?.role).toBe(Role.SUPER_ADMIN);
  });
});

describe('BETA-02B.1: MemberOnlyGuard blocks ADMIN and SUPER_ADMIN from personal member endpoints', () => {
  it('blocks ADMIN and SUPER_ADMIN with 403 and allows USER', async () => {
    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ role: Role.ADMIN })
          .mockResolvedValueOnce({ role: Role.SUPER_ADMIN })
          .mockResolvedValueOnce({ role: Role.USER }),
      },
    } as never;
    const noBypass = { getAllAndOverride: vi.fn().mockReturnValue(false) } as unknown as Reflector;
    const guard = new MemberOnlyGuard(prisma, noBypass);

    await expect(guard.canActivate(mockContext({ sub: 'a-1' }).context)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(mockContext({ sub: 'sa-1' }).context)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(mockContext({ sub: 'u-1' }).context)).resolves.toBe(true);
  });

  it('allows explicitly annotated shared endpoints (@AllowAdminAccess)', async () => {
    const prisma = { user: { findUnique: vi.fn() } } as never;
    const bypass = { getAllAndOverride: vi.fn().mockReturnValue(true) } as unknown as Reflector;
    const guard = new MemberOnlyGuard(prisma, bypass);
    await expect(guard.canActivate(mockContext({ sub: 'a-1' }).context)).resolves.toBe(true);
  });
});

describe('BETA-02B: AdminService.updateUserRole safeguards and atomic audit', () => {
  function makeService(users: Array<{ id: string; email: string; role: Role }>) {
    const store = new Map(users.map((u) => [u.id, { ...u, createdAt: new Date() }]));
    const logs: Array<Record<string, unknown>> = [];

    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => store.get(where.id) ?? null),
        count: vi.fn(async ({ where }: { where: { role: Role } }) =>
          [...store.values()].filter((u) => u.role === where.role).length,
        ),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: { role: Role } }) => {
          const cur = store.get(where.id)!;
          const next = { ...cur, role: data.role };
          store.set(where.id, next);
          return next;
        }),
      },
      adminAccessLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          logs.push(data);
          return data;
        }),
      },
    };

    const prisma = {
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as never;

    return { service: new AdminService(prisma), store, logs };
  }

  it('promotes USER to ADMIN and records atomic audit log without personal data', async () => {
    const { service, store, logs } = makeService([
      { id: 'sa-1', email: 'sa@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
      { id: 'u-1', email: 'user@fixtures.mk.invalid', role: Role.USER },
    ]);

    const res = await service.updateUserRole('sa-1', 'u-1', 'ADMIN', 'req-1');
    expect(res).toMatchObject({ id: 'u-1', role: Role.ADMIN, previousRole: Role.USER, changed: true });
    expect(store.get('u-1')?.role).toBe(Role.ADMIN);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorId: 'sa-1',
      targetUserId: 'u-1',
      resource: 'role_change',
      requestId: 'req-1',
      meta: {
        operation: 'PROMOTE_TO_ADMIN',
        mechanism: 'admin_api',
        previousRole: Role.USER,
        newRole: Role.ADMIN,
      },
    });
  });

  it('demotes ADMIN to USER and records atomic audit log', async () => {
    const { service, store, logs } = makeService([
      { id: 'sa-1', email: 'sa@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
      { id: 'a-1', email: 'admin@fixtures.mk.invalid', role: Role.ADMIN },
    ]);

    const res = await service.updateUserRole('sa-1', 'a-1', 'USER', 'req-2');
    expect(res).toMatchObject({ id: 'a-1', role: Role.USER, previousRole: Role.ADMIN, changed: true });
    expect(store.get('a-1')?.role).toBe(Role.USER);
    expect(logs[0]?.meta).toMatchObject({
      operation: 'DEMOTE_TO_USER',
      previousRole: Role.ADMIN,
      newRole: Role.USER,
    });
  });

  it('rejects self-change (self-demotion / self-elevation)', async () => {
    const { service } = makeService([
      { id: 'sa-1', email: 'sa@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
    ]);
    await expect(service.updateUserRole('sa-1', 'sa-1', 'USER', 'req-3')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects modifying a SUPER_ADMIN account and protects the last SUPER_ADMIN', async () => {
    const { service } = makeService([
      { id: 'sa-1', email: 'sa1@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
      { id: 'sa-2', email: 'sa2@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
    ]);
    await expect(service.updateUserRole('sa-1', 'sa-2', 'ADMIN', 'req-4')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects non-SUPER_ADMIN actor and unknown target with 403 / 404', async () => {
    const { service } = makeService([
      { id: 'a-1', email: 'admin@fixtures.mk.invalid', role: Role.ADMIN },
      { id: 'sa-1', email: 'sa@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
      { id: 'u-1', email: 'user@fixtures.mk.invalid', role: Role.USER },
    ]);
    await expect(service.updateUserRole('a-1', 'u-1', 'ADMIN', 'req-5')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.updateUserRole('sa-1', 'missing', 'ADMIN', 'req-6')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('BETA-02B: bootstrapFirstSuperAdmin', () => {
  function makeMockPrisma(users: Array<{ id: string; email: string; role: Role }>) {
    const byEmail = new Map(users.map((u) => [u.email, { ...u }]));
    const byId = new Map(users.map((u) => [u.id, byEmail.get(u.email)!]));
    const logs: Array<Record<string, unknown>> = [];

    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      user: {
        findUnique: vi.fn(async ({ where }: { where: { email: string } }) => byEmail.get(where.email) ?? null),
        findMany: vi.fn(async ({ where }: { where: { role: Role } }) =>
          [...byId.values()].filter((u) => u.role === where.role),
        ),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: { role: Role } }) => {
          const cur = byId.get(where.id)!;
          cur.role = data.role;
          return cur;
        }),
      },
      adminAccessLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          logs.push(data);
          return data;
        }),
      },
    };

    const prisma = {
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as never;

    return { prisma, byEmail, logs };
  }

  it('promotes the first SUPER_ADMIN, records bootstrap actor (not target), and is idempotent', async () => {
    const { prisma, byEmail, logs } = makeMockPrisma([
      { id: 'u-1', email: 'first.sa@fixtures.mk.invalid', role: Role.USER },
    ]);
    const input = {
      email: 'FIRST.SA@fixtures.mk.invalid',
      env: 'local',
      expectedDatabase: 'mk_journey_it',
      databaseUrl: 'postgresql://mk:pw@127.0.0.1:5433/mk_journey_it',
      requestId: 'boot-1',
    };

    const first = await bootstrapFirstSuperAdmin(prisma, input);
    expect(first).toMatchObject({
      status: 'promoted',
      userId: 'u-1',
      previousRole: Role.USER,
      newRole: Role.SUPER_ADMIN,
    });
    expect(byEmail.get('first.sa@fixtures.mk.invalid')?.role).toBe(Role.SUPER_ADMIN);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.actorId).toBe(BOOTSTRAP_ACTOR_ID);
    expect(logs[0]?.actorId).not.toBe('u-1');
    expect(logs[0]?.targetUserId).toBe('u-1');
    expect(logs[0]?.meta).toMatchObject({
      operation: 'BOOTSTRAP_SUPER_ADMIN',
      mechanism: 'bootstrap_script',
      previousRole: Role.USER,
      newRole: Role.SUPER_ADMIN,
      env: 'local',
    });

    const repeat = await bootstrapFirstSuperAdmin(prisma, input);
    expect(repeat).toEqual({
      status: 'already_super_admin',
      userId: 'u-1',
      email: 'first.sa@fixtures.mk.invalid',
    });
    expect(logs).toHaveLength(1);
  });

  it('refuses to bootstrap a second account once a SUPER_ADMIN already exists', async () => {
    const { prisma } = makeMockPrisma([
      { id: 'sa-1', email: 'first.sa@fixtures.mk.invalid', role: Role.SUPER_ADMIN },
      { id: 'u-2', email: 'second@fixtures.mk.invalid', role: Role.USER },
    ]);

    await expect(
      bootstrapFirstSuperAdmin(prisma, {
        email: 'second@fixtures.mk.invalid',
        env: 'staging',
        expectedDatabase: 'mk_beta',
        databaseUrl: 'postgresql://mk:pw@db.example:5432/mk_beta',
      }),
    ).rejects.toThrow(/SUPER_ADMIN_ALREADY_EXISTS/);
  });

  it('rejects database mismatch, invalid env, and missing account', async () => {
    const { prisma } = makeMockPrisma([]);

    await expect(
      bootstrapFirstSuperAdmin(prisma, {
        email: 'missing@fixtures.mk.invalid',
        env: 'local',
        expectedDatabase: 'mk_other',
        databaseUrl: 'postgresql://mk:pw@127.0.0.1:5433/mk_journey_it',
      }),
    ).rejects.toThrow(/DATABASE_MISMATCH/);

    await expect(
      bootstrapFirstSuperAdmin(prisma, {
        email: 'missing@fixtures.mk.invalid',
        env: 'unknown',
        expectedDatabase: 'mk_journey_it',
        databaseUrl: 'postgresql://mk:pw@127.0.0.1:5433/mk_journey_it',
      }),
    ).rejects.toThrow(/INVALID_BOOTSTRAP_ENV/);

    await expect(
      bootstrapFirstSuperAdmin(prisma, {
        email: 'missing@fixtures.mk.invalid',
        env: 'local',
        expectedDatabase: 'mk_journey_it',
        databaseUrl: 'postgresql://mk:pw@127.0.0.1:5433/mk_journey_it',
      }),
    ).rejects.toThrow(/ACCOUNT_NOT_FOUND/);
  });
});
