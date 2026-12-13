import { expect, test, type Page } from '@playwright/test';
import {
  chooseOrganizeMode,
  chooseTracking,
  closeSheet,
  createNamed,
  openCard,
  openGroup,
  openPicked,
  pickWeekdays,
  renameActivity,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3026';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4023';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase2b-evidence';

test.describe.configure({ mode: 'serial', timeout: 240_000 });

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
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();
  await waitSaved(page);

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Consumo de agua, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await expect(page.getByRole('button', { name: /Cocinar, actividad habitual/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Me gustaría hacerlo' }).click();
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Aprender, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Ya lo hago' }).click();
  await createNamed(page, 'Trabajo principal', 'work');
  await createNamed(page, 'Proyecto freelance', 'work');
  await openPicked(page);
  await page.getByRole('button', { name: 'Aprender', exact: true }).click();
  await renameActivity(page, 'Aprender italiano');
  await closeSheet(page);
  await waitSaved(page);
  await page.screenshot({ path: `${EVIDENCE}/01-inventory.png`, fullPage: true });

  await reloadFoundation(page);
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();
  const picked = page.getByRole('button', { name: /Tus actividades/ });
  if ((await picked.getAttribute('aria-expanded')) !== 'true') await picked.click();
  await expect(page.getByText('Trabajo principal')).toBeVisible();
  await expect(page.getByText('Aprender italiano')).toBeVisible();
  await expect(page.getByText('Cocinar')).toBeVisible();
  await expect(page.getByText('Gimnasio')).toBeVisible();
  await expect(page.getByText('Dormir')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/02-reload-inventory.png`, fullPage: true });

  await expect(page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ })).toBeVisible();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await expect(page.getByText('Por configurar')).toBeVisible();

  await openCard(page, 'Dormir');
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await page.getByLabel('Descanso cada día, horas').selectOption('7');
  await page.getByLabel('Descanso cada día, minutos').selectOption('30');
  await expect(page.getByLabel('Descanso cada día, horas')).toHaveValue('7');
  await expect(page.getByLabel('Descanso cada día, minutos')).toHaveValue('30');
  await page.screenshot({ path: `${EVIDENCE}/03-editor-sleep.png`, fullPage: true });
  await closeSheet(page);

  await openCard(page, 'Trabajo principal');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await expect(page.getByLabel('Hasta, hora')).toBeVisible();
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);

  await openCard(page, 'Proyecto freelance');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await expect(page.getByLabel('Horas por semana, sin distribución concreta')).toBeVisible();
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('8');
  await closeSheet(page);

  await openCard(page, 'Gimnasio');
  await closeSheet(page);

  await openCard(page, 'Fútbol');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  const dialog = page.getByRole('dialog');
  for (const day of ['L', 'M', 'X', 'J', 'V']) {
    const button = dialog.getByRole('button', { name: day, exact: true });
    if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
  }
  const sunday = dialog.getByRole('button', { name: 'D', exact: true });
  if ((await sunday.getAttribute('aria-pressed')) !== 'true') await sunday.click();
  await page.getByLabel('Desde, hora').selectOption('11');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await chooseTracking(page, 'Seguimiento requerido');
  await closeSheet(page);

  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);

  await openCard(page, 'Consumo de agua');
  await page.getByLabel(/Objetivo, litros/).fill('2.5');
  await closeSheet(page);
  await waitSaved(page);

  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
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

  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await page.getByText('Detalle de las cifras').click();
  await expect(page.getByText('43 h').first()).toBeVisible();
  await expect(page.getByText('66 h').first()).toBeVisible();
  await expect(page.getByText('109 h').first()).toBeVisible();
  await expect(page.getByText('125 h').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/07-time-after.png`, fullPage: true });

  await waitSaved(page);
  await reloadFoundation(page);
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: /Revisa tu rutina|Tu semana está lista para confirmar|Terminemos de organizar tu semana/ })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/08-review.png`, fullPage: true });

  const token = await page.evaluate(() => sessionStorage.getItem('mk-life-slice-token'));
  const before = await request.get(`${API}/api/v1/life/template`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const beforeBody = (await before.json()) as { incorporatedCount: number; realizationCount: number };
  expect(beforeBody.incorporatedCount).toBe(0);
  expect(beforeBody.realizationCount).toBe(0);

  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible();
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

  const habitualTab = page.getByRole('tab', { name: 'Rutina habitual' });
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
