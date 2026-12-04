import { expect, test } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const configured = /@?(127\.0\.0\.1|localhost):(3010|3099)/.test(BASE);

test.skip(!configured, 'Set MK_BROWSER_WEB to the local audit web (default 127.0.0.1:3010)');

test('diseña: de un cambio sin datos previos a un plan activo con su semana', async ({ page }) => {
  const email = `nav.reg.${Date.now()}@example.com`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(
    async ({ email: e, password }) => {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: e, password }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`register ${res.status}: ${text}`);
      const data = JSON.parse(text) as { accessToken: string };
      localStorage.setItem('mk_access_token', data.accessToken);
      sessionStorage.setItem('mk_access_token', data.accessToken);
    },
    { email, password: 'Recorrido2026' },
  );
  await page.goto(`${BASE}/panel`, { waitUntil: 'domcontentloaded' });
  await page.waitForURL(/\/panel/, { waitUntil: 'commit', timeout: 60_000 });

  await page.goto(`${BASE}/disenar?territorio=MENTALIDAD`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Ordenar la semana');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=2/);
  await page.getByRole('radio', { name: /Definir un resultado/ }).check({ force: true });
  await page.getByLabel('¿Qué sería distinto al terminar?').fill('Llegar al viernes con lo importante avanzado');
  await page.getByLabel('¿Cómo sabrás que ocurrió?').fill('El viernes hay dos cosas importantes hechas');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=3/);
  const block = page.getByRole('button', { name: /Protege tiempo para lo importante/ }).first();
  if (!(await block.isVisible())) await page.getByRole('button', { name: 'Ver más estrategias' }).click();
  await block.click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(/paso=4/);
  await page.getByText('Marcar que no identifico aspectos con atención especial').click();
  await page.getByText('Puedo dedicar este tiempo').click();
  await page.getByRole('button', { name: 'Revisar el plan' }).click();
  await expect(page).toHaveURL(/paso=5/);
  await page.getByRole('checkbox', { name: 'Quiero activar este plan.' }).check();
  await page.getByRole('button', { name: 'Activar mi plan' }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan está en marcha' })).toBeVisible();
});
