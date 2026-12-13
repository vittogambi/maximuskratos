import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addSleep, beginInventory, openGroup } from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3073';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5c-evidence/c2';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 120_000 });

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

test('C2 first viewport shows sleep and real options at 390', async ({ page }) => {
  mkdirSync(EVIDENCE, { recursive: true });
  await register(page, `inv.c2.view.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await expect(page.getByRole('heading', { name: '¿Cómo es tu semana?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tengo un horario' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trabajo' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/01-step1-first-viewport-390.png` });
  await addSleep(page);
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await expect(page.getByText(/hasta el día siguiente/)).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/02-sleep-inline-390.png`, fullPage: true });
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await page.getByRole('button', { name: 'Entrenamiento' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar propuesta' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/03-setup-proposal-390.png`, fullPage: true });
});
