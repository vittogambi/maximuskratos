import type { INestApplication } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOOTSTRAP_ACTOR_ID, bootstrapFirstSuperAdmin } from '@mk/database';
import { bootApi } from './journey-http-app';

let app: INestApplication;
let prisma: PrismaClient;

function server() {
  return app.getHttpServer();
}

async function register(label: string) {
  const email = `mk.rbac.${label}.${Date.now()}.${Math.round(Math.random() * 1e5)}@fixtures.mk.invalid`;
  const res = await request(server())
    .post('/api/v1/auth/register')
    .send({ email, password: 'Recorrido2026' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { email, token: res.body.accessToken as string, userId: res.body.user.id as string };
}

beforeAll(async () => {
  app = await bootApi();
  prisma = new PrismaClient();
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

describe('BETA-02B: HTTP RBAC (USER / ADMIN / SUPER_ADMIN)', () => {
  it('enforces 401/403 matrix, immediate revocation, role safeguards, audit logs, and bootstrap idempotence', async () => {
    const member = await register('member');
    const admin = await register('admin');
    const superAdmin = await register('superadmin');
    const target = await register('target');

    // Clean any pre-existing SUPER_ADMIN in disposable test DB to test initial bootstrap cleanly
    await prisma.user.updateMany({ where: { role: Role.SUPER_ADMIN }, data: { role: Role.ADMIN } });

    // 14. Idempotent bootstrap of first SUPER_ADMIN
    const dbUrl = process.env.DATABASE_URL ?? '';
    const dbName = new URL(dbUrl).pathname.replace(/^\//, '');
    const boot1 = await bootstrapFirstSuperAdmin(prisma, {
      email: superAdmin.email,
      env: 'local',
      expectedDatabase: dbName,
      databaseUrl: dbUrl,
    });
    expect(boot1.status).toBe('promoted');
    const boot2 = await bootstrapFirstSuperAdmin(prisma, {
      email: superAdmin.email,
      env: 'local',
      expectedDatabase: dbName,
      databaseUrl: dbUrl,
    });
    expect(boot2.status).toBe('already_super_admin');

    // Bootstrap refuses a second account once a SUPER_ADMIN exists
    await expect(
      bootstrapFirstSuperAdmin(prisma, {
        email: admin.email,
        env: 'local',
        expectedDatabase: dbName,
        databaseUrl: dbUrl,
      }),
    ).rejects.toThrow(/SUPER_ADMIN_ALREADY_EXISTS/);

    const bootLog = await prisma.adminAccessLog.findFirst({
      where: { targetUserId: superAdmin.userId, resource: 'role_bootstrap' },
    });
    expect(bootLog?.actorId).toBe(BOOTSTRAP_ACTOR_ID);

    // Promote admin via SUPER_ADMIN API (7. Valid promotion USER -> ADMIN)
    // Note: superAdmin.token still has JWT role 'USER'; DB-backed guard must accept it!
    const promote = await request(server())
      .patch(`/api/v1/admin/users/${admin.userId}/role`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ role: 'ADMIN' });
    expect(promote.status, JSON.stringify(promote.body)).toBe(200);
    expect(promote.body).toMatchObject({ id: admin.userId, role: 'ADMIN', previousRole: 'USER', changed: true });

    // 2. Unauthenticated -> 401
    expect((await request(server()).get('/api/v1/admin/users')).status).toBe(401);
    expect((await request(server()).get('/api/v1/admin/operators')).status).toBe(401);

    // 1. USER -> 403 on all admin routes
    for (const path of ['/api/v1/admin/users', '/api/v1/admin/stats', '/api/v1/admin/leads', '/api/v1/admin/plans', '/api/v1/admin/operators']) {
      const res = await request(server()).get(path).set('Authorization', `Bearer ${member.token}`);
      expect(res.status, path).toBe(403);
    }

    // 3. ADMIN queries authorized resources
    for (const path of ['/api/v1/admin/users', '/api/v1/admin/stats', '/api/v1/admin/leads', '/api/v1/admin/plans']) {
      const res = await request(server()).get(path).set('Authorization', `Bearer ${admin.token}`);
      expect(res.status, path).toBe(200);
    }

    // 3b. ADMIN and SUPER_ADMIN cannot invoke personal member-only endpoints directly
    for (const personalPath of [
      '/api/v1/journey/dashboard',
      '/api/v1/diagnostic/state',
      '/api/v1/ikigai/sessions',
      '/api/v1/notifications',
    ]) {
      expect(
        (await request(server()).get(personalPath).set('Authorization', `Bearer ${admin.token}`)).status,
        `ADMIN on ${personalPath}`,
      ).toBe(403);
      expect(
        (await request(server()).get(personalPath).set('Authorization', `Bearer ${superAdmin.token}`)).status,
        `SUPER_ADMIN on ${personalPath}`,
      ).toBe(403);
    }

    // 3c. BETA-03 operational endpoints: stats, server pagination/search, read-only projections, notes, password reset
    const statsRes = await request(server())
      .get('/api/v1/admin/stats')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.timezone).toBe('America/Santiago');
    expect(typeof statsRes.body.members.total).toBe('number');

    const pagedUsers = await request(server())
      .get(`/api/v1/admin/users?q=${encodeURIComponent(member.email)}&page=1&pageSize=10`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(pagedUsers.status).toBe(200);
    expect(pagedUsers.body.items).toHaveLength(1);
    expect(pagedUsers.body.items[0].email).toBe(member.email);
    expect(pagedUsers.body.total).toBe(1);

    // Read-only projections NEVER create weeks or occurrences
    const realizationsBefore = await prisma.lifeWeekRealization.count({ where: { userId: member.userId } });
    const occurrencesBefore = await prisma.lifeOccurrence.count({ where: { activity: { userId: member.userId } } });

    const overviewRes = await request(server())
      .get(`/api/v1/admin/users/${member.userId}/overview`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.account.email).toBe(member.email);

    const lifeRes = await request(server())
      .get(`/api/v1/admin/users/${member.userId}/life?weekStart=2026-12-21`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(lifeRes.status).toBe(200);
    expect(lifeRes.body.week.applied).toBe(false);

    const plansRes = await request(server())
      .get(`/api/v1/admin/users/${member.userId}/plans`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(plansRes.status).toBe(200);

    const timelineRes = await request(server())
      .get(`/api/v1/admin/users/${member.userId}/timeline`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(timelineRes.status).toBe(200);
    expect(timelineRes.body.items.length).toBeGreaterThanOrEqual(1);

    expect(await prisma.lifeWeekRealization.count({ where: { userId: member.userId } })).toBe(realizationsBefore);
    expect(await prisma.lifeOccurrence.count({ where: { activity: { userId: member.userId } } })).toBe(occurrencesBefore);

    // Internal notes: ADMIN creates & reads; USER gets 403; note body never copied to AdminAccessLog
    const secretNote = 'Seguimiento interno BETA-03D confidencial';
    const noteCreate = await request(server())
      .post(`/api/v1/admin/users/${member.userId}/notes`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ body: secretNote });
    expect(noteCreate.status, JSON.stringify(noteCreate.body)).toBe(201);
    expect(noteCreate.body.body).toBe(secretNote);

    const noteList = await request(server())
      .get(`/api/v1/admin/users/${member.userId}/notes`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(noteList.status).toBe(200);
    expect(noteList.body.items[0].body).toBe(secretNote);

    const memberTryNotes = await request(server())
      .get(`/api/v1/admin/users/${member.userId}/notes`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberTryNotes.status).toBe(403);

    const noteAudit = await prisma.adminAccessLog.findFirst({
      where: { targetUserId: member.userId, resource: 'member_note_create' },
    });
    expect(noteAudit).toBeTruthy();
    expect(JSON.stringify(noteAudit)).not.toContain(secretNote);

    // Password reset: fixture protected (never sends real email), no token leak, cooldown enforced, operator blocked
    const resetOp = await request(server())
      .post(`/api/v1/admin/users/${superAdmin.userId}/password-reset`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(resetOp.status).toBe(403);

    const reset1 = await request(server())
      .post(`/api/v1/admin/users/${member.userId}/password-reset`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(reset1.status, JSON.stringify(reset1.body)).toBe(201);
    expect(reset1.body.status).toBe('fixture_skipped');
    expect(JSON.stringify(reset1.body)).not.toContain('token=');

    const resetCooldown = await request(server())
      .post(`/api/v1/admin/users/${member.userId}/password-reset`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(resetCooldown.status).toBe(429);

    // 4. ADMIN receives 403 on restricted commercial/catalog writes
    expect(
      (
        await request(server())
          .patch('/api/v1/admin/billing-settings')
          .set('Authorization', `Bearer ${admin.token}`)
          .send({ trialDays: 30 })
      ).status,
    ).toBe(403);

    // 5. ADMIN receives 403 on role management, audit-logs, system & alert reconstruct
    for (const superOnlyPath of [
      '/api/v1/admin/operators',
      '/api/v1/admin/operators/candidates',
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/system',
    ]) {
      expect(
        (await request(server()).get(superOnlyPath).set('Authorization', `Bearer ${admin.token}`)).status,
        `ADMIN on ${superOnlyPath}`,
      ).toBe(403);
    }
    expect(
      (
        await request(server())
          .patch(`/api/v1/admin/users/${target.userId}/role`)
          .set('Authorization', `Bearer ${admin.token}`)
          .send({ role: 'ADMIN' })
      ).status,
    ).toBe(403);

    // 6. SUPER_ADMIN accesses operator listing, candidates, audit-logs (whitelisted), system (no secrets), & billing settings
    const ops = await request(server())
      .get('/api/v1/admin/operators')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(ops.status).toBe(200);
    expect(ops.body.some((o: { id: string; role: string }) => o.id === superAdmin.userId && o.role === 'SUPER_ADMIN')).toBe(true);

    const candidatesRes = await request(server())
      .get(`/api/v1/admin/operators/candidates?q=${encodeURIComponent(target.email)}`)
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(candidatesRes.status).toBe(200);
    expect(candidatesRes.body.items.some((c: { id: string }) => c.id === target.userId)).toBe(true);

    const auditRes = await request(server())
      .get('/api/v1/admin/audit-logs?resource=role_change&page=1&pageSize=10')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.items[0].actionLabel).toBe('Concedió acceso administrativo');
    expect(JSON.stringify(auditRes.body)).not.toContain(secretNote);

    const sysRes = await request(server())
      .get('/api/v1/admin/system')
      .set('Authorization', `Bearer ${superAdmin.token}`);
    expect(sysRes.status).toBe(200);
    expect(sysRes.body.services.some((s: { id: string; state: string }) => s.id === 'database' && s.state === 'OPERATIVO')).toBe(true);
    expect(JSON.stringify(sysRes.body)).not.toContain('test-access-secret');

    const billingRes = await request(server())
      .patch('/api/v1/admin/billing-settings')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ trialDays: 30 });
    expect(billingRes.status).toBe(200);

    // 10. Reject self-change & 11. Reject invalid role / SUPER_ADMIN assignment
    expect(
      (
        await request(server())
          .patch(`/api/v1/admin/users/${superAdmin.userId}/role`)
          .set('Authorization', `Bearer ${superAdmin.token}`)
          .send({ role: 'USER' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(server())
          .patch(`/api/v1/admin/users/${target.userId}/role`)
          .set('Authorization', `Bearer ${superAdmin.token}`)
          .send({ role: 'SUPER_ADMIN' })
      ).status,
    ).toBe(400);

    // 8. Valid demotion ADMIN -> USER & 9. Immediate revocation using the SAME JWT
    const demote = await request(server())
      .patch(`/api/v1/admin/users/${admin.userId}/role`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ role: 'USER' });
    expect(demote.status).toBe(200);
    expect(demote.body).toMatchObject({ id: admin.userId, role: 'USER', previousRole: 'ADMIN', changed: true });

    const afterDemote = await request(server())
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(afterDemote.status).toBe(403);

    // 13. Audit log recorded both promote & demote
    const roleLogs = await prisma.adminAccessLog.findMany({
      where: { targetUserId: admin.userId, resource: 'role_change' },
      orderBy: { createdAt: 'asc' },
    });
    expect(roleLogs.length).toBeGreaterThanOrEqual(2);

    // 15. Login & /auth/me reflect live SUPER_ADMIN role
    const loginRes = await request(server())
      .post('/api/v1/auth/login')
      .send({ email: superAdmin.email, password: 'Recorrido2026' });
    expect(loginRes.status).toBe(201);
    expect(loginRes.body.user.role).toBe('SUPER_ADMIN');
    const meRes = await request(server())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.role).toBe('SUPER_ADMIN');
  });

  it('serializes concurrent bootstrap attempts so only one SUPER_ADMIN can be bootstrapped', async () => {
    const a = await register('conc-a');
    const b = await register('conc-b');
    await prisma.user.updateMany({ where: { role: Role.SUPER_ADMIN }, data: { role: Role.ADMIN } });

    const dbUrl = process.env.DATABASE_URL ?? '';
    const dbName = new URL(dbUrl).pathname.replace(/^\//, '');

    const results = await Promise.allSettled([
      bootstrapFirstSuperAdmin(prisma, { email: a.email, env: 'local', expectedDatabase: dbName, databaseUrl: dbUrl }),
      bootstrapFirstSuperAdmin(prisma, { email: b.email, env: 'local', expectedDatabase: dbName, databaseUrl: dbUrl }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(await prisma.user.count({ where: { role: Role.SUPER_ADMIN } })).toBe(1);
  });
});
