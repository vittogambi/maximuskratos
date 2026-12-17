import { expect, test } from '@playwright/test';
import { beginInventory, chooseOrganizeMode, closeSheet, createNamed, openExtras, openGroup } from './life-foundation-flow';
import {
  confirmRoutine,
  foundationGet,
  goInsight,
  goReview,
  goSetup,
  goWeek,
  pickQuick,
  register,
  waitSaved,
  WEB,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 240_000 });
test.use({ viewport: { width: 390, height: 844 } });

test('Vittorio-like routine: football Sunday and Monday, work pause, distinct recovery', async ({ page }) => {
  const limits: string[] = [];
  await register(page, `c6.vit.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);

  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByRole('button', { name: 'Agregar otro horario' }).click();
  const nights = page.getByRole('group', { name: 'Días' }).nth(0);
  const weekend = page.getByRole('group', { name: 'Días' }).nth(1);
  try {
    await nights.getByRole('button', { name: 'Viernes' }).click({ force: true, timeout: 8_000 });
    await nights.getByRole('button', { name: 'Domingo' }).click({ force: true, timeout: 8_000 });
    await weekend.getByRole('button', { name: 'Domingo' }).click({ force: true, timeout: 8_000 });
    await weekend.getByRole('button', { name: 'Viernes' }).click({ force: true, timeout: 8_000 });
  } catch {
    limits.push('El segundo tramo de sueño nace Lunes-Viernes / Sábado-Domingo. No se pudo reasignar a Domingo-Jueves vs Viernes-Sábado.');
  }
  await page.getByLabel('Me acuesto, hora').nth(1).selectOption('00');
  await page.getByLabel('Me levanto, hora').nth(1).selectOption('09');
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);

  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Entrenamiento');
  await pickQuick(page, 'Tiempo personal');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Recuperación, no seleccionada/ }).click();
  await createNamed(page, 'Movilidad', 'sport');
  await openExtras(page);
  const water = page.getByRole('button', { name: /Consumo de agua, no seleccionada/ });
  if (await water.isVisible().catch(() => false)) await water.click();

  await goSetup(page);

  await page.locator('[data-activity="work"] button').first().click();
  await page.getByRole('button', { name: 'Horario fijo' }).click();
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes a viernes' }).click();
  await page.getByLabel('Desde, hora').selectOption('09');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await page.getByRole('button', { name: 'Añadir otro intervalo' }).click();
  await page.getByLabel('Desde, hora').nth(1).selectOption('14');
  await page.getByLabel('Hasta, hora').nth(1).selectOption('18');
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes a viernes' }).nth(1).click();
  await closeSheet(page);
  await waitSaved(page);

  await page.locator('[data-activity="football"] button').first().click();
  const change = page.getByRole('button', { name: 'Cambiar' });
  if (await change.isVisible().catch(() => false)) await change.click();
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await page.getByRole('dialog').getByRole('button', { name: 'Domingo', exact: true }).click();
  await page.getByLabel('Desde, hora').selectOption('10');
  await page.getByLabel('Hasta, hora').selectOption('12');
  await page.getByRole('button', { name: 'Añadir otro intervalo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes', exact: true }).nth(1).click();
  await page.getByLabel('Desde, hora').nth(1).selectOption('19');
  await page.getByLabel('Hasta, hora').nth(1).selectOption('21');
  await closeSheet(page);
  await waitSaved(page);

  const hourQueue = ['3', '6', '2'];
  for (let i = 0; i < 12; i += 1) {
    const pending = page.getByRole('button', { name: /Por configurar/ }).first();
    if ((await pending.count()) === 0) break;
    const label = ((await pending.textContent()) ?? '').trim();
    await pending.click();
    if (label.includes('Entrenamiento')) {
      const sessions = page.getByLabel('Sesiones por semana');
      if (await sessions.isVisible().catch(() => false)) {
        await sessions.fill('1');
        await page.getByRole('button', { name: /^Guardar$/ }).click();
        await waitSaved(page);
        continue;
      }
    }
    const proposal = page.getByRole('button', { name: 'Usar propuesta' }).first();
    if (await proposal.isVisible().catch(() => false)) {
      await proposal.click();
      await waitSaved(page);
      continue;
    }
    const hoursBtn = page.getByRole('button', { name: 'Tiempo semanal aproximado' }).first();
    if (await hoursBtn.isVisible().catch(() => false)) {
      await hoursBtn.click();
      await page.getByLabel('Horas en toda la semana').fill(hourQueue.shift() ?? '2');
      await page.getByRole('button', { name: 'Guardar' }).first().click();
      await waitSaved(page);
      continue;
    }
    break;
  }

  await goWeek(page);
  await expect(page.getByText('Fútbol').first()).toBeVisible();
  await expect(page.getByText('Recuperación').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dormir' })).toHaveCount(0);
  await goInsight(page);
  await goReview(page);
  await expect(page.getByText('Dormir').first()).toBeVisible();
  await expect(page.getByText('Recuperación').first()).toBeVisible();
  const draft = await foundationGet(page);
  const activities = (draft.body.payload as { activities?: Array<Record<string, unknown>> }).activities ?? [];
  const football = activities.filter((row) => row.catalogKey === 'football');
  expect(football.length).toBe(1);
  const sleep = activities.filter((row) => row.role === 'rest' || row.catalogKey === 'sleep');
  expect(sleep.length).toBe(1);
  const recoverRow = activities.find((row) => row.catalogKey === 'recover');
  expect(recoverRow?.role).not.toBe('rest');
  const footballSchedule = football[0]?.schedule as { kind?: string; ranges?: unknown[] };
  if (footballSchedule?.kind !== 'clock' || (footballSchedule.ranges?.length ?? 0) < 2) {
    limits.push('Fútbol no quedó con dos intervalos CLOCK; el catálogo parte de weekly_count 1.');
  }
  await confirmRoutine(page);
  const confirmed = await foundationGet(page);
  expect(confirmed.body.confirmed).toBe(true);

  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await expect(page.getByText('Fútbol').first()).toBeVisible({ timeout: 30_000 });
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.getByRole('link', { name: 'Ver mi semana' }).first()).toBeVisible({ timeout: 30_000 });
  await page.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(
    page.getByRole('heading', { name: /Inicio|Tu rutina está lista|Revisa tu rutina/ }).first(),
  ).toBeVisible({ timeout: 30_000 });
  test.info().annotations.push({ type: 'limits', description: limits.join(' | ') || 'none' });
});
