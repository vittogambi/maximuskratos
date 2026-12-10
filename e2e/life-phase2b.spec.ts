import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3026';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4023';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase2b-evidence';

test.describe.configure({ mode: 'serial', timeout: 240_000 });

async function openGroup(page: Page, name: string) {
  const button = page.getByRole('button', { name: new RegExp(`^${name}`) }).first();
  await expect(button).toBeVisible();
  if ((await button.getAttribute('aria-expanded')) !== 'true') {
    await button.click();
  }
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

async function reloadFoundation(page: Page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function setClock(page: Page, startH: string, startM: string, endH: string, endM: string) {
  await page.getByLabel('Desde, hora').selectOption(startH);
  await page.getByLabel('Desde, minutos').selectOption(startM);
  await page.getByLabel('Hasta, hora').selectOption(endH);
  await page.getByLabel('Hasta, minutos').selectOption(endM);
}

test('foundation A-H persists, confirms and opens the real week', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/vida`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar/ })).toBeVisible();
  await expect(page.getByText('Guardado')).toBeVisible();
  await expect(page.locator('[data-access="blocked"]')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/00-welcome.png`, fullPage: true });
  const skipToken = await page.evaluate(() => sessionStorage.getItem('mk-life-slice-token'));
  const skipped = await request.get(`${API}/api/v1/journey/state`, {
    headers: { Authorization: `Bearer ${skipToken}` },
  });
  expect(skipped.status()).toBeGreaterThanOrEqual(400);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Construye tu semana' })).toBeVisible();
  await waitSaved(page);

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Consumo de agua, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await expect(page.getByRole('button', { name: /Cocinar, actividad habitual/ })).toBeVisible();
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
  const picked = page.getByRole('button', { name: /Tus actividades/ });
  if ((await picked.getAttribute('aria-expanded')) !== 'true') await picked.click();
  await expect(page.getByText('Trabajo principal')).toBeVisible();
  await expect(page.getByText('Aprender italiano')).toBeVisible();
  await expect(page.getByText('Cocinar')).toBeVisible();
  await expect(page.getByText('Gimnasio')).toBeVisible();
  await expect(page.getByText('Dormir')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/02-reload-inventory.png`, fullPage: true });

  await expect(page.getByRole('button', { name: /Organizar mis 6 actividades/ })).toBeVisible();
  await page.getByRole('button', { name: /Organizar mis 6 actividades/ }).click();
  await expect(page.getByText('Pendientes de configurar')).toBeVisible();

  await openCard(page, 'Dormir');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await expect(page.getByLabel('Descanso cada día, horas')).toHaveValue('7');
  await expect(page.getByLabel('Descanso cada día, minutos')).toHaveValue('30');
  await page.screenshot({ path: `${EVIDENCE}/03-editor-sleep.png`, fullPage: true });
  await closeSheet(page);

  await openCard(page, 'Trabajo principal');
  await page.getByRole('button', { name: 'Horarios recurrentes' }).click();
  await expect(page.getByLabel('Hasta, hora')).toBeVisible();
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);

  await openCard(page, 'Proyecto freelance');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await expect(page.getByLabel('Horas por semana, sin distribución concreta')).toBeVisible();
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
  await page.getByLabel('Seguimiento').selectOption('REQUIRED');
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
  await expect(page.getByText('67 h').first()).toBeVisible();
  await expect(page.getByText('109 h').first()).toBeVisible();
  await expect(page.getByText('126 h').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/04-time-before.png`, fullPage: true });

  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByText('Distribuir sesiones')).toBeVisible();
  const gymDays = page.getByRole('group', { name: /Asignar Gimnasio/ });
  await gymDays.getByRole('button', { name: 'L', exact: true }).click();
  await page.getByRole('button', { name: 'Poner hora' }).click();
  await setClock(page, '15', '00', '16', '00');
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(page.getByText(/coinciden/)).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/05-conflict.png`, fullPage: true });
  await page.getByRole('button', { name: /Resolver conflicto|coinciden/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Dos actividades coinciden' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar nuevo horario' }).click();
  await expect(page.getByRole('heading', { name: 'Dos actividades coinciden' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /coinciden/ })).toHaveCount(0);
  await page.screenshot({ path: `${EVIDENCE}/06-resolved.png`, fullPage: true });

  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await page.getByText('Detalle de las cifras').click();
  await expect(page.getByText('43 h').first()).toBeVisible();
  await expect(page.getByText('66 h').first()).toBeVisible();
  await expect(page.getByText('109 h').first()).toBeVisible();
  await expect(page.getByText('125 h').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/07-time-after.png`, fullPage: true });

  await waitSaved(page);
  await reloadFoundation(page);
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page.getByRole('heading', { name: 'Antes de confirmar' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/08-review.png`, fullPage: true });

  const token = await page.evaluate(() => sessionStorage.getItem('mk-life-slice-token'));
  const before = await request.get(`${API}/api/v1/life/template`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const beforeBody = (await before.json()) as { incorporatedCount: number; realizationCount: number };
  expect(beforeBody.incorporatedCount).toBe(0);
  expect(beforeBody.realizationCount).toBe(0);

  await page.getByRole('button', { name: 'Confirmar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu semana tiene un lugar' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/09-confirmed.png`, fullPage: true });

  const after = await request.get(`${API}/api/v1/life/template`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const afterBody = (await after.json()) as {
    incorporatedCount: number;
    wishCount: number;
    realizationCount: number;
    figures: { reservedMinutes: number; estimatedMinutes: number; totalMinutes: number; unblockedMinutes: number };
  };
  expect(afterBody.incorporatedCount).toBe(6);
  expect(afterBody.wishCount).toBe(1);
  expect(afterBody.realizationCount).toBe(0);
  expect(afterBody.figures.reservedMinutes).toBe(43 * 60);
  expect(afterBody.figures.estimatedMinutes).toBe(66 * 60);

  const habitualTab = page.getByRole('tab', { name: 'Semana habitual' });
  if (!(await habitualTab.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Ver mi semana' }).last().click({ force: true });
  }
  await expect(habitualTab).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-access="allowed"], [data-access="admin"]')).toBeVisible();
  await habitualTab.click();
  await expect(page.getByTestId('counts')).toHaveAttribute('data-incorporated', '6');
  await page.screenshot({ path: `${EVIDENCE}/10-habitual-after.png`, fullPage: true });

  await page.getByRole('tab', { name: 'Semana real' }).click();
  await page.getByRole('button', { name: 'Abrir la semana del reloj' }).click();
  await expect(page.getByRole('heading', { name: /,/ })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/11-real-week.png`, fullPage: true });

  await page.setViewportSize({ width: 320, height: 720 });
  await page.screenshot({ path: `${EVIDENCE}/12-320.png`, fullPage: true });
  await page.setViewportSize({ width: 430, height: 932 });
  await page.screenshot({ path: `${EVIDENCE}/13-430.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${EVIDENCE}/14-desktop.png`, fullPage: true });
});

test('vida is 404 when opened as an ordinary compile without flags', async ({ request }) => {
  const closed = process.env.MK_LIFE_CLOSED_WEB;
  test.skip(!closed, 'Set MK_LIFE_CLOSED_WEB to the no-flag web origin.');
  const response = await request.get(`${closed}/prototipos/vida`);
  expect(response.status()).toBe(404);
});
