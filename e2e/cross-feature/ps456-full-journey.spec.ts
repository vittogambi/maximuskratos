import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { refuseProtectedDatabase } from '../../apps/api/test/refuse-life-mutation-database';

const API = process.env.PS456_VERIFY_API_URL ?? 'http://127.0.0.1:4010/api/v1';
const DB = process.env.PS456_VERIFY_DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_modernizacion';
refuseProtectedDatabase(DB);
const PASSWORD = 'Recorrido2026';
const RUN = Date.now();
const SHOT_DIR = `tmp/mk-modernizacion/ps456-verify/${RUN}`;

mkdirSync(SHOT_DIR, { recursive: true });
test.describe.configure({ mode: 'serial' });

const audit =
  /@?(127\.0\.0\.1|localhost):3010/.test(process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010');
test.skip(!audit, 'Use MK_BROWSER_WEB=http://127.0.0.1:3010 with npm run dev:audit');

async function shot(page: Page, name: string, width: number) {
  await page.setViewportSize({ width, height: width === 320 ? 720 : 900 });
  await page.screenshot({ path: `${SHOT_DIR}/viewport-${width}-${name}.png`, fullPage: true });
}

async function register(page: Page, tag: string) {
  const email = `ps456.${tag}.${RUN}@fixtures.mk.invalid`;
  const res = await page.request.post(`${API}/auth/register`, {
    data: { email, password: PASSWORD },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  await page.goto('/panel');
  await page.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
    sessionStorage.setItem('mk_access_token', token);
  }, body.accessToken as string);
  await page.reload();
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.$disconnect();
  return { email, userId: user.id, token: body.accessToken as string };
}

const IDS: Record<string, string> = { run: String(RUN) };

test('A: cuenta nueva recorrido completo', async ({ page }) => {
  const acc = await register(page, 'a');
  IDS.userA = acc.userId;

  await page.goto('/semana/organizar?paso=1');
  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByText('Tareas y responsabilidades', { exact: true }).click();
  await page.getByLabel('Qué quieres conseguir').fill('Semana ordenada');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Añadir acción' }).click();
  await page.getByLabel('¿Qué vas a hacer?').fill('Preparar reunión');
  await page.getByLabel('¿Cuándo cuenta como hecha?').fill('Lista lista');
  await page.getByText('Una vez esta semana', { exact: true }).click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await page.getByText('Mentalidad', { exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar semana' }).click();
  await page.waitForURL(/\/semana/, { timeout: 30_000 });

  await expect(page.getByText('Tu organización')).toBeVisible({ timeout: 15_000 });
  await shot(page, 'agenda', 390);

  await page.getByRole('link', { name: 'Ajustar organización' }).click();
  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await page.waitForURL(/\/semana/, { timeout: 30_000 });

  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const snaps = await prisma.weekPlanSnapshot.count({ where: { userId: acc.userId } });
  const week = await prisma.weekPlan.findFirst({ where: { userId: acc.userId, status: 'CONFIRMED' } });
  await prisma.$disconnect();
  expect(snaps).toBeGreaterThanOrEqual(1);
  expect(week?.revision).toBeGreaterThan(1);

  await page.getByRole('button', { name: 'Hecha' }).first().click({ timeout: 10_000 }).catch(() => undefined);

  await page.goto('/semana/organizacion?semana=' + (week?.weekStart ?? ''));
  await page.getByLabel('¿Qué pudiste hacer esta semana?').fill('Avancé lo principal');
  await page.getByRole('radio', { name: 'Seguir con la misma prioridad la semana siguiente' }).check();
  await page.getByRole('button', { name: 'Guardar revisión' }).click();
  await page.waitForURL(/\/semana/, { timeout: 30_000 });

  await shot(page, 'revision', 390);
  await shot(page, 'agenda', 320);
  await shot(page, 'semana', 1440);

  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto('/panel');
  await page.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
    sessionStorage.setItem('mk_access_token', token);
  }, acc.token);
  await page.reload();
  await page.goto('/semana');
  await expect(page.getByText('Tu organización')).toBeVisible({ timeout: 15_000 });
});

test('B: cuenta con plan activo desde Semana', async ({ page }) => {
  const acc = await register(page, 'b');
  IDS.userB = acc.userId;
  const auth = await page.evaluate(() => sessionStorage.getItem('mk_access_token'));
  const planRes = await page.request.post(`${API}/journey/plans`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Plan PS456', outcome: 'Mantener ritmo.' },
  });
  const plan = await planRes.json();
  IDS.planB = plan.id;
  await page.request.post(`${API}/journey/plans/${plan.id}/actions`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Caminar', doneWhen: 'Veinte minutos.', occasionsPerWeek: 3, minutesPerOccasion: 20 },
  });
  await page.request.post(`${API}/journey/plans/${plan.id}/activate`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { status: 'ACTIVE', confirmed: true, capacityMinutes: 120, protectNote: 'Nada.', commandKey: `ps456-${RUN}` },
  });

  await page.goto('/semana');
  await page.getByRole('link', { name: 'Organizar semana' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByText('Tareas y responsabilidades', { exact: true }).click();
  await page.getByLabel('Qué quieres conseguir').fill('Más movimiento');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ubicar' }).first().click();
  await page.getByRole('button', { name: 'Agregar ubicación' }).click();
  await page.getByRole('button', { name: 'Lun' }).first().click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page).toHaveURL(/paso=4/);
  await page.getByRole('button', { name: 'Confirmar semana' }).click();
  await page.waitForURL(/\/semana/, { timeout: 30_000 });

  await expect(page.getByRole('button', { name: 'Marcar como hecha' }).first()).toBeVisible();
  await expect(page.getByText('Tu organización')).toBeVisible();
  const taskButtons = page.getByRole('button', { name: 'Hecha' });
  const count = await taskButtons.count();
  expect(count).toBeGreaterThanOrEqual(1);
  await shot(page, 'plan-activo', 390);
});

test.afterAll(async () => {
  writeFileSync(`${SHOT_DIR}/ids.json`, JSON.stringify(IDS, null, 2));
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const ids = [IDS.userA, IDS.userB].filter(Boolean);
  if (ids.length) {
    await prisma.weekPlanSnapshot.deleteMany({ where: { userId: { in: ids } } });
    await prisma.weekPlan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.personalPlan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});
