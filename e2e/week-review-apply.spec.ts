import { expect, test } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const API = process.env.MK_API ?? 'http://127.0.0.1:4010';
const configured = /@?(127\.0\.0\.1|localhost):3010/.test(BASE);

test.skip(!configured, 'Set MK_BROWSER_WEB to the local audit web (default 127.0.0.1:3010)');

test('revisión: abrir revisión sin porcentaje y ver secciones', async ({ page, request }) => {
  const login = await request.post(`${API}/api/v1/auth/login`, {
    data: { email: 'sim.mentalidad.seguimiento@fixtures.mk.invalid', password: 'SimMentalidad2026' },
  });
  expect(login.ok()).toBeTruthy();
  const { accessToken } = (await login.json()) as { accessToken: string };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((token) => {
    localStorage.setItem('mk_access_token', token);
    sessionStorage.setItem('mk_access_token', token);
  }, accessToken);

  await page.goto(`${BASE}/semana/revision`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: 'Revisión' })).toHaveAttribute('aria-current', 'page', { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Qué ocurrió' })).toBeVisible();
  const ocurrio = page.locator('.mk-week-review-section').filter({ has: page.getByRole('heading', { name: 'Qué ocurrió' }) });
  await expect(ocurrio.getByText('%')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});
