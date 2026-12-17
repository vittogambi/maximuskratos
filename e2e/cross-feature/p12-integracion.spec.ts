import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { refuseProtectedDatabase } from '../../apps/api/test/refuse-life-mutation-database';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const API = process.env.MK_API ?? 'http://127.0.0.1:4010';
const API_V1 = `${API}/api/v1`;
const DB = process.env.PS456_VERIFY_DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_browser_audit';
refuseProtectedDatabase(DB);
const PASSWORD = 'Recorrido2026';
const RUN = Date.now();

const audit = /@?(127\.0\.0\.1|localhost):(3010|3099)/.test(BASE);
test.skip(!audit, 'Set MK_BROWSER_WEB to the local audit web (default 127.0.0.1:3010)');

async function register(request: APIRequestContext, tag: string) {
  const email = `p12.${tag}.${RUN}@fixtures.mk.invalid`;
  const res = await request.post(`${API_V1}/auth/register`, { data: { email, password: PASSWORD } });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return { email, token: body.accessToken as string, userId: body.user.id as string };
}

async function seedToken(page: Page, token: string) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((t) => {
    localStorage.setItem('mk_access_token', t);
    sessionStorage.setItem('mk_access_token', t);
  }, token);
}

async function apiOk(request: APIRequestContext, token: string, method: 'get' | 'post' | 'patch', path: string, data?: unknown) {
  const res = await request.fetch(`${API_V1}${path}`, {
    method: method.toUpperCase(),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data,
  });
  expect(res.status(), await res.text()).toBeLessThan(400);
  return res.json();
}

async function activateMinimalPlan(request: APIRequestContext, token: string, territory: 'mentalidad' | 'finanzas') {
  const created = await apiOk(request, token, 'post', `/journey/intervention/${territory}/designs`, { change: 'Ordenar la semana' });
  const planId = created.planId as string;
  await apiOk(request, token, 'patch', `/journey/intervention/${territory}/plans/${planId}/design`, {
    section: 'result',
    mode: 'RESULT',
    soughtOutcome: 'Llegar al viernes con lo importante avanzado',
    criterion: 'El viernes hay dos cosas importantes hechas',
    horizonWeeks: 3,
  });
  const templateId = territory === 'mentalidad' ? 'MEN-A2' : 'FIN-A1';
  const strategy = await apiOk(request, token, 'patch', `/journey/intervention/${territory}/plans/${planId}/design`, {
    section: 'strategy',
    strategy: { kind: 'CATALOG', templateId },
  });
  await apiOk(request, token, 'patch', `/journey/intervention/${territory}/plans/${planId}/design`, {
    section: 'actions',
    actions: [
      {
        key: (strategy.actions as { key: string }[])[0].key,
        title: 'Bloque de enfoque',
        doneWhen: 'Bloque completado',
        schedule: { kind: 'WEEKLY', occasionsPerWeek: 2, minutesPerOccasion: 25 },
        cue: null,
        minimum: null,
        contentTags: [],
      },
    ],
    protectNote: 'Por ahora no hay nada que cuidar.',
    loadConfirmed: true,
  });
  await apiOk(request, token, 'post', `/journey/intervention/${territory}/plans/${planId}/activate`, { confirmed: true });
  const view = await apiOk(request, token, 'get', `/journey/intervention/${territory}/plans/${planId}`);
  const actionId = view.actions[0].id as string;
  const calendar = await apiOk(request, token, 'get', '/journey/calendar');
  return { planId, actionId, weekStart: calendar.weekStart as string, territory };
}

async function cleanupUser(userId: string) {
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  try {
    await prisma.weekPlan.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
  } finally {
    await prisma.$disconnect();
  }
}

test('P12a: borrador conserva resultado tras recarga y cambio de estrategia', async ({ page }) => {
  const email = `p12.draft.${RUN}@fixtures.mk.invalid`;
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(
    async ({ email: e, password }) => {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: e, password }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { accessToken: string };
      localStorage.setItem('mk_access_token', data.accessToken);
      sessionStorage.setItem('mk_access_token', data.accessToken);
    },
    { email, password: PASSWORD },
  );

  const resultado = 'Llegar al viernes con lo importante avanzado';
  const criterio = 'El viernes hay dos cosas importantes hechas';

  await page.goto(`${BASE}/disenar?territorio=MENTALIDAD`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Ordenar la semana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=2/);
  await page.getByRole('radio', { name: /Definir un resultado/ }).check({ force: true });
  await page.getByLabel('¿Qué sería distinto al terminar?').fill(resultado);
  await page.getByLabel('¿Cómo sabrás que ocurrió?').fill(criterio);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=3/);
  const planId = page.url().match(/\/disenar\/([^/?#]+)/)?.[1];
  expect(planId).toBeTruthy();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/Paso 3 de/)).toBeVisible({ timeout: 30_000 });

  const block = page.getByRole('button', { name: /Protege tiempo para lo importante/ }).first();
  if (!(await block.isVisible())) await page.getByRole('button', { name: 'Ver más estrategias' }).click();
  await block.click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.goto(`${BASE}/disenar/${planId}?paso=2&territorio=MENTALIDAD`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/Paso 2 de/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel('¿Qué sería distinto al terminar?')).toHaveValue(resultado);
  await expect(page.getByLabel('¿Cómo sabrás que ocurrió?')).toHaveValue(criterio);
});

test('P12a: pausa, recarga y retoma del plan activo', async ({ page, request }) => {
  const acc = await register(request, 'pause');
  await seedToken(page, acc.token);
  const { planId } = await activateMinimalPlan(request, acc.token, 'mentalidad');

  await page.goto(`${BASE}/planes/${planId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: 'Ir a mi semana' })).toBeVisible({ timeout: 30_000 });
  await page.getByText('Opciones del plan').click();
  await page.getByRole('button', { name: 'Pausar el plan' }).click();
  await page.getByRole('button', { name: 'Pausar el plan' }).last().click();
  await expect(page.getByText(/El plan está en pausa/)).toBeVisible({ timeout: 15_000 });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/El plan está en pausa/)).toBeVisible();
  await page.getByRole('button', { name: 'Retomar el plan' }).click();
  await expect(page.getByRole('link', { name: 'Ir a mi semana' })).toBeVisible({ timeout: 15_000 });

  await cleanupUser(acc.userId);
});

test('P12a: aplicar cambios de revisión desde la pantalla de revisión', async ({ page, request }) => {
  const acc = await register(request, 'apply');
  await seedToken(page, acc.token);
  const { planId, actionId, weekStart, territory } = await activateMinimalPlan(request, acc.token, 'mentalidad');

  const day = weekStart;
  await apiOk(request, acc.token, 'post', '/journey/records', { actionId, day, status: 'DONE' });

  await apiOk(request, acc.token, 'post', `/journey/intervention/${territory}/plans/${planId}/review-decision`, {
    weekStart,
    commandKey: `p12-apply-${RUN}`,
    actions: [{ actionId, op: 'REDUCE', occasionsPerWeek: 1 }],
  });

  await page.goto(`${BASE}/semana/revision?semana=${weekStart}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Aplicar ajustes y cerrar semana' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Aplicar ajustes y cerrar semana' }).click();
  await expect(page.getByText(/Ajustes aplicados|Semana cerrada/)).toBeVisible({ timeout: 30_000 });

  await cleanupUser(acc.userId);
});

test('P12a: dos planes activos en territorios distintos', async ({ page, request }) => {
  const acc = await register(request, 'dual');
  await seedToken(page, acc.token);
  const a = await activateMinimalPlan(request, acc.token, 'mentalidad');
  const b = await activateMinimalPlan(request, acc.token, 'finanzas');
  expect(a.planId).not.toBe(b.planId);

  await page.goto(`${BASE}/planes`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Mentalidad').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Finanzas').first()).toBeVisible();

  const list = await apiOk(request, acc.token, 'get', '/journey/plans');
  const rows = (Array.isArray(list) ? list : list.plans) as { id: string; stage: string }[];
  const active = rows.filter((row) => row.status === 'ACTIVE' || row.stage === 'PREPARING');
  expect(active.length).toBeGreaterThanOrEqual(2);

  await cleanupUser(acc.userId);
});
