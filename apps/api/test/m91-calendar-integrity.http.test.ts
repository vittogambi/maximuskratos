import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApi } from './journey-http-app';

process.env.MK_CLOCK_DAY = '2026-11-23';
const clock = { today() { return process.env.MK_CLOCK_DAY ?? '2026-11-23'; } };
let app: INestApplication;
let prisma: PrismaClient;

function server() { return app.getHttpServer(); }

async function call(token: string, method: 'get' | 'put' | 'post', urlPath: string, body?: unknown) {
  const req = request(server())[method](`/api/v1${urlPath}`).set('Connection', 'close').set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body);
}

async function createAccount(label: string) {
  const email = `mk.m91.${label}.${Date.now()}.${Math.round(Math.random() * 1e5)}@fixtures.mk.invalid`;
  const res = await request(server()).post('/api/v1/auth/register').set('Connection', 'close').send({ email, password: 'Recorrido2026' });
  expect(res.status).toBe(201);
  return { token: res.body.accessToken as string, userId: res.body.user.id as string, email };
}

async function confirmBaseWeek(token: string, weekStart: string, extra: Record<string, unknown> = {}, confirmExtra: Record<string, unknown> = {}) {
  const put = await call(token, 'put', '/journey/week-plans/draft', {
    weekStart,
    expectedRevision: 0,
    commitments: [
      { id: 'c-work', kind: 'WORK', label: 'Trabajo', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '09:00', end: '17:00' } },
    ],
    rest: { status: 'ANSWERED', windows: [{ id: 'r-1', days: [1, 2, 3, 4, 5, 6, 7], sleep: '23:00', wake: '07:00', spansNextDay: true }] },
    ...extra,
  });
  expect(put.status).toBe(200);
  const cmdKey = `m91-${weekStart}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const conf = await call(token, 'post', '/journey/week-plans/draft/confirm', {
    expectedRevision: put.body.draft.revision,
    commandKey: cmdKey,
    reviewOn: '2026-11-29',
    reviewTime: '19:00',
    reviewDurationMin: 20,
    ...confirmExtra,
  });
  expect(conf.status).toBe(200);
  return { cmdKey, confirmBody: conf.body };
}

beforeAll(async () => {
  app = await bootApi({ clock });
  prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
}, 60_000);

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

describe('M9.1 Calendar Contractual Integrity & Adversarial HTTP Suite', () => {
  it('1. Persists SKIP and OVERRIDE exceptions, preserves valid exceptions on pattern change, and stores EDIT snapshots', async () => {
    process.env.MK_CLOCK_DAY = '2026-11-23';
    const { token, userId } = await createAccount('exceptions');
    await confirmBaseWeek(token, '2026-11-23');

    const w0 = await call(token, 'get', '/journey/week-plans/weeks/2026-11-23');
    expect(w0.status).toBe(200);
    const rev0 = w0.body.organization.revision as number;

    // Apply single-day OVERRIDE on Monday (1) and SKIP on Friday (5)
    const edit1 = await call(token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: rev0,
      commitments: [
        {
          id: 'c-work',
          kind: 'WORK',
          label: 'Trabajo',
          days: [1, 2, 3, 4, 5],
          time: { kind: 'AT', start: '09:00', end: '17:00' },
          exceptions: [
            { day: 1, kind: 'OVERRIDE', label: 'Trabajo corto lunes', time: { kind: 'AT', start: '10:00', end: '14:00' } },
            { day: 5, kind: 'SKIP' },
          ],
        },
      ],
    });
    expect(edit1.status).toBe(200);
    expect(edit1.body.organization.revision).toBe(rev0 + 1);

    // Reload fresh from Postgres
    const reloaded = await call(token, 'get', '/journey/week-plans/weeks/2026-11-23');
    const cReload = reloaded.body.organization.payload.commitments[0];
    expect(cReload.id).toBe('c-work');
    expect(cReload.exceptions).toEqual([
      { day: 1, kind: 'OVERRIDE', label: 'Trabajo corto lunes', time: { kind: 'AT', start: '10:00', end: '14:00' } },
      { day: 5, kind: 'SKIP' },
    ]);

    // Update weekly pattern time while preserving Monday OVERRIDE exception
    const edit2 = await call(token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: edit1.body.organization.revision,
      commitments: [
        {
          id: 'c-work',
          kind: 'WORK',
          label: 'Trabajo',
          days: [1, 2, 3, 4],
          time: { kind: 'AT', start: '08:30', end: '16:30' },
          exceptions: [
            { day: 1, kind: 'OVERRIDE', label: 'Trabajo corto lunes', time: { kind: 'AT', start: '10:00', end: '14:00' } },
          ],
        },
      ],
    });
    expect(edit2.status).toBe(200);
    expect(edit2.body.organization.payload.commitments[0].exceptions).toHaveLength(1);

    // Verify Postgres WeekPlanSnapshot audit trail recorded EDIT snapshots
    const snaps = await prisma.weekPlanSnapshot.findMany({ where: { userId, weekStart: '2026-11-23', reason: 'EDIT' } });
    expect(snaps.length).toBeGreaterThanOrEqual(2);
  });

  it('2. Reschedules pending & recorded actions without mutating plan contract or records, and invalidates obsolete reminders', async () => {
    process.env.MK_CLOCK_DAY = '2026-11-23';
    const { token, userId } = await createAccount('reschedule-reminders');
    await confirmBaseWeek(
      token,
      '2026-11-23',
      {
        focus: { area: 'REST_BODY', note: 'Caminar con constancia' },
        result: { outcome: 'Caminar 3 veces esta semana', recognition: 'Más energía', recognitionUnsure: false },
        actions: {
          newActions: [
            {
              key: 'a-walk',
              title: 'Caminar 30 minutos',
              doneWhen: '30 minutos seguidos fuera de casa',
              frequency: { kind: 'WEEKLY', occasionsPerWeek: 3 },
              minutesPerOccasion: 30,
              placements: [
                { id: 'pl-1', day: 1, time: { kind: 'AT', start: '18:00' } },
                { id: 'pl-2', day: 3, time: { kind: 'AT', start: '18:00' } },
              ],
            },
          ],
          references: [],
        },
      },
      { territory: 'SALUD_FISICA' },
    );

    const week0 = await call(token, 'get', '/journey/week-plans/weeks/2026-11-23');
    const actionMeta = week0.body.catalog.available[0];
    expect(actionMeta).toBeDefined();
    const actionId = actionMeta.actionId as string;

    // Initial inbox should emit SCHEDULED_ACTION_TODAY at 18:00
    const inbox1 = await call(token, 'get', '/notifications');
    expect(inbox1.status).toBe(200);
    const notif1 = inbox1.body.items.find((i: { kind: string }) => i.kind === 'SCHEDULED_ACTION_TODAY');
    expect(notif1).toBeDefined();
    expect(notif1.dedupKey).toContain(':18:00');

    // Reading notification MUST NOT complete the action
    const readRes = await call(token, 'post', `/notifications/${notif1.id}/read`, {});
    expect(readRes.status).toBe(201);
    const calAfterRead = await call(token, 'get', '/journey/calendar');
    expect(calAfterRead.body.records.filter((r: { actionId: string; status: string }) => r.actionId === actionId && r.status === 'DONE')).toHaveLength(0);

    // Reschedule pending action placement from 18:00 to 19:30 via references
    const moveRes = await call(token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: week0.body.organization.revision,
      actions: {
        references: [
          {
            actionId,
            placements: [
              { id: 'pl-1', day: 1, time: { kind: 'AT', start: '19:30' } },
              { id: 'pl-2', day: 3, time: { kind: 'AT', start: '18:00' } },
            ],
          },
        ],
      },
    });
    expect(moveRes.status).toBe(200);

    // Inbox re-sync invalidates the old 18:00 item (EXPIRED) and delivers the new 19:30 item without duplicates
    const inbox2 = await call(token, 'get', '/notifications');
    const activeSched = inbox2.body.items.filter((i: { kind: string }) => i.kind === 'SCHEDULED_ACTION_TODAY');
    expect(activeSched).toHaveLength(1);
    expect(activeSched[0].dedupKey).toContain(':19:30');
    const expiredOld = await prisma.notificationItem.findFirst({ where: { userId, dedupKey: notif1.dedupKey } });
    expect(expiredOld?.status).toBe('EXPIRED');

    // Mark action DONE today -> reminder expires and never reappears
    const markRes = await call(token, 'post', '/journey/records', {
      actionId,
      day: '2026-11-23',
      status: 'DONE',
      expectedRevision: null,
    });
    expect([200, 201]).toContain(markRes.status);

    const inbox3 = await call(token, 'get', '/notifications');
    expect(inbox3.body.items.filter((i: { kind: string }) => i.kind === 'SCHEDULED_ACTION_TODAY')).toHaveLength(0);

    // Moving placement of an already-recorded DONE action does NOT delete or duplicate its ActionRecord
    const moveAfterDone = await call(token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: moveRes.body.organization.revision,
      actions: {
        references: [
          {
            actionId,
            placements: [
              { id: 'pl-1', day: 1, time: { kind: 'AT', start: '20:00' } },
              { id: 'pl-2', day: 3, time: { kind: 'AT', start: '18:00' } },
            ],
          },
        ],
      },
    });
    expect(moveAfterDone.status).toBe(200);
    const dbRecords = await prisma.actionRecord.findMany({ where: { actionId, day: '2026-11-23' } });
    expect(dbRecords).toHaveLength(1);
    expect(dbRecords[0]!.status).toBe('DONE');
  });

  it('3. Enforces concurrency (409), idempotency, cross-user isolation, legacy pre-M9 payload compatibility, and historical week immutability', async () => {
    process.env.MK_CLOCK_DAY = '2026-11-23';
    const userA = await createAccount('userA');
    const userB = await createAccount('userB');
    const { cmdKey } = await confirmBaseWeek(userA.token, '2026-11-23');

    // Idempotent confirm replay with same commandKey does not create duplicate week or fail
    const replay = await call(userA.token, 'post', '/journey/week-plans/draft/confirm', {
      expectedRevision: 1,
      commandKey: cmdKey,
      reviewOn: '2026-11-29',
    });
    expect(replay.status).toBe(200);
    expect(replay.body.repeated).toBe(true);

    // Cross-user isolation: User B sees no organization for User A's week and cannot edit it
    const bWeek = await call(userB.token, 'get', '/journey/week-plans/weeks/2026-11-23');
    expect(bWeek.status).toBe(200);
    expect(bWeek.body.organization).toBeNull();
    const bEdit = await call(userB.token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: 1,
      commitments: [],
    });
    expect(bEdit.status).toBe(404);

    // Concurrency: stale expectedRevision returns 409 STALE_WEEK_PLAN with currentRevision
    const aWeek = await call(userA.token, 'get', '/journey/week-plans/weeks/2026-11-23');
    const rev = aWeek.body.organization.revision as number;
    const stale = await call(userA.token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: rev - 1,
      commitments: [],
    });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('STALE_WEEK_PLAN');
    expect(stale.body.currentRevision).toBe(rev);

    // Legacy pre-M9 payload compatibility (no `exceptions` field in JSONB) loads & edits cleanly
    expect(aWeek.body.organization.payload.commitments[0].exceptions).toBeUndefined();
    const delPattern = await call(userA.token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: rev,
      commitments: [],
    });
    expect(delPattern.status).toBe(200);
    expect(delPattern.body.organization.payload.commitments).toEqual([]);

    // Historical week immutability: advance clock to next week (2026-11-30) -> mutating 2026-11-23 fails with 409 WEEK_PASSED
    process.env.MK_CLOCK_DAY = '2026-11-30';
    const histEdit = await call(userA.token, 'put', '/journey/week-plans/weeks/2026-11-23/organization', {
      expectedRevision: delPattern.body.organization.revision,
      commitments: [],
    });
    expect(histEdit.status).toBe(409);
    expect(histEdit.body.code).toBe('WEEK_PASSED');
    process.env.MK_CLOCK_DAY = '2026-11-23';
  });
});
