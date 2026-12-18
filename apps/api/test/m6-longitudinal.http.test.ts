import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApi } from './journey-http-app';
import { activatePlanBody } from './plan-activation-body';

const previousClock = process.env.MK_CLOCK_DAY;
process.env.MK_CLOCK_DAY = '2026-11-11';
const clock = { today() { return process.env.MK_CLOCK_DAY ?? '2026-11-11'; } };

let app: INestApplication;
let prisma: PrismaClient;

function server() {
  return app.getHttpServer();
}

async function account(label: string) {
  const email = `mk.m6.${label}.${Date.now()}@fixtures.mk.invalid`;
  const res = await request(server()).post('/api/v1/auth/register').set('Connection', 'close').send({ email, password: 'Recorrido2026' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { token: res.body.accessToken as string, userId: res.body.user.id as string };
}

function call(token: string, method: 'get' | 'post' | 'put' | 'patch', path: string, body?: unknown) {
  const req = request(server())[method](`/api/v1${path}`).set('Connection', 'close').set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body);
}

beforeAll(async () => {
  app = await bootApi({ clock });
  prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
}, 60_000);

afterAll(async () => {
  process.env.MK_CLOCK_DAY = previousClock;
  await app?.close();
  await prisma?.$disconnect();
});

describe('escenarios persistidos M6', () => {
  it('A: organiza una semana sin diagnóstico', async () => {
    const { token, userId } = await account('week');
    const draft = await call(token, 'put', '/journey/week-plans/draft', {
      weekStart: '2026-11-09',
      expectedRevision: 0,
      commitments: [{ id: 'work', kind: 'WORK', label: 'Trabajo', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '09:00', end: '18:00' } }],
    });
    expect(draft.status, JSON.stringify(draft.body)).toBe(200);
    const confirmed = await call(token, 'post', '/journey/week-plans/draft/confirm', {
      expectedRevision: 1,
      commandKey: `m6-week-${userId.slice(0, 8)}`,
      reviewOn: '2026-11-15',
    });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(await prisma.personalPlan.count({ where: { userId } })).toBe(0);
    expect(await prisma.diagnosticSession.count({ where: { userId } })).toBe(0);
    const intel = await call(token, 'get', '/journey/intelligence');
    expect(intel.status).toBe(200);
    expect(intel.body.profile.state).not.toBe('NEW');
    expect(intel.body.profile.state).not.toBe('COMPLETE');
  });

  it('E y C: una dirección nueva no cancela el plan activo (y activar sin acciones se rechaza)', async () => {
    const { token, userId } = await account('direction');
    const plan = await call(token, 'post', '/journey/plans', { title: 'Plan base', outcome: 'Un texto leíble.', territory: 'MENTALIDAD' });
    expect(plan.status, JSON.stringify(plan.body)).toBeLessThan(400);
    const rejected = await call(token, 'post', `/journey/plans/${plan.body.id}/activate`, { ...activatePlanBody(), commandKey: `m6-rej-${userId.slice(0, 8)}` });
    expect(rejected.status).toBe(422);
    const action = await call(token, 'post', `/journey/plans/${plan.body.id}/actions`, { title: 'Escribir', doneWhen: 'Un párrafo.', weekday: 1 });
    expect(action.status, JSON.stringify(action.body)).toBeLessThan(400);
    const activated = await call(token, 'post', `/journey/plans/${plan.body.id}/activate`, { ...activatePlanBody(), commandKey: `m6-act-${userId.slice(0, 8)}` });
    expect(activated.status, JSON.stringify(activated.body)).toBeLessThan(400);
    const first = await call(token, 'post', '/journey/direction', {
      mode: 'CLEAR',
      statement: 'Quiero escribir con claridad.',
      commandKey: `m6-dir-a-${userId.slice(0, 8)}`,
    });
    const second = await call(token, 'post', '/journey/direction', {
      mode: 'CLEAR',
      statement: 'Quiero enseñar lo que escribo.',
      commandKey: `m6-dir-b-${userId.slice(0, 8)}`,
    });
    expect(first.status, JSON.stringify(first.body)).toBeLessThan(400);
    expect(second.status, JSON.stringify(second.body)).toBeLessThan(400);
    const history = await call(token, 'get', '/journey/purpose/history');
    expect(history.status, JSON.stringify(history.body)).toBe(200);
    const statements = (history.body as { content?: { statement?: string } }[]).map((row) => row.content?.statement);
    expect(statements).toEqual(expect.arrayContaining([
      'Quiero escribir con claridad.',
      'Quiero enseñar lo que escribo.',
    ]));
    expect(history.body.length).toBeGreaterThanOrEqual(2);
    const stored = await prisma.personalPlan.findFirstOrThrow({ where: { id: plan.body.id, userId } });
    expect(stored.stage === 'ACTIVE' || stored.status === 'ACTIVE').toBe(true);
  });

  it('F: después de semanas sin registros puede volver sin perder el plan', async () => {
    const { token, userId } = await account('return');
    const plan = await call(token, 'post', '/journey/plans', { title: 'Volver a leer', outcome: 'Leí una página.', territory: 'MENTALIDAD' });
    const action = await call(token, 'post', `/journey/plans/${plan.body.id}/actions`, { title: 'Leer', doneWhen: 'Una página.', weekday: 1 });
    expect(action.status, JSON.stringify(action.body)).toBeLessThan(400);
    const activated = await call(token, 'post', `/journey/plans/${plan.body.id}/activate`, { ...activatePlanBody(), commandKey: `m6-ret-${userId.slice(0, 8)}` });
    expect(activated.status, JSON.stringify(activated.body)).toBeLessThan(400);
    const recorded = await call(token, 'post', '/journey/records', { actionId: action.body.id, day: '2026-11-09', status: 'DONE' });
    expect(recorded.status, JSON.stringify(recorded.body)).toBeLessThan(400);
    process.env.MK_CLOCK_DAY = '2026-12-02';
    const dashboard = await call(token, 'get', '/journey/dashboard');
    expect(dashboard.status, JSON.stringify(dashboard.body)).toBe(200);
    const types = [dashboard.body.continuity?.primary?.type, ...(dashboard.body.continuity?.secondary ?? []).map((item: { type: string }) => item.type)];
    expect(types).toContain('RETURN_INVITATION');
    const still = await prisma.personalPlan.findFirstOrThrow({ where: { id: plan.body.id } });
    expect(still.stage === 'ACTIVE' || still.status === 'ACTIVE').toBe(true);
    process.env.MK_CLOCK_DAY = '2026-11-11';
  });

  it('G: el borrador de un ámbito no pisa la lectura y el corte no inventa un índice', async () => {
    const { token, userId } = await account('territory');
    const before = await prisma.response.count({ where: { session: { userId } } });
    const loaded = await call(token, 'get', '/journey/reevaluation/MENTALIDAD');
    expect(loaded.status, JSON.stringify(loaded.body)).toBe(200);
    const question = (loaded.body.questions as { sourceRef: string; mode: string; options: { value: string }[] }[])
      .find((item) => item.mode === 'SINGLE' && item.options.length > 0);
    expect(question, 'el catálogo no tiene una pregunta de Mentalidad').toBeTruthy();
    const saved = await call(token, 'put', '/journey/reevaluation/MENTALIDAD/answers', {
      sourceRef: question!.sourceRef,
      value: question!.options[0]!.value,
    });
    expect(saved.status, JSON.stringify(saved.body)).toBeLessThan(400);
    expect(await prisma.response.count({ where: { session: { userId } } })).toBe(before);
    const confirmed = await call(token, 'post', '/journey/reevaluation/MENTALIDAD/confirm');
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBeLessThan(400);
    expect(confirmed.body.general).toBeNull();
    expect(confirmed.body.comparison?.trend ?? false).toBe(false);
    const reading = await prisma.coreReading.findFirstOrThrow({ where: { userId, kind: 'TERRITORY' } });
    const output = reading.output as { general: null; aggregate: null };
    expect(output.general).toBeNull();
    expect(output.aggregate).toBeNull();
  });

  it('H: una acción hecha no se convierte sola en el resultado esperado', async () => {
    const { token, userId } = await account('outcome');
    const plan = await call(token, 'post', '/journey/plans', { title: 'Ensayo', outcome: 'Alguien lo leyó.', territory: 'MENTALIDAD' });
    const action = await call(token, 'post', `/journey/plans/${plan.body.id}/actions`, { title: 'Escribir', doneWhen: 'Un párrafo.', weekday: 1 });
    const activated = await call(token, 'post', `/journey/plans/${plan.body.id}/activate`, { ...activatePlanBody(), commandKey: `m6-out-${userId.slice(0, 8)}` });
    expect(activated.status, JSON.stringify(activated.body)).toBeLessThan(400);
    const recorded = await call(token, 'post', '/journey/records', { actionId: action.body.id, day: '2026-11-09', status: 'DONE' });
    expect(recorded.status, JSON.stringify(recorded.body)).toBeLessThan(400);
    const outcome = await call(token, 'post', `/journey/intervention/MENTALIDAD/plans/${plan.body.id}/outcome-assessment`, {
      status: 'NOT_YET',
      commandKey: `m6-notyet-${userId.slice(0, 8)}`,
    });
    expect(outcome.status, JSON.stringify(outcome.body)).toBeLessThan(400);
    const row = await prisma.actionRecord.findFirstOrThrow({ where: { actionId: action.body.id } });
    expect(row.status).toBe('DONE');
    const stored = await prisma.personalPlan.findFirstOrThrow({ where: { id: plan.body.id } });
    expect(stored.stage === 'CLOSED' || stored.status === 'ARCHIVED').toBe(false);
  });
});
