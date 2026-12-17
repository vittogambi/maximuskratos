import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openGroup, waitSaved } from './life-foundation-flow';
import { API, WEB, foundationGet, register } from './life-foundation-35c6-helpers';

const SHOTS = 'artifacts/evidence/phase-experiencia-v32/shots';

test.describe.configure({ mode: 'serial', timeout: 240_000 });
test.use({ viewport: { width: 390, height: 844 } });

test('Real Postgres E2E 1: gate, autosave, reload recovery, confirm, /semana unprepared->prepare->place->clearHour->clearDay->omit->shiftWeek, habitual intact, /panel', async ({
  page,
}) => {
  mkdirSync(SHOTS, { recursive: true });
  const email = `v32.pg.${Date.now()}@fixtures.mk.invalid`;

  // 1. Register new member -> lands on /fundacion gate
  await register(page, email);
  await expect(page.getByRole('heading', { name: '¿Cómo es tu semana?' })).toBeVisible({ timeout: 20_000 });
  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  expect(token).toBeTruthy();

  // Verify real API enforces FOUNDATION_REQUIRED before confirmation
  const blockedTemplate = await page.request.get(`${API}/api/v1/life/template`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(blockedTemplate.status()).toBe(403);
  const blockedBody = (await blockedTemplate.json()) as { code?: string };
  expect(blockedBody.code).toBe('FOUNDATION_REQUIRED');

  // Verify UI gate sends unconfirmed user back to /fundacion when trying /semana
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/fundacion/, { timeout: 20_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });

  // 2. Configure sleep + Trabajo + Gimnasio, reload mid-way to prove Postgres draft recovery
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me acuesto, minutos').selectOption('00');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByLabel('Me levanto, minutos').selectOption('00');
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);
  await expect(page.getByText('23:00 a 07:00')).toBeVisible();

  await page.getByRole('button', { name: /Trabajo, no seleccionada/ }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await waitSaved(page);

  const midDraft = await foundationGet(page);
  expect(midDraft.status).toBe(200);
  expect(Number(midDraft.body.revision ?? 0)).toBeGreaterThan(0);

  // Abandon & reload -> draft recovers intact from Postgres
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('23:00 a 07:00')).toBeVisible({ timeout: 15_000 });

  // Configure Trabajo & Gimnasio (reload automatically resumes at step 2 if sleep + picks are ready)
  const cfgBtn = page.getByRole('button', { name: 'Configurar actividades' });
  if (await cfgBtn.isVisible().catch(() => false)) {
    await cfgBtn.click();
  }
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();

  const workCard = page.locator('[data-activity="work"]');
  await workCard.scrollIntoViewIfNeeded();
  if (!(await workCard.getByLabel('Desde, hora').isVisible().catch(() => false))) {
    await workCard.getByRole('button').first().click();
  }
  for (const d of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']) {
    await workCard.getByRole('button', { name: d, exact: true }).click();
  }
  await workCard.getByLabel('Desde, hora').selectOption('09');
  await workCard.getByLabel('Desde, minutos').selectOption('00');
  await workCard.getByLabel('Hasta, hora').selectOption('18');
  await workCard.getByLabel('Hasta, minutos').selectOption('00');
  await workCard.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);

  const gymCard = page.locator('[data-activity="gym"]');
  await gymCard.scrollIntoViewIfNeeded();
  const gymSave = gymCard.getByRole('button', { name: /Usar propuesta|Guardar actividad/ });
  if (!(await gymSave.isVisible())) {
    await gymCard.getByRole('button').first().click();
  }
  await gymSave.click();
  await waitSaved(page);

  // Advance to Map -> Review -> Confirm
  await page.getByRole('button', { name: /Ver mi semana|Continuar/ }).click();
  await expect(page.getByRole('heading', { name: 'Lunes' })).toBeVisible({ timeout: 15_000 });
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible({ timeout: 15_000 });

  // Confirm routine (and verify duplicate confirm API call is idempotent!)
  const preConfirm = await foundationGet(page);
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible({ timeout: 30_000 });

  // Duplicate confirm call after confirmed must stay safe (no duplicate activities)
  const dupConfirm = await page.request.post(`${API}/api/v1/life/foundation/confirm`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: { commandKey: `dup-${Date.now()}`, expectedRevision: Number(preConfirm.body.revision ?? 1) },
  });
  expect([200, 201, 409]).toContain(dupConfirm.status());

  // 3. Open real /semana (shared WeekSurface + SessionEditor without prototype props)
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('tab', { name: 'Rutina habitual' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/pg-01-semana-habitual-real.png`, animations: 'disabled' });

  // Switch to Esta semana -> starts ABSENT (unprepared) -> prepare week
  await page.getByRole('tab', { name: 'Esta semana' }).click();
  const prepareBtn = page.getByRole('button', { name: /Usar mi rutina/ });
  await expect(prepareBtn).toBeVisible({ timeout: 20_000 });
  await prepareBtn.click();
  await expect(prepareBtn).toHaveCount(0, { timeout: 20_000 });

  const snapRes = await page.request.get(`${API}/api/v1/life/snapshot`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(snapRes.status()).toBe(200);
  const snapJson = (await snapRes.json()) as { mode: string };
  expect(snapJson.mode).toBe('REALIZED');
  await page.screenshot({ path: `${SHOTS}/pg-02-semana-preparada-real.png`, animations: 'disabled' });

  // 4. Open pending Gimnasio session in real SessionEditor: place hour -> reload -> clear hour -> clear day -> omit
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const dayBtn = dialog.getByRole('button', { name: 'Lunes' });
  if (await dayBtn.isVisible().catch(() => false)) await dayBtn.click();
  const pickHourBtn = dialog.getByRole('button', { name: 'Elegir hora' });
  if (await pickHourBtn.isVisible().catch(() => false)) await pickHourBtn.click();
  await dialog.getByRole('button', { name: '20:00' }).click();
  await dialog.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });

  // Reload to prove real Postgres persistence
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
  await page.getByRole('tab', { name: 'Esta semana' }).click();
  await expect(page.getByText(/20:00/).first()).toBeVisible({ timeout: 15_000 });

  // Reopen Gimnasio -> Quitar hora
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const moreBtn1 = dialog.getByRole('button', { name: /Más opciones/ });
  if (await moreBtn1.isVisible().catch(() => false)) await moreBtn1.click();
  await dialog.getByRole('button', { name: 'Quitar hora' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });

  // Reopen Gimnasio -> Quitar día
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const moreBtn2 = dialog.getByRole('button', { name: /Más opciones/ });
  if (await moreBtn2.isVisible().catch(() => false)) await moreBtn2.click();
  await dialog.getByRole('button', { name: 'Quitar día' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });

  // Reopen Gimnasio -> Omitir sesión
  await page.getByRole('button', { name: /Gimnasio/ }).first().click();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const moreBtn3 = dialog.getByRole('button', { name: /Más opciones/ });
  if (await moreBtn3.isVisible().catch(() => false)) await moreBtn3.click();
  await dialog.getByRole('button', { name: 'Omitir esta sesión' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });

  // 5. Shift week via WeekSurface controls on real /semana: next (FORECAST) & previous (VIRTUAL) -> read-only, untouched
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(page).toHaveURL(/lifeWeek=2026-12-14/, { timeout: 15_000 });
  await expect(page.getByText(/todavía no llega/i)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(page).not.toHaveURL(/lifeWeek=/, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(page).toHaveURL(/lifeWeek=2026-11-30/, { timeout: 15_000 });
  await expect(page.getByText(/pasada no se preparó/i)).toBeVisible({ timeout: 15_000 });

  // 6. Habitual template completely intact via API (still 3 gym sessions, no duplicates)
  const tplRes = await page.request.get(`${API}/api/v1/life/template`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(tplRes.status()).toBe(200);
  const tplJson = (await tplRes.json()) as {
    activities: Array<{ catalogKey: string | null; policy?: { schedule?: { lines?: Array<{ count?: number }> } } }>;
  };
  const gymTpl = tplJson.activities.filter((a) => a.catalogKey === 'gym');
  expect(gymTpl).toHaveLength(1);
  expect(gymTpl[0]?.policy?.schedule?.lines?.[0]?.count).toBe(3);

  // 7. Real /panel renders cleanly with shared LifeHome + WeekFigures + MemberSideNav
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.locator('.mk-app-loading')).toHaveCount(0, { timeout: 25_000 });
  await expect(page.getByRole('region', { name: 'Tu día' })).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${SHOTS}/pg-03-panel-real.png`, animations: 'disabled' });
});

test('Real Postgres E2E 2: two concurrent tabs produce 409 conflict with explicit resolution, plus write error and retry', async ({
  page,
  context,
}) => {
  const email = `v32.tabs.${Date.now()}@fixtures.mk.invalid`;
  const statuses: number[] = [];
  const watch = (res: { url: () => string; status: () => number; request: () => { method: () => string } }) => {
    if (res.url().includes('/life/foundation/draft') && res.request().method() === 'PUT') {
      statuses.push(res.status());
    }
  };
  page.on('response', watch);

  await register(page, email);
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await page.getByLabel('Duración promedio, horas').selectOption('8');
  await page.getByRole('button', { name: 'Guardar duración' }).click();
  await waitSaved(page);

  const other = await context.newPage();
  other.on('response', watch);
  await other.setViewportSize({ width: 390, height: 844 });
  await other.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(other.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });

  // Tab 1 saves Gimnasio (advances revision)
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await waitSaved(page);

  // Tab 2 saves Trabajo on stale revision -> 409 conflict dialog
  await other.getByRole('button', { name: /Trabajo, no seleccionada/ }).first().click();
  await expect(other.getByRole('heading', { name: 'Tu rutina cambió en otra sesión' })).toBeVisible({
    timeout: 20_000,
  });
  expect(statuses).toContain(409);

  // Explicit resolution: load saved version -> Gimnasio appears, silent overwrite prevented
  await other.getByRole('button', { name: 'Cargar la versión guardada' }).click();
  await expect(other.getByText('Gimnasio').first()).toBeVisible({ timeout: 15_000 });
  await other.close();

  // Simulate write error (500) once, then retry succeeds cleanly
  let failedOnce = false;
  await page.route('**/api/v1/life/foundation/draft', async (route) => {
    if (route.request().method() === 'PUT' && !failedOnce) {
      failedOnce = true;
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Temp' }) });
      return;
    }
    await route.continue();
  });
  await page.getByRole('button', { name: /Comidas, no seleccionada/ }).click();
  const retryBtn = page.getByRole('button', { name: /Reintentar/i });
  await expect(retryBtn).toBeVisible({ timeout: 15_000 });
  await retryBtn.click();
  await waitSaved(page);
  await page.unroute('**/api/v1/life/foundation/draft');
});
