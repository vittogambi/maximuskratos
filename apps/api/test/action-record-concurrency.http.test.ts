import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaClient } from '@mk/database';
import { bootApi } from './journey-http-app';

let app: INestApplication;
let prisma: PrismaClient;

beforeAll(async () => {
  app = await bootApi({ clock: { today: () => '2026-10-14' } });
  prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
}, 60_000);

afterAll(async () => {
  await prisma?.$disconnect();
  await app?.close();
});

async function call(
  token: string | null,
  method: 'get' | 'post',
  path: string,
  body?: Record<string, unknown>,
) {
  let req = request(app.getHttpServer())[method](`/api/v1${path}`);
  if (token) req = req.set('Authorization', `Bearer ${token}`);
  if (body) req = req.send(body);
  return req;
}

async function registerUser(tag: string) {
  const email = `${tag}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}@fixtures.mk.invalid`;
  const res = await call(null, 'post', '/auth/register', { email, password: 'Concurrency2026!' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { token: res.body.accessToken as string, userId: res.body.user.id as string };
}

describe('action-record optimistic concurrency (expectedRevision)', () => {
  it('enforces atomic create (null), atomic update (number), preserves notes, keeps legacy compat, and isolates foreign users', async () => {
    const owner = await registerUser('conc-owner');
    const plan = await prisma.personalPlan.create({
      data: {
        userId: owner.userId,
        territory: 'MENTALIDAD',
        title: 'Plan de concurrencia',
        outcome: 'Sostener registro confiable',
        status: 'ACTIVE',
        stage: 'ACTIVE',
        isFocus: true,
        actions: {
          create: {
            title: 'Registrar bloque matutino',
            doneWhen: 'Antes de las 10:00',
            weekday: null,
            occasionsPerWeek: 5,
            active: true,
          },
        },
      },
      include: { actions: true },
    });
    const actionId = plan.actions[0].id;
    const day = '2026-10-14';
    const otherDay = '2026-10-13';

    // 1. Two simultaneous creates with expectedRevision: null -> strictly ONE succeeds (201), ONE conflicts (409 STALE_RECORD)
    const [c1, c2] = await Promise.all([
      call(owner.token, 'post', '/journey/records', {
        actionId,
        day,
        status: 'DONE',
        note: 'Nota inicial A',
        resultNote: 'Resultado observado A',
        expectedRevision: null,
      }),
      call(owner.token, 'post', '/journey/records', {
        actionId,
        day,
        status: 'DONE',
        note: 'Nota inicial B',
        resultNote: 'Resultado observado B',
        expectedRevision: null,
      }),
    ]);
    expect([c1.status, c2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const createWinner = c1.status === 201 ? c1 : c2;
    const createLoser = c1.status === 409 ? c1 : c2;
    expect(createWinner.body.revision).toBe(0);
    expect(createLoser.body.code).toBe('STALE_RECORD');

    // 2. Two simultaneous updates with same expectedRevision: 0 -> strictly ONE wins (rev 1), ONE conflicts (409)
    const [u1, u2] = await Promise.all([
      call(owner.token, 'post', '/journey/records', {
        actionId,
        day,
        status: 'PENDING',
        expectedRevision: 0,
      }),
      call(owner.token, 'post', '/journey/records', {
        actionId,
        day,
        status: 'SKIPPED',
        expectedRevision: 0,
      }),
    ]);
    expect([u1.status, u2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const updateWinner = u1.status === 201 ? u1 : u2;
    const updateLoser = u1.status === 409 ? u1 : u2;
    expect(updateWinner.body.revision).toBe(1);
    expect(updateLoser.body.code).toBe('STALE_RECORD');

    // 3. Notes & resultNote preserved untouched when omitted on status-only write
    expect(updateWinner.body.note).toBe(createWinner.body.note);
    expect(updateWinner.body.resultNote).toBe(createWinner.body.resultNote);

    // 4. Undo with stale revision after a newer note edit in Tab B fails with 409 & preserves Tab B state
    const tabBEdit = await call(owner.token, 'post', '/journey/records', {
      actionId,
      day,
      status: 'DONE',
      note: 'Nota editada en pestaña B',
      expectedRevision: 1,
    });
    expect(tabBEdit.status).toBe(201);
    expect(tabBEdit.body.revision).toBe(2);

    const tabAStaleUndo = await call(owner.token, 'post', '/journey/records', {
      actionId,
      day,
      status: 'PENDING',
      expectedRevision: 1,
    });
    expect(tabAStaleUndo.status).toBe(409);
    expect(tabAStaleUndo.body.code).toBe('STALE_RECORD');
    expect(tabAStaleUndo.body.revision).toBe(2);

    // 5. Numeric expectedRevision on a non-existent row fails with 409
    const ghostRes = await call(owner.token, 'post', '/journey/records', {
      actionId,
      day: otherDay,
      status: 'DONE',
      expectedRevision: 4,
    });
    expect(ghostRes.status).toBe(409);
    expect(ghostRes.body.code).toBe('STALE_RECORD');

    // 6. Legacy client omitting expectedRevision remains compatible & preserves notes
    const legacy = await call(owner.token, 'post', '/journey/records', {
      actionId,
      day,
      status: 'DONE',
    });
    expect(legacy.status).toBe(201);
    expect(legacy.body.revision).toBe(3);
    expect(legacy.body.note).toBe('Nota editada en pestaña B');

    // 7. Foreign user gets 403 Forbidden without leaking revision or notes
    const outsider = await registerUser('conc-outsider');
    const foreignRes = await call(outsider.token, 'post', '/journey/records', {
      actionId,
      day,
      status: 'PENDING',
      expectedRevision: 3,
    });
    expect(foreignRes.status).toBe(403);
    expect(foreignRes.body.revision).toBeUndefined();

    // 8. Final DB truth verification
    const finalRow = await prisma.actionRecord.findUniqueOrThrow({
      where: { actionId_day_occurrenceKey: { actionId, day, occurrenceKey: 'default' } },
    });
    expect(finalRow.revision).toBe(3);
    expect(finalRow.status).toBe('DONE');
    expect(finalRow.note).toBe('Nota editada en pestaña B');
  });
});
