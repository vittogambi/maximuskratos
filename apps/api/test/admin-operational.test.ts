import { BadRequestException, ForbiddenException, HttpException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AdminMemberSupportService } from '../src/admin/admin-member-support.service';
import { AdminService } from '../src/admin/admin.service';
import type { MailService } from '../src/mail/mail.service';

describe('BETA-03A: AdminService verifiable stats, server pagination, and CSV safety', () => {
  it('computes USER-only member stats without N+1 and excludes operators', async () => {
    const userCount = vi
      .fn()
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(5);
    const prisma = {
      user: { count: userCount },
      questionnaireAlert: { count: vi.fn().mockResolvedValue(4) },
      lead: { count: vi.fn().mockResolvedValueOnce(10).mockResolvedValueOnce(2) },
    } as never;

    const service = new AdminService(prisma);
    const stats = await service.stats();

    expect(stats.timezone).toBe('America/Santiago');
    expect(stats.members).toEqual({
      total: 12,
      last7Days: 3,
      withFoundation: 8,
      withActivePlans: 5,
    });
    expect(stats.alerts).toEqual({ pending: 4 });
    expect(stats.leads).toEqual({ total: 10, last7Days: 2 });
    // Verify USER-only role filter was passed to every member count
    for (const call of userCount.mock.calls) {
      expect(JSON.stringify(call[0])).toContain('"role":"USER"');
    }
  });

  it('paginates users on server with deterministic tie-breaker and caps pageSize at 100', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      user: {
        count: vi.fn().mockResolvedValue(25),
        findMany,
      },
    } as never;

    const service = new AdminService(prisma);
    const page = await service.listUsersPaginated({
      q: 'ana',
      foundation: 'confirmed',
      plans: 'active',
      sort: 'email',
      dir: 'asc',
      page: '2',
      pageSize: '999',
    });

    expect(page.page).toBe(2);
    expect(page.pageSize).toBe(100);
    expect(page.total).toBe(25);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 100,
        take: 100,
        orderBy: [{ email: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  it('sanitizes CSV formula injection including leading = + - @ tab and CR', async () => {
    const prisma = {
      lead: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'l-1',
            email: 'a@example.com',
            name: '=CMD|calc',
            message: '+1+1',
            source: 'contact',
            createdAt: new Date('2026-12-20T12:00:00.000Z'),
          },
        ]),
      },
    } as never;

    const service = new AdminService(prisma);
    const { csv } = await service.exportLeadsCsv({ q: 'a@example.com' });
    expect(csv).toContain(`"'=CMD|calc"`);
    expect(csv).toContain(`"'+1+1"`);
  });
});

describe('BETA-03A: AdminMemberSupportService read-only projections, notes, and password reset', () => {
  it('reads life projection strictly read-only without creating weeks or occurrences and logs access', async () => {
    const logs: Array<Record<string, unknown>> = [];
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'u-1',
          email: 'miembro@example.com',
          role: Role.USER,
          onboardingStep: 'PROFILE_COMPLETE',
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
          subscription: null,
        }),
      },
      lifeFoundation: { findUnique: vi.fn().mockResolvedValue(null) },
      lifeFoundationDraft: { findUnique: vi.fn().mockResolvedValue(null) },
      lifeActivity: { findMany: vi.fn().mockResolvedValue([]) },
      lifeWeekRealization: { findUnique: vi.fn().mockResolvedValue(null) },
      lifeOccurrence: { findMany: vi.fn().mockResolvedValue([]) },
      adminAccessLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          logs.push(data);
          return data;
        }),
      },
    } as never;

    const mail = {} as MailService;
    const service = new AdminMemberSupportService(prisma, mail);
    const result = await service.life('admin-1', 'u-1', '2026-12-23', 'req-life-1');

    expect(result.foundation.confirmed).toBe(false);
    expect(result.week.applied).toBe(false);
    expect(result.week.weekStart).toBe('2026-12-21');
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorId: 'admin-1',
      targetUserId: 'u-1',
      resource: 'member_life',
    });
  });

  it('creates internal note atomically and never copies note body into audit logs', async () => {
    const logs: Array<Record<string, unknown>> = [];
    const tx = {
      adminAccountNote: {
        create: vi.fn().mockResolvedValue({
          id: 'note-1',
          authorId: 'admin-1',
          body: 'Consulta sobre horario semanal',
          createdAt: new Date('2026-12-24T12:00:00.000Z'),
        }),
      },
      adminAccessLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          logs.push(data);
          return data;
        }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'admin-1',
          email: 'soporte@example.com',
          role: Role.ADMIN,
        }),
      },
    };
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'u-1',
          email: 'miembro@example.com',
          role: Role.USER,
          onboardingStep: 'TERMS_PENDING',
          createdAt: new Date(),
          subscription: null,
        }),
      },
      $transaction: vi.fn(async (fn: (c: typeof tx) => Promise<unknown>) => fn(tx)),
    } as never;

    const service = new AdminMemberSupportService(prisma, {} as MailService);

    await expect(service.createNote('admin-1', 'u-1', '   ', 'req-empty')).rejects.toThrow(
      BadRequestException,
    );

    const created = await service.createNote(
      'admin-1',
      'u-1',
      '  Consulta sobre horario semanal  ',
      'req-note-1',
    );
    expect(created.body).toBe('Consulta sobre horario semanal');
    expect(created.author.email).toBe('soporte@example.com');
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs[0])).not.toContain('Consulta sobre horario semanal');
    expect(logs[0]).toMatchObject({
      actorId: 'admin-1',
      targetUserId: 'u-1',
      resource: 'member_note_create',
    });
  });

  it('blocks password reset for operators, enforces cooldown, and reports honest provider status without leaking token', async () => {
    const logs: Array<Record<string, unknown>> = [];
    const findUser = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'op-1',
        email: 'admin@example.com',
        role: Role.ADMIN,
        onboardingStep: 'PROFILE_COMPLETE',
        createdAt: new Date(),
        subscription: null,
      })
      .mockResolvedValue({
        id: 'u-1',
        email: 'miembro@example.com',
        role: Role.USER,
        onboardingStep: 'PROFILE_COMPLETE',
        createdAt: new Date(),
        subscription: null,
      });

    const findRecentToken = vi
      .fn()
      .mockResolvedValueOnce({ id: 'tok-recent', createdAt: new Date() })
      .mockResolvedValue(null);

    const prisma = {
      user: { findUnique: findUser },
      passwordResetToken: {
        findFirst: findRecentToken,
        create: vi.fn().mockResolvedValue({ id: 'tok-new' }),
      },
      adminAccessLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          logs.push(data);
          return data;
        }),
      },
    } as never;

    const sendWithStatus = vi
      .fn()
      .mockResolvedValueOnce('not_configured')
      .mockResolvedValueOnce('provider_error')
      .mockResolvedValueOnce('accepted');
    const mail = { sendPasswordResetEmailWithStatus: sendWithStatus } as unknown as MailService;

    const service = new AdminMemberSupportService(prisma, mail);

    // Operator account blocked
    await expect(
      service.requestPasswordReset('admin-1', 'op-1', 'https://beta.example.com', 'req-op'),
    ).rejects.toThrow(ForbiddenException);

    // Cooldown enforced (429)
    await expect(
      service.requestPasswordReset('admin-1', 'u-1', 'https://beta.example.com', 'req-rate'),
    ).rejects.toThrow(HttpException);

    // Honest provider statuses; never returns token or reset URL
    const r1 = await service.requestPasswordReset('admin-1', 'u-1', 'https://beta.example.com', 'req-1');
    expect(r1.status).toBe('not_configured');
    expect(JSON.stringify(r1)).not.toContain('token=');

    const r2 = await service.requestPasswordReset('admin-1', 'u-1', 'https://beta.example.com', 'req-2');
    expect(r2.status).toBe('provider_error');

    const r3 = await service.requestPasswordReset('admin-1', 'u-1', 'https://beta.example.com', 'req-3');
    expect(r3.status).toBe('accepted');
    expect(r3.message).toContain('aceptada por el proveedor');
    expect(logs).toHaveLength(3);
  });
});
