import { expect, test } from '@playwright/test';
import {
  beginInventory,
  chooseOrganizeMode,
  closeSheet,
  confirmCatalogSchedule,
  configureHours,
  createNamed,
  openCard,
  openExtras,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
  configureRestFlexible,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3070';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-ux-evidence';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 720_000 });

async function waitReady(page: import('@playwright/test').Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

test('twenty mixed activities can be configured and confirmed', async ({ page }) => {
  const email = `ux.twenty.${Date.now()}@fixtures.mk.invalid`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await waitReady(page);
  await beginInventory(page);

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  for (const name of ['Gimnasio', 'Fútbol', 'Caminar', 'Alimentarme', 'Cuidado personal']) {
    await page.getByRole('button', { name: new RegExp(`${name}, (no seleccionada|actividad habitual)`) }).click();
  }
  await openExtras(page);
  await page.getByRole('button', { name: /Consumo de agua, (no seleccionada|actividad habitual)/ }).click();

  await openGroup(page, 'Trabajo y dinero');
  for (const name of ['Trabajar', 'Segundo trabajo', 'Estudiar']) {
    await page.getByRole('button', { name: new RegExp(`${name}, (no seleccionada|actividad habitual)`) }).click();
  }
  await createNamed(page, 'Turno noche', 'work');
  await createNamed(page, 'Freelance', 'work');

  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Leer, (no seleccionada|actividad habitual)/ }).click();
  await page.getByRole('button', { name: /Meditar, (no seleccionada|actividad habitual)/ }).click();
  await page.getByRole('tab', { name: 'Me gustaría hacerlo' }).click();
  await page.getByRole('button', { name: /Aprender, (no seleccionada|actividad habitual)/ }).click();
  await page.getByRole('tab', { name: 'Ya lo hago' }).click();

  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, (no seleccionada|actividad habitual)/ }).click();
  await page.getByRole('button', { name: /Amigos, (no seleccionada|actividad habitual)/ }).click();

  await openGroup(page, 'Vida cotidiana');
  for (const name of ['Cocinar', 'Limpiar', 'Trasladarme']) {
    await page.getByRole('button', { name: new RegExp(`${name}, (no seleccionada|actividad habitual)`) }).click();
  }
  await waitSaved(page);
  await page.screenshot({ path: `${EVIDENCE}/14-twenty-activities.png`, fullPage: false });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.screenshot({ path: `${EVIDENCE}/14-twenty-320.png`, fullPage: false });
  await page.setViewportSize({ width: 430, height: 844 });
  await page.screenshot({ path: `${EVIDENCE}/14-twenty-430.png`, fullPage: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${EVIDENCE}/14-twenty-1280.png`, fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);

  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByRole('dialog').getByLabel('Desde, hora').selectOption('09');
  await page.getByRole('dialog').getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);

  await openCard(page, 'Turno noche');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await page.getByRole('dialog').getByRole('button', { name: 'Todos los días' }).click();
  await page.getByRole('dialog').getByLabel('Desde, hora').selectOption('22');
  await page.getByRole('dialog').getByLabel('Hasta, hora').selectOption('06');
  await closeSheet(page);

  await configureHours(page, 'Freelance', '8');
  await configureHours(page, 'Segundo trabajo', '6');
  await configureHours(page, 'Estudiar', '4');
  await configureHours(page, 'Leer', '2');
  await configureHours(page, 'Tiempo en familia', '4');
  await configureHours(page, 'Amigos', '2');
  await configureHours(page, 'Trasladarme', '3');

  await confirmCatalogSchedule(page, 'Gimnasio');
  await confirmCatalogSchedule(page, 'Caminar');
  await confirmCatalogSchedule(page, 'Alimentarme');
  await confirmCatalogSchedule(page, 'Cuidado personal');
  await confirmCatalogSchedule(page, 'Meditar');
  await confirmCatalogSchedule(page, 'Cocinar');
  await confirmCatalogSchedule(page, 'Limpiar');

  await openCard(page, 'Fútbol');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await page.getByRole('dialog').getByRole('button', { name: 'Domingo' }).click();
  await page.getByRole('dialog').getByLabel('Desde, hora').selectOption('11');
  await page.getByRole('dialog').getByLabel('Hasta, hora').selectOption('13');
  await closeSheet(page);

  await openCard(page, 'Consumo de agua');
  await page.getByLabel(/Objetivo, litros/).fill('2.5');
  await closeSheet(page);
  await waitSaved(page);
  await page.screenshot({ path: 'apps/web/app/prototipos/vida/phase-3.5b-evidence/08-twenty-setup-390.png', fullPage: true });

  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  const gymDays = page.getByRole('group', { name: 'Asignar Gimnasio a un día' });
  if (await gymDays.count()) {
    await gymDays.getByRole('button', { name: 'Lunes' }).click();
    await page.getByRole('button', { name: 'Poner hora' }).first().click();
    await page.getByLabel('Desde, hora').selectOption('19');
    await page.getByLabel('Hasta, hora').selectOption('20');
    await page.getByRole('button', { name: 'Guardar horario' }).click();
  }
  await waitSaved(page);
  await expect(page.getByText('Actividades pendientes de configurar')).toHaveCount(0);

  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await expect(page.getByText(/Has configurado 1 de/)).toHaveCount(0);
  await page.screenshot({ path: `${EVIDENCE}/19-analysis-complete.png`, fullPage: false });
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: /Revisa tu rutina|Tu semana está lista para confirmar/ })).toBeVisible();
  await skipPendingGroups(page);
  const confirm = page.getByRole('button', { name: 'Confirmar mi rutina' });
  const overload = page.getByRole('checkbox', { name: /Mantengo esta estimación, aunque supere la semana/ });
  await expect(overload.or(confirm)).toBeVisible({ timeout: 20_000 });
  if (await overload.isVisible()) {
    await page.screenshot({ path: `${EVIDENCE}/20-review-incomplete.png`, fullPage: false });
    await overload.click({ force: true });
    await expect(page.getByText('Mantienes esta estimación aunque supere la semana')).toBeVisible({
      timeout: 30_000,
    });
  }
  await expect(confirm).toBeEnabled({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/21-review-valid.png`, fullPage: false });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.screenshot({ path: `${EVIDENCE}/21-review-valid-320.png`, fullPage: false });
  await page.setViewportSize({ width: 430, height: 844 });
  await page.screenshot({ path: `${EVIDENCE}/21-review-valid-430.png`, fullPage: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${EVIDENCE}/21-review-valid-1280.png`, fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/22-success.png`, fullPage: false });
});
