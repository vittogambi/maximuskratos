import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { beginInventory, skipPendingGroups, waitSaved } from './life-foundation-flow';
import {
  EVIDENCE,
  confirmRoutine,
  goInsight,
  goReview,
  goSetup,
  goWeek,
  pickQuick,
  register,
  WEB,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 360_000 });

const RESP = `${EVIDENCE}/04-responsive`;

const SIZES = [
  { width: 320, height: 568, prefix: '320' },
  { width: 360, height: 800, prefix: '360' },
  { width: 430, height: 932, prefix: '430' },
  { width: 768, height: 1024, prefix: '768' },
  { width: 1280, height: 800, prefix: '1280' },
  { width: 1440, height: 900, prefix: '1440' },
] as const;

async function shot(page: Page, name: string, fullPage = false) {
  mkdirSync(RESP, { recursive: true });
  await page.screenshot({ path: `${RESP}/${name}.png`, fullPage, animations: 'disabled' });
}

async function shotSizes(page: Page, suffix: string) {
  for (const size of SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    await shot(page, `${size.prefix}-${suffix}`);
  }
}

test('missing first sleep setup home week at 320 360 430 768 1280 1440', async ({ page }) => {
  await register(page, `c6.gaps.${Date.now()}@fixtures.mk.invalid`, { width: 390, height: 844 });
  await shotSizes(page, 'first-screen');

  await beginInventory(page);
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me acuesto, minutos').selectOption('00');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByLabel('Me levanto, minutos').selectOption('00');
  await shotSizes(page, 'sleep');
  await page.getByRole('button', { name: 'Todos los días' }).click();
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);

  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await goSetup(page);
  const first = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
  await first.click();
  if (await page.getByLabel('Horas en toda la semana').isVisible().catch(() => false)) {
    await page.getByLabel('Horas en toda la semana').fill('40');
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
  } else {
    await waitSaved(page);
  }
  const second = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
  if (await second.isVisible().catch(() => false)) {
    await second.click();
    if (await page.getByLabel('Horas en toda la semana').isVisible().catch(() => false)) {
      await page.getByLabel('Horas en toda la semana').fill('8');
      await page.getByRole('button', { name: 'Guardar' }).first().click();
      await waitSaved(page);
    } else {
      await waitSaved(page);
    }
  }
  await shotSizes(page, 'setup');

  await goWeek(page);
  await shotSizes(page, 'agenda');
  await goInsight(page);
  await shotSizes(page, 'analysis');
  await goReview(page);
  await shotSizes(page, 'confirm');
  await skipPendingGroups(page);
  await confirmRoutine(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await page.locator('h1').first().waitFor({ timeout: 30_000 });
  await shotSizes(page, 'week-after');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await page.getByRole('heading', { name: 'Inicio' }).waitFor({ timeout: 30_000 });
  await shotSizes(page, 'home');
});
