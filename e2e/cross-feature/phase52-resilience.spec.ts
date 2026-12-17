import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(120_000);

async function account(page: Page) {
  const email = `phase52.fault.${Date.now()}@fixtures.mk.invalid`;
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async ({ email: value }) => {
    const res = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: value, password: 'Phase52Audit2026' }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text);
    const data = JSON.parse(text) as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  }, { email });
}

test('a failed direction save shows an alert and keeps the text', async ({ page }) => {
  const report: Record<string, unknown> = {};
  await account(page);
  await page.goto('/proposito', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Escribir mi dirección/ }).click();
  const text = 'Una dirección que no debe perderse si el guardado falla.';
  await page.locator('#direction-statement').fill(text);
  await page.route('**/api/v1/journey/direction', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'No pudimos guardar tu dirección.' }) });
  });
  await page.getByRole('button', { name: 'Guardar mi propósito' }).click();
  const alert = page.locator('#direction-save-error');
  await expect(alert).toBeVisible();
  report.errorAlertShown = true;
  report.alertText = await alert.innerText();
  await expect(page.locator('#direction-statement')).toHaveValue(text);
  report.textPreserved = true;
  await page.unroute('**/api/v1/journey/direction');
  await page.getByRole('button', { name: 'Guardar mi propósito' }).click();
  await expect(page.getByText(/Guardamos tu propósito/)).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(text)).toBeVisible();
  report.retryPersisted = true;
  writeFileSync('tmp/mk-phase5.2/resilience-direction.json', JSON.stringify(report, null, 2));
});

test('a failed design draft keeps the change text', async ({ page }) => {
  await account(page);
  await page.goto('/disenar?territorio=MENTALIDAD', { waitUntil: 'domcontentloaded' });
  const text = 'Un cambio que sigue escrito si el servidor falla.';
  await page.getByLabel('El cambio que buscas').fill(text);
  await page.route('**/designs', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'No pudimos guardar el borrador.' }) });
  });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('#design-save-error')).toContainText('No pudimos guardar el borrador.');
  await expect(page.getByLabel('El cambio que buscas')).toHaveValue(text);
  await page.unroute('**/designs');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.waitForURL(/paso=2/);
});
