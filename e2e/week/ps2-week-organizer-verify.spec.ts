import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { refuseProtectedDatabase } from '../../apps/api/test/refuse-life-mutation-database';

const API = process.env.PS2_VERIFY_API_URL ?? 'http://127.0.0.1:4010/api/v1';
const DB = process.env.PS2_VERIFY_DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_browser_audit';
refuseProtectedDatabase(DB);
const PASSWORD = 'Recorrido2026';
const RUN = Date.now();
const SHOT_DIR = `tmp/mk-modernizacion/ps2-verify/${RUN}`;
const IDS: {
  run: number;
  userA: string;
  userB: string;
  userC: string;
  planB: string;
  actionB: string;
  weekPlanA: string | null;
  weekPlanB: string | null;
} = {
  run: RUN,
  userA: '',
  userB: '',
  userC: '',
  planB: '',
  actionB: '',
  weekPlanA: null,
  weekPlanB: null,
};

mkdirSync(SHOT_DIR, { recursive: true });
test.describe.configure({ mode: 'serial' });

const audit =
  /@?(127\.0\.0\.1|localhost):(3010|3099)/.test(process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010');
test.skip(!audit, 'Use MK_BROWSER_WEB=http://127.0.0.1:3010 with npm run dev:audit on mk_browser_audit');

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, fullPage: true });
}

async function token(page: Page) {
  const t = await page.evaluate(() => sessionStorage.getItem('mk_access_token'));
  if (!t) throw new Error('no token');
  return t;
}

async function register(page: Page, tag: string) {
  const email = `ps2.verify.${tag}.${RUN}@fixtures.mk.invalid`;
  await page.goto('/register');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="new-password"]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/register'), { timeout: 30_000 });
  await page.goto('/semana/organizar?paso=1');
  await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Guardar actualiza tu organización. Podrás revisar tu semana más adelante.')).toBeVisible();
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.$disconnect();
  return { email, userId: user.id };
}

async function draftGet(request: APIRequestContext, auth: string) {
  const res = await request.get(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${auth}` },
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

test('recorrido A sin planes', async ({ page }) => {
  const acc = await register(page, 'a');
  IDS.userA = acc.userId;

  await page.getByRole('button', { name: 'Añadir compromiso' }).click();
  await page.getByRole('button', { name: 'Guardar compromiso' }).click();
  await page.getByRole('button', { name: 'Añadir descanso' }).click();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/paso=2/);

  await page.getByText('Relaciones', { exact: true }).click();
  await page.getByLabel('Qué quieres conseguir').fill('Avancé un poco');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/paso=3/);

  await page.getByRole('button', { name: 'Añadir acción' }).click();
  await page.getByLabel('¿Qué vas a hacer?').fill('Caminar 20 minutos');
  await page.getByLabel('Cuánto dura (minutos)').fill('20');
  await page.getByRole('button', { name: 'Agregar ubicación' }).click();
  await page.getByRole('button', { name: 'Lun' }).first().click();

  await page.getByRole('heading', { name: 'Tiempo para ti' }).scrollIntoViewIfNeeded();
  const personalBlock = page.locator('.mk-wp-section', { hasText: 'Tiempo para ti' });
  await personalBlock.getByText('Ya lo cubre una acción').click();
  await personalBlock.locator('select').selectOption({ label: 'Caminar 20 minutos' });

  await page.getByRole('button', { name: 'Agregar un obstáculo' }).click();
  await page.getByLabel('¿Qué podría impedírtelo?').fill('Lluvia');
  await page.getByLabel('¿Qué harías ese día en su lugar?').fill('Camino en casa');

  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Guardado.')).toBeVisible();

  const auth = await token(page);
  const view = await draftGet(page.request, auth);
  IDS.weekPlanA = view.draft?.id ?? null;
  expect(view.draft.payload.newActions).toHaveLength(1);
  expect(view.draft.payload.spaces?.personal?.kind).toBe('COVERED');

  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const plans = await prisma.personalPlan.count({ where: { userId: acc.userId } });
  const records = await prisma.actionRecord.count({ where: { action: { plan: { userId: acc.userId } } } });
  await prisma.$disconnect();
  expect(plans).toBe(0);
  expect(records).toBe(0);

  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page).toHaveURL(/paso=2/);
  await page.reload();
  await page.goto('/semana/organizar?paso=3');
  await expect(page.getByRole('button', { name: 'Caminar 20 minutos' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/semana/organizar?paso=2');
  await shot(page, 'viewport-390-paso2-a');
  await page.goto('/semana/organizar?paso=3');
  await shot(page, 'viewport-390-paso3-a');
});

test('recorrido B con acción existente, cambio y pausa', async ({ page }) => {
  const acc = await register(page, 'b');
  IDS.userB = acc.userId;
  const auth = await token(page);

  const planRes = await page.request.post(`${API}/journey/plans`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Plan PS2 verify', outcome: 'Probar ubicaciones.' },
  });
  const plan = await planRes.json();
  IDS.planB = plan.id;
  const actionRes = await page.request.post(`${API}/journey/plans/${plan.id}/actions`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: {
      title: 'Leer con calma',
      doneWhen: 'Leí diez páginas.',
      occasionsPerWeek: 3,
      minutesPerOccasion: 25,
    },
  });
  const action = await actionRes.json();
  IDS.actionB = action.id;
  const activated = await page.request.post(`${API}/journey/plans/${plan.id}/activate`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: {
      status: 'ACTIVE',
      confirmed: true,
      capacityMinutes: 120,
      protectNote: 'Nada que proteger por ahora.',
      commandKey: `ps2-verify-${RUN}`,
    },
  });
  expect(activated.ok()).toBeTruthy();

  await page.reload();
  await page.goto('/semana/organizar?paso=3');
  await expect(page.getByText('Leer con calma')).toBeVisible();
  await page.getByRole('button', { name: 'Ubicar' }).click();
  await page.getByRole('button', { name: 'Agregar ubicación' }).click();
  await page.getByRole('button', { name: 'Lun' }).first().click();
  await page.getByRole('button', { name: 'Agregar ubicación' }).click();
  await page.getByRole('button', { name: 'Mar' }).first().click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Guardado.')).toBeVisible();

  let view = await draftGet(page.request, auth);
  IDS.weekPlanB = view.draft?.id ?? null;
  const ref = view.draft.payload.references[0];
  expect(ref.contractDigest).toBeTruthy();
  expect(view.availableActions[view.draft.weekStart][0].minutesPerOccasion).toBe(25);

  await page.request.patch(`${API}/journey/actions/${action.id}`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Leer con calma (revisado)' },
  });
  await page.reload();
  await expect(page.getByText('Esta acción cambió en su plan')).toBeVisible();
  await page.getByRole('button', { name: 'Mantener estas ubicaciones' }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Guardado.')).toBeVisible();

  view = await draftGet(page.request, auth);
  expect(view.draftReferences[0].status).toBe('AVAILABLE');

  await page.request.patch(`${API}/journey/actions/${action.id}`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: { title: 'Leer con calma (otra vez)' },
  });
  await page.reload();
  await expect(page.getByText('Esta acción cambió en su plan')).toBeVisible();

  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  await prisma.planAction.update({ where: { id: action.id }, data: { pausedAt: new Date() } });
  await prisma.$disconnect();
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'pausa' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quitar de mi semana' }).first()).toBeVisible();

  view = await draftGet(page.request, auth);
  expect(view.draft.payload.references).toHaveLength(1);
  expect(view.draftReferences[0].status).toBe('PAUSED');

  await page.setViewportSize({ width: 320, height: 568 });
  await shot(page, 'viewport-320-paso3-b-paused');
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, 'viewport-1440-paso3-b');
});

test('borrador vencido, upgrade @1 y conflicto', async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const acc = await register(page, 'c');
  IDS.userC = acc.userId;
  const auth = await token(page);

  await prisma.weekPlan.create({
    data: {
      userId: acc.userId,
      weekStart: '2026-11-02',
      status: 'DRAFT',
      version: 'semana-organizada@1',
      revision: 1,
      payload: {
        commitments: [
          {
            id: 'legacy',
            kind: 'WORK',
            label: 'Legacy',
            days: [1],
            time: { kind: 'AT', start: '10:00', end: '12:00' },
          },
        ],
        rest: null,
      },
    },
  });

  await page.reload();
  await expect(page.getByText('Los avisos de acciones existentes')).toBeVisible();
  const view = await draftGet(page.request, auth);
  expect(view.draft.stale).toBe(true);
  expect(view.draftReferences).toBeDefined();
  expect(view.draft.payload.newActions).toEqual([]);

  await page.getByRole('button', { name: 'Usar en esta semana' }).click();
  await expect(page.getByText('Guardado.').or(page.getByText('Guardando…')).first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  const after = await draftGet(page.request, auth);
  expect(after.draft.weekStart).toBe('2026-11-09');
  expect(after.draft.payload.commitments).toHaveLength(1);

  await page.request.put(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: {
      weekStart: after.draft.weekStart,
      expectedRevision: after.draft.revision,
      focus: { area: 'MONEY', note: null },
    },
  });
  const stalePut = await page.request.put(`${API}/journey/week-plans/draft`, {
    headers: { Authorization: `Bearer ${auth}` },
    data: {
      weekStart: after.draft.weekStart,
      expectedRevision: 0,
      focus: { area: 'TASKS', note: null },
    },
  });
  expect(stalePut.status()).toBe(409);

  await prisma.$disconnect();
});

test.afterAll(async () => {
  writeFileSync(`${SHOT_DIR}/ids.json`, JSON.stringify(IDS, null, 2));
  const prisma = new PrismaClient({ datasources: { db: { url: DB } } });
  const ids = [IDS.userA, IDS.userB, IDS.userC].filter(Boolean);
  if (ids.length) {
    await prisma.weekPlan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.personalPlan.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  const emails = [`ps2.verify.a.${RUN}@fixtures.mk.invalid`, `ps2.verify.b.${RUN}@fixtures.mk.invalid`, `ps2.verify.c.${RUN}@fixtures.mk.invalid`];
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});
