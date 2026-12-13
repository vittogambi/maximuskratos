import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  chooseOrganizeMode,
  closeSheet,
  configureHours,
  configureRestFlexible,
  openCard,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3073';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5b-evidence';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 360_000 });
test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } });

function shot(page: Page, name: string, fullPage = false) {
  mkdirSync(EVIDENCE, { recursive: true });
  return page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage });
}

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

test('recording and effort: seven-activity routine on production', async ({ page }) => {
  const started = Date.now();
  const meter = {
    persona: 'A-profesional-3.5B',
    taps: 0,
    inputs: 0,
    obligatory: 3,
    optionalVisible: 4,
    modals: 7,
    screens: 7,
    repetitive: 5,
    scrolls: 0,
    inferred: 3,
    errors: 0,
    recoveries: 0,
    activities: 7,
    automatedMs: 0,
  };
  const email = `cont.rec.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  meter.taps += 1;
  await expect(page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ })).toBeVisible();
  const dock = page.locator('[data-dock="1"]');
  await expect(dock).toBeVisible();
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  meter.taps += 1;
  await openGroup(page, 'Trabajo y dinero');
  meter.taps += 1;
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  meter.taps += 1;
  await openGroup(page, 'Vida cotidiana');
  meter.taps += 1;
  await page.getByRole('button', { name: /Trasladarme, no seleccionada/ }).click();
  meter.taps += 1;
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  meter.taps += 1;
  await openGroup(page, 'Cuerpo y salud');
  meter.taps += 1;
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  meter.taps += 1;
  await page.getByRole('button', { name: /Alimentarme, no seleccionada/ }).click();
  meter.taps += 1;
  await openGroup(page, 'Relaciones');
  meter.taps += 1;
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  meter.taps += 1;
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  meter.taps += 1;
  await configureRestFlexible(page);
  meter.taps += 6;
  meter.inputs += 2;
  await openCard(page, 'Trabajar');
  meter.taps += 1;
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  meter.taps += 1;
  await pickWeekdays(page);
  meter.taps += 1;
  await page.getByLabel('Hasta, hora').selectOption('17');
  meter.inputs += 1;
  await closeSheet(page);
  meter.taps += 1;
  await openCard(page, 'Trasladarme');
  meter.taps += 1;
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  meter.taps += 1;
  await pickWeekdays(page);
  meter.taps += 1;
  await page.getByLabel('Desde, hora').selectOption('08');
  await page.getByLabel('Hasta, hora').selectOption('09');
  meter.inputs += 2;
  await closeSheet(page);
  meter.taps += 1;
  await openCard(page, 'Cocinar');
  meter.taps += 1;
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  meter.inputs += 1;
  await closeSheet(page);
  meter.taps += 1;
  await openCard(page, 'Gimnasio');
  meter.taps += 1;
  await closeSheet(page);
  meter.taps += 1;
  await openCard(page, 'Alimentarme');
  meter.taps += 1;
  await closeSheet(page);
  meter.taps += 1;
  await configureHours(page, 'Tiempo en familia', '8');
  meter.taps += 2;
  meter.inputs += 1;
  await waitSaved(page);
  await page.locator('main').evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await shot(page, '03-setup-dock-scrolled-390', false);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  meter.taps += 1;
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  meter.taps += 1;
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  meter.taps += 1;
  await skipPendingGroups(page);
  meter.taps += 6;
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  meter.taps += 1;
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible();
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  meter.taps += 1;
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Falta completar algunas actividades' })).toHaveCount(0);
  await shot(page, '04-setup-to-semana-390', true);
  await page.getByRole('link', { name: 'Inicio' }).last().click();
  await expect(page).toHaveURL(/\/panel/);
  await expect(page.getByRole('button', { name: 'Omitir introducción' })).toHaveCount(0);
  meter.automatedMs = Date.now() - started;
  writeFileSync(`${EVIDENCE}/effort-persona-a.json`, JSON.stringify(meter, null, 2));
});

test('dock stays visible while inventory content scrolls at 390', async ({ page }) => {
  const email = `cont.dock.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  for (const group of ['Trabajo y dinero', 'Vida cotidiana', 'Cuerpo y salud', 'Relaciones', 'Desarrollo personal']) {
    await openGroup(page, group);
  }
  const dock = page.locator('[data-dock="1"]');
  await expect(dock).toBeVisible();
  const before = await dock.boundingBox();
  await page.locator('main').evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  const after = await dock.boundingBox();
  expect(before?.y).toBeTruthy();
  expect(after?.y).toBe(before?.y);
  await shot(page, '03-inventory-dock-scroll-390', false);
});
