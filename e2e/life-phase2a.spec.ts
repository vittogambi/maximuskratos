import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3021';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4021';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase2a-evidence';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  const lab = await request.get(`${WEB}/prototipos/vida`);
  test.skip(lab.status() === 404, 'Lab is gated unless MK_LIFE_LAB=1.');
});

async function saveHabitual(page: Page) {
  await page.getByRole('button', { name: 'Guardar horario habitual' }).click();
  await expect(page.getByRole('button', { name: 'Guardar horario habitual' })).toHaveCount(0);
  await expect(page.locator('[data-busy="0"]')).toBeVisible();
}

async function idle(page: Page) {
  await expect(page.locator('[data-busy="0"]')).toBeVisible({ timeout: 60_000 });
}

async function reloadVida(page: Page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function openGroup(page: Page, name: string) {
  const group = page.getByRole('button', { name: new RegExp(name) });
  if ((await group.getAttribute('aria-expanded')) !== 'true') {
    await group.click();
  }
}

test('habitual template and real week stay apart through reloads', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/vida?phase=2a`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await expect(page.getByRole('button', { name: 'Guardar horario habitual' })).toBeVisible();
  await saveHabitual(page);

  await page.getByLabel('Buscar o crear una actividad').fill('Trabajo principal');
  await page.getByRole('combobox', { name: 'Tipo' }).selectOption('work');
  await page.getByRole('button', { name: /Crear actividad nueva: Trabajo principal/ }).click();
  await expect(page.getByRole('button', { name: 'Guardar horario habitual' })).toBeVisible();
  await saveHabitual(page);

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: 'Gimnasio, no seleccionada' }).click();
  await expect(page.getByRole('button', { name: 'Guardar horario habitual' })).toBeVisible();
  await page.getByRole('button', { name: 'Horario', exact: true }).click();
  await page.getByRole('button', { name: 'Día', exact: true }).click();
  const gymLine = page.locator('[data-line-key="gym"]');
  await gymLine.getByLabel('Sesiones por semana').fill('1');
  await gymLine.getByRole('button', { name: 'S', exact: true }).click();
  await gymLine.getByRole('button', { name: 'L', exact: true }).click();
  await gymLine.getByRole('button', { name: 'M', exact: true }).click();
  await gymLine.getByRole('button', { name: 'X', exact: true }).click();
  await page.screenshot({ path: `${EVIDENCE}/mixed-gym.png`, fullPage: true });
  await saveHabitual(page);

  await page.getByRole('tab', { name: 'Me gustaría hacerlo' }).click();
  await page.getByLabel('Buscar o crear una actividad').fill('Aprender italiano');
  await page.getByRole('combobox', { name: 'Tipo' }).selectOption('learning');
  await page.getByRole('button', { name: /Crear actividad nueva: Aprender italiano/ }).click();
  await page.getByRole('button', { name: 'Guardar deseo' }).click();
  await expect(page.getByRole('button', { name: 'Guardar deseo' })).toHaveCount(0);
  await idle(page);
  await page.screenshot({ path: `${EVIDENCE}/inventory-created.png`, fullPage: true });

  await page.getByRole('tab', { name: 'Rutina habitual' }).click();
  await expect(page.getByTestId('counts')).toHaveAttribute('data-incorporated', '3');
  await expect(page.getByTestId('counts')).toHaveAttribute('data-wishes', '1');
  await expect(page.getByTestId('reserved')).toHaveAttribute('data-minutes', String(97 * 60));
  await expect(page.getByTestId('estimated')).toHaveAttribute('data-minutes', String(2 * 60));
  await expect(page.getByTestId('total')).toHaveAttribute('data-minutes', String(99 * 60));
  await expect(page.getByTestId('unblocked')).toHaveAttribute('data-minutes', String(71 * 60));
  await expect(page.getByTestId('remainder')).toHaveAttribute('data-minutes', String(69 * 60));
  await expect(page.getByTestId('ids')).toHaveAttribute('data-realization-count', '0');
  await page.getByRole('button', { name: 'L' }).first().click();
  await expect(page.getByTestId('habitual-clock-1-19:00')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/habitual-390.png`, fullPage: true });

  const idsBefore = await page.getByTestId('ids').getAttribute('data-activity-ids');
  const policiesBefore = await page.getByTestId('ids').getAttribute('data-policy-ids');
  const linesBefore = await page.getByTestId('ids').getAttribute('data-line-keys');
  expect(idsBefore?.split(' ')).toHaveLength(4);
  expect(policiesBefore?.split(' ')).toHaveLength(4);

  await reloadVida(page);
  await page.getByRole('tab', { name: 'Rutina habitual' }).click();
  await expect(page.getByTestId('ids')).toHaveAttribute('data-activity-ids', idsBefore ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-policy-ids', policiesBefore ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-line-keys', linesBefore ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-realization-count', '0');
  await expect(page.getByTestId('reserved')).toHaveAttribute('data-minutes', String(97 * 60));
  await expect(page.getByTestId('habitual-clock-1-19:00')).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/habitual-reload.png`, fullPage: true });

  const token = await page.evaluate(() => sessionStorage.getItem('mk-life-slice-token'));
  const template = await page.request.get(`${API}/api/v1/life/template`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(template.ok()).toBeTruthy();
  const templateBody = (await template.json()) as { realizationCount: number; figures: { totalMinutes: number } };
  expect(templateBody.realizationCount).toBe(0);
  expect(templateBody.figures.totalMinutes).toBe(99 * 60);

  await page.getByRole('tab', { name: 'Semana real' }).click();
  await page.getByRole('button', { name: 'Abrir la semana del reloj' }).click();
  await expect(page.getByRole('heading', { name: /,/ })).toBeVisible({ timeout: 30_000 });
  await idle(page);
  await expect(page.getByTestId('ids')).toHaveAttribute('data-week-mode', 'REALIZED');
  await page.screenshot({ path: `${EVIDENCE}/real-week.png`, fullPage: true });

  await page.getByRole('button', { name: 'L', exact: true }).first().click();
  await page.getByRole('button', { name: /Gimnasio/ }).filter({ hasText: '19:00' }).click();
  const moveSheet = page.getByRole('dialog');
  await moveSheet.getByRole('button', { name: 'M', exact: true }).click();
  await moveSheet.getByRole('button', { name: 'Mover solo esta sesión' }).click();
  await idle(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Gimnasio/ }).filter({ hasText: '19:00' })).toHaveCount(0);
  await page.getByRole('button', { name: 'M', exact: true }).first().click();
  await expect(page.getByRole('button', { name: /Gimnasio/ }).filter({ hasText: '19:00' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/exception.png`, fullPage: true });

  const snapRes = await page.request.get(`${WEB}/api/v1/life/snapshot`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(snapRes.ok()).toBeTruthy();
  const snap = (await snapRes.json()) as {
    activities: {
      id: string;
      policy: { schedule: { lines: { key: string; kind: string; start?: string; days?: number[] }[] } } | null;
      occurrences: { id: string; slot: number; plannedDay: string | null; plannedStart: string | null; habitualKey: string }[];
    }[];
  };
  expect(snap.activities?.length).toBeGreaterThan(0);
  const gym = snap.activities.find((row) => row.policy?.title === 'Gimnasio');
  expect(gym).toBeTruthy();
  const clockLine = gym?.policy?.schedule.lines.find((line) => line.kind === 'CLOCK');
  const moved = gym?.occurrences.find((row) => row.habitualKey === clockLine?.key);
  expect(moved?.plannedDay).toBe('2026-12-08');
  expect(moved?.plannedStart).toBe('19:00');
  const movedId = moved?.id;
  const movedSlot = moved?.slot;
  expect(clockLine).toMatchObject({
    kind: 'CLOCK',
    start: '19:00',
    days: [1],
  });

  await page.getByRole('button', { name: 'X', exact: true }).first().click();
  await page.getByRole('button', { name: /Gimnasio/ }).filter({ hasText: 'Sin hora' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Asignar hora a esta sesión' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /Gimnasio/ }).filter({ hasText: '19:00' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar horario de esta sesión' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await reloadVida(page);
  await page.getByRole('tab', { name: 'Semana real' }).click();
  const againRes = await page.request.get(`${WEB}/api/v1/life/snapshot`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(againRes.ok()).toBeTruthy();
  const againBody = (await againRes.json()) as typeof snap;
  const gymAgain = againBody.activities.find((row) => row.id === gym?.id);
  const movedAgain = gymAgain?.occurrences.find((row) => row.id === movedId);
  expect(movedAgain?.id).toBe(movedId);
  expect(movedAgain?.slot).toBe(movedSlot);
  expect(movedAgain?.plannedDay).toBe('2026-12-08');
  await page.screenshot({ path: `${EVIDENCE}/real-reload.png`, fullPage: true });

  await page.getByRole('tab', { name: 'Rutina habitual' }).click();
  await expect(page.getByTestId('habitual-clock-1-19:00')).toBeVisible();
  await expect(page.getByTestId('ids')).toHaveAttribute('data-activity-ids', idsBefore ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-line-keys', linesBefore ?? '');
  await page.screenshot({ path: `${EVIDENCE}/habitual-after-exception.png`, fullPage: true });

  for (const width of [320, 430, 1280]) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : 844 });
    await page.screenshot({ path: `${EVIDENCE}/habitual-${width}.png`, fullPage: true });
  }
});

test('vida is 404 when opened as an ordinary compile without flags', async ({ request }) => {
  const closed = process.env.MK_LIFE_CLOSED_WEB;
  test.skip(!closed, 'Set MK_LIFE_CLOSED_WEB to the no-flag web origin.');
  const response = await request.get(`${closed}/prototipos/vida`);
  expect(response.status()).toBe(404);
});
