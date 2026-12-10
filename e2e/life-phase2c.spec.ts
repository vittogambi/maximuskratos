import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3030';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4030';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase2c-evidence';
const PASSWORD = 'LifeSlice2026!';
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase2c';

test.describe.configure({ mode: 'serial', timeout: 240_000 });

function sql(statement: string) {
  execFileSync(
    'psql',
    [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-c', statement],
    { stdio: 'pipe' },
  );
}

async function openGroup(page: Page, name: string) {
  const button = page.getByRole('button', { name: new RegExp(`^${name}`) }).first();
  await expect(button).toBeVisible();
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

async function createNamed(page: Page, name: string, type: string) {
  const search = page.getByPlaceholder('Buscar o crear una actividad');
  await search.fill(name);
  await page.getByRole('combobox', { name: 'Tipo' }).selectOption(type);
  await page.getByRole('button', { name: new RegExp(`Crear actividad nueva: ${name}`) }).click();
  await search.fill('');
}

async function openCard(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(name) }).first().click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function waitSaved(page: Page) {
  await page.waitForTimeout(500);
  await expect(page.locator('[data-saved="1"]')).toBeVisible({ timeout: 30_000 });
}

async function closeSheet(page: Page) {
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function waitFoundationReady(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function reachFoundation(page: Page) {
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await expect(page.getByRole('button', { name: 'Omitir introducción' })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await waitFoundationReady(page);
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar/ })).toBeVisible();
}

async function reloadFoundation(page: Page) {
  const url = page.url();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt === 0) await page.reload({ waitUntil: 'load' });
    else await page.goto(url, { waitUntil: 'load' });
    try {
      await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 12_000 });
      return;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}

async function register(page: Page, email: string) {
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await reachFoundation(page);
}

async function login(page: Page, email: string) {
  await page.goto(`${WEB}/login`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function skipPendingGroups(page: Page) {
  const skip = page.getByRole('button', { name: 'No aplica' });
  for (let i = 0; i < 6 && (await skip.count()) > 0; i += 1) {
    await skip.first().click();
  }
}

async function confirmWeek(page: Page) {
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page.getByRole('heading', { name: 'Antes de confirmar' })).toBeVisible();
  await skipPendingGroups(page);
  await page.getByRole('button', { name: 'Confirmar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu semana tiene un lugar' })).toBeVisible();
}

async function confirmMinimal(page: Page) {
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Construye tu semana' })).toBeVisible();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await createNamed(page, 'Trabajo principal', 'work');
  await page.getByRole('button', { name: /Organizar mis 4 actividades/ }).click();
  await openCard(page, 'Dormir');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await closeSheet(page);
  await openCard(page, 'Trabajo principal');
  await page.getByRole('button', { name: 'Horarios recurrentes' }).click();
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);
  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await confirmWeek(page);
}

test('A new member registers, recovers the draft and confirms on /fundacion', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = `phase2c.a.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await expect(page.locator('[data-access="blocked"]')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/00-login-fundacion.png`, fullPage: true });
  const token = await page.evaluate(() => localStorage.getItem('mk_access_token') ?? sessionStorage.getItem('mk-life-slice-token'));
  const blocked = await request.get(`${API}/api/v1/journey/state`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(blocked.status()).toBeGreaterThanOrEqual(400);

  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Consumo de agua, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Quiero incorporarlo' }).click();
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Aprender, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Ya lo hago' }).click();
  await createNamed(page, 'Trabajo principal', 'work');
  await createNamed(page, 'Proyecto freelance', 'work');
  await page.getByRole('button', { name: /Tus actividades/ }).click();
  await page.getByRole('button', { name: 'Aprender', exact: true }).click();
  await page.getByRole('button', { name: 'Cambiar nombre' }).click();
  await page.getByLabel('Nombre').fill('Aprender italiano');
  await closeSheet(page);
  await waitSaved(page);
  await page.screenshot({ path: `${EVIDENCE}/01-inventory.png`, fullPage: true });

  await reloadFoundation(page);
  await expect(page.getByRole('heading', { name: 'Construye tu semana' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/02-reload.png`, fullPage: true });

  await page.getByRole('button', { name: /Organizar mis 6 actividades/ }).click();
  await openCard(page, 'Dormir');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await closeSheet(page);
  await openCard(page, 'Trabajo principal');
  await page.getByRole('button', { name: 'Horarios recurrentes' }).click();
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);
  await openCard(page, 'Proyecto freelance');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('8');
  await closeSheet(page);
  await openCard(page, 'Gimnasio');
  await closeSheet(page);
  await openCard(page, 'Fútbol');
  await page.getByRole('button', { name: 'Horarios recurrentes' }).click();
  const dialog = page.getByRole('dialog');
  for (const day of ['L', 'M', 'X', 'J', 'V']) {
    const button = dialog.getByRole('button', { name: day, exact: true });
    if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
  }
  const sunday = dialog.getByRole('button', { name: 'D', exact: true });
  if ((await sunday.getAttribute('aria-pressed')) !== 'true') await sunday.click();
  await page.getByLabel('Desde, hora').selectOption('11');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await closeSheet(page);
  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);
  await openCard(page, 'Consumo de agua');
  await page.getByLabel(/Objetivo, litros/).fill('2.5');
  await page.getByLabel('Seguimiento').selectOption('REQUIRED');
  await closeSheet(page);
  await waitSaved(page);

  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await page.getByText('Detalle de las cifras').click();
  await expect(page.getByText('42 h').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/03-time.png`, fullPage: true });
  await confirmWeek(page);
  await page.screenshot({ path: `${EVIDENCE}/04-confirmed.png`, fullPage: true });
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page).toHaveURL(/\/(vida|semana)/);
  await expect(page.getByRole('tab', { name: 'Semana habitual' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Dormir').first()).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/05-vida.png`, fullPage: true });
  await page.getByRole('link', { name: 'Inicio' }).last().click();
  await expect(page).toHaveURL(/\/panel/, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/\/fundacion/);
  await expect(page.locator('.mk-app-loading')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/06-panel.png`, fullPage: true });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.screenshot({ path: `${EVIDENCE}/07-320.png`, fullPage: true });
  await page.setViewportSize({ width: 430, height: 932 });
  await page.screenshot({ path: `${EVIDENCE}/08-430.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${EVIDENCE}/09-desktop.png`, fullPage: true });
});

test('B existing member with a plan confirms foundation and keeps the plan', async ({ page, request }) => {
  const email = `phase2c.b.${Date.now()}@fixtures.mk.invalid`;
  const created = await request.post(`${API}/api/v1/auth/register`, {
    data: { email, password: PASSWORD },
  });
  expect(created.ok()).toBeTruthy();
  const body = (await created.json()) as { user?: { id: string }; accessToken: string };
  const userId = body.user?.id;
  expect(userId).toBeTruthy();
  sql(`
    INSERT INTO personal_plans (id, user_id, title, outcome, criterion_text, criterion_status, status, stage, territory, created_at, updated_at)
    VALUES (
      gen_random_uuid(), '${userId}', 'Plan previo 2C', 'Seguir entrenando',
      'Lo veo en la semana', 'CONFIRMED', 'ACTIVE', 'ACTIVE', 'MENTALIDAD', NOW(), NOW()
    );
  `);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, email);
  await reachFoundation(page);
  await confirmMinimal(page);
  await page.getByRole('button', { name: 'Ir a Inicio' }).last().click();
  await expect(page).not.toHaveURL(/\/fundacion/, { timeout: 30_000 });
  await page.goto(`${WEB}/planes`, { waitUntil: 'load' });
  await expect(page.getByText('Plan previo 2C')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/10-existing-plan.png`, fullPage: true });
});

test('C administrator reaches admin without foundation', async ({ page, request }) => {
  const email = `phase2c.c.${Date.now()}@fixtures.mk.invalid`;
  const created = await request.post(`${API}/api/v1/auth/register`, {
    data: { email, password: PASSWORD },
  });
  expect(created.ok()).toBeTruthy();
  const body = (await created.json()) as { user?: { id: string } };
  sql(`UPDATE users SET role = 'ADMIN' WHERE id = '${body.user?.id}';`);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, email);
  await expect(page).toHaveURL(/\/admin/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/11-admin.png`, fullPage: true });
});

test('D blocked routes and foreign drafts', async ({ request }) => {
  const email = `phase2c.d.${Date.now()}@fixtures.mk.invalid`;
  const created = await request.post(`${API}/api/v1/auth/register`, {
    data: { email, password: PASSWORD },
  });
  const body = (await created.json()) as { accessToken: string };
  const denied = await request.get(`${API}/api/v1/journey/state`, {
    headers: { Authorization: `Bearer ${body.accessToken}` },
  });
  expect(denied.status()).toBe(403);
  const other = await request.post(`${API}/api/v1/auth/register`, {
    data: { email: `phase2c.d2.${Date.now()}@fixtures.mk.invalid`, password: PASSWORD },
  });
  const otherBody = (await other.json()) as { accessToken: string };
  await request.put(`${API}/api/v1/life/foundation/draft`, {
    headers: { Authorization: `Bearer ${body.accessToken}` },
    data: {
      expectedRevision: 0,
      payload: { step: 1, view: 'week', focusDay: 1, activities: [], metrics: [], skippedGroups: [], overloadAccepted: false },
    },
  });
  const peek = await request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${otherBody.accessToken}` },
  });
  expect(peek.ok()).toBeTruthy();
  const peekBody = (await peek.json()) as { payload?: { activities?: unknown[] } };
  expect(peekBody.payload?.activities ?? []).toEqual([]);
});

test('vida is 404 when opened as an ordinary compile without flags', async ({ request }) => {
  const closed = process.env.MK_LIFE_CLOSED_WEB;
  test.skip(!closed, 'Set MK_LIFE_CLOSED_WEB to the no-flag web origin.');
  const lab = await request.get(`${closed}/prototipos/vida`);
  const fundacion = await request.get(`${closed}/fundacion`);
  const vida = await request.get(`${closed}/vida`);
  expect(lab.status()).toBe(404);
  expect(fundacion.status()).toBe(404);
  expect(vida.status()).toBe(404);
});
