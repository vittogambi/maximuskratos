import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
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
  sleepClockAllDays,
  WEB,
} from './life-foundation-35c6-helpers';

test.use({ browserName: 'webkit', viewport: { width: 390, height: 844 } });
test.describe.configure({ timeout: 240_000 });

test('webkit 390 first setup agenda home', async ({ page }) => {
  const dir = `${EVIDENCE}/04-responsive/webkit`;
  mkdirSync(dir, { recursive: true });
  await register(page, `c6.vis.wk.${Date.now()}@fixtures.mk.invalid`);
  await page.screenshot({ path: `${dir}/390-first-screen.png`, animations: 'disabled' });
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('8');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.screenshot({ path: `${dir}/390-setup.png`, fullPage: true, animations: 'disabled' });
  await goWeek(page);
  await page.screenshot({ path: `${dir}/390-agenda.png`, fullPage: true, animations: 'disabled' });
  await goInsight(page);
  await goReview(page);
  await skipPendingGroups(page);
  await confirmRoutine(page);
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await page.screenshot({ path: `${dir}/390-home.png`, animations: 'disabled' });
});
