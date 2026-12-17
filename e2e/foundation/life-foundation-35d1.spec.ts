import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { beginInventory, openGroup, skipPendingGroups, waitSaved } from './life-foundation-flow';
import { foundationGet, register, WEB } from './life-foundation-35c6-helpers';

const SHOTS = 'artifacts/evidence/phase-3.5d1-evidence/shots';
const BUILD = 'OdPqU5DEy8rnuMemMev40';

test.describe.configure({ mode: 'serial', timeout: 420_000 });
test.use({
  viewport: { width: 390, height: 844 },
  video: 'on',
  actionTimeout: 20_000,
});

function shot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  return page.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
}

async function row(page: Page, key: string) {
  const card = page.locator(`[data-activity="${key}"]`);
  await card.scrollIntoViewIfNeeded();
  const open =
    (await card.getByRole('button', { name: 'Usar propuesta' }).isVisible().catch(() => false)) ||
    (await card.getByLabel('Desde, hora').isVisible().catch(() => false)) ||
    (await card.getByLabel('Horas en toda la semana').isVisible().catch(() => false)) ||
    (await card.getByRole('button', { name: 'Guardar actividad' }).isVisible().catch(() => false));
  if (!open) await card.getByRole('button').first().click();
  return card;
}

test('reference routine on the current production build', async ({ page }, info) => {
  const consoleErrors: string[] = [];
  const httpErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  page.on('response', (response) => {
    if (response.status() < 400) return;
    if (response.url().includes('favicon')) return;
    httpErrors.push(`${response.status()} ${response.request().method()} ${response.url()}`);
  });

  const email = `d1.ref.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await expect(page).toHaveURL(/\/fundacion/);
  await expect(page.getByRole('heading', { name: '¿Cómo es tu semana?' })).toBeVisible();
  await shot(page, '01-first-screen');

  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me acuesto, minutos').selectOption('00');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByLabel('Me levanto, minutos').selectOption('00');
  await shot(page, '02-sleep-fixed-editing');
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);
  await expect(page.getByText('23:00 a 07:00')).toBeVisible();

  await page.getByRole('button', { name: /Trabajo, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Traslados, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Comidas, no seleccionada/ }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await waitSaved(page);
  await shot(page, '05-activities-selected');

  await page.getByRole('button', { name: 'Configurar actividades' }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();

  const work = await row(page, 'work');
  for (const day of ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']) {
    await work.getByRole('button', { name: day, exact: true }).click();
  }
  await work.getByLabel('Desde, hora').selectOption('09');
  await work.getByLabel('Desde, minutos').selectOption('00');
  await work.getByLabel('Hasta, hora').selectOption('18');
  await work.getByLabel('Hasta, minutos').selectOption('00');
  await shot(page, '07-work-editor');
  await work.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);

  const commute = await row(page, 'commute');
  await commute.getByLabel('Horas en toda la semana').fill('6');
  await commute.getByRole('button', { name: 'Guardar' }).click();
  await waitSaved(page);

  for (const key of ['eat', 'gym', 'football', 'cook']) {
    const card = await row(page, key);
    await card.getByRole('button', { name: 'Usar propuesta' }).click();
    await waitSaved(page);
  }
  await shot(page, '08-gym-proposal');

  const family = await row(page, 'family');
  await family.getByLabel('Horas en toda la semana').fill('6');
  await family.getByRole('button', { name: 'Guardar' }).click();
  await waitSaved(page);
  await shot(page, '06-seven-plus-setup');

  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page.getByRole('heading', { name: 'Lunes' })).toBeVisible();
  await page.getByRole('group', { name: 'Asignar Gimnasio a un día' }).getByRole('button', { name: 'Lunes' }).click();
  await expect(page.getByText('Gimnasio quedó el lunes.')).toBeVisible();
  await page.locator('main').evaluate((node) => {
    node.scrollTop = 0;
  });
  await shot(page, '13-monday-reference');

  const mondayOpen = page.getByRole('heading', { name: 'Sin hora del lunes' }).locator('..');
  await expect(mondayOpen).toContainText('Alimentarme');
  await expect(mondayOpen).toContainText('Cocinar');
  await expect(mondayOpen).toContainText('Gimnasio');
  await expect(mondayOpen).not.toContainText('7 h');
  await expect(mondayOpen).not.toContainText('5 h 15 min');
  await expect(page.getByText('07:00', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('23:00', { exact: true }).first()).toBeVisible();
  const mondayMetrics = page.getByTestId('day-metrics');
  await expect(mondayMetrics).toContainText('17 h');
  await expect(mondayMetrics).toContainText('2 h 45 min');
  await expect(mondayMetrics).toContainText('4 h 15 min');
  await expect(mondayMetrics).toContainText('Sin describir');

  await page.getByRole('tablist', { name: 'Elegir día' }).getByRole('button', { name: /Martes/ }).click();
  await expect(page.getByRole('heading', { name: 'Martes' })).toBeVisible();
  await page.locator('main').evaluate((node) => {
    node.scrollTop = 0;
  });
  await shot(page, '14-tuesday-reference');
  const tuesdayOpen = page.getByRole('heading', { name: 'Sin hora del martes' }).locator('..');
  await expect(tuesdayOpen).not.toContainText('Gimnasio');

  await page.getByRole('tablist', { name: 'Elegir día' }).getByRole('button', { name: /Lunes/ }).click();
  await expect(page.getByRole('heading', { name: 'Lunes' })).toBeVisible();
  const pending = page.locator('[data-pending="week"]');
  await expect(pending).toContainText('2 sesiones de 1 h');
  await expect(pending).toContainText('1 sesión de 1 h 30 min');
  await expect(pending).toContainText('6 h semanales');
  await expect(pending).toContainText('Total semanal sin día: 15 h 30 min');
  await shot(page, '17-unassigned');

  const week = page.locator('details').filter({ hasText: 'Esta semana, 129 h 45 min de 168 h' });
  await week.locator('summary').click();
  await expect(week).toContainText('Con horario 101 h. Sin hora fija 28 h 45 min. Aún sin describir 38 h 15 min.');
  await shot(page, '22-analysis-week-figures');

  const draft = await foundationGet(page);
  expect(draft.status).toBe(200);
  const activities = ((draft.body.payload as { activities?: Array<{ catalogKey?: string; schedule?: { kind?: string; anchors?: unknown[] } }> }).activities ?? []);
  const gym = activities.find((item) => item.catalogKey === 'gym');
  expect(gym?.schedule?.kind).toBe('weekly_count');
  expect(gym?.schedule?.anchors).toHaveLength(1);

  await page.getByRole('button', { name: 'Poner hora' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Desde, hora').selectOption('19');
  await dialog.getByLabel('Desde, minutos').selectOption('00');
  await dialog.getByLabel('Hasta, hora').selectOption('20');
  await dialog.getByLabel('Hasta, minutos').selectOption('00');
  await dialog.getByRole('button', { name: 'Guardar horario' }).click();
  await waitSaved(page);
  await expect(week).toContainText('Con horario 102 h. Sin hora fija 27 h 45 min.');
  await expect(week).toContainText('Esta semana, 129 h 45 min de 168 h');
  await shot(page, '18-gym-clocked');

  await page.getByRole('button', { name: 'Deshacer' }).click();
  await waitSaved(page);
  await expect(week).toContainText('Con horario 101 h. Sin hora fija 28 h 45 min.');
  await expect(page.getByText('2 h 45 min').first()).toBeVisible();
  await shot(page, '19-after-undo');

  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible();
  await expect(page.getByText('101 h').first()).toBeVisible();
  await expect(page.getByText('28 h 45 min').first()).toBeVisible();
  await expect(page.getByText(/Tiempo descrito: 129 h 45 min/)).toBeVisible();
  await expect(page.getByText(/38 h 15 min/)).toBeVisible();
  await shot(page, '24-review');
  const reloaded = await foundationGet(page);
  const reloadedGym = ((reloaded.body.payload as { activities?: Array<{ catalogKey?: string; schedule?: { anchors?: unknown[] } }> }).activities ?? []).find(
    (item) => item.catalogKey === 'gym',
  );
  expect(reloadedGym?.schedule?.anchors).toHaveLength(1);

  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('heading', { name: '¿Cómo se reparte tu semana?' })).toBeVisible();
  await expect(page.getByText('129 h 45 min de 168 h')).toBeVisible();
  await expect(page.getByText(/Te quedan 2 sesiones de Gimnasio y 1 de Fútbol sin día/)).toBeVisible();
  await shot(page, '22-insight');

  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible({ timeout: 30_000 });
  await shot(page, '25-confirmed');
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('17 h').first()).toBeVisible();
  await expect(page.getByText('2 h 45 min').first()).toBeVisible();
  await expect(page.locator('[data-testid="reserved"]')).toHaveAttribute('data-minutes', '6060');
  await expect(page.locator('[data-testid="estimated"]')).toHaveAttribute('data-minutes', '1725');
  await shot(page, '26-semana-habitual');

  await page.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"], .mk-mx-wrap, h1').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Tu primer paso')).toHaveCount(0);
  await expect(page.getByText('Tu rutina habitual')).toBeVisible();
  await expect(page).not.toHaveURL(/bienvenida/);
  await shot(page, '28-home');

  await page.getByRole('button', { name: 'Más' }).click();
  await page.getByRole('navigation', { name: 'Otras secciones' }).getByRole('link', { name: 'Cuenta' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.goto(`${WEB}/login`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Tu contraseña').fill('LifeSlice2026!');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/(panel|semana|fundacion)/, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/bienvenida/);
  await page.goto(`${WEB}/semana`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('17 h').first()).toBeVisible();
  await shot(page, '26-semana-after-login');

  const interesting = consoleErrors.filter(
    (line) => !/favicon|Download the React DevTools|auth\/refresh|401 \(Unauthorized\)/i.test(line),
  );
  const unexpectedHttp = httpErrors.filter((line) => !line.includes('/api/v1/auth/refresh'));
  writeFileSync(
    'artifacts/evidence/phase-3.5d1-evidence/reference-traffic.json',
    JSON.stringify({ build: BUILD, email, consoleErrors: interesting, httpErrors, url: page.url() }, null, 2),
  );
  expect(unexpectedHttp, unexpectedHttp.join('\n')).toEqual([]);
  expect(interesting, interesting.join('\n')).toEqual([]);
  void info;
});

test('two tabs: load the saved version and keep mine is explicit', async ({ page, context }) => {
  const puts: Array<{ status: number; revision: number | null; keys: string[] }> = [];
  const watch = (response: { url: () => string; status: () => number; request: () => { method: () => string; postData: () => string | null } }) => {
    if (!response.url().includes('/life/foundation/draft') || response.request().method() !== 'PUT') return;
    const raw = response.request().postData();
    let revision: number | null = null;
    let keys: string[] = [];
    try {
      const body = JSON.parse(raw ?? '{}') as { expectedRevision?: number; payload?: { activities?: Array<{ catalogKey?: string | null }> } };
      revision = body.expectedRevision ?? null;
      keys = (body.payload?.activities ?? []).map((item) => item.catalogKey ?? 'custom');
    } catch {
      revision = null;
    }
    puts.push({ status: response.status(), revision, keys });
  };
  page.on('response', watch);

  const email = `d1.tabs.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await beginInventory(page);
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await page.getByLabel('Duración promedio, horas').selectOption('8');
  await page.getByRole('button', { name: 'Guardar duración' }).click();
  await waitSaved(page);

  const other = await context.newPage();
  other.on('response', watch);
  await other.setViewportSize({ width: 390, height: 844 });
  await other.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(other.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await waitSaved(page);
  expect(puts.some((item) => item.status === 200 && item.keys.includes('gym'))).toBe(true);

  await openGroup(other, 'Trabajo y dinero');
  await other.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await expect(other.getByRole('heading', { name: 'Tu rutina cambió en otra sesión' })).toBeVisible({ timeout: 20_000 });
  await expect(other.getByText(/Versión guardada\. Incluye Gimnasio/)).toBeVisible();
  await expect(other.getByText(/Esta pestaña\. Incluye Trabajar/)).toBeVisible();
  expect(puts.some((item) => item.status === 409)).toBe(true);
  await expect(other.getByRole('button', { name: 'Confirmar mi rutina' })).toHaveCount(0);
  await shot(other, '20-conflict-open');

  await other.getByRole('button', { name: 'Cargar la versión guardada' }).click();
  await expect(other.getByRole('button', { name: 'Quitar Gimnasio' })).toBeVisible();
  await expect(other.getByRole('button', { name: /Trabajar, actividad habitual/ })).toHaveCount(0);
  await other.reload({ waitUntil: 'load' });
  await expect(other.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(other.getByRole('button', { name: 'Quitar Gimnasio' })).toBeVisible();
  const loaded = await foundationGet(other);
  const loadedKeys = ((loaded.body.payload as { activities?: Array<{ catalogKey?: string }> }).activities ?? []).map(
    (item) => item.catalogKey,
  );
  expect(loadedKeys).toContain('gym');
  expect(loadedKeys).not.toContain('work');

  const third = await context.newPage();
  const email2 = `d1.keep.${Date.now()}@fixtures.mk.invalid`;
  await register(third, email2);
  await beginInventory(third);
  await third.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await third.getByLabel('Duración promedio, horas').selectOption('8');
  await third.getByRole('button', { name: 'Guardar duración' }).click();
  await waitSaved(third);
  const rival = await context.newPage();
  rival.on('response', watch);
  await rival.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(rival.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await openGroup(third, 'Cuerpo y salud');
  await third.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await waitSaved(third);
  await openGroup(rival, 'Trabajo y dinero');
  await rival.getByRole('button', { name: /Trabajar, no seleccionada/ }).first().click();
  await expect(rival.getByRole('heading', { name: 'Tu rutina cambió en otra sesión' })).toBeVisible({ timeout: 20_000 });
  const before = puts.length;
  await rival.getByRole('button', { name: 'Reemplazar con mi versión' }).click();
  await rival.getByRole('button', { name: 'Volver a mi borrador' }).click();
  expect(puts.slice(before).some((item) => item.status === 200)).toBe(false);
  await rival.getByRole('button', { name: 'Reemplazar con mi versión' }).click();
  await rival.getByRole('button', { name: 'Reemplazar la versión guardada' }).click();
  await waitSaved(rival);
  const kept = puts.slice(before).find((item) => item.status === 200);
  const after = await foundationGet(rival);
  const keys = ((after.body.payload as { activities?: Array<{ catalogKey?: string }> }).activities ?? []).map((item) => item.catalogKey);
  writeFileSync(
    'artifacts/evidence/phase-3.5d1-evidence/two-tabs.json',
    JSON.stringify({ build: BUILD, kept, keys, puts }, null, 2),
  );
  expect(keys).toContain('work');
  expect(kept?.status).toBe(200);
  await rival.close();
  await third.close();
  await other.close();
});
