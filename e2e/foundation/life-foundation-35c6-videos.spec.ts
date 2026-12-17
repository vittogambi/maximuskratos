import { expect, test } from '@playwright/test';
import { beginInventory, openGroup, skipPendingGroups, waitSaved } from './life-foundation-flow';
import {
  confirmRoutine,
  goInsight,
  goReview,
  goSetup,
  goWeek,
  pause,
  pickQuick,
  register,
  sleepClockAllDays,
  WEB,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 480_000 });
test.use({
  viewport: { width: 390, height: 844 },
  video: { mode: 'on', size: { width: 390, height: 844 } },
});

test('VIDEO 1 new account through confirm week and home', async ({ page }) => {
  await register(page, `c6.vid1.${Date.now()}@fixtures.mk.invalid`);
  await pause(page, 800);
  await beginInventory(page);
  await pause(page);
  await sleepClockAllDays(page);
  await pause(page);
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await pickQuick(page, 'Comidas');
  await pause(page);
  await goSetup(page);
  await pause(page);
  const hours = ['40', '8', '6'];
  for (let i = 0; i < 10; i += 1) {
    const action = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
    if ((await action.count()) === 0) break;
    const label = ((await action.textContent()) ?? '').trim();
    if (label.includes('Usar propuesta')) {
      await action.click();
      await waitSaved(page);
      await pause(page, 400);
      continue;
    }
    await action.click();
    await page.getByLabel('Horas en toda la semana').fill(hours.shift() ?? '6');
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
    await pause(page, 400);
  }
  await goWeek(page);
  await pause(page, 1000);
  await goInsight(page);
  await pause(page, 1000);
  await goReview(page);
  await pause(page);
  await skipPendingGroups(page);
  await confirmRoutine(page);
  await pause(page, 1000);
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await pause(page, 1000);
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.getByRole('link', { name: 'Ver mi semana' }).first()).toBeVisible({ timeout: 30_000 });
  await pause(page, 1200);
});

test('VIDEO 2 frequency 32 then correct to 3', async ({ page }) => {
  await register(page, `c6.vid2.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page);
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await pickQuick(page, 'Trabajo');
  await goSetup(page);
  await pause(page);
  await page.getByLabel('Sesiones por semana').fill('32');
  await expect(page.getByText('Elige entre 1 y 21 sesiones por semana')).toBeVisible();
  await pause(page, 1200);
  await page.getByLabel('Sesiones por semana').fill('3');
  await page.getByLabel('Duración de cada sesión, horas').selectOption('1');
  await page.getByRole('button', { name: /^Guardar$/ }).click();
  await waitSaved(page);
  await pause(page);
  const proposal = page.getByRole('button', { name: 'Usar propuesta' });
  if (await proposal.isVisible().catch(() => false)) {
    await proposal.click();
    await waitSaved(page);
  } else {
    await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
    await page.getByLabel('Horas en toda la semana').fill('40');
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
  }
  await goWeek(page);
  await goInsight(page);
  await pause(page, 800);
  await goReview(page);
  await skipPendingGroups(page);
  await confirmRoutine(page);
  await pause(page, 800);
});

test('VIDEO 3 calendar assign clock move undo', async ({ page }) => {
  await register(page, `c6.vid3.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Entrenamiento');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await goSetup(page);
  while ((await page.getByRole('button', { name: 'Usar propuesta' }).count()) > 0) {
    await page.getByRole('button', { name: 'Usar propuesta' }).first().click();
    await waitSaved(page);
  }
  await goWeek(page);
  await pause(page, 800);
  await page.getByRole('tablist', { name: 'Elegir día' }).getByRole('button', { name: 'Miércoles' }).click();
  await pause(page, 600);
  await page.getByRole('group', { name: /Asignar Gimnasio/ }).getByRole('button', { name: 'Miércoles' }).click();
  await waitSaved(page);
  await pause(page, 800);
  await page.getByRole('button', { name: 'Poner hora' }).first().click();
  await page.getByLabel('Desde, hora').selectOption('18');
  await page.getByLabel('Hasta, hora').selectOption('19');
  await pause(page, 600);
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);
  await pause(page);
  await page.getByRole('tablist', { name: 'Elegir día' }).getByRole('button', { name: 'Jueves' }).click();
  await page.getByRole('button', { name: /Mover a/ }).first().click();
  await waitSaved(page);
  await pause(page, 800);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await pause(page, 1000);
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await pause(page, 1200);
});

test('VIDEO 4 Vittorio football Sunday and Monday', async ({ page }) => {
  await register(page, `c6.vid4.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Trabajo');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await goSetup(page);
  await page.locator('[data-activity="work"] button').first().click();
  await page.getByRole('button', { name: 'Horario fijo' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: /días y horarios/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Desde, hora').selectOption('09');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await page.getByRole('button', { name: 'Añadir otro intervalo' }).click();
  await pause(page, 500);
  await page.getByLabel('Desde, hora').nth(1).selectOption('14');
  await page.getByLabel('Hasta, hora').nth(1).selectOption('18');
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes a viernes' }).nth(1).click();
  await page.getByRole('button', { name: /^Guardar/ }).click();
  await waitSaved(page);
  await page.locator('[data-activity="football"] button').first().click();
  if (await page.getByRole('button', { name: 'Cambiar' }).isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Cambiar' }).click();
  }
  await page.getByRole('dialog').getByRole('radio', { name: /días y horarios/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Domingo', exact: true }).click();
  await page.getByLabel('Desde, hora').selectOption('10');
  await page.getByLabel('Hasta, hora').selectOption('12');
  await page.getByRole('button', { name: 'Añadir otro intervalo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes', exact: true }).nth(1).click();
  await page.getByLabel('Desde, hora').nth(1).selectOption('19');
  await page.getByLabel('Hasta, hora').nth(1).selectOption('21');
  await pause(page, 800);
  await page.getByRole('button', { name: /^Guardar/ }).click();
  await waitSaved(page);
  while ((await page.getByRole('button', { name: 'Usar propuesta' }).count()) > 0) {
    await page.getByRole('button', { name: 'Usar propuesta' }).first().click();
    await waitSaved(page);
  }
  const recover = page.locator('[data-activity="recover"]');
  if (await recover.getByRole('button', { name: 'Tiempo semanal aproximado' }).isVisible().catch(() => false)) {
    await recover.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
    await page.getByLabel('Horas en toda la semana').fill('3');
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
  }
  await goWeek(page);
  await pause(page, 1200);
  await page.getByRole('button', { name: 'Semana', exact: true }).click();
  await pause(page, 1200);
  await goInsight(page);
  await pause(page, 800);
  await goReview(page);
  await skipPendingGroups(page);
  await confirmRoutine(page);
  await pause(page, 1000);
});
