import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(180_000);

async function account(page: Page) {
  const email = `phase52.write.${Date.now()}@fixtures.mk.invalid`;
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async ({ email: value }) => {
    const res = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: value, password: 'Phase52Audit2026' }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json() as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  }, { email });
}

async function failPost(page: Page, pattern: string, message: string) {
  await page.route(pattern, async (route) => {
    if (route.request().method() === 'GET') {
      await route.continue();
      return;
    }
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message }) });
  });
}

test('diagnostic, occasion, undo, ikigai and activation keep their text when the server fails', async ({ page }) => {
  const report: Record<string, boolean> = {};
  await account(page);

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
  await page.getByRole('radio', { name: /^3\b/ }).click();
  await failPost(page, '**/api/v1/diagnostic/response', 'No pudimos guardar la respuesta.');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('.dk-player-error')).toContainText('No pudimos guardar tu respuesta.');
  await expect(page.getByRole('radio', { name: /^3\b/ })).toHaveAttribute('aria-checked', 'true');
  await page.unroute('**/api/v1/diagnostic/response');
  report.diagnostic = true;

  await page.goto('/ikigai/empezar', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  await page.waitForURL(/\/ikigai\/s\//);
  await page.route('**/api/v1/ikigai/sessions/**/draft', async (route) => {
    if (route.request().method() === 'GET') {
      await route.continue();
      return;
    }
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'No pudimos guardar.' }) });
  });
  await page.locator('#ik-piece-in').fill('una idea que no debe perderse');
  await page.getByRole('button', { name: 'Añadir al círculo' }).click();
  await expect(page.locator('.ik-banner')).toContainText('No pudimos guardar');
  await expect(page.getByRole('button', { name: /una idea que no debe perderse/ })).toBeVisible();
  await page.unroute('**/api/v1/ikigai/sessions/**/draft');
  report.ikigai = true;

  await page.goto('/disenar?territorio=MENTALIDAD', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Caminar después de comer');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=2/);
  await page.getByRole('radio', { name: /Definir un resultado/ }).click();
  await page.getByLabel('¿Qué sería distinto al terminar?').fill('Camino tres veces.');
  await page.getByLabel('¿Cómo sabrás que ocurrió?').fill('La semana lo muestra.');
  await page.getByLabel('¿Cuándo lo revisas?').selectOption('1');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=3/);
  const strategy = page.getByRole('button', { name: /Proteger un bloque para lo importante/ }).first();
  const more = page.getByRole('button', { name: 'Ver más estrategias' });
  if (await more.isVisible().catch(() => false)) await more.click();
  await expect(strategy).toBeVisible();
  await strategy.click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=4/);
  await page.getByText('Marcar que no identifico aspectos con atención especial').click();
  await page.getByText('Puedo dedicar este tiempo').click();
  await page.getByRole('button', { name: 'Revisar el plan' }).click();
  await page.getByRole('checkbox', { name: 'Quiero activar este plan.' }).check();
  await failPost(page, '**/activate', 'No pudimos activar el plan.');
  await page.getByRole('button', { name: 'Activar mi plan' }).click();
  await expect(page.locator('.mk-ds-proposal [role="alert"], .mk-ds-error, [role="alert"]').last()).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Quiero activar este plan.' })).toBeChecked();
  await page.unroute('**/activate');
  await page.getByRole('button', { name: 'Activar mi plan' }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan está en marcha' })).toBeVisible();
  report.activation = true;

  await page.goto('/panel', { waitUntil: 'domcontentloaded' });
  await failPost(page, '**/api/v1/journey/records', 'No se pudo registrar.');
  await page.getByRole('button', { name: 'Marcar como hecha' }).click();
  await expect(page.locator('.mk-m-error')).toContainText('No se pudo registrar. La ocasión sigue pendiente.');
  await page.unroute('**/api/v1/journey/records');
  await page.getByRole('button', { name: 'Marcar como hecha' }).click();
  await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await failPost(page, '**/api/v1/journey/records', 'No se pudo deshacer.');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.locator('.mk-m-error')).toContainText('No se pudo deshacer el registro.');
  await page.unroute('**/api/v1/journey/records');
  report.occasion = true;
  report.undo = true;

  writeFileSync('tmp/mk-phase5.2/resilience-writes.json', JSON.stringify(report, null, 2));
  expect(report).toMatchObject({ diagnostic: true, ikigai: true, activation: true, occasion: true, undo: true });
});
