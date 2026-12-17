import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { refuseProtectedDatabase } from '../../apps/api/test/refuse-life-mutation-database';

const API = process.env.PS456_VERIFY_API_URL ?? 'http://127.0.0.1:4010/api/v1';
const DB = process.env.PS456_VERIFY_DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_modernizacion';
refuseProtectedDatabase(DB);
const PASSWORD = 'Recorrido2026';
const RUN = Date.now();

const audit =
  /@?(127\.0\.0\.1|localhost):3010/.test(process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010');
test.skip(!audit, 'Use MK_BROWSER_WEB=http://127.0.0.1:3010 with npm run dev:audit');

async function registerApi(request: import('@playwright/test').APIRequestContext) {
  const email = `ps456.cont.${RUN}@fixtures.mk.invalid`;
  const res = await request.post(`${API}/auth/register`, { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return { email, userId: body.user.id as string, token: body.accessToken as string };
}

test('PS6: preparar siguiente semana sin duplicar plan', async ({ request }) => {
  const acc = await registerApi(request);
  await request.put(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${acc.token}` },
    data: { weekStart: '2026-11-09', expectedRevision: 0, commitments: [] },
  });
  const draft = await (await request.get(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${acc.token}` },
  })).json();
  await request.post(`${API}/journey/week-plans/draft/confirm`, {
    headers: { Authorization: `Bearer ${acc.token}` },
    data: { expectedRevision: draft.draft.revision, commandKey: `ck-cont-${RUN}`, reviewOn: '2026-11-10' },
  });
  const week = await (await request.get(`${API}/journey/week-plans/weeks/2026-11-09`, {
    headers: { Authorization: `Bearer ${acc.token}` },
  })).json();
  const planCountBefore = await new PrismaClient({ datasources: { db: { url: DB } } }).personalPlan.count({ where: { userId: acc.userId } });
  await request.post(`${API}/journey/week-plans/weeks/2026-11-09/organization-review`, {
    headers: { Authorization: `Bearer ${acc.token}` },
    data: {
      review: { lived: 'Bien', improved: null, adjust: null, resultObservation: null, prepareNext: 'CONTINUE' },
      prepareDraft: true,
    },
  });
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const planCountAfter = await prisma.personalPlan.count({ where: { userId: acc.userId } });
  const confirmedPrev = await prisma.weekPlan.findFirst({ where: { userId: acc.userId, weekStart: '2026-11-09' } });
  const nextDraft = await prisma.weekPlan.findFirst({ where: { userId: acc.userId, weekStart: '2026-11-16', status: 'DRAFT' } });
  await prisma.weekPlan.deleteMany({ where: { userId: acc.userId } });
  await prisma.user.delete({ where: { id: acc.userId } });
  await prisma.$disconnect();
  expect(planCountAfter).toBe(planCountBefore);
  expect(confirmedPrev?.reviewCompletedAt).toBeTruthy();
  expect(nextDraft).toBeTruthy();
});

test('PS8: revisión con salida a Diseñar', async ({ page, request }) => {
  const acc = await registerApi(request);
  await page.goto('/panel');
  await page.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
    sessionStorage.setItem('mk_access_token', token);
  }, acc.token);
  await request.put(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${acc.token}` },
    data: { weekStart: '2026-11-09', expectedRevision: 0, commitments: [] },
  });
  const draft = await (await request.get(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${acc.token}` },
  })).json();
  await request.post(`${API}/journey/week-plans/draft/confirm`, {
    headers: { Authorization: `Bearer ${acc.token}` },
    data: { expectedRevision: draft.draft.revision, commandKey: `ck-dsg-${RUN}`, reviewOn: '2026-11-10' },
  });
  await page.goto('/semana/organizacion?semana=2026-11-09');
  await page.getByLabel('¿Qué pudiste hacer esta semana?').fill('Quiero otro enfoque');
  await page.getByRole('radio', { name: 'Llevar el cambio a Diseñar' }).check();
  await page.getByRole('button', { name: 'Guardar revisión' }).click();
  await page.waitForURL(/\/disenar/, { timeout: 30_000 });
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  await prisma.weekPlan.deleteMany({ where: { userId: acc.userId } });
  await prisma.user.delete({ where: { id: acc.userId } });
  await prisma.$disconnect();
});
