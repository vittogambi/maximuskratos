import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { refuseProtectedDatabase } from '../../apps/api/test/refuse-life-mutation-database';

const API = process.env.PS3_VERIFY_API_URL ?? 'http://127.0.0.1:4010/api/v1';
const DB = process.env.PS3_VERIFY_DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_modernizacion';
refuseProtectedDatabase(DB);
const PASSWORD = 'Recorrido2026';
const RUN = Date.now();
const SHOT_DIR = `tmp/mk-modernizacion/ps3-verify/${RUN}`;

mkdirSync(SHOT_DIR, { recursive: true });
test.describe.configure({ mode: 'serial' });

const audit =
  /@?(127\.0\.0\.1|localhost):3010/.test(process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010');
test.skip(!audit, 'Use MK_BROWSER_WEB=http://127.0.0.1:3010 with npm run dev:audit on mk_modernizacion');

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage: true });
}

async function register(page: Page, tag: string) {
  const email = `ps3.verify.${tag}.${RUN}@fixtures.mk.invalid`;
  await page.goto('/register');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="new-password"]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/register'), { timeout: 30_000 });
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.$disconnect();
  return { email, userId: user.id };
}

const IDS = { run: RUN, userA: '', userB: '', planB: '', actionB: '' };

test('confirmar semana con acción nueva', async ({ page }) => {
  const acc = await register(page, 'a');
  IDS.userA = acc.userId;
  await page.goto('/semana/organizar?paso=1');
  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByText('Tareas y responsabilidades', { exact: true }).click();
  await page.getByLabel('Qué quieres conseguir').fill('Escritorio usable');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Añadir acción' }).click();
  await page.getByLabel('¿Qué vas a hacer?').fill('Revisar correos');
  await page.getByLabel('¿Cuándo cuenta como hecha?').fill('Bandeja en cero');
  await page.getByText('Cada semana, varias veces').click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page).toHaveURL(/paso=4/);
  await page.getByText('Mentalidad', { exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar semana' }).click();
  await page.waitForURL(/\/semana$/, { timeout: 30_000 });

  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const plans = await prisma.personalPlan.count({ where: { userId: acc.userId } });
  const confirmed = await prisma.weekPlan.findFirst({ where: { userId: acc.userId, status: 'CONFIRMED' } });
  await prisma.$disconnect();
  expect(plans).toBe(1);
  expect(confirmed?.planId).toBeTruthy();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/semana/organizar?paso=4');
  await shot(page, 'viewport-390-paso4');
  await page.setViewportSize({ width: 320, height: 568 });
  await shot(page, 'viewport-320-paso4');
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, 'viewport-1440-paso4');
});

test('confirmar con acción existente y una nueva', async ({ page }) => {
  const acc = await register(page, 'b');
  IDS.userB = acc.userId;
  const auth = await page.evaluate(() => sessionStorage.getItem('mk_access_token'));
  const planRes = await page.request.post(`${API}/journey/plans`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Plan PS3 mix', outcome: 'Probar confirmación.' },
  });
  const plan = await planRes.json();
  IDS.planB = plan.id;
  const actionRes = await page.request.post(`${API}/journey/plans/${plan.id}/actions`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Leer con calma', doneWhen: 'Diez páginas.', occasionsPerWeek: 3, minutesPerOccasion: 25 },
  });
  const action = await actionRes.json();
  IDS.actionB = action.id;
  await page.request.post(`${API}/journey/plans/${plan.id}/activate`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { status: 'ACTIVE', confirmed: true, capacityMinutes: 120, protectNote: 'Nada.', commandKey: `ps3-${RUN}` },
  });

  await page.goto('/semana/organizar?paso=2');
  await page.getByText('Tareas y responsabilidades', { exact: true }).click();
  await page.getByLabel('Qué quieres conseguir').fill('Menos desorden');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Ubicar' }).first().click();
  await page.getByRole('button', { name: 'Agregar ubicación' }).click();
  await page.getByRole('button', { name: 'Lun' }).first().click();
  await page.getByRole('button', { name: 'Añadir acción' }).click();
  await page.getByLabel('¿Qué vas a hacer?').fill('Ordenar archivos');
  await page.getByLabel('¿Cuándo cuenta como hecha?').fill('Carpeta limpia');
  await page.getByText('Cada semana, varias veces').click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page).toHaveURL(/paso=4/);
  await page.getByText('Mentalidad', { exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar semana' }).click();
  await page.waitForURL(/\/semana/, { timeout: 30_000 });

  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const oldPlan = await prisma.personalPlan.findUniqueOrThrow({ where: { id: plan.id }, include: { actions: true } });
  const planCount = await prisma.personalPlan.count({ where: { userId: acc.userId } });
  await prisma.$disconnect();
  expect(planCount).toBe(2);
  expect(oldPlan.actions.find((a) => a.id === action.id)?.title).toBe('Leer con calma');
});

test.afterAll(async () => {
  writeFileSync(`${SHOT_DIR}/ids.json`, JSON.stringify(IDS, null, 2));
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const ids = [IDS.userA, IDS.userB].filter(Boolean);
  if (ids.length) {
    await prisma.weekPlan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.personalPlan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.$disconnect();
});
