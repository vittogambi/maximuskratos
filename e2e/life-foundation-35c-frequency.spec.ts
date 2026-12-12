import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseOrganizeMode, closeSheet, openGroup } from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3073';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4072';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5c-evidence/c1';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 360_000 });

type Traffic = {
  method: string;
  path: string;
  status: number;
  code?: unknown;
  message?: unknown;
  times?: unknown;
};

function shot(page: Page, name: string, fullPage = false) {
  mkdirSync(EVIDENCE, { recursive: true });
  return page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage });
}

async function waitReady(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function register(page: Page, email: string, traffic: Traffic[]) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().clearCookies();
  page.on('response', async (response) => {
    const url = response.url();
    if (!url.includes('/life/foundation')) return;
    let body: Record<string, unknown> = {};
    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }
    const request = response.request();
    let sent: { payload?: { activities?: Array<{ catalogKey?: string; schedule?: { times?: number } }> } } | null = null;
    try {
      sent = request.postDataJSON() as typeof sent;
    } catch {
      sent = null;
    }
    const recover = sent?.payload?.activities?.find((row) => row.catalogKey === 'recover');
    traffic.push({
      method: request.method(),
      path: new URL(url).pathname,
      status: response.status(),
      code: body.code,
      message: body.message,
      times: recover?.schedule?.times,
    });
  });
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible({ timeout: 30_000 });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await waitReady(page);
}

async function readServerDraft(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  const response = await page.request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = (await response.json()) as Record<string, unknown>;
  return { status: response.status(), body };
}

async function setClock(page: Page, startHour: string, endHour: string) {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Desde, hora').selectOption(startHour);
  await dialog.getByLabel('Desde, minutos').selectOption('00');
  await dialog.getByLabel('Hasta, hora').selectOption(endHour);
  await dialog.getByLabel('Hasta, minutos').selectOption('00');
}

test('C1: 32 cannot save, does not create 160 h, and correcting to 3 confirms', async ({ page }) => {
  const email = `inv.c1.freq32.${Date.now()}@fixtures.mk.invalid`;
  const traffic: Traffic[] = [];
  await register(page, email, traffic);

  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await expect(page.getByRole('heading', { name: '¿Cómo es una semana normal para ti?' })).toBeVisible();
  await page.getByRole('button', { name: 'Agregar descanso' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Cuidado personal, no seleccionada/ }).click();
  const water = page.getByRole('button', { name: /Consumo de agua, no seleccionada/ });
  if (await water.isVisible().catch(() => false)) await water.click();
  await page.getByRole('button', { name: 'Configurar mis actividades' }).click();
  await expect(page.getByRole('heading', { name: 'Dale un lugar a cada actividad' })).toBeVisible();
  await page.getByRole('button', { name: 'Configurar descanso' }).click();
  await expect(page.getByRole('heading', { name: 'Dormir' })).toBeVisible();
  await chooseOrganizeMode(page, 'Tengo un horario parecido');
  await setClock(page, '09', '18');
  await page.getByRole('dialog').getByRole('button', { name: 'Todos los días' }).click();
  await expect(page.getByLabel('Desde, hora')).toHaveValue('09');
  await expect(page.getByLabel('Hasta, hora')).toHaveValue('18');
  await shot(page, '01-sleep-explicit-clock-390', true);
  await page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Recuperación' })).toBeVisible({ timeout: 15_000 });
  await chooseOrganizeMode(page, 'La hago varias veces por semana');
  const sessions = page.getByLabel('Sesiones por semana');
  await sessions.fill('32');
  await page.getByLabel('Duración de cada sesión, horas').selectOption('5');
  await page.getByLabel('Duración de cada sesión, minutos').selectOption('0');
  await expect(page.getByText('Escribiste 32')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ })).toBeDisabled();
  await shot(page, '02-recover-32-blocked-390', true);

  const putsWith32 = traffic.filter((row) => row.method === 'PUT' && row.times === 32);
  expect(putsWith32).toEqual([]);

  await sessions.fill('3');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ })).toBeEnabled();
  await page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Cuidado personal' })).toBeVisible({ timeout: 15_000 });
  await closeSheet(page);

  const afterFix = await readServerDraft(page);
  const recover = ((afterFix.body.payload as { activities?: Array<Record<string, unknown>> } | undefined)?.activities ?? []).find(
    (row) => row.catalogKey === 'recover',
  );
  expect(recover?.schedule).toMatchObject({ kind: 'weekly_count', times: 3, minutesEach: 300 });

  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled();
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.getByText('160 h')).toHaveCount(0);
  await expect(page.locator('[data-tone="complete"][data-step="4"]')).toHaveCount(0);
  await shot(page, '03-week-after-correction-390', true);

  await page.getByRole('button', { name: 'Ver mi tiempo' }).click();
  await expect(page.getByText('81 h 30 min', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/supera la semana/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu semana está lista para confirmar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible({ timeout: 30_000 });

  const confirmed = await readServerDraft(page);
  expect(confirmed.body.confirmed).toBe(true);

  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(`${EVIDENCE}/frequency-32-regression-traffic.json`, JSON.stringify({ email, traffic, recover }, null, 2));
});

test('C1: a rejected later edit does not confirm the previous revision', async ({ page }) => {
  const email = `inv.c1.staleconfirm.${Date.now()}@fixtures.mk.invalid`;
  const traffic: Traffic[] = [];
  await register(page, email, traffic);

  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.getByRole('button', { name: 'Agregar descanso' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Cuidado personal, no seleccionada/ }).click();
  await page.getByRole('button', { name: 'Configurar mis actividades' }).click();
  await page.getByRole('button', { name: 'Configurar descanso' }).click();
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await page.getByLabel('Descanso cada día, horas').selectOption('8');
  await page.getByLabel('Descanso cada día, minutos').selectOption('0');
  await page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Recuperación' })).toBeVisible({ timeout: 15_000 });
  await chooseOrganizeMode(page, 'La hago varias veces por semana');
  await page.getByLabel('Sesiones por semana').fill('3');
  await page.getByLabel('Duración de cada sesión, horas').selectOption('1');
  await page.getByLabel('Duración de cada sesión, minutos').selectOption('0');
  await page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Cuidado personal' })).toBeVisible({ timeout: 15_000 });
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('3.5');
  await closeSheet(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: 'Ver mi tiempo' }).click();
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();

  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('heading', { name: 'Dale un lugar a cada actividad' })).toBeVisible();

  await page.route('**/api/v1/life/foundation/draft', async (route) => {
    if (route.request().method() !== 'PUT') {
      await route.continue();
      return;
    }
    let payload: { activities?: Array<{ catalogKey?: string; id?: string; schedule?: { times?: number } }> } = {};
    try {
      payload = (route.request().postDataJSON() as { payload?: typeof payload }).payload ?? {};
    } catch {
      payload = {};
    }
    const recover = payload.activities?.find((row) => row.catalogKey === 'recover');
    if (recover?.schedule?.times === 2) {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'SCHEDULE_SHAPE',
          message: 'La frecuencia va de 1 a 21.',
          details: { field: 'times', value: 2, activityId: recover.id },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.getByRole('button', { name: /Recuperación/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Recuperación' })).toBeVisible();
  await page.getByLabel('Sesiones por semana').fill('2');
  await page.getByRole('dialog').getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ }).click();
  await expect(page.getByRole('alert').getByText('No se pudo guardar')).toBeVisible({ timeout: 15_000 });

  await page.keyboard.press('Escape');
  const confirmsBefore = traffic.filter((row) => row.method === 'POST' && row.path.endsWith('/confirm')).length;
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.locator('[data-flow-step="2"]')).toBeVisible();
  const confirmsAfter = traffic.filter((row) => row.method === 'POST' && row.path.endsWith('/confirm')).length;
  expect(confirmsAfter).toBe(confirmsBefore);
  expect(confirmsAfter).toBe(0);
});
