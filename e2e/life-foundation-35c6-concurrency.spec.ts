import { expect, test, type Page } from '@playwright/test';
import {
  WEB,
  beginInventory,
  confirmRoutine,
  foundationGet,
  goInsight,
  goReview,
  goSetup,
  goWeek,
  openGroup,
  pickQuick,
  register,
  sleepFlexibleHours,
  waitSaved,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 180_000 });
test.use({ viewport: { width: 390, height: 844 } });

async function seedDraft(page: Page) {
  await beginInventory(page);
  await sleepFlexibleHours(page, '8');
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await waitSaved(page);
}

async function hoursForFirst(page: Page, hours: string) {
  const approx = page.getByRole('button', { name: 'Tiempo semanal aproximado' }).first();
  if (await approx.isVisible().catch(() => false)) await approx.click();
  await page.getByLabel('Horas en toda la semana').fill(hours);
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
}

test('A: two real tabs produce a 409 and the person controls discard', async ({ page, context }) => {
  const email = `c6.tabs.${Date.now()}@fixtures.mk.invalid`;
  const statuses: number[] = [];
  const onPut = (response: { url: () => string; request: () => { method: () => string }; status: () => number }) => {
    if (response.url().includes('/life/foundation/draft') && response.request().method() === 'PUT') {
      statuses.push(response.status());
    }
  };
  page.on('response', onPut);
  await register(page, email);
  await seedDraft(page);
  const other = await context.newPage();
  other.on('response', onPut);
  await other.setViewportSize({ width: 390, height: 844 });
  await other.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(other.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  const intro = other.getByRole('button', { name: /Organizar mi semana|Continúa organizando tu semana/ });
  if (await intro.isVisible().catch(() => false)) await intro.click();
  const onSetup = other.getByRole('heading', { name: '¿Cuándo haces estas actividades?' });
  const onInventory = other.getByRole('heading', { name: /Cómo es tu semana|semana normal/ });
  await expect(onSetup.or(onInventory)).toBeVisible({ timeout: 20_000 });
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await waitSaved(page);
  if (await onInventory.isVisible().catch(() => false)) {
    await other.getByRole('button', { name: 'Comidas, no seleccionada' }).click();
  } else {
    const hours = other.getByRole('button', { name: /Tiempo semanal aproximado/ }).first();
    await hours.click();
    await other.getByLabel('Horas en toda la semana').fill('12');
    await other.getByRole('button', { name: 'Guardar' }).first().click();
  }
  await expect(other.getByText(/El borrador cambió en otra sesión/)).toBeVisible({ timeout: 20_000 });
  await expect(other.locator('[data-mk-surface="member"][data-save="conflict"]')).toBeVisible();
  expect(statuses).toContain(409);
  await expect(other.getByRole('button', { name: 'Confirmar mi rutina' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Gimnasio, actividad habitual/ })).toBeVisible();
  await expect(other.getByRole('button', { name: 'Cargar la versión guardada' })).toBeVisible();
  await expect(other.getByRole('button', { name: 'Seguir con lo mío' })).toBeVisible();
  await other.getByRole('button', { name: 'Cargar la versión guardada' }).click();
  await expect(other.getByText('Gimnasio').first()).toBeVisible();
  await expect(other.getByRole('button', { name: /Comidas, actividad habitual/ })).toHaveCount(0);
  await other.close();
});

test('B: a late 400 does not replace a newer local edit', async ({ page }) => {
  const email = `c6.late.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await seedDraft(page);
  await goSetup(page);
  await hoursForFirst(page, '40');
  await hoursForFirst(page, '8');
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let puts = 0;
  await page.route('**/api/v1/life/foundation/draft', async (route) => {
    if (route.request().method() !== 'PUT') {
      await route.continue();
      return;
    }
    puts += 1;
    if (puts === 1) {
      await held;
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'SCHEDULE_SHAPE',
          message: 'El tiempo semanal va de 1 minuto a 168 horas.',
          details: { field: 'minutes', value: 99 * 60 },
        }),
      });
      return;
    }
    await route.continue();
  });
  await page.locator('[data-activity="work"] button').first().click();
  await page.getByLabel('Horas en toda la semana').fill('99');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await expect.poll(() => puts).toBe(1);
  const hoursField = page.getByLabel('Horas en toda la semana');
  let editedDuringSave = false;
  try {
    await expect(hoursField).toBeEnabled({ timeout: 2_000 });
    await hoursField.fill('36', { timeout: 3_000 });
    await page.getByRole('button', { name: 'Guardar' }).first().click({ timeout: 3_000, force: true });
    editedDuringSave = true;
  } catch {
    editedDuringSave = false;
  }
  release();
  await page.waitForTimeout(800);
  if (editedDuringSave) {
    await waitSaved(page);
  }
  const draft = await foundationGet(page);
  const work = ((draft.body.payload as { activities?: Array<{ catalogKey?: string; schedule?: { minutes?: number } }> })
    .activities ?? []).find((row) => row.catalogKey === 'work');
  expect(work?.schedule?.minutes).not.toBe(99 * 60);
  if (editedDuringSave) expect(work?.schedule?.minutes).toBe(36 * 60);
  else expect(work?.schedule?.minutes).toBe(40 * 60);
});

test('C: a rejected later edit never confirms the previous revision', async ({ page }) => {
  const email = `c6.prev.${Date.now()}@fixtures.mk.invalid`;
  const confirms: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/life/foundation/confirm')) {
      confirms.push(request.postData() ?? '');
    }
  });
  await register(page, email);
  await seedDraft(page);
  await goSetup(page);
  await hoursForFirst(page, '40');
  await hoursForFirst(page, '8');
  await goWeek(page);
  await goInsight(page);
  await goReview(page);
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.route('**/api/v1/life/foundation/draft', async (route) => {
    if (route.request().method() !== 'PUT') {
      await route.continue();
      return;
    }
    const sent = route.request().postDataJSON() as {
      payload?: { activities?: Array<{ catalogKey?: string; schedule?: { minutes?: number } }> };
    };
    const work = sent.payload?.activities?.find((row) => row.catalogKey === 'work');
    if (work?.schedule?.minutes === 99 * 60) {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'SCHEDULE_SHAPE',
          message: 'El tiempo semanal va de 1 minuto a 168 horas.',
          details: { field: 'minutes', value: 99 * 60 },
        }),
      });
      return;
    }
    await route.continue();
  });
  await page.locator('[data-activity="work"] button').first().click();
  await page.getByLabel('Horas en toda la semana').fill('99');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await expect(page.getByRole('alert').getByText('No se pudo guardar')).toBeVisible({ timeout: 15_000 });
  const confirmsBefore = confirms.length;
  const confirmBtn = page.getByRole('button', { name: 'Confirmar mi rutina' });
  if (await confirmBtn.isVisible().catch(() => false)) await confirmBtn.click();
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toHaveCount(0);
  expect(confirms.length).toBe(confirmsBefore);
  await page.locator('[data-activity="work"] button').first().click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await goWeek(page);
  await goInsight(page);
  await goReview(page);
  await confirmRoutine(page);
  expect(confirms.length).toBeGreaterThan(confirmsBefore);
  const confirmed = await foundationGet(page);
  expect(confirmed.body.confirmed).toBe(true);
});

test('D: offline before and during save keeps local data and does not duplicate', async ({ page }) => {
  const email = `c6.off.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await seedDraft(page);
  await page.context().setOffline(true);
  await pickQuick(page, 'Comidas');
  await expect(page.locator('[data-mk-surface="member"][data-save="offline"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: /Comidas, actividad habitual/ })).toBeVisible();
  await page.context().setOffline(false);
  await pickQuick(page, 'Entrenamiento');
  await waitSaved(page);
  const first = await foundationGet(page);
  const names = ((first.body.payload as { activities?: Array<{ catalogKey?: string }> }).activities ?? []).map(
    (row) => row.catalogKey,
  );
  expect(names.filter((key) => key === 'eat').length).toBe(1);
  await page.route('**/api/v1/life/foundation/draft', async (route) => {
    if (route.request().method() === 'PUT') {
      await route.abort('failed');
      return;
    }
    await route.continue();
  });
  await pickQuick(page, 'Tiempo personal');
  await expect(page.locator('[data-mk-surface="member"][data-save="offline"]')).toBeVisible({ timeout: 20_000 });
  await page.unroute('**/api/v1/life/foundation/draft');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await waitSaved(page);
  const second = await foundationGet(page);
  const after = ((second.body.payload as { activities?: Array<{ catalogKey?: string }> }).activities ?? []).map(
    (row) => row.catalogKey,
  );
  expect(after.filter((key) => key === 'leisure').length).toBe(1);
});

test('E: expired session during save never prints a technical token', async ({ page }) => {
  const email = `c6.exp.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await seedDraft(page);
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    sessionStorage.removeItem('mk_access_token');
  });
  await page.context().clearCookies();
  await pickQuick(page, 'Comidas');
  await expect(page.getByText('Tu sesión ha expirado')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Invalid access token')).toHaveCount(0);
});

test('F: double confirm sends one commandKey and stays idempotent', async ({ page }) => {
  const email = `c6.dbl.${Date.now()}@fixtures.mk.invalid`;
  const confirms: Array<{ commandKey?: string; expectedRevision?: number }> = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/life/foundation/confirm')) {
      confirms.push(request.postDataJSON() as { commandKey?: string; expectedRevision?: number });
    }
  });
  await register(page, email);
  await seedDraft(page);
  await goSetup(page);
  await hoursForFirst(page, '40');
  await hoursForFirst(page, '8');
  await goWeek(page);
  await goInsight(page);
  await goReview(page);
  const button = page.getByRole('button', { name: 'Confirmar mi rutina' });
  await expect(button).toBeEnabled();
  await Promise.all([button.click(), button.click()]);
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({
    timeout: 30_000,
  });
  expect(confirms.length).toBeGreaterThanOrEqual(1);
  expect(confirms.length).toBeLessThanOrEqual(2);
  expect(new Set(confirms.map((row) => row.commandKey)).size).toBe(1);
  const confirmed = await foundationGet(page);
  expect(confirmed.body.confirmed).toBe(true);
});

test('G: a new account never inherits the previous draft', async ({ page }) => {
  const first = `c6.acc.a.${Date.now()}@fixtures.mk.invalid`;
  await register(page, first);
  await seedDraft(page);
  const before = await foundationGet(page);
  expect(((before.body.payload as { activities?: unknown[] }).activities ?? []).length).toBeGreaterThan(0);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.context().clearCookies();
  const second = `c6.acc.b.${Date.now()}@fixtures.mk.invalid`;
  await register(page, second);
  await beginInventory(page);
  await expect(page.locator('[data-rest="off"]')).toBeVisible();
  await expect(page.getByRole('button', { name: /Trabajo, actividad habitual/ })).toHaveCount(0);
  const after = await foundationGet(page);
  const payload = after.body.payload as {
    activities?: Array<{ existingActivityId?: string | null; catalogKey?: string }>;
  };
  expect(payload.activities ?? []).toEqual([]);
  expect(after.body.confirmed).not.toBe(true);
  expect((payload.activities ?? []).every((row) => !row.existingActivityId)).toBe(true);
});
