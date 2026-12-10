import { expect, test } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3021';
const API = process.env.MK_LIFE_API ?? 'http://127.0.0.1:4021';

test.describe.configure({ mode: 'serial' });

test('gym slice persists through two real reloads', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/prototipos/vida`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Gimnasio, tres sesiones' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear gimnasio' }).click();
  await expect(page.getByRole('button', { name: 'Proyectar la semana' })).toBeVisible();
  await page.getByRole('button', { name: 'Proyectar la semana' }).click();
  await expect(page.getByTestId('ids')).toHaveAttribute('data-occurrence-count', '3');
  await page.getByRole('button', { name: 'Anclar el lunes a las 19:00' }).click();
  await page.screenshot({
    path: 'apps/web/app/prototipos/vida/phase1-evidence/gym-after-place.png',
    fullPage: true,
  });
  await expect(page.getByTestId('reserved')).toHaveAttribute('data-minutes', '60');
  await expect(page.getByTestId('estimated')).toHaveAttribute('data-minutes', '120');
  await expect(page.getByTestId('total')).toHaveAttribute('data-minutes', '180');
  const idsAfterPlace = await page.getByTestId('ids').getAttribute('data-occurrence-ids');
  const activityId = await page.getByTestId('ids').getAttribute('data-activity-id');
  const policyId = await page.getByTestId('ids').getAttribute('data-policy-id');
  expect(idsAfterPlace?.split(' ')).toHaveLength(3);
  expect(activityId).toBeTruthy();
  expect(policyId).toBeTruthy();

  await page.reload({ waitUntil: 'networkidle' });
  await page.screenshot({
    path: 'apps/web/app/prototipos/vida/phase1-evidence/gym-reload-1.png',
    fullPage: true,
  });
  await expect(page.getByTestId('reserved')).toHaveAttribute('data-minutes', '60');
  await expect(page.getByTestId('estimated')).toHaveAttribute('data-minutes', '120');
  await expect(page.getByTestId('total')).toHaveAttribute('data-minutes', '180');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-occurrence-ids', idsAfterPlace ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-activity-id', activityId ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-policy-id', policyId ?? '');

  const token = await page.evaluate(() => sessionStorage.getItem('mk-life-slice-token'));
  expect(token).toBeTruthy();
  const snapshot = await page.request.get(`${API}/api/v1/life/snapshot`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(snapshot.ok()).toBeTruthy();
  const body = (await snapshot.json()) as {
    activities: {
      id: string;
      policy: { id: string } | null;
      occurrences: { id: string }[];
      figures: { reservedMinutes: number; estimatedMinutes: number; totalMinutes: number };
    }[];
  };
  expect(body.activities).toHaveLength(1);
  expect(body.activities[0].id).toBe(activityId);
  expect(body.activities[0].policy?.id).toBe(policyId);
  expect(body.activities[0].occurrences.map((row) => row.id).join(' ')).toBe(idsAfterPlace);
  expect(body.activities[0].figures).toMatchObject({
    reservedMinutes: 60,
    estimatedMinutes: 120,
    totalMinutes: 180,
  });

  await page.getByRole('button', { name: 'Mover al martes' }).click();
  await expect(page.getByTestId('ids')).toHaveAttribute('data-occurrence-ids', idsAfterPlace ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-policy-id', policyId ?? '');
  await expect(page.getByTestId('total')).toHaveAttribute('data-minutes', '180');

  await page.getByRole('button', { name: 'Desanclar' }).click();
  await expect(page.getByTestId('reserved')).toHaveAttribute('data-minutes', '0');
  await expect(page.getByTestId('estimated')).toHaveAttribute('data-minutes', '180');
  await expect(page.getByTestId('total')).toHaveAttribute('data-minutes', '180');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-occurrence-ids', idsAfterPlace ?? '');

  await page.reload({ waitUntil: 'networkidle' });
  await page.screenshot({
    path: 'apps/web/app/prototipos/vida/phase1-evidence/gym-reload-2.png',
    fullPage: true,
  });
  await expect(page.getByTestId('reserved')).toHaveAttribute('data-minutes', '0');
  await expect(page.getByTestId('estimated')).toHaveAttribute('data-minutes', '180');
  await expect(page.getByTestId('total')).toHaveAttribute('data-minutes', '180');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-occurrence-ids', idsAfterPlace ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-activity-id', activityId ?? '');
  await expect(page.getByTestId('ids')).toHaveAttribute('data-policy-id', policyId ?? '');
});

test('vida is 404 when opened as an ordinary compile without flags', async ({ request }) => {
  const closed = process.env.MK_LIFE_CLOSED_WEB;
  test.skip(!closed, 'Set MK_LIFE_CLOSED_WEB to the no-flag web origin.');
  const response = await request.get(`${closed}/prototipos/vida`);
  expect(response.status()).toBe(404);
});
