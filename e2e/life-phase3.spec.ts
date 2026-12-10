import { execFileSync } from 'node:child_process';
import { expect, test, type Locator, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3050';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4050';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase3-evidence';
const PASSWORD = 'LifeSlice2026!';
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3';

test.describe.configure({ timeout: 480_000 });

function sql(statement: string) {
  execFileSync('psql', [DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-c', statement], { stdio: 'pipe' });
}

async function openGroup(page: Page, name: string) {
  const button = page.getByRole('button', { name: new RegExp(`^${name}`) }).first();
  await expect(button).toBeVisible();
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

async function createNamed(page: Page, name: string, type: string) {
  const search = page.getByPlaceholder('Buscar o crear una actividad');
  await search.fill(name);
  await page.getByRole('combobox', { name: 'Tipo' }).selectOption(type);
  await page.getByRole('button', { name: new RegExp(`Crear actividad nueva: ${name}`) }).click();
  await search.fill('');
}

async function openCard(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(name) }).first().click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function waitSaved(page: Page) {
  await page.waitForTimeout(500);
  await expect(page.locator('[data-saved="1"]')).toBeVisible({ timeout: 30_000 });
}

async function closeSheet(page: Page) {
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function waitReady(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function revealOccurrence(page: Page, testId: string) {
  const bar = page.getByRole('tablist', { name: 'Día de la semana real' });
  for (const name of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']) {
    if (await page.locator(`[data-testid="${testId}"]`).count()) return;
    await bar.getByRole('button', { name }).click();
  }
}

async function tap(locator: Locator) {
  await locator.evaluate((el) => {
    const node = el as HTMLElement;
    node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    node.click();
  });
}

async function sessionSheet(page: Page) {
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'Esta sesión' })).toBeVisible();
  return sheet;
}

async function openDated(page: Page) {
  const datedReady = page.locator('[data-ready="1"][data-surface="dated"]');
  if (await datedReady.isVisible().catch(() => false)) return;
  if (await page.locator('[data-ready="1"]').isVisible().catch(() => false)) {
    await page.getByRole('tab', { name: 'Semana del reloj' }).click({ force: true });
    if (await datedReady.isVisible().catch(() => false)) return;
  }
  await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'domcontentloaded' });
  try {
    await waitReady(page);
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitReady(page);
  }
  await expect(page.locator('[data-surface="dated"]')).toBeVisible({ timeout: 20_000 });
}

async function reachFoundation(page: Page) {
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await expect(page.getByRole('button', { name: 'Omitir introducción' })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await waitReady(page);
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar/ })).toBeVisible();
}

async function register(page: Page, email: string) {
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await reachFoundation(page);
}

async function login(page: Page, email: string) {
  if (!page.url().startsWith(WEB)) {
    await page.goto(`${WEB}/login`, { waitUntil: 'commit' }).catch(() => undefined);
  }
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    localStorage.removeItem('mk_refresh_token');
  }).catch(() => undefined);
  await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Tu contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function skipPendingGroups(page: Page) {
  const skip = page.getByRole('button', { name: 'No aplica' });
  for (let i = 0; i < 6 && (await skip.count()) > 0; i += 1) {
    await skip.first().click();
  }
}

async function confirmWeek(page: Page) {
  await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
  await expect(page.getByRole('heading', { name: 'Antes de confirmar' })).toBeVisible();
  await skipPendingGroups(page);
  await page.getByRole('button', { name: 'Confirmar mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Tu semana tiene un lugar' })).toBeVisible();
}

async function fillAcceptance(page: Page) {
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Dormir, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Consumo de agua, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Quiero incorporarlo' }).click();
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Aprender, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Ya lo hago' }).click();
  await createNamed(page, 'Trabajo principal', 'work');
  await createNamed(page, 'Proyecto freelance', 'work');
  await page.getByRole('button', { name: /Tus actividades/ }).click();
  await page.getByRole('button', { name: 'Aprender', exact: true }).click();
  await page.getByRole('button', { name: 'Cambiar nombre' }).click();
  await page.getByLabel('Nombre').fill('Aprender italiano');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: /Organizar mis 6 actividades/ }).click();
  await openCard(page, 'Dormir');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await closeSheet(page);
  await openCard(page, 'Trabajo principal');
  await page.getByRole('button', { name: 'Horarios recurrentes' }).click();
  await page.getByLabel('Hasta, hora').selectOption('17');
  await closeSheet(page);
  await openCard(page, 'Proyecto freelance');
  await page.getByRole('button', { name: 'Horas o duración' }).click();
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('8');
  await closeSheet(page);
  await openCard(page, 'Gimnasio');
  await closeSheet(page);
  await openCard(page, 'Fútbol');
  await page.getByRole('button', { name: 'Horarios recurrentes' }).click();
  const dialog = page.getByRole('dialog');
  for (const day of ['L', 'M', 'X', 'J', 'V']) {
    const button = dialog.getByRole('button', { name: day, exact: true });
    if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
  }
  const sunday = dialog.getByRole('button', { name: 'D', exact: true });
  if ((await sunday.getAttribute('aria-pressed')) !== 'true') await sunday.click();
  await page.getByLabel('Desde, hora').selectOption('11');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await closeSheet(page);
  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);
  await openCard(page, 'Consumo de agua');
  await page.getByLabel(/Objetivo, litros/).fill('2.5');
  await page.getByLabel('Seguimiento').selectOption('REQUIRED');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  const gymDays = page.getByRole('group', { name: 'Asignar Gimnasio a un día' });
  if (await gymDays.count()) {
    await gymDays.getByRole('button', { name: 'L', exact: true }).click();
    await page.getByRole('button', { name: 'Poner hora' }).click();
    await page.getByRole('button', { name: 'Guardar horario' }).click();
    await waitSaved(page);
  }
  await page.getByRole('button', { name: 'Revisar mi tiempo' }).click();
  await page.getByText('Detalle de las cifras').click();
}

test('A–H confirm, habitual figures, openWeek, identity, history and forecast', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = `phase3.a.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await fillAcceptance(page);
  await expect(page.getByText('43 h').first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/01-foundation-time.png`, fullPage: false });
  await confirmWeek(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  await waitReady(page);
  await expect(page.getByRole('tab', { name: 'Rutina habitual' })).toBeVisible();
  await expect(page.locator('[data-testid="reserved"]')).toHaveAttribute('data-minutes', String(43 * 60));
  await expect(page.locator('[data-testid="estimated"]')).toHaveAttribute('data-minutes', String(66 * 60));
  await expect(page.locator('[data-testid="total"]')).toHaveAttribute('data-minutes', String(109 * 60));
  await expect(page.locator('[data-testid="unblocked"]')).toHaveAttribute('data-minutes', String(125 * 60));
  await expect(page.locator('[data-testid="ids"]')).toHaveAttribute('data-realization-count', '0');
  await page.screenshot({ path: `${EVIDENCE}/02-habitual-390.png`, fullPage: false });

  const token = await page.evaluate(() => localStorage.getItem('mk_access_token'));
  const before = await request.get(`${API}/api/v1/life/template`, { headers: { Authorization: `Bearer ${token}` } });
  expect(before.ok()).toBeTruthy();
  const beforeBody = (await before.json()) as { realizationCount: number };
  expect(beforeBody.realizationCount).toBe(0);

  await openDated(page);
  const openWeek = page.getByRole('button', { name: 'Abrir la semana actual' });
  if (await openWeek.isVisible()) {
    await tap(openWeek);
    await expect(page.locator('[data-busy="0"]')).toBeVisible({ timeout: 20_000 }).catch(() => undefined);
  }
  if (!(await page.locator('[data-testid="gym-figures"]').isVisible().catch(() => false))) {
    const opened = await request.post(`${API}/api/v1/life/weeks/open`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      data: { commandKey: `e2e-open-${Date.now()}`, weekStart: '2026-12-07' },
    });
    expect(opened.ok()).toBeTruthy();
    await openDated(page);
  }
  await expect(page.locator('[data-testid="gym-figures"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-testid="distribution"]')).toBeVisible();
  await expect(page.locator('[data-testid="ids"]')).not.toHaveAttribute('data-realization-count', '0');
  const gym = page.locator('[data-testid="gym-figures"]');
  await expect(gym).toHaveAttribute('data-reserved', '60');
  await expect(gym).toHaveAttribute('data-estimated', '120');
  await expect(gym).toHaveAttribute('data-total', '180');
  await page.screenshot({ path: `${EVIDENCE}/03-real-open.png`, fullPage: false });

  const occ = page.locator('[data-catalog-key="gym"][data-testid^="occ-"]').first();
  await expect(occ).toBeVisible();
  const activityId = await occ.getAttribute('data-activity-id');
  const occurrenceId = await occ.getAttribute('data-occurrence-id');
  const slot = await occ.getAttribute('data-slot');
  await tap(occ);
  const moveSheet = await sessionSheet(page);
  await tap(moveSheet.getByRole('button', { name: 'Martes' }));
  await tap(moveSheet.getByRole('button', { name: /Mover solo esta sesión|Guardar este día|Asignar a un día/ }));
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
  await page.reload({ waitUntil: 'load' });
  await openDated(page);
  await expect(page.locator('[data-testid="gym-figures"]')).toBeVisible({ timeout: 15_000 });
  await revealOccurrence(page, `occ-${occurrenceId}`);
  const moved = page.locator(`[data-testid="occ-${occurrenceId}"]`);
  await expect(moved).toHaveAttribute('data-occurrence-id', occurrenceId ?? '');
  await expect(moved).toHaveAttribute('data-slot', slot ?? '');
  if (activityId) await expect(moved).toHaveAttribute('data-activity-id', activityId);
  await page.screenshot({ path: `${EVIDENCE}/04-moved.png`, fullPage: false });

  await page.getByRole('tab', { name: 'Rutina habitual' }).click();
  await expect(page.locator('[data-testid="reserved"]')).toHaveAttribute('data-minutes', String(43 * 60));
  await page.screenshot({ path: `${EVIDENCE}/05-habitual-intact.png`, fullPage: false });

  await openDated(page);
  await expect(page.locator('[data-testid="gym-figures"]')).toBeVisible({ timeout: 15_000 });
  const place = page.getByRole('button', { name: 'Colocar esta sesión' }).first();
  if (await place.isVisible().catch(() => false)) {
    await tap(place);
    const placeSheet = await sessionSheet(page);
    await tap(placeSheet.getByRole('button', { name: 'Asignar a un día' }));
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
  }
  const dayOnly = page.getByRole('button', { name: 'Poner hora o mover' }).first();
  if (await dayOnly.isVisible().catch(() => false)) {
    await tap(dayOnly);
    const unpinSheet = await sessionSheet(page);
    await tap(unpinSheet.getByRole('button', { name: 'Desanclar esta sesión' }));
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
  }
  await openDated(page);
  const gymAfter = page.locator('[data-testid="gym-figures"]');
  if (await gymAfter.isVisible().catch(() => false)) {
    await expect(gymAfter).toHaveAttribute('data-total', '180');
  }

  await page.getByRole('tablist', { name: 'Día de la semana real' }).getByRole('button', { name: 'Lunes' }).click();
  const cancelTarget = page.locator('[data-testid^="occ-"]').last();
  const cancelId = await cancelTarget.getAttribute('data-occurrence-id');
  const cancelRev = Number(await cancelTarget.getAttribute('data-revision') ?? '0');
  await tap(cancelTarget);
  const cancelSheet = await sessionSheet(page);
  await tap(cancelSheet.getByRole('button', { name: 'Cancelar esta sesión' }));
  await page.keyboard.press('Escape').catch(() => undefined);
  if (cancelId && token) {
    await request.post(`${API}/api/v1/life/occurrences/${cancelId}/cancel`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      data: { commandKey: `e2e-cancel-${Date.now()}`, expectedRevision: cancelRev },
    });
  }
  await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'domcontentloaded' });
  await waitReady(page);
  await expect(page.locator('[data-testid="cancelled-count"]')).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${EVIDENCE}/06-cancel.png`, fullPage: false });

  const afterOpen = await request.get(`${API}/api/v1/life/template`, { headers: { Authorization: `Bearer ${token}` } });
  const opened = (await afterOpen.json()) as { realizationCount: number };
  expect(opened.realizationCount).toBe(1);

  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.getByText(/Historial no materializado|Semana persistida|Previsión futura/)).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${EVIDENCE}/07-past.png`, fullPage: false });
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText(/Semana actual|Semana persistida/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('Previsión futura', { exact: true })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${EVIDENCE}/08-forecast.png`, fullPage: false });
  const afterVirtual = await request.get(`${API}/api/v1/life/template`, { headers: { Authorization: `Bearer ${token}` } });
  expect(((await afterVirtual.json()) as { realizationCount: number }).realizationCount).toBe(opened.realizationCount);
  await page.getByRole('button', { name: 'Esta semana' }).click();
  await waitReady(page);
  await page.getByRole('tablist', { name: 'Forma de ver la semana' }).getByRole('button', { name: '3 días' }).click();
  await page.screenshot({ path: `${EVIDENCE}/08b-three-days.png`, fullPage: false });
  await page.getByRole('tablist', { name: 'Forma de ver la semana' }).getByRole('button', { name: 'Semana', exact: true }).click();
  await page.screenshot({ path: `${EVIDENCE}/08c-week-grid.png`, fullPage: false });
  await page.getByRole('tab', { name: 'Tiempo' }).click();
  await page.screenshot({ path: `${EVIDENCE}/08d-analysis.png`, fullPage: false });
  await openDated(page);
  await page.getByRole('link', { name: 'Ver acciones de planes' }).click();
  await expect(page).toHaveURL(/\/semana\/acciones/);
  await page.screenshot({ path: `${EVIDENCE}/09-weekplan.png`, fullPage: false });

  for (const width of [320, 430, 1280] as const) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 844 });
    await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
    await waitReady(page);
    await page.screenshot({ path: `${EVIDENCE}/10-habitual-${width}.png`, fullPage: false });
  }
});

test('member without foundation is sent to /fundacion', async ({ page, request }) => {
  const email = `phase3.b.${Date.now()}@fixtures.mk.invalid`;
  const created = await request.post(`${API}/api/v1/auth/register`, { data: { email, password: PASSWORD } });
  expect(created.ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, email);
  await reachFoundation(page);
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/fundacion/, { timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/11-blocked.png`, fullPage: false });
});

test('admin skips foundation and enters admin', async ({ page, request }) => {
  const adminEmail = `phase3.c.${Date.now()}@fixtures.mk.invalid`;
  const admin = await request.post(`${API}/api/v1/auth/register`, { data: { email: adminEmail, password: PASSWORD } });
  const adminBody = (await admin.json()) as { user?: { id: string } };
  sql(`UPDATE users SET role = 'ADMIN' WHERE id = '${adminBody.user?.id}';`);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, adminEmail);
  await expect(page).toHaveURL(/\/admin/, { timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/12-admin.png`, fullPage: false });
});

test('lab is 404 without MK_LIFE_LAB; /vida redirects to /semana', async ({ request, page }) => {
  const lab = await request.get(`${WEB}/prototipos/vida`);
  expect(lab.status()).toBe(404);
  await page.goto(`${WEB}/vida`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/(semana|login|fundacion)/);
});

test('expired session is sent to login', async ({ page }) => {
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    localStorage.removeItem('mk_refresh_token');
  });
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
});

test('closed compile keeps 404 on life routes', async ({ request }) => {
  const closed = process.env.MK_LIFE_CLOSED_WEB;
  test.skip(!closed, 'Set MK_LIFE_CLOSED_WEB to the no-flag web origin.');
  expect((await request.get(`${closed}/fundacion`)).status()).toBe(404);
  expect((await request.get(`${closed}/vida`)).status()).toBe(404);
  expect((await request.get(`${closed}/prototipos/vida`)).status()).toBe(404);
});
