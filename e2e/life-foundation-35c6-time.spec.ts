import { expect, test } from '@playwright/test';
import {
  beginInventory,
  closeSheet,
  chooseOrganizeMode,
  pickWeekdays,
} from './life-foundation-flow';
import {
  confirmRoutine,
  foundationGet,
  goInsight,
  goReview,
  goSetup,
  goWeek,
  openGroup,
  pickQuick,
  register,
  sleepClockAllDays,
  sleepFlexibleHours,
  waitSaved,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 360_000 });
test.use({ viewport: { width: 390, height: 844 } });

test('scenario 1: exact 168 hours confirms without excess', async ({ page }) => {
  await register(page, `c6.168.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page, '00', '08');
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Tareas del hogar');
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('72');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await goWeek(page);
  await goInsight(page);
  await expect(page.getByText('168 h').first()).toBeVisible();
  await expect(page.getByText(/supera la semana/)).toHaveCount(0);
  await expect(page.getByText(/−|− /)).toHaveCount(0);
  await goReview(page);
  await confirmRoutine(page);
  const draft = await foundationGet(page);
  expect(draft.body.confirmed).toBe(true);
});

test('scenario 2: 176 h overload of 8 h needs explicit acceptance', async ({ page }) => {
  await register(page, `c6.176.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page, '00', '08');
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Tareas del hogar');
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('80');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await goWeek(page);
  await goInsight(page);
  await expect(page.getByText('176 h').first()).toBeVisible();
  await expect(page.getByText(/8 h/).first()).toBeVisible();
  await expect(page.getByText('El exceso queda a la derecha de las 168 h.')).toBeVisible();
  await expect(page.getByText('Tiempo libre')).toHaveCount(0);
  await goReview(page);
  await expect(page.getByRole('button', { name: 'Revisar la sobrecarga' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /Mantengo esta estimación, aunque supere la semana/ }).click({ force: true });
  await waitSaved(page);
  const draft = await foundationGet(page);
  expect((draft.body.payload as { overloadAccepted?: boolean }).overloadAccepted).toBe(true);
  await confirmRoutine(page);
  const hash = await foundationGet(page);
  expect(hash.body.confirmed).toBe(true);
});

test('scenario 3: bilateral compatible overlap is 4 h gross, 3 h occupied, 1 h shared', async ({ page }) => {
  await register(page, `c6.share.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepFlexibleHours(page, '8');
  await pickQuick(page, 'Trabajo');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await goSetup(page);
  await page.locator('[data-activity="work"] button').first().click();
  await page.getByRole('button', { name: 'Horario fijo' }).click();
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByLabel('Desde, hora').selectOption('10');
  await page.getByLabel('Hasta, hora').selectOption('12');
  await closeSheet(page);
  await waitSaved(page);
  await page.locator('[data-activity="gym"] button').first().click();
  const change = page.getByRole('button', { name: 'Cambiar' });
  if (await change.isVisible().catch(() => false)) await change.click();
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await page.getByRole('dialog').getByRole('button', { name: 'Lunes', exact: true }).click();
  await page.getByLabel('Desde, hora').selectOption('11');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await closeSheet(page);
  await waitSaved(page);
  await goWeek(page);
  await expect(page.getByRole('button', { name: /coinciden/ })).toBeVisible();
  await page.getByRole('button', { name: /coinciden/ }).first().click();
  await page.getByRole('button', { name: 'Estas actividades realmente pueden ocurrir juntas' }).click();
  await page.getByRole('button', { name: 'Sí, pueden ocurrir juntas' }).click();
  await waitSaved(page);
  await goInsight(page);
  await page.getByText('Ver cálculo').click();
  await expect(page.locator('dt', { hasText: 'Tiempo compartido' }).locator('xpath=following-sibling::dd[1]')).toHaveText('1 h');
  await expect(page.locator('dt', { hasText: 'Tiempo en conflicto' }).locator('xpath=following-sibling::dd[1]')).toHaveText('0 h');
  await expect(page.locator('dt', { hasText: 'Unión con horario' }).locator('xpath=following-sibling::dd[1]')).toHaveText('3 h');
});

test('scenario 4: a fully variable week is useful without a CLOCK grid', async ({ page }) => {
  await register(page, `c6.var.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepFlexibleHours(page, '8');
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Entrenamiento');
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Leer, no seleccionada/ }).click();
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Usar propuesta' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: /Leer Por configurar/ }).click();
  await page.locator('[data-activity="read"]').getByRole('button', { name: 'Horario fijo' }).click();
  await chooseOrganizeMode(page, 'Sé qué días la hago');
  await page.getByRole('dialog').getByRole('button', { name: 'Todos los días' }).click();
  await page.getByLabel('Duración cada día elegido, horas').selectOption('0');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('20');
  await closeSheet(page);
  await waitSaved(page);
  await goWeek(page);
  await expect(page.getByRole('heading', { name: 'Tu rutina variable' })).toBeVisible();
  await expect(page.getByText(/sesión sin día|sesiones sin día|sin día/)).toBeVisible();
  await expect(page.locator('[data-routine="variable"]')).toBeVisible();
});

test('scenario 5: gym anchors keep Wednesday, move, undo and stay at 3 h', async ({ page }) => {
  await register(page, `c6.gym.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page, '00', '08');
  await pickQuick(page, 'Trabajo');
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Usar propuesta' }).click();
  await waitSaved(page);
  await goWeek(page);
  const dayStrip = page.getByRole('tablist', { name: 'Elegir día' });
  if (await dayStrip.isVisible().catch(() => false)) {
    await dayStrip.getByRole('button', { name: 'Miércoles' }).click();
  }
  await page.getByRole('group', { name: /Asignar Gimnasio/ }).getByRole('button', { name: 'Miércoles' }).click();
  await waitSaved(page);
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  const resume = page.getByRole('button', { name: /Organizar mi semana|Continúa organizando tu semana|Seguir/ });
  if (await resume.isVisible().catch(() => false)) await resume.click();
  for (let i = 0; i < 4; i += 1) {
    if (await page.getByText(/Miércoles, sin hora/).isVisible().catch(() => false)) break;
    const back = page.getByRole('button', { name: 'Atrás' });
    if (await back.isVisible().catch(() => false)) await back.click();
    else break;
  }
  await expect(page.getByText(/Miércoles, sin hora/)).toBeVisible();
  await page.getByRole('button', { name: 'Poner hora' }).click();
  await page.getByLabel('Desde, hora').selectOption('18');
  await page.getByLabel('Hasta, hora').selectOption('19');
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);
  await page.getByRole('tablist', { name: 'Elegir día' }).getByRole('button', { name: 'Jueves' }).click();
  await page.getByRole('button', { name: /Mover a/ }).click();
  await waitSaved(page);
  await expect(page.getByText('3 sesiones, 60 min')).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('Miércoles, 18:00 a 19:00')).toBeVisible();
  await page.getByRole('button', { name: 'Quitar hora' }).click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Dejar flexible' }).first().click();
  await waitSaved(page);
  await goInsight(page);
  await goReview(page);
  const draft = await foundationGet(page);
  const gym = ((draft.body.payload as { activities?: Array<{ catalogKey?: string; schedule?: { times?: number; minutesEach?: number } }> }).activities ?? []).find(
    (row) => row.catalogKey === 'gym',
  );
  expect(gym?.schedule).toMatchObject({ kind: 'weekly_count', times: 3, minutesEach: 60 });
  await confirmRoutine(page);
  const confirmed = await foundationGet(page);
  expect(confirmed.body.confirmed).toBe(true);
});
