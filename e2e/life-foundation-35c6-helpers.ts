import { expect, type Page } from '@playwright/test';
import { beginInventory, openGroup, skipPendingGroups, waitSaved } from './life-foundation-flow';

export const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3073';
export const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4072';
export const PASSWORD = 'LifeSlice2026!';
export const EVIDENCE = 'artifacts/evidence/phase-3.5c6-evidence';

export async function register(page: Page, email: string, size = { width: 390, height: 844 }) {
  await page.setViewportSize(size);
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
  try {
    await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 15_000 });
  } catch {
    if (await page.getByText('Demasiados intentos').isVisible().catch(() => false)) {
      await page.waitForTimeout(62_000);
      await page.getByRole('button', { name: 'Crear cuenta' }).click();
    }
    await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  }
  if (page.url().includes('/bienvenida')) {
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

export async function pause(page: Page, ms = 1100) {
  await page.waitForTimeout(ms);
}

export async function foundationGet(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  const response = await page.request.get(`${API}/api/v1/life/foundation`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: response.status(), body: (await response.json()) as Record<string, unknown> };
}

export async function sleepClockAllDays(page: Page, start = '23', end = '07') {
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption(start);
  await page.getByLabel('Me acuesto, minutos').selectOption('00');
  await page.getByLabel('Me levanto, hora').selectOption(end);
  await page.getByLabel('Me levanto, minutos').selectOption('00');
  const allDays = page.getByRole('button', { name: 'Todos los días' });
  if (await allDays.isVisible().catch(() => false)) await allDays.click();
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);
}

export async function sleepFlexibleHours(page: Page, hours = '8') {
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await page.getByLabel('Duración promedio, horas').selectOption(hours);
  await page.getByLabel('Duración promedio, minutos').selectOption('0');
  await page.getByRole('button', { name: 'Guardar duración' }).click();
  await waitSaved(page);
}

export async function pickQuick(page: Page, label: string) {
  await page.getByRole('button', { name: new RegExp(`${label}, (no seleccionada|actividad habitual)`) }).click();
}

export async function pickCatalog(page: Page, group: string, name: string) {
  await openGroup(page, group);
  await page.getByRole('button', { name: new RegExp(`${name}, no seleccionada`) }).click();
}

export async function goSetup(page: Page) {
  const next = page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar/ });
  await expect(next).toBeEnabled({ timeout: 20_000 });
  await next.click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
}

export async function acceptOrHours(page: Page, hoursQueue: string[]) {
  const hours = [...hoursQueue];
  for (let i = 0; i < 16; i += 1) {
    const action = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
    if ((await action.count()) === 0) break;
    await expect(action).toBeVisible();
    const label = ((await action.textContent()) ?? '').trim();
    if (label.includes('Usar propuesta')) {
      await action.click();
      await waitSaved(page);
      continue;
    }
    if (hours.length === 0) throw new Error(`setup stuck: ${label}`);
    await action.click();
    await page.getByLabel('Horas en toda la semana').fill(hours.shift() as string);
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
  }
}

export async function goWeek(page: Page) {
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled();
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.locator('h1')).toHaveText(/Lunes|Tu distribución|Tu rutina variable/, {
    timeout: 20_000,
  });
}

export async function goInsight(page: Page) {
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await expect(page.getByRole('heading', { name: /¿Cómo se reparte tu semana\?|Así se reparte tu tiempo/ })).toBeVisible();
}

export async function goReview(page: Page) {
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible();
}

export async function confirmRoutine(page: Page) {
  await skipPendingGroups(page);
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({
    timeout: 30_000,
  });
}

export async function minimalThree(page: Page) {
  await beginInventory(page);
  await sleepFlexibleHours(page, '8');
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await goSetup(page);
  await acceptOrHours(page, ['40', '8']);
}

export { beginInventory, openGroup, skipPendingGroups, waitSaved };
