import { expect, test, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:4010/api/v1';

async function typeField(page: Page, selector: string, value: string) {
  const field = page.locator(selector);
  await field.click();
  await field.pressSequentially(value, { delay: 8 });
  await expect(field).toHaveValue(value);
}

test('a typed login reaches the current foundation without a leftover register cookie', async ({ page, request }) => {
  const health = await request.get(`${API}/health/build`);
  expect(health.ok()).toBeTruthy();
  const build = await health.json();
  expect(build.auditStack).toBe(true);
  expect(build.lifeEnabled).toBe(true);

  const email = `semana.core.${Date.now()}@fixtures.mk.invalid`;
  const password = `Semana${Date.now()}Aa`;
  const registered = await request.post(`${API}/auth/register`, { data: { email, password } });
  expect(registered.ok()).toBeTruthy();
  await page.context().clearCookies();

  await page.goto('/login');
  await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
  const loginResponse = page.waitForResponse((response) => response.url().includes('/auth/login') && response.request().method() === 'POST');
  await typeField(page, 'input[type="email"]', email);
  await typeField(page, 'input[type="password"]', password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const login = await loginResponse;
  expect(login.status()).toBe(201);
  const sent = login.request().postData() ?? '';
  expect(sent).toContain(email);
  expect(sent).not.toContain('"password":""');
  await page.waitForURL(/\/fundacion/);
  await expect(page.getByRole('button', { name: 'Construir mi semana' })).toBeVisible();
});
