import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { refuseLifeMutationDatabase } from '../apps/api/test/refuse-life-mutation-database';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  beginInventory,
  chooseOrganizeMode,
  closeSheet,
  configureHours,
  configureRestFlexible,
  createNamed,
  openCard,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3073';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4072';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5b-evidence';
const PASSWORD = 'LifeSlice2026!';
const SUITE_URL = process.env.MK_LIFE_SUITE_URL;

test.describe.configure({ timeout: 360_000 });
test.beforeAll(() => {
  refuseLifeMutationDatabase(SUITE_URL);
});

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

async function confirmFromReview(page: Page) {
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await skipPendingGroups(page);
  const overload = page.getByRole('checkbox', { name: /Mantengo esta estimación, aunque supere la semana/ });
  const confirm = page.getByRole('button', { name: 'Confirmar mi rutina' });
  await expect(overload.or(confirm)).toBeVisible({ timeout: 20_000 });
  if (await overload.isVisible()) {
    await overload.click({ force: true });
    await expect(page.getByText('Mantienes esta estimación aunque supere la semana')).toBeVisible({
      timeout: 20_000,
    });
  }
  await expect(confirm).toBeEnabled({ timeout: 20_000 });
  await confirm.click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible();
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function assertRecognizedWeek(page: Page) {
  await expect(page.getByRole('tab', { name: 'Rutina habitual' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Falta completar algunas actividades' })).toHaveCount(0);
  await expect(page.getByText('Dormir').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Actividades' }).click();
  await expect(page.locator('[data-rest="on"]')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Rutina habitual' }).click();
}

test('route 1: new account confirms and keeps continuity through Inicio', async ({ page }) => {
  const email = `cont.r1.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await shot(page, '01-inventory-390-first', false);
  const dock = page.locator('[data-dock="1"]');
  await expect(dock).toBeVisible();
  const dockBox = await dock.boundingBox();
  expect(dockBox).toBeTruthy();
  expect((dockBox?.y ?? 0) + (dockBox?.height ?? 0)).toBeLessThanOrEqual(844 + 8);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Entrenamiento, no seleccionada/ }).first().click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await configureHours(page, 'Trabajar', '40');
  await configureHours(page, 'Entrenamiento', '3');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await assertRecognizedWeek(page);
  await shot(page, '05-semana-confirmada-390', true);
  await page.getByRole('link', { name: 'Inicio' }).last().click();
  await expect(page).toHaveURL(/\/panel/, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/\/bienvenida/);
  await expect(page.getByRole('button', { name: 'Omitir introducción' })).toHaveCount(0);
  await expect(page.locator('.mk-app-loading')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeAttached({ timeout: 30_000 });
  await shot(page, '06-inicio-sin-bienvenida-390', false);
  await page.getByRole('link', { name: 'Semana' }).last().click();
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await assertRecognizedWeek(page);
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await assertRecognizedWeek(page);
});

test('route 2: seven-activity professional routine is recognized after confirm', async ({ page }) => {
  const email = `cont.r2.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Trasladarme, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Alimentarme, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Desde, hora').selectOption('09');
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);
  await openCard(page, 'Trasladarme');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Desde, hora').selectOption('08');
  await page.getByLabel('Hasta, hora').selectOption('09');
  await closeSheet(page);
  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);
  await openCard(page, 'Gimnasio');
  await closeSheet(page);
  await openCard(page, 'Alimentarme');
  await closeSheet(page);
  await configureHours(page, 'Tiempo en familia', '8');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await assertRecognizedWeek(page);
  await expect(page.getByText('Trabajar').first()).toBeVisible();
  await expect(page.getByText('Gimnasio').first()).toBeVisible();
});

test('route 3: fully flexible routine stays variable', async ({ page }) => {
  const email = `cont.r3.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await configureHours(page, 'Trabajar', '30');
  await configureHours(page, 'Tiempo en familia', '6');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina variable' })).toBeVisible();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await expect(page.getByRole('heading', { name: 'Tu rutina variable' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Falta completar algunas actividades' })).toHaveCount(0);
  await shot(page, '07-rutina-variable-390', true);
});

test('route 5: overnight work from 22:00 to 06:00 is recognized once', async ({ page }) => {
  const email = `cont.r5.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await createNamed(page, 'Turno nocturno', 'work');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Entrenamiento, no seleccionada/ }).first().click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await openCard(page, 'Turno nocturno');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Desde, hora').selectOption('22');
  await page.getByLabel('Hasta, hora').selectOption('06');
  await closeSheet(page);
  await configureHours(page, 'Entrenamiento', '3');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await assertRecognizedWeek(page);
  await expect(page.getByText('Turno nocturno').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Falta completar algunas actividades' })).toHaveCount(0);
});

test('route 6: old JSON at step 5 without temporal activities recovers', async ({ page, request }) => {
  const email = `cont.r6.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  expect(token).toBeTruthy();
  const OLD = JSON.parse(
    readFileSync(join(process.cwd(), 'e2e/fixtures/old-foundation-step5-empty.json'), 'utf8'),
  ) as Record<string, unknown>;
  delete OLD.comment;
  const current = await request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(current.ok()).toBeTruthy();
  const body = (await current.json()) as { revision: number };
  const saved = await request.put(`${API}/api/v1/life/foundation/draft`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: { expectedRevision: body.revision, payload: OLD },
  });
  expect(saved.ok()).toBeTruthy();
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  await expect(page.getByText(/todavía no tiene las actividades necesarias/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toHaveCount(0);
});

test('route 7: confirmed user can leave, return, and open Inicio without welcome', async ({ page }) => {
  const email = `cont.r7.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await configureHours(page, 'Trabajar', '20');
  await configureHours(page, 'Tiempo en familia', '4');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.context().clearCookies();
  await page.goto(`${WEB}/login`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/(panel|semana|fundacion|bienvenida)/, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/\/bienvenida$/);
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/panel/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Omitir introducción' })).toHaveCount(0);
  await expect(page.locator('.mk-app-loading')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeAttached({ timeout: 30_000 });
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await assertRecognizedWeek(page);
});

test('route 8: explicit welcome review remains available', async ({ page }) => {
  const email = `cont.r8.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await configureHours(page, 'Trabajar', '16');
  await configureHours(page, 'Tiempo en familia', '4');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await page.goto(`${WEB}/bienvenida?repaso=1`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/bienvenida\?repaso=1/);
  await expect(page.getByRole('button', { name: 'Omitir introducción' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Omitir introducción' }).click();
  await expect(page).toHaveURL(/\/(panel|semana)/, { timeout: 30_000 });
});

test('route 9: admin is exempt from foundation', async ({ page, request }) => {
  const email = `cont.r9.${Date.now()}@fixtures.mk.invalid`;
  const created = await request.post(`${API}/api/v1/auth/register`, { data: { email, password: PASSWORD } });
  expect(created.ok()).toBeTruthy();
  const body = (await created.json()) as { user?: { id: string } };
  refuseLifeMutationDatabase(SUITE_URL);
  execFileSync('psql', [SUITE_URL ?? '', '-v', 'ON_ERROR_STOP=1', '-c', `UPDATE users SET role = 'ADMIN' WHERE id = '${body.user?.id}';`], {
    stdio: 'pipe',
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/login`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/admin/, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/\/fundacion/);
});

test('route 10: a really incomplete routine stays incomplete', async ({ page }) => {
  const email = `cont.r10.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await expect(page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ })).toBeDisabled();
  await expect(page.getByText(/Cuéntanos cómo duermes|Indica cómo duermes/).first()).toBeVisible();
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  await expect(page.getByText(/Cuéntanos cómo duermes|Indica cómo duermes/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toHaveCount(0);
});

test('visual: rest and dock remain readable at 320, 390 and 430', async ({ page }) => {
  const email = `cont.visual.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  for (const size of [
    { name: '320', width: 320, height: 568 },
    { name: '360', width: 360, height: 800 },
    { name: '390', width: 390, height: 844 },
    { name: '430', width: 430, height: 932 },
    { name: '768', width: 768, height: 1024 },
    { name: '1280', width: 1280, height: 800 },
    { name: '1440', width: 1440, height: 900 },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await expect(page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ })).toBeVisible();
    const rest = page.locator('[data-rest="off"]');
    const box = await rest.boundingBox();
    expect(box).toBeTruthy();
    expect(box?.width ?? 0).toBeLessThanOrEqual(size.width);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, `rest-${size.name}-first`, false);
    await shot(page, `inventory-dock-${size.name}`, false);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await page.getByLabel('Duración promedio, horas').selectOption('8');
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);
  await expect(page.locator('[data-rest="on"]')).toBeVisible();
  await shot(page, '02-rest-on-390', false);
});

test('semana shows a retry when the template cannot be recovered', async ({ page }) => {
  const email = `cont.retry.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Entrenamiento, no seleccionada/ }).first().click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await configureHours(page, 'Trabajar', '40');
  await configureHours(page, 'Entrenamiento', '3');
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await confirmFromReview(page);
  await page.route('**/api/v1/life/template', (route) => route.abort());
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'No se pudo abrir Semana' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  await page.unroute('**/api/v1/life/template');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
});
