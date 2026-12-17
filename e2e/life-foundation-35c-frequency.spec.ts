import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addSleep, beginInventory, closeSheet, openExtras, openGroup, waitSaved } from './life-foundation-flow';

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

async function setSleepClock(page: Page, startHour: string, endHour: string) {
  await page.getByLabel('Me acuesto, hora').selectOption(startHour);
  await page.getByLabel('Me acuesto, minutos').selectOption('00');
  await page.getByLabel('Me levanto, hora').selectOption(endHour);
  await page.getByLabel('Me levanto, minutos').selectOption('00');
}

test('C1: 32 cannot save, does not create 160 h, and correcting to 3 confirms', async ({ page }) => {
  const email = `inv.c1.freq32.${Date.now()}@fixtures.mk.invalid`;
  const traffic: Traffic[] = [];
  await register(page, email, traffic);

  await beginInventory(page);
  await addSleep(page);
  await setSleepClock(page, '09', '18');
  await page.getByRole('button', { name: 'Todos los días' }).click();
  await expect(page.getByLabel('Me acuesto, hora')).toHaveValue('09');
  await expect(page.getByLabel('Me levanto, hora')).toHaveValue('18');
  await shot(page, '01-sleep-explicit-clock-390', true);
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Cuidado personal, no seleccionada/ }).click();
  await openExtras(page);
  const water = page.getByRole('button', { name: /Consumo de agua, no seleccionada/ });
  if (await water.isVisible().catch(() => false)) await water.click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  const sessions = page.getByLabel('Sesiones por semana');
  await sessions.fill('32');
  await page.getByLabel('Duración de cada sesión, horas').selectOption('5');
  await page.getByLabel('Duración de cada sesión, minutos').selectOption('0');
  await expect(page.getByText('Elige entre 1 y 21 sesiones por semana')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeDisabled();
  await shot(page, '02-recover-32-blocked-390', true);

  const putsWith32 = traffic.filter((row) => row.method === 'PUT' && row.times === 32);
  expect(putsWith32).toEqual([]);

  await sessions.fill('3');
  await expect(page.getByRole('button', { name: /^Guardar$/ })).toBeEnabled();
  await page.getByRole('button', { name: /^Guardar$/ }).click();
  await waitSaved(page);
  const useProposal = page.getByRole('button', { name: 'Usar propuesta' });
  if (await useProposal.isVisible().catch(() => false)) {
    await useProposal.click();
    await waitSaved(page);
  }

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

  await page.getByRole('button', { name: /Ver (mi|cómo uso mi) tiempo/ }).click();
  await expect(page.getByText('81 h 30 min', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/supera la semana/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible();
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

  await beginInventory(page);
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await page.getByLabel('Duración promedio, horas').selectOption('8');
  await page.getByLabel('Duración promedio, minutos').selectOption('0');
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Cuidado personal, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }).click();
  await page.getByLabel('Sesiones por semana').fill('3');
  await page.getByLabel('Duración de cada sesión, horas').selectOption('1');
  await page.getByLabel('Duración de cada sesión, minutos').selectOption('0');
  await page.getByRole('button', { name: /^Guardar$/ }).click();
  await waitSaved(page);
  const useProposal = page.getByRole('button', { name: 'Usar propuesta' });
  if (await useProposal.isVisible().catch(() => false)) {
    await useProposal.click();
    await waitSaved(page);
  } else {
    await page.getByRole('button', { name: /Cuidado personal/ }).first().click();
    await page.getByRole('button', { name: 'Cambiar' }).click();
    await page.getByRole('dialog').getByRole('radio', { name: /cierta cantidad de tiempo/ }).click();
    await page.getByLabel('Horas por semana, sin distribución concreta').fill('3.5');
    await closeSheet(page);
  }
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (mi|cómo uso mi) tiempo/ }).click();
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();

  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();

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
          message: 'Puedes elegir entre 1 y 21 veces por semana.',
          details: { field: 'times', value: 2, activityId: recover.id },
        }),
      });
      return;
    }
    await route.continue();
  });

  if (!(await page.getByLabel('Sesiones por semana').isVisible().catch(() => false))) {
    await page.locator('[data-activity="recover"] button').first().click();
  }
  await page.getByLabel('Sesiones por semana').fill('2');
  await page.getByRole('button', { name: /^Guardar$/ }).click();
  await expect(page.getByRole('alert').getByText('No se pudo guardar')).toBeVisible({ timeout: 15_000 });

  await page.keyboard.press('Escape');
  const confirmsBefore = traffic.filter((row) => row.method === 'POST' && row.path.endsWith('/confirm')).length;
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.locator('[data-flow-step="2"]')).toBeVisible();
  const confirmsAfter = traffic.filter((row) => row.method === 'POST' && row.path.endsWith('/confirm')).length;
  expect(confirmsAfter).toBe(confirmsBefore);
  expect(confirmsAfter).toBe(0);
});
