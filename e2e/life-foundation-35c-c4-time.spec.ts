import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addSleep, beginInventory, openGroup, skipPendingGroups, waitSaved } from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5c-evidence/c4';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 180_000 });

async function register(page: Page, email: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().clearCookies();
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
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

test('C4 time review shows load, remainder and confirmable rows', async ({ page }) => {
  mkdirSync(EVIDENCE, { recursive: true });
  await register(page, `inv.c4.time.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await addSleep(page);
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByRole('button', { name: 'Todos los días' }).click();
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Entrenamiento' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  for (let i = 0; i < 4; i += 1) {
    if (await page.getByRole('button', { name: 'Ver mi semana' }).isVisible().catch(() => false)) break;
    await expect(page.getByRole('button', { name: 'Usar propuesta' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Usar propuesta' }).first().click();
    await waitSaved(page);
  }
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled();
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: 'Ver cómo uso mi tiempo' }).click();
  await expect(page.getByRole('heading', { name: 'Así se reparte tu tiempo' })).toBeVisible();
  await expect(page.getByText('Tiempo sin describir según tu estimación')).toBeVisible();
  await expect(page.getByText('Tiempo libre')).toHaveCount(0);
  await page.screenshot({ path: `${EVIDENCE}/01-insight-390.png`, fullPage: true });
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/02-review-390.png` });
  await skipPendingGroups(page);
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();
});
