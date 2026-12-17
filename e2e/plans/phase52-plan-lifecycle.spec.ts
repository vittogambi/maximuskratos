import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { refuseProtectedDatabase } from '../../apps/api/test/refuse-life-mutation-database';

const AUDIT_DB = 'mk_browser_audit';
refuseProtectedDatabase(`postgresql://127.0.0.1:5433/${AUDIT_DB}`);

const OUT = 'tmp/mk-phase5.2';
mkdirSync(`${OUT}/shots`, { recursive: true });

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(240_000);

function setReviewToday(planId: string) {
  execFileSync('psql', [
    '-h', '127.0.0.1', '-p', '5433', '-U', 'mk', '-d', AUDIT_DB, '-c',
    `update personal_plans set review_at='2026-11-25', outcome_contract = jsonb_set(outcome_contract::jsonb, '{current,checkAt}', '"2026-11-25"') where id='${planId}';`,
  ], { env: { ...process.env, PGPASSWORD: 'mk_local_dev' } });
}

function shiftDirectionDates(email: string) {
  execFileSync('psql', [
    '-h', '127.0.0.1', '-p', '5433', '-U', 'mk', '-d', AUDIT_DB, '-c',
    `update purpose_revisions r set created_at = case r.revision when 1 then timestamptz '2026-09-15 12:00:00-03' when 2 then timestamptz '2026-10-15 12:00:00-03' else timestamptz '2026-11-25 12:00:00-03' end from users u where r.user_id = u.id and u.email = '${email}';`,
  ], { env: { ...process.env, PGPASSWORD: 'mk_local_dev' } });
}

async function account(page: Page, tag: string) {
  const email = `phase52.life.${tag}.${Date.now()}@fixtures.mk.invalid`;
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
  return email;
}

async function activate(page: Page, territory: string, change: string) {
  await page.goto(`/disenar?territorio=${territory}`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill(change);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=2/);
  await page.getByRole('radio', { name: /Definir un resultado/ }).click();
  await page.getByLabel('¿Qué sería distinto al terminar?').fill('El cambio queda visible en la ficha.');
  await page.getByLabel('¿Cómo sabrás que ocurrió?').fill('La ficha muestra el resultado.');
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
  const href = await page.getByRole('link', { name: 'Ver el plan' }).getAttribute('href');
  const planId = href?.split('/').pop() ?? '';
  expect(planId).toMatch(/[0-9a-f-]{36}/);
  return planId;
}

test('pause, resume, edit, maintain, close and discard stay in Postgres', async ({ page }) => {
  const report: Record<string, unknown> = {};
  const email = await account(page, 'cycle');
  const planId = await activate(page, 'MENTALIDAD', 'Cuidar un bloque de la mañana');
  await page.goto(`/planes/${planId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Activo', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /Definir la evidencia|Editar resultado|Completar el resultado/ }).click();
  await page.getByLabel('Resultado que buscas').fill('El bloque de la mañana queda hecho tres veces.');
  await page.getByLabel('Cómo lo reconocerás').fill('La nota de la semana lo muestra.');
  await page.getByLabel('Qué evidencia te permitirá comprobarlo').fill('La nota de la semana.');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar el cambio' }).click();
  await expect(page.locator('#outcome-contract-edit')).toHaveCount(0);
  await expect(page.getByText('El bloque de la mañana queda hecho tres veces.')).toBeVisible();
  await expect(page.getByText('Evidencia: La nota de la semana.')).toBeVisible();
  report.edited = true;

  await page.getByText('Opciones del plan').click();
  await page.getByRole('button', { name: 'Pausar el plan', exact: true }).click();
  await page.getByRole('button', { name: 'Pausar el plan', exact: true }).click();
  await expect(page.getByText('En pausa', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${OUT}/shots/plan-pausado-390.png`, fullPage: true });
  await page.goto('/panel', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Marcar como hecha' })).toHaveCount(0);
  report.paused = true;

  await page.goto(`/planes/${planId}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Retomar el plan' }).click();
  await expect(page.getByText('Activo', { exact: true })).toBeVisible();
  report.resumed = true;

  await page.goto(`/planes/${planId}/mantener`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('checkbox', { name: 'Mantener sin acciones programadas' }).check();
  await page.getByRole('button', { name: 'Pasar a mantenimiento' }).click();
  await page.waitForURL(/\/panel/);
  await page.goto(`/planes/${planId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('En mantenimiento', { exact: true })).toBeVisible();
  report.maintenance = true;

  setReviewToday(planId);
  await page.goto(`/semana/revision?planId=${planId}`, { waitUntil: 'domcontentloaded' });
  const still = page.getByRole('button', { name: 'Ya no es una prioridad' });
  await expect(still).toBeVisible();
  await still.click();
  await page.getByLabel('¿Qué aprendiste de este ciclo? (opcional)').fill('Aprendí que el bloque corto solo cabe si lo dejo antes del correo. Esta nota es larga a propósito para ver cómo se lee en la memoria cuando el aprendizaje no cabe en una línea.');
  await page.getByRole('button', { name: 'Guardar aprendizaje y cerrar el plan' }).click();
  await page.goto(`/planes/${planId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Cerrado', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${OUT}/shots/plan-cerrado-390.png`, fullPage: true });
  report.closed = true;

  for (const statement of [
    'Primera dirección, escrita en septiembre.',
    'Segunda dirección, escrita en octubre.',
    'Tercera dirección, la que sigue vigente.',
  ]) {
    await page.goto('/proposito', { waitUntil: 'domcontentloaded' });
    const change = page.getByRole('button', { name: 'Cambiar mi dirección' });
    const write = page.getByRole('button', { name: /Escribir mi dirección/ });
    await expect(change.or(write)).toBeVisible();
    if (await change.isVisible()) await change.click();
    await write.click();
    await page.locator('#direction-statement').fill(statement);
    await page.getByRole('button', { name: 'Guardar mi propósito' }).click();
    await expect(page.getByText(/Guardamos tu propósito/)).toBeVisible();
  }
  shiftDirectionDates(email);
  await page.goto('/memoria', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Tercera dirección, la que sigue vigente.')).toBeVisible();
  await expect(page.getByText(/Aprendí que el bloque corto/)).toBeVisible();
  await page.screenshot({ path: `${OUT}/shots/memoria-390.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${OUT}/shots/memoria-1280.png`, fullPage: true });
  report.memory = true;

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/disenar?territorio=FINANZAS', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('El cambio que buscas').fill('Un borrador que voy a retirar');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.waitForURL(/paso=2/);
  await page.goto('/disenar?elegir=1', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Opciones del borrador/ }).click();
  await page.getByRole('menuitem', { name: 'Eliminar borrador' }).click();
  await page.getByRole('button', { name: 'Eliminar borrador' }).click();
  await expect(page.getByText('Un borrador que voy a retirar')).toHaveCount(0);
  report.discarded = true;

  writeFileSync(`${OUT}/plan-lifecycle.json`, JSON.stringify({ email, planId, ...report }, null, 2));
  expect(report).toMatchObject({ edited: true, paused: true, resumed: true, maintenance: true, closed: true, memory: true, discarded: true });
});
