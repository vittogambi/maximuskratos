import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(180_000);

async function account(page: Page) {
  const email = `phase52.tabs.${Date.now()}@fixtures.mk.invalid`;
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

async function activatePlan(page: Page) {
  await page.goto('/disenar?territorio=MENTALIDAD', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Registrar una ocasión y no perder la nota');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=2/);
  await page.getByRole('radio', { name: /Definir un resultado/ }).click();
  await page.getByLabel('¿Qué sería distinto al terminar?').fill('La ocasión queda anotada.');
  await page.getByLabel('¿Cómo sabrás que ocurrió?').fill('Hay una nota en la semana.');
  await page.getByLabel('¿Cuándo lo revisas?').selectOption('1');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=3/);
  const strategy = page.getByRole('button', { name: /Proteger un bloque para lo importante/ }).first();
  const more = page.getByRole('button', { name: 'Ver más estrategias' });
  if (!(await strategy.isVisible().catch(() => false)) && await more.isVisible().catch(() => false)) await more.click();
  await strategy.click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=4/);
  await page.getByText('Marcar que no identifico aspectos con atención especial').click();
  await page.getByText('Puedo dedicar este tiempo').click();
  await page.getByRole('button', { name: 'Revisar el plan' }).click();
  await page.getByRole('checkbox', { name: 'Quiero activar este plan.' }).check();
  await page.getByRole('button', { name: 'Activar mi plan' }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan está en marcha' })).toBeVisible();
}

test('stale undo from Inicio keeps the note written in Semana', async ({ page, context }) => {
  const report: Record<string, unknown> = { staleStatus: null, alertShown: false, noteKept: false };
  await account(page);
  await activatePlan(page);
  await page.goto('/panel', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Marcar como hecha' }).click();
  await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible();

  const week = await context.newPage();
  await week.goto('/semana', { waitUntil: 'domcontentloaded' });
  await week.getByRole('button', { name: 'Ver criterio' }).first().click();
  await week.getByRole('button', { name: 'Añadir nota' }).click();
  const note = 'Nota escrita en la otra pestaña.';
  await week.getByLabel('Nota de esta ocasión').fill(note);
  await week.getByRole('button', { name: 'Guardar nota' }).click();
  await expect(week.getByText(note)).toBeVisible();

  const conflict = page.waitForResponse((res) => res.url().includes('/api/v1/journey/records') && res.request().method() === 'POST');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  const response = await conflict;
  report.staleStatus = response.status();
  const body = await response.json().catch(() => ({}));
  report.code = body.code ?? null;
  await expect(page.getByText(/cambió en otra ventana/)).toBeVisible();
  report.alertShown = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await week.reload({ waitUntil: 'domcontentloaded' });
  await week.getByRole('button', { name: 'Ver criterio' }).first().click();
  await expect(week.getByText(note)).toBeVisible();
  report.noteKept = true;
  writeFileSync('tmp/mk-phase5.2/concurrency-tabs.json', JSON.stringify(report, null, 2));
  expect(report.staleStatus).toBe(409);
  expect(report.code).toBe('STALE_RECORD');
});
