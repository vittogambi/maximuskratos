import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:4010/api/v1';

test('a new audit account reaches the current foundation instead of the legacy calendar', async ({ page, request }) => {
  const health = await request.get(`${API}/health/build`);
  expect(health.ok()).toBeTruthy();
  const build = await health.json();
  expect(build.auditStack).toBe(true);
  expect(build.lifeEnabled).toBe(true);
  expect(build.lifeProfile).toBe('isolated');

  const email = `semana.core.${Date.now()}@fixtures.mk.invalid`;
  const password = `Semana${Date.now()}Aa`;
  const registered = await request.post(`${API}/auth/register`, { data: { email, password } });
  expect(registered.ok(), await registered.text()).toBeTruthy();

  await page.goto('/login');
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Tu contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/(fundacion|bienvenida|panel|semana)/);
  await page.goto('/semana');
  await expect(page).toHaveURL(/\/fundacion/);
  await expect(page.getByRole('heading', { name: 'Gobierna tu vida. Construye con propósito.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Construir mi semana' })).toBeVisible();
});
