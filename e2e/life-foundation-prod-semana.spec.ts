import { expect, test } from '@playwright/test';
import { beginInventory, skipPendingGroups } from './life-foundation-flow';
import {
  goInsight,
  goReview,
  goSetup,
  goWeek,
  pickQuick,
  register,
  sleepClockAllDays,
  waitSaved,
  WEB,
} from './life-foundation-35c6-helpers';

const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5a-evidence';

test.describe.configure({ timeout: 240_000 });

test('production next start: confirm foundation then open /semana', async ({ page }) => {
  await register(page, `audit.prod.${Date.now()}@fixtures.mk.invalid`);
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
  await goWeek(page);
  await goInsight(page);
  await goReview(page);
  await skipPendingGroups(page);
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({
    timeout: 30_000,
  });
  await page.screenshot({ path: `${EVIDENCE}/prod-06-done.png`, fullPage: true });
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  const clientError = page.getByText(/Application error|Invariant|clientReferenceManifest|Unhandled Runtime Error/i);
  await expect(clientError).toHaveCount(0);
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('tab', { name: 'Rutina habitual' })).toBeVisible();
  await expect(page.getByText('Dormir').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/prod-07-semana.png`, fullPage: true });
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.locator('.mk-app-loading')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/prod-08-panel.png`, fullPage: true });
});
