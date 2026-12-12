import { expect, test } from '@playwright/test';
import {
  chooseOrganizeMode,
  closeSheet,
  createNamed,
  openCard,
  openGroup,
  openPicked,
  pickWeekdays,
  renameActivity,
  skipPendingGroups,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3070';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 180_000 });

async function waitReady(page: import('@playwright/test').Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function register(page: import('@playwright/test').Page, email: string) {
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

test('welcome, rest requirement and incomplete analysis stay human', async ({ page }) => {
  const email = `ux.case1.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar/ })).toBeVisible();
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
  await expect(page.getByText('Sin guardar')).toHaveCount(0);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await expect(page.getByRole('heading', { name: '¿Qué haces en una semana normal?' })).toBeVisible();
  await expect(page.getByText('El descanso es necesario para confirmar')).toBeVisible();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Realizar trámites, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Segundo trabajo, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gestionar un negocio, no seleccionada/ }).click();
  await createNamed(page, 'Proyecto propio', 'work');
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Amigos, no seleccionada/ }).click();
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
  await page.getByRole('button', { name: /Configurar mis 6 actividades/ }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces cada actividad?' })).toBeVisible();
  await expect(page.getByText('La sección depende de cómo está programada')).toHaveCount(0);
  await expect(page.getByText('Empieza por tu descanso')).toBeVisible();
  await openCard(page, 'Realizar trámites');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await closeSheet(page);
  await waitSaved(page);
  await expect(page.getByText('1 de 6 actividades configuradas')).toBeVisible();
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.getByText('Tiempo flexible de hoy')).toHaveCount(0);
  await expect(page.getByText('Actividades pendientes de configurar')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await expect(page.getByText(/Has configurado 1 de 6/)).toBeVisible();
  await expect(page.getByText('Una semana tiene 168 horas')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page.getByRole('heading', { name: 'Terminemos de organizar tu semana' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Configurar descanso|Añadir descanso/ }).first()).toBeVisible();
});

test('A-H rename and rest duration stay reachable', async ({ page }) => {
  const email = `ux.ah.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Me gustaría hacerlo' }).click();
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Aprender, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Ya lo hago' }).click();
  await openPicked(page);
  await page.getByRole('button', { name: 'Aprender', exact: true }).click();
  await renameActivity(page, 'Aprender italiano');
  await closeSheet(page);
  await waitSaved(page);
  await expect(page.getByText('Aprender italiano')).toBeVisible();
});

test('a fully variable routine can confirm without invented clock blocks', async ({ page }) => {
  const email = `ux.variable.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar mis 3 actividades/ }).click();
  await openCard(page, 'Dormir');
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await closeSheet(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('30');
  await closeSheet(page);
  await openCard(page, 'Tiempo en familia');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('6');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina variable' })).toBeVisible();
  await expect(page.getByText('Tiempo flexible de hoy')).toHaveCount(0);
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await expect(page.getByText('Una semana tiene 168 horas')).toBeVisible();
  await expect(page.getByText(/Has configurado 1 de/)).toHaveCount(0);
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page.getByRole('heading', { name: 'Tu semana está lista para confirmar' })).toBeVisible();
  await skipPendingGroups(page);
  await page.getByRole('button', { name: 'Confirmar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu punto de partida está listo' })).toBeVisible();
  await page.screenshot({ path: 'apps/web/app/prototipos/vida/phase-ux-evidence/22-success.png', fullPage: false });
});

test('expired session never prints Invalid access token', async ({ page }) => {
  const email = `ux.session.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await waitSaved(page);
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    sessionStorage.removeItem('mk_access_token');
  });
  await page.context().clearCookies();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await expect(page.getByText('Tu sesión ha expirado')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
  await expect(page.getByText('Sin guardar')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
});

test('two tabs do not overwrite a newer draft silently', async ({ page, context }) => {
  const email = `ux.tabs.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await waitSaved(page);
  const other = await context.newPage();
  await other.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(other.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  const start = other.getByRole('button', { name: /Organizar mi semana|Continuar mi organización/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await openGroup(other, 'Cuerpo y salud');
  await expect(other.getByRole('button', { name: /Dormir, actividad habitual/ })).toBeVisible();
  await other.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await waitSaved(other);
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await expect(page.getByText('El borrador cambió en otra sesión')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gimnasio', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Trabajar, actividad habitual/ })).toHaveCount(0);
  await expect(page.locator('[data-mk-surface="member"][data-save="conflict"]')).toBeVisible();
  await other.reload({ waitUntil: 'load' });
  await expect(other.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(other.getByRole('button', { name: /Gimnasio, actividad habitual/ })).toBeVisible();
  await other.close();
});

test('confirm with an expired session never prints a technical error', async ({ page }) => {
  const email = `ux.confirm.session.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar mis 3 actividades/ }).click();
  await openCard(page, 'Dormir');
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await closeSheet(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('30');
  await closeSheet(page);
  await openCard(page, 'Tiempo en familia');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('6');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await skipPendingGroups(page);
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    sessionStorage.removeItem('mk_access_token');
  });
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Confirmar mi semana' }).click();
  await expect(page.getByText('Tu sesión ha expirado')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Tu punto de partida está listo' })).toHaveCount(0);
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
});

test('confirm waits for the pending autosave before asking the server', async ({ page }) => {
  const email = `ux.confirm.pending.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar mis 3 actividades/ }).click();
  await openCard(page, 'Dormir');
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await closeSheet(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('30');
  await closeSheet(page);
  await openCard(page, 'Tiempo en familia');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('6');
  await closeSheet(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await skipPendingGroups(page);
  await page.getByRole('button', { name: 'Confirmar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu punto de partida está listo' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
});

test('an expired access token refreshes once for overlapping saves', async ({ page }) => {
  const email = `ux.refresh.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await waitSaved(page);
  let refreshCount = 0;
  await page.route('**/api/v1/auth/refresh', async (route) => {
    refreshCount += 1;
    await route.continue();
  });
  await page.evaluate(() => {
    localStorage.setItem('mk_access_token', 'expired.access.token');
    sessionStorage.setItem('mk_access_token', 'expired.access.token');
  });
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Caminar, no seleccionada/ }).click();
  await waitSaved(page);
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
  await expect(page.getByText('Tu sesión ha expirado')).toHaveCount(0);
  expect(refreshCount).toBeGreaterThanOrEqual(1);
  expect(refreshCount).toBeLessThanOrEqual(2);
});

test('an expired access token still opens fundacion after refresh', async ({ page }) => {
  const email = `ux.enter.refresh.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.evaluate(() => {
    localStorage.setItem('mk_access_token', 'expired.access.token');
    sessionStorage.setItem('mk_access_token', 'expired.access.token');
  });
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar/ })).toBeVisible();
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
});

test('a failed refresh before entering fundacion goes to login', async ({ page }) => {
  const email = `ux.enter.fail.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.evaluate(() => {
    localStorage.setItem('mk_access_token', 'expired.access.token');
    sessionStorage.setItem('mk_access_token', 'expired.access.token');
  });
  await page.context().clearCookies();
  await page.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
});

test('offline autosave keeps the draft locally and never prints a token', async ({ page }) => {
  const email = `ux.offline.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await waitSaved(page);
  await page.context().setOffline(true);
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await expect(page.locator('[data-mk-surface="member"][data-save="offline"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
  await page.context().setOffline(false);
  await page.getByRole('button', { name: /Caminar, no seleccionada/ }).click();
  await waitSaved(page);
  await expect(page.locator('[data-saved="1"]')).toBeVisible();
});

test('queued autosaves keep the latest snapshot after a slow first PUT', async ({ page }) => {
  const email = `ux.queue.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let puts = 0;
  await page.route('**/api/v1/life/foundation/draft', async (route) => {
    puts += 1;
    if (puts === 1) await held;
    await route.continue();
  });
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await expect.poll(() => puts).toBe(1);
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  release();
  await waitSaved(page);
  await expect(page.getByRole('button', { name: /Dormir, actividad habitual/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Gimnasio, actividad habitual/ })).toBeVisible();
});
