import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'tmp/mk-phase5.2';
mkdirSync(`${OUT}/shots`, { recursive: true });

test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(240_000);

async function account(page: Page, tag: string) {
  const email = `phase52.${tag}.${Date.now()}@fixtures.mk.invalid`;
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async ({ email: value }) => {
    const res = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: value, password: 'Phase52Audit2026' }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`register ${res.status}: ${text}`);
    const data = JSON.parse(text) as { accessToken: string };
    localStorage.setItem('mk_access_token', data.accessToken);
    sessionStorage.setItem('mk_access_token', data.accessToken);
  }, { email });
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${OUT}/shots/${name}.png`, fullPage: true });
}

async function continueEnabled(page: Page) {
  const button = page.getByRole('button', { name: 'Continuar', exact: true });
  await expect(button).toBeEnabled();
  await button.click();
}

async function designUntilReview(page: Page, mode: 'RESULT' | 'EXPLORATION') {
  await page.goto('/disenar?territorio=MENTALIDAD', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill(
    mode === 'RESULT' ? 'Ordenar la mañana de trabajo' : 'Probar un bloque corto de lectura',
  );
  await page.getByText('Añadir motivo (opcional)').click();
  await page.locator('#design-why').fill('Quiero ver si este cambio cabe en la semana.');
  await shot(page, `disenar-${mode}-paso1`);
  await continueEnabled(page);
  await page.waitForURL(/paso=2/);

  if (mode === 'RESULT') {
    await page.getByRole('radio', { name: /Definir un resultado/ }).click();
    await page.getByLabel('¿Qué sería distinto al terminar?').fill('Las mañanas empiezan con una tarea importante hecha.');
    await page.getByLabel('¿Cómo sabrás que ocurrió?').fill('En la revisión hay tres mañanas con esa tarea hecha.');
    await page.getByLabel('Comprobante (opcional)').fill('La nota de la semana.');
  } else {
    await page.getByRole('radio', { name: /Probar y aprender/ }).click();
    await page.getByLabel('¿Qué quieres explorar?').fill('¿Un bloque de veinte minutos alcanza para avanzar la lectura?');
    await page.getByLabel('¿Qué quieres aprender?').fill('Si ese bloque se sostiene tres veces en la semana.');
  }
  await page.getByLabel('¿Cuándo lo revisas?').selectOption('1');
  await shot(page, `disenar-${mode}-paso2`);
  await continueEnabled(page);
  await page.waitForURL(/paso=3/);

  const named = page.getByRole('button', { name: /Proteger un bloque para lo importante/ }).first();
  const more = page.getByRole('button', { name: 'Ver más estrategias' });
  if (!(await named.isVisible().catch(() => false)) && await more.isVisible().catch(() => false)) await more.click();
  await named.click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await shot(page, `disenar-${mode}-paso3`);
  await continueEnabled(page);
  await page.waitForURL(/paso=4/);
  await page.getByText('Marcar que no identifico aspectos con atención especial').click();
  await page.getByText('Puedo dedicar este tiempo').click();
  await shot(page, `disenar-${mode}-paso4`);
  await page.getByRole('button', { name: 'Revisar el plan' }).click();
  await expect(page).toHaveURL(/paso=5/);
  await shot(page, `disenar-${mode}-paso5`);
}

async function activate(page: Page) {
  await page.getByRole('checkbox', { name: 'Quiero activar este plan.' }).check();
  await page.getByRole('button', { name: 'Activar mi plan' }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan está en marcha' })).toBeVisible();
}

async function markOccasion(page: Page) {
  await page.goto('/panel', { waitUntil: 'domcontentloaded' });
  const mark = page.getByRole('button', { name: 'Marcar como hecha' });
  if (await mark.isVisible().catch(() => false)) {
    await mark.click();
    await expect(page.getByText(/Quedó registrada/)).toBeVisible();
    return;
  }
  await page.goto('/semana', { waitUntil: 'domcontentloaded' });
  const weekMark = page.getByRole('button', { name: 'Marcar como hecha' }).first();
  await expect(weekMark).toBeVisible({ timeout: 20_000 });
  await weekMark.click();
  await expect(page.getByText(/Hecha|Quedó registrada|registrada/i).first()).toBeVisible();
}

async function reviewNow(page: Page, mode: 'RESULT' | 'EXPLORATION') {
  await page.goto('/semana/revision', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const early = page.getByRole('button', { name: 'Registrar evidencia anticipada' });
  if (await early.isVisible().catch(() => false)) await early.click();
  if (mode === 'RESULT') {
    await page.getByRole('button', { name: 'Sí', exact: true }).click();
    await page.getByLabel('Evidencia en tus palabras').fill('Tres mañanas quedaron anotadas en la semana.');
    await page.getByRole('button', { name: 'Guardar comprobación' }).click();
  } else {
    await page.getByRole('button', { name: 'Aprendí algo que me sirve' }).click();
    await page.getByLabel('Qué aprendiste, en tus palabras').fill('El bloque corto sí cabe si lo dejo antes del correo.');
    await page.getByRole('button', { name: 'Guardar lo aprendido' }).click();
  }
  await expect(page.getByText(mode === 'RESULT' ? 'Tres mañanas quedaron anotadas' : 'El bloque corto sí cabe')).toBeVisible();
  const openAdjust = page.getByRole('button', { name: 'Ajustar acciones' });
  if (await openAdjust.isVisible().catch(() => false)) await openAdjust.click();
  const adjust = page.getByRole('button', { name: 'Guardar ajustes' });
  if (await adjust.isVisible().catch(() => false)) await adjust.click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(mode === 'RESULT' ? 'Tres mañanas quedaron anotadas' : 'El bloque corto sí cabe')).toBeVisible();
  await shot(page, `disenar-${mode}-revision`);
}

test('RESULT activates, records an occasion, checks the outcome and keeps it', async ({ page }) => {
  const report: Record<string, unknown> = { mode: 'RESULT', activated: false, occasion: false, review: false };
  try {
    await account(page, 'result');
    await designUntilReview(page, 'RESULT');
    await expect(page.getByText('Las mañanas empiezan con una tarea importante hecha.')).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Las mañanas empiezan con una tarea importante hecha.')).toBeVisible();
    await activate(page);
    report.activated = true;
    await shot(page, 'disenar-RESULT-activo');
    await markOccasion(page);
    report.occasion = true;
    await shot(page, 'disenar-RESULT-ocasion');
    await reviewNow(page, 'RESULT');
    report.review = true;
  } finally {
    writeFileSync(`${OUT}/design-result.json`, JSON.stringify(report, null, 2));
  }
  expect(report).toMatchObject({ activated: true, occasion: true, review: true });
});

test('EXPLORATION activates, records an occasion and keeps the learning', async ({ page }) => {
  const report: Record<string, unknown> = { mode: 'EXPLORATION', activated: false, occasion: false, review: false };
  try {
    await account(page, 'explore');
    await designUntilReview(page, 'EXPLORATION');
    await expect(page.getByText('¿Un bloque de veinte minutos alcanza para avanzar la lectura?')).toBeVisible();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('¿Un bloque de veinte minutos alcanza para avanzar la lectura?')).toBeVisible();
    await activate(page);
    report.activated = true;
    await markOccasion(page);
    report.occasion = true;
    await reviewNow(page, 'EXPLORATION');
    report.review = true;
  } finally {
    writeFileSync(`${OUT}/design-exploration.json`, JSON.stringify(report, null, 2));
  }
  expect(report).toMatchObject({ activated: true, occasion: true, review: true });
});
