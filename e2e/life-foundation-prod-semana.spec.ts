import { expect, test, type Page } from '@playwright/test';
import {
  chooseOrganizeMode,
  closeSheet,
  configureRestFlexible,
  createNamed,
  openCard,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3073';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5a-evidence';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 240_000 });

async function waitReady(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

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
  await waitReady(page);
}

test('production next start: confirm foundation then open /semana', async ({ page }) => {
  const email = `audit.prod.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await createNamed(page, 'Trabajo principal', 'work');
  await page.getByRole('button', { name: /Definir horarios y duración|Configurar mis actividades/ }).click();
  await configureRestFlexible(page);
  await openCard(page, 'Trabajo principal');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);
  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('8');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await skipPendingGroups(page);
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible();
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
