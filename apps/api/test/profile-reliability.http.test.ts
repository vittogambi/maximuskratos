import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApi } from './journey-http-app';
import { activatePlanBody } from './plan-activation-body';

const previousClock = process.env.MK_CLOCK_DAY;
process.env.MK_CLOCK_DAY = '2026-11-11';
const clock = { today() { return process.env.MK_CLOCK_DAY ?? '2026-11-11'; } };

let app: INestApplication;

function server() {
  return app.getHttpServer();
}

async function account(label: string) {
  const email = `mk.profile.${label}.${Date.now()}@fixtures.mk.invalid`;
  const res = await request(server()).post('/api/v1/auth/register').set('Connection', 'close').send({ email, password: 'Recorrido2026' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { token: res.body.accessToken as string, userId: res.body.user.id as string, email };
}

function intel(token: string) {
  return request(server()).get('/api/v1/journey/intelligence').set('Connection', 'close').set('Authorization', `Bearer ${token}`);
}

function call(token: string, method: 'get' | 'post' | 'put' | 'patch', path: string, body?: unknown) {
  const req = request(server())[method](`/api/v1${path}`).set('Connection', 'close').set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body);
}

beforeAll(async () => {
  app = await bootApi({ clock });
}, 60_000);

afterAll(async () => {
  process.env.MK_CLOCK_DAY = previousClock;
  await app?.close();
});

describe('GET /journey/intelligence — perfil fiable', () => {
  it('cuenta recién registrada: 200, estado NEW, sin error genérico', async () => {
    const { token } = await account('fresh');
    const res = await intel(token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.profile?.state).toBe('NEW');
    expect(res.body.alignment.coverage.eligible).toBe(0);
    expect(res.body.life.week).toBeNull();
    expect(res.body.life.activePlans).toEqual([]);
    expect(res.body.access.canReadOwnHistory).toBe(true);
    expect(Array.isArray(res.body.matrix)).toBe(true);
    expect(res.body.matrix.length).toBeGreaterThan(0);
  });

  it('organización semanal sin diagnóstico: 200 y perfil útil', async () => {
    const { token } = await account('org');
    const draft = await call(token, 'put', '/journey/week-plans/draft', {
      weekStart: '2026-11-09',
      expectedRevision: 0,
      commitments: [{ id: 'work', kind: 'WORK', label: 'Trabajo', days: [1, 2, 3, 4, 5], time: { kind: 'AT', start: '09:00', end: '18:00' } }],
    });
    expect(draft.status).toBe(200);
    const confirmed = await call(token, 'post', '/journey/week-plans/draft/confirm', {
      expectedRevision: 1,
      commandKey: `profile-org-${Date.now()}`,
      reviewOn: '2026-11-15',
    });
    expect(confirmed.status).toBe(200);
    const res = await intel(token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.profile?.state).not.toBe('COMPLETE');
    expect(res.body.alignment.coverage.eligible).toBe(0);
    expect(res.body.life.week.weekStart).toBe('2026-11-09');
    expect(res.body.life.week.confirmed).toBe(true);
    expect(res.body.alignment.general).toBeNull();
  });

  it('plan activo sin diagnóstico: 200', async () => {
    const { token, userId } = await account('plan');
    const plan = await call(token, 'post', '/journey/plans', { title: 'Plan base', outcome: 'Un texto.', territory: 'MENTALIDAD' });
    expect(plan.status).toBeLessThan(400);
    const action = await call(token, 'post', `/journey/plans/${plan.body.id}/actions`, { title: 'Leer', doneWhen: 'Una página.', weekday: 1 });
    expect(action.status).toBeLessThan(400);
    const activated = await call(token, 'post', `/journey/plans/${plan.body.id}/activate`, {
      ...activatePlanBody(),
      commandKey: `profile-plan-${userId.slice(0, 8)}`,
    });
    expect(activated.status).toBeLessThan(400);
    const res = await intel(token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.territories.some((t: { territory: string; activePlans: number }) => t.territory === 'MENTALIDAD' && t.activePlans > 0)).toBe(true);
    expect(res.body.life.activePlans.some((row: { id: string }) => row.id === plan.body.id)).toBe(true);
  });

  it('rechaza token inválido con 401, no 500', async () => {
    const res = await intel('invalid.token.value');
    expect(res.status).toBe(401);
  });

  it('carga concurrente (burst anterior): varias lecturas en paralelo sin 500', async () => {
    const { token } = await account('burst');
    const results = await Promise.all(Array.from({ length: 6 }, () => intel(token)));
    for (const res of results) {
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body.profile).toBeTruthy();
    }
  });
});