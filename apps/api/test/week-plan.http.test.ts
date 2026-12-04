import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApi } from './journey-http-app';
import { activatePlanBody } from './plan-activation-body';

process.env.MK_CLOCK_DAY = '2026-11-11';
const clock = { today() { return process.env.MK_CLOCK_DAY ?? '2026-11-11'; } };
let app: INestApplication;
let prisma: PrismaClient;

function server() { return app.getHttpServer(); }

async function call(token: string, method: 'get' | 'put' | 'post', path: string, body?: unknown) {
  const req = request(server())[method](`/api/v1${path}`).set('Connection', 'close').set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body);
}

async function account(label: string) {
  const email = `mk.weekplan.${label}.${Date.now()}@fixtures.mk.invalid`;
  const res = await request(server()).post('/api/v1/auth/register').set('Connection', 'close').send({ email, password: 'Recorrido2026' });
  expect(res.status).toBe(201);
  return { token: res.body.accessToken as string, userId: res.body.user.id as string };
}

const path = '/journey/week-plans/draft';
const confirmPath = '/journey/week-plans/draft/confirm';

async function callPost(token: string, pathSuffix: string, body: unknown) {
  return request(server()).post(`/api/v1${pathSuffix}`).set('Connection', 'close').set('Authorization', `Bearer ${token}`).send(body);
}

const sampleCommitments = [
  { id: 'work', kind: 'WORK', label: 'Trabajo', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '09:00', end: '18:00' } },
];

beforeAll(async () => {
  app = await bootApi({ clock });
  prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
}, 60_000);

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

describe('week-plan HTTP', () => {
  it('new account GET draft', async () => {
    const { token } = await account('get');
    const res = await call(token, 'get', path);
    expect(res.status).toBe(200);
    expect(res.body.draft).toBeNull();
    expect(res.body.availableActions).toBeDefined();
    expect(res.body.draftReferences).toEqual([]);
    expect(res.body.currentWeekStart).toBe('2026-11-09');
    expect(res.body.suggestedWeekStart).toBe('2026-11-09');
  });

  it('PUT creates revision 1', async () => {
    const { token } = await account('put');
    const put = await call(token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 0,
      commitments: sampleCommitments,
    });
    expect(put.status).toBe(200);
    expect(put.body.draft.revision).toBe(1);
    const get = await call(token, 'get', path);
    expect(get.body.draft.revision).toBe(1);
    expect(get.body.draft.payload.commitments).toHaveLength(1);
  });

  it('stale revision returns 409 with draft', async () => {
    const { token } = await account('stale');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const res = await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: [] });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('STALE_WEEK_PLAN');
    expect(res.body.draft?.revision).toBe(1);
  });

  it('422 with field leaves data unchanged', async () => {
    const { token, userId } = await account('invalid');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const bad = await call(token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 1,
      commitments: [{ ...sampleCommitments[0], time: { kind: 'AT', start: '09:00', end: '09:00' } }],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.field).toBe('commitments[0].time.end');
    const row = await prisma.weekPlan.findFirstOrThrow({ where: { userId } });
    expect(row.revision).toBe(1);
  });

  it('week validation errors', async () => {
    const { token } = await account('weekval');
    const passed = await call(token, 'put', path, { weekStart: '2026-11-02', expectedRevision: 0, commitments: [] });
    expect(passed.status).toBe(409);
    expect(passed.body.code).toBe('WEEK_PASSED');
    const notMonday = await call(token, 'put', path, { weekStart: '2026-11-10', expectedRevision: 0, commitments: [] });
    expect(notMonday.status).toBe(400);
    expect(notMonday.body.code).toBe('INVALID_WEEK_START');
    const far = await call(token, 'put', path, { weekStart: '2026-11-23', expectedRevision: 0, commitments: [] });
    expect(far.status).toBe(400);
    expect(far.body.code).toBe('WEEK_TOO_FAR');
  });

  it('moves week keeping id', async () => {
    const { token, userId } = await account('move');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const before = await prisma.weekPlan.findFirstOrThrow({ where: { userId } });
    const moved = await call(token, 'put', path, {
      weekStart: '2026-11-16',
      expectedRevision: 1,
      commitments: sampleCommitments,
    });
    expect(moved.status).toBe(200);
    const after = await prisma.weekPlan.findFirstOrThrow({ where: { userId } });
    expect(after.id).toBe(before.id);
    expect(after.weekStart).toBe('2026-11-16');
  });

  it('isolates accounts', async () => {
    const a = await account('iso-a');
    const b = await account('iso-b');
    await call(a.token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const peek = await call(b.token, 'get', path);
    expect(peek.body.draft).toBeNull();
    const steal = await call(b.token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 0,
      commitments: [],
    });
    expect(steal.status).toBe(200);
    const rows = await prisma.weekPlan.count({ where: { userId: a.userId } });
    expect(rows).toBe(1);
  });

  it('stale flag when clock advances', async () => {
    const { token } = await account('staleclock');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    process.env.MK_CLOCK_DAY = '2026-11-23';
    const view = await call(token, 'get', path);
    expect(view.body.draft.stale).toBe(true);
    process.env.MK_CLOCK_DAY = '2026-11-11';
  });

  it('PUT focus and actions sections', async () => {
    const { token } = await account('ps2');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const put = await call(token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 1,
      focus: { area: 'TASKS', note: null },
      result: { outcome: 'Ordené el escritorio', recognition: null, recognitionUnsure: false },
      actions: {
        newActions: [
          {
            key: 'na1',
            title: 'Revisar correos',
            doneWhen: null,
            frequency: { kind: 'WEEKLY', occasionsPerWeek: 3 },
            minutesPerOccasion: 20,
            placements: [{ id: 'p1', day: 1, time: { kind: 'AT', start: '08:00' } }],
          },
        ],
        references: [],
      },
      obstacles: [],
      spaces: { relationship: null, personal: { kind: 'NOT_NOW' } },
    });
    expect(put.status).toBe(200);
    expect(put.body.draft.payload.focus.area).toBe('TASKS');
    expect(put.body.draft.payload.newActions).toHaveLength(1);
  });

  it('account with active plan exposes availableActions', async () => {
    const { token } = await account('plan');
    const plan = await request(server())
      .post('/api/v1/journey/plans')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Semana PS2', outcome: 'Probé.' });
    expect(plan.status).toBeLessThan(400);
    const action = await request(server())
      .post(`/api/v1/journey/plans/${plan.body.id}/actions`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Paso único', doneWhen: 'Listo.', weekday: 1 });
    expect(action.status).toBeLessThan(400);
    const activated = await request(server())
      .post(`/api/v1/journey/plans/${plan.body.id}/activate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...activatePlanBody(), commandKey: 'ps2-once' });
    expect(activated.status).toBeLessThan(400);
    const view = await call(token, 'get', path);
    const catalog = view.body.availableActions['2026-11-09'] as { actionId: string; title: string }[];
    expect(catalog?.length).toBeGreaterThan(0);
    const actionId = catalog[0]!.actionId;
    const put = await call(token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 0,
      actions: {
        newActions: [],
        references: [{ actionId, placements: [{ id: 'r1', day: 1, time: { kind: 'MOMENT', moment: 'MORNING' } }] }],
      },
    });
    expect(put.status).toBe(200);
    expect(put.body.draft.payload.references[0].contractDigest).toBeTruthy();
  }, 45_000);

  it('concurrent PUT revision 0', async () => {
    const { token, userId } = await account('race');
    const body = { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments };
    const [a, b] = await Promise.all([call(token, 'put', path, body), call(token, 'put', path, body)]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const count = await prisma.weekPlan.count({ where: { userId, status: 'DRAFT' } });
    expect(count).toBe(1);
  });

  it('confirm case 1: commitments only, no plan', async () => {
    const { token, userId } = await account('confirm1');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const res = await callPost(token, confirmPath, {
      expectedRevision: 1,
      commandKey: 'ck-case-1',
      reviewOn: '2026-11-15',
    });
    expect(res.status).toBe(200);
    expect(res.body.repeated).toBeFalsy();
    const row = await prisma.weekPlan.findFirstOrThrow({ where: { userId } });
    expect(row.status).toBe('CONFIRMED');
    expect(row.planId).toBeNull();
    expect(await prisma.personalPlan.count({ where: { userId } })).toBe(0);
  });

  it('confirm case 3: creates weekly and once actions', async () => {
    const { token, userId } = await account('confirm3');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    await call(token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 1,
      focus: { area: 'TASKS', note: 'Ordenar escritorio' },
      result: { outcome: 'Escritorio usable', recognition: 'Lo noto al sentarme', recognitionUnsure: false },
      actions: {
        newActions: [
          {
            key: 'w1',
            title: 'Correos',
            doneWhen: 'Bandeja revisada',
            frequency: { kind: 'WEEKLY', occasionsPerWeek: 3 },
            minutesPerOccasion: 15,
            placements: [],
          },
          {
            key: 'o1',
            title: 'Ordenar papeles',
            doneWhen: 'Sobre vacío',
            frequency: { kind: 'ONCE' },
            minutesPerOccasion: 30,
            placements: [],
          },
        ],
        references: [],
      },
    });
    const view = await call(token, 'get', path);
    const res = await callPost(token, confirmPath, {
      expectedRevision: view.body.draft.revision,
      commandKey: 'ck-case-3',
      territory: 'MENTALIDAD',
      reviewOn: '2026-11-15',
      actions: [
        { key: 'w1', contentTags: [] },
        { key: 'o1', contentTags: [] },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.createdPlanId).toBeTruthy();
    const plan = await prisma.personalPlan.findFirstOrThrow({ where: { userId } });
    expect(plan.stage).toBe('ACTIVE');
    const actions = await prisma.planAction.findMany({ where: { planId: plan.id } });
    expect(actions).toHaveLength(2);
    const once = actions.find((a) => a.title === 'Ordenar papeles');
    const schedules = once ? await prisma.actionSchedule.findMany({ where: { actionId: once.id } }) : [];
    expect(schedules[0]?.effectiveTo?.toISOString().slice(0, 10)).toBe('2026-11-15');
  });

  it('confirm idempotent commandKey', async () => {
    const { token, userId } = await account('confirm-idem');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const body = { expectedRevision: 1, commandKey: 'ck-idem', reviewOn: '2026-11-15' };
    const first = await callPost(token, confirmPath, body);
    expect(first.status).toBe(200);
    const second = await callPost(token, confirmPath, body);
    expect(second.status).toBe(200);
    expect(second.body.repeated).toBe(true);
    expect(await prisma.personalPlan.count({ where: { userId } })).toBe(0);
  });

  it('entry and week view after confirm', async () => {
    const { token } = await account('entry-week');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const view = await call(token, 'get', path);
    await callPost(token, confirmPath, {
      expectedRevision: view.body.draft.revision,
      commandKey: 'ck-entry-week',
      reviewOn: '2026-11-15',
    });
    const entry = await call(token, 'get', '/journey/week-plans/entry');
    expect(entry.status).toBe(200);
    expect(entry.body.entry.currentWeekOrganized).toBe(true);
    expect(entry.body.entry.primaryEntry).toBe('semana');
    const week = await call(token, 'get', '/journey/week-plans/weeks/2026-11-09');
    expect(week.status).toBe(200);
    expect(week.body.organization).toBeTruthy();
    expect(week.body.organization.payload.commitments).toHaveLength(1);
  });

  it('edit confirmed week stores snapshot and bumps revision', async () => {
    const { token, userId } = await account('org-edit');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const view = await call(token, 'get', path);
    await callPost(token, confirmPath, {
      expectedRevision: view.body.draft.revision,
      commandKey: 'ck-org-edit',
      reviewOn: '2026-11-15',
    });
    const week = await call(token, 'get', '/journey/week-plans/weeks/2026-11-09');
    const edit = await call(token, 'put', '/journey/week-plans/weeks/2026-11-09/organization', {
      expectedRevision: week.body.organization.revision,
      commitments: [],
    });
    expect(edit.status).toBe(200);
    expect(edit.body.organization.revision).toBe(week.body.organization.revision + 1);
    const snaps = await prisma.weekPlanSnapshot.count({ where: { userId } });
    expect(snaps).toBe(1);
    const baseline = await call(token, 'get', '/journey/week-plans/weeks/2026-11-09');
    expect(baseline.body.planningBaseline?.payload.commitments).toHaveLength(1);
  });

  it('organization review saves and seeds next draft on CONTINUE', async () => {
    const { token } = await account('org-review');
    await call(token, 'put', path, { weekStart: '2026-11-09', expectedRevision: 0, commitments: sampleCommitments });
    const view = await call(token, 'get', path);
    await callPost(token, confirmPath, {
      expectedRevision: view.body.draft.revision,
      commandKey: 'ck-org-review',
      reviewOn: '2026-11-10',
    });
    const review = await callPost(token, '/journey/week-plans/weeks/2026-11-09/organization-review', {
      review: {
        lived: 'Avancé lo previsto',
        improved: null,
        adjust: null,
        resultObservation: null,
        prepareNext: 'CONTINUE',
      },
      prepareDraft: true,
    });
    expect(review.status).toBe(200);
    expect(review.body.organization.reviewCompletedAt).toBeTruthy();
    const draft = await call(token, 'get', path);
    expect(draft.body.draft?.weekStart).toBe('2026-11-16');
  });

  it('confirm blocks continuePlanId with new actions', async () => {
    const { token } = await account('confirm-block');
    await call(token, 'put', path, {
      weekStart: '2026-11-09',
      expectedRevision: 0,
      actions: {
        newActions: [
          {
            key: 'n1',
            title: 'X',
            doneWhen: 'Hecho',
            frequency: { kind: 'ONCE' },
            minutesPerOccasion: 10,
            placements: [],
          },
        ],
        references: [],
      },
      result: { outcome: 'Algo', recognition: null, recognitionUnsure: false },
    });
    const view = await call(token, 'get', path);
    const res = await callPost(token, confirmPath, {
      expectedRevision: view.body.draft.revision,
      commandKey: 'ck-block',
      territory: 'MENTALIDAD',
      reviewOn: '2026-11-15',
      continuePlanId: '00000000-0000-0000-0000-000000000099',
      actions: [{ key: 'n1', contentTags: [] }],
    });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('CONTINUE_WITH_NEW_ACTIONS');
  });
});
