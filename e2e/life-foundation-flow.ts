import { expect, type Page } from '@playwright/test';

export async function openCatalog(page: Page) {
  const toggle = page.getByRole('button', { name: 'Todas las actividades' });
  if (!(await toggle.isVisible().catch(() => false))) return;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

export async function openExtras(page: Page) {
  const toggle = page.getByRole('button', { name: 'Deseos e indicadores' });
  if (!(await toggle.isVisible().catch(() => false))) return;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

export async function beginInventory(page: Page) {
  const intro = page.getByRole('button', { name: 'Organizar mi semana' });
  if (await intro.isVisible().catch(() => false)) await intro.click();
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();
}

export async function addSleep(page: Page) {
  const scheduled = page.getByRole('button', { name: 'Tengo un horario' });
  if (await scheduled.isVisible().catch(() => false)) {
    await scheduled.click();
    return;
  }
  const add = page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ });
  if (await add.isVisible().catch(() => false)) await add.click();
}

export async function openGroup(page: Page, name: string) {
  await openCatalog(page);
  const button = page.getByRole('button', { name: new RegExp(`^${name}`) }).first();
  await expect(button).toBeVisible();
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

export async function createNamed(page: Page, name: string, type: string) {
  const search = page.getByPlaceholder('Buscar o crear una actividad');
  await search.fill(name);
  await page.getByRole('combobox', { name: 'Tipo' }).selectOption(type);
  await page.getByRole('button', { name: new RegExp(`Crear actividad nueva: ${name}`) }).click();
  await search.fill('');
}

export async function dismissSheet(page: Page) {
  const dialog = page.getByRole('dialog');
  if (!(await dialog.isVisible().catch(() => false))) return;
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0, { timeout: 10_000 });
}

export async function openCard(page: Page, name: string) {
  const dialog = page.getByRole('dialog');
  if (await dialog.getByRole('heading', { name, exact: true }).isVisible().catch(() => false)) return;
  if (await dialog.isVisible().catch(() => false)) await dismissSheet(page);
  await page.getByRole('button', { name: new RegExp(name) }).first().click();
  const horario = page.getByRole('button', { name: 'Horario fijo' });
  const cambiar = page.getByRole('button', { name: 'Cambiar' });
  const abrir = page.getByRole('button', { name: /Abrir editor|Más opciones|Elegir días y horarios/ });
  if (await horario.isVisible().catch(() => false)) await horario.click();
  else if (await cambiar.isVisible().catch(() => false)) await cambiar.click();
  else if (await abrir.isVisible().catch(() => false)) await abrir.click();
  await expect(page.getByRole('dialog').getByRole('heading', { name })).toBeVisible();
}

export async function waitSaved(page: Page) {
  await page.waitForTimeout(400);
  await expect(page.locator('[data-saved="1"]')).toBeVisible({ timeout: 30_000 });
}

export async function closeSheet(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Guardar( actividad| y continuar)?$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
}

export async function chooseOrganizeMode(page: Page, pattern: string) {
  const mapped = pattern.includes('horarios habituales')
    ? 'Días y horario'
    : /varias veces/i.test(pattern)
      ? 'Varias veces por semana'
      : pattern.includes('cantidad de tiempo')
        ? 'Tiempo semanal'
        : /hora fija|días la hago/i.test(pattern)
          ? 'Días sin hora fija'
          : pattern;
  const dialog = page.getByRole('dialog');
  const radio = dialog.getByRole('radio', { name: new RegExp(mapped) });
  if (!(await radio.isVisible().catch(() => false))) {
    const summary = dialog.getByText(/Cambiar forma de organizar/);
    if (await summary.isVisible().catch(() => false)) await summary.click();
  }
  await expect(radio).toBeVisible();
  await radio.click();
}

export async function pickWeekdays(page: Page) {
  const button = page.getByRole('dialog').getByRole('button', { name: 'Lunes a viernes' });
  await expect(button).toBeVisible();
  await button.click();
}

export async function chooseTracking(page: Page, title: string) {
  const radio = page.getByRole('dialog').getByRole('radio', { name: new RegExp(title) });
  await expect(radio).toBeVisible();
  await radio.click();
}

export async function openPicked(page: Page) {
  const picked = page.getByRole('button', { name: /Tus actividades|Elegiste|Ver elegidas/ });
  await expect(picked).toBeVisible();
  if ((await picked.getAttribute('aria-expanded')) !== 'true') await picked.click();
  await expect(picked).toHaveAttribute('aria-expanded', 'true');
}

export async function renameActivity(page: Page, name: string) {
  const extra = page.getByRole('dialog').getByRole('button', { name: /Más opciones|Opciones adicionales/ });
  if (await extra.isVisible().catch(() => false)) await extra.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cambiar nombre' }).click();
  await page.getByLabel('Nombre').fill(name);
}

export async function skipPendingGroups(page: Page) {
  const fold = page.getByText('¿Quieres comprobar si olvidaste algo?');
  if (await fold.isVisible().catch(() => false)) {
    const details = page.locator('details').filter({ hasText: '¿Quieres comprobar si olvidaste algo?' });
    if ((await details.getAttribute('open')) == null) await fold.click();
  }
  const skip = page.getByRole('button', { name: 'Revisado, sin añadir' });
  for (let i = 0; i < 6 && (await skip.count()) > 0; i += 1) {
    await skip.first().click();
  }
}

export async function configureRestFlexible(page: Page, hours = '7', minutes = '30') {
  await openCard(page, 'Dormir');
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await page.getByLabel('Descanso cada día, horas').selectOption(hours);
  await page.getByLabel('Descanso cada día, minutos').selectOption(minutes);
  await closeSheet(page);
}

export async function configureHours(page: Page, name: string, hours: string) {
  await openCard(page, name);
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill(hours);
  await closeSheet(page);
}

export async function confirmCatalogSchedule(page: Page, name: string) {
  await openCard(page, name);
  await closeSheet(page);
}
