import { expect, test, type Page } from '@playwright/test';

const EMAIL = 'ux.twenty.1797122757798@fixtures.mk.invalid';
const PASSWORD = 'LifeSlice2026!';

async function login(page: Page) {
  await page.context().clearCookies();
  await page.goto('/login', { waitUntil: 'networkidle' });
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 30_000 });
  await page.locator('input[type="email"]').fill(EMAIL);
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/panel/, { timeout: 60_000, waitUntil: 'commit' });
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
}

async function openWeekGrid(page: Page) {
  await page.goto('/semana', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-mk-page="week"][data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('tab', { name: 'Semana' }).click();
  await expect(page.getByTestId('week-time-grid')).toBeVisible();
  await expect(page.getByTestId('week-horizontal-viewport')).toBeVisible();
}

async function documentMetrics(page: Page) {
  return page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    width: document.documentElement.scrollWidth,
    scrollX: window.scrollX,
  }));
}

test.describe('Semana mobile viewport', () => {
  test('keeps document width, local calendar scroll and glance sheet inside the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await login(page);
    await page.goto('/semana', { waitUntil: 'domcontentloaded' });
    await openWeekGrid(page);

    const before = await documentMetrics(page);
    expect(before.width).toBeLessThanOrEqual(before.viewport + 1);
    expect(before.scrollX).toBe(0);

    const horizontal = page.getByTestId('week-horizontal-viewport');
    const calendar = await horizontal.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
      return {
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        scrollLeft: element.scrollLeft,
      };
    });
    expect(calendar.scrollWidth).toBeGreaterThan(calendar.clientWidth);
    expect(calendar.scrollLeft).toBeGreaterThan(0);
    const dayWidth = await page.locator('[data-day-col]').first().evaluate((element) => element.getBoundingClientRect().width);
    expect(dayWidth).toBeGreaterThanOrEqual(140);

    const afterScroll = await documentMetrics(page);
    expect(afterScroll.width).toBeLessThanOrEqual(afterScroll.viewport + 1);
    expect(afterScroll.scrollX).toBe(0);

    const header = page.locator('[data-testid="week-horizontal-viewport"] button').first();
    const headerBox = await header.boundingBox();
    expect(headerBox).not.toBeNull();

    const block = page.locator('[data-session-id]').filter({ hasText: 'Turno noche' }).first();
    await expect(block).toBeVisible();
    await block.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(280);

    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(-1);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(before.viewport + 1);
    expect(bounds!.width).toBeLessThanOrEqual(before.viewport + 1);

    await expect(dialog.getByRole('heading')).toBeVisible();
    const title = (await dialog.getByRole('heading').textContent())?.trim() ?? '';
    expect(title.length).toBeGreaterThan(0);
    await expect(dialog.getByText(/22:00–06:00 \(\+1 día\)/)).toBeVisible();
    await expect(dialog.getByText('Horario', { exact: true })).toHaveCount(0);
    await expect(dialog.getByText('Registrar', { exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Cerrar' })).toHaveCount(1);

    const withSheet = await documentMetrics(page);
    expect(withSheet.width).toBeLessThanOrEqual(withSheet.viewport + 1);
    expect(withSheet.scrollX).toBe(0);

    const kept = await horizontal.evaluate((element) => element.scrollLeft);
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toHaveCount(0);
    const afterClose = await horizontal.evaluate((element) => element.scrollLeft);
    expect(Math.abs(afterClose - kept)).toBeLessThanOrEqual(1);

    const closed = await documentMetrics(page);
    expect(closed.width).toBeLessThanOrEqual(closed.viewport + 1);
    expect(closed.scrollX).toBe(0);
  });
});
