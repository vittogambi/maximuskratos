import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(120_000);

async function account(page: Page) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const email = `phase52.transport.${Date.now()}@fixtures.mk.invalid`;
    const res = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password: 'Phase52Audit2026' }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json() as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  });
  await page.evaluate(async () => {
    const token = localStorage.getItem('mk_access_token') ?? '';
    await fetch('/api/v1/diagnostic/start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'general' }),
    });
    await fetch('/api/v1/diagnostic/welcome-seen', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  });
  await page.goto('/diagnostico/modulo/actual/pregunta', { waitUntil: 'networkidle' });
  const begin = page.getByRole('button', { name: 'Comenzar' });
  if (await begin.isVisible().catch(() => false)) await begin.click();
  await page.locator('#dk-question-title').waitFor();
}

test('a diagnostic answer survives offline, a lost response and a slow save without retrying itself', async ({ page }) => {
  const report: Record<string, unknown> = { autoRetriedWhileOffline: false };
  await account(page);
  const title = page.locator('#dk-question-title');
  const choice = page.getByRole('radio', { name: /^3\b/ });
  await choice.click();
  const before = await title.innerText();

  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('.dk-player-error')).toContainText('No pudimos guardar tu respuesta.');
  await expect(title).toHaveText(before);
  await expect(choice).toHaveAttribute('aria-checked', 'true');
  await page.waitForTimeout(800);
  await expect(title).toHaveText(before);
  report.offlineKeptAnswer = true;
  await page.context().setOffline(false);

  let serverStatus = 0;
  let serverBody = '';
  await page.route('**/api/v1/diagnostic/response', async (route) => {
    if (route.request().method() === 'GET') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    serverStatus = response.status();
    serverBody = (await response.text()).slice(0, 240);
    await route.abort();
  });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('.dk-player-error')).toContainText('No pudimos guardar tu respuesta.');
  await expect(title).toHaveText(before);
  await expect(choice).toHaveAttribute('aria-checked', 'true');
  report.lostResponseServerStatus = serverStatus;
  report.lostResponseBody = serverBody;
  await page.unroute('**/api/v1/diagnostic/response');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#dk-question-title').waitFor();
  const afterReload = await title.innerText();
  report.titleBeforeLostResponse = before;
  report.titleAfterReload = afterReload;
  const restored = await page.getByRole('radio', { name: /^3\b/ }).getAttribute('aria-checked').catch(() => null);
  report.restoredChoice = restored;
  report.persistedAfterReload = afterReload !== before || restored === 'true';
  writeFileSync('tmp/mk-phase5.2/resilience-transport.json', JSON.stringify(report, null, 2));
  expect(report.persistedAfterReload, JSON.stringify(report)).toBe(true);

  const current = page.getByRole('radio', { name: /^3\b/ });
  if (await current.getAttribute('aria-checked') !== 'true') await current.click();
  await page.route('**/api/v1/diagnostic/response', async (route) => {
    if (route.request().method() === 'GET') {
      await route.continue();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  const pending = page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(title).toHaveText(afterReload);
  await pending;
  await expect(title).not.toHaveText(afterReload);
  report.slowRetryAdvanced = true;

  writeFileSync('tmp/mk-phase5.2/resilience-transport.json', JSON.stringify(report, null, 2));
  expect(report).toMatchObject({ offlineKeptAnswer: true, persistedAfterReload: true, slowRetryAdvanced: true });
  expect(serverStatus).toBeGreaterThanOrEqual(200);
  expect(serverStatus).toBeLessThan(300);
});
