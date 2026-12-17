import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { beginInventory, openGroup, skipPendingGroups, waitSaved } from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const EVIDENCE = 'artifacts/evidence/phase-3.5c-evidence/c5';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 360_000 });

type Effort = {
  taps: number;
  sheets: number;
  inputs: number;
  scrolls: number;
  log: string[];
};

async function register(page: Page, email: string, size = { width: 390, height: 844 }) {
  await page.setViewportSize(size);
  await page.context().clearCookies();
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible({ timeout: 30_000 });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

function effortTracker(page: Page): Effort {
  const effort: Effort = { taps: 0, sheets: 0, inputs: 0, scrolls: 0, log: [] };
  page.on('dialog', () => undefined);
  return effort;
}

async function tap(effort: Effort, locator: Locator, label: string) {
  effort.taps += 1;
  effort.log.push(`tap:${label}`);
  await locator.click();
}

async function fill(effort: Effort, locator: Locator, value: string, label: string) {
  effort.inputs += 1;
  effort.log.push(`input:${label}=${value}`);
  await locator.fill(value);
}

async function select(effort: Effort, locator: Locator, value: string, label: string) {
  effort.inputs += 1;
  effort.log.push(`select:${label}=${value}`);
  await locator.selectOption(value);
}

async function weeklyHours(page: Page, effort: Effort, hours: string) {
  const approx = page.getByRole('button', { name: 'Tiempo semanal aproximado' });
  if ((await approx.count()) > 0) {
    await tap(effort, approx, 'Tiempo semanal aproximado');
  }
  const field = page.getByLabel('Horas en toda la semana');
  await expect(field).toBeVisible();
  await fill(effort, field, hours, 'horas semanales');
  await tap(effort, page.getByRole('button', { name: 'Guardar' }).first(), 'Guardar horas');
  await waitSaved(page);
}

test('C5 first viewport holds title and options from 320 to 1440', async ({ page }) => {
  mkdirSync(EVIDENCE, { recursive: true });
  await register(page, `inv.c5.view.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await expect(page.getByRole('heading', { name: '¿Cómo es tu semana?' })).toBeVisible();
  const titleSize = await page.getByRole('heading', { name: '¿Cómo es tu semana?' }).evaluate((node) => {
    const style = getComputedStyle(node);
    return { fontSize: style.fontSize, transform: style.textTransform };
  });
  expect(Number.parseFloat(titleSize.fontSize)).toBeGreaterThanOrEqual(24);
  expect(titleSize.transform).not.toBe('uppercase');
  await page.screenshot({ path: `${EVIDENCE}/01-step1-390.png` });
  for (const size of [
    { width: 320, height: 568, name: '02-step1-320' },
    { width: 360, height: 800, name: '03-step1-360' },
    { width: 430, height: 932, name: '04-step1-430' },
    { width: 768, height: 1024, name: '05-step1-768' },
    { width: 1280, height: 800, name: '06-step1-1280' },
    { width: 1440, height: 900, name: '07-step1-1440' },
  ] as const) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `${EVIDENCE}/${size.name}.png` });
  }
});

test('C5 seven-activity quick path measures taps and confirms', async ({ page }) => {
  mkdirSync(EVIDENCE, { recursive: true });
  const effort = effortTracker(page);
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/life/foundation/confirm')) {
      effort.log.push('post:confirm');
    }
  });
  await register(page, `inv.c5.effort.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await expect(page.getByRole('heading', { name: '¿Cómo es tu semana?' })).toBeVisible();
  await tap(effort, page.getByRole('button', { name: 'Tengo un horario' }), 'Tengo un horario');
  await select(effort, page.getByLabel('Me acuesto, hora'), '23', 'me acuesto');
  await select(effort, page.getByLabel('Me levanto, hora'), '07', 'me levanto');
  await tap(effort, page.getByRole('button', { name: 'Todos los días' }), 'Todos los días');
  await page.screenshot({ path: `${EVIDENCE}/08-sleep-editor-390.png`, fullPage: true });
  await tap(effort, page.getByRole('button', { name: /Guardar horario|Guardar duración/ }), 'Guardar sueño');
  await waitSaved(page);
  await tap(effort, page.getByRole('button', { name: 'Trabajo' }), 'Trabajo');
  await tap(effort, page.getByRole('button', { name: 'Traslados' }), 'Traslados');
  await tap(effort, page.getByRole('button', { name: 'Comidas' }), 'Comidas');
  await tap(effort, page.getByRole('button', { name: 'Todas las actividades' }), 'Todas las actividades');
  await openGroup(page, 'Cuerpo y salud');
  effort.log.push('tap:Cuerpo y salud');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Gimnasio, no seleccionada/ }), 'Gimnasio');
  await openGroup(page, 'Vida cotidiana');
  effort.log.push('tap:Vida cotidiana');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Cocinar, no seleccionada/ }), 'Cocinar');
  await openGroup(page, 'Relaciones');
  effort.log.push('tap:Relaciones');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }), 'Tiempo en familia');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.screenshot({ path: `${EVIDENCE}/09-inventory-320-long.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await tap(effort, page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }), 'Definir horarios');
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/10-step2-390.png`, fullPage: true });
  const hourQueue = ['40', '8', '6'];
  for (let i = 0; i < 10; i += 1) {
    const action = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
    if ((await action.count()) === 0) break;
    await expect(action).toBeVisible();
    const label = ((await action.textContent()) ?? '').trim();
    if (label.includes('Usar propuesta')) {
      await tap(effort, action, 'Usar propuesta');
      await waitSaved(page);
      continue;
    }
    if (hourQueue.length === 0) throw new Error(`setup stuck after ${effort.log.join(' | ')}`);
    await weeklyHours(page, effort, hourQueue.shift() as string);
  }
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled();
  await tap(effort, page.getByRole('button', { name: 'Ver mi semana' }), 'Ver mi semana');
  await expect(page.getByRole('heading', { name: 'Lunes', exact: true })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/11-step3-agenda-390.png`, fullPage: true });
  await tap(effort, page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }), 'Ver cómo uso mi tiempo');
  await expect(page.getByRole('heading', { name: 'Así se reparte tu tiempo' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/12-step4-insight-390.png`, fullPage: true });
  await tap(effort, page.getByRole('button', { name: 'Revisar mi rutina' }), 'Revisar mi rutina');
  await expect(page.getByRole('heading', { name: 'Revisa tu rutina' })).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/13-step5-review-390.png` });
  await skipPendingGroups(page);
  await expect(page.getByRole('button', { name: 'Confirmar mi rutina' })).toBeEnabled();
  await tap(effort, page.getByRole('button', { name: 'Confirmar mi rutina' }), 'Confirmar mi rutina');
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${EVIDENCE}/14-done-390.png` });
  const dialogs = await page.getByRole('dialog').count();
  effort.sheets = dialogs;
  writeFileSync(
    `${EVIDENCE}/effort-persona-a.json`,
    JSON.stringify(
      {
        persona: 'A-profesional-3.5C-quick',
        notes: 'Recorrido rápido con propuestas. No sustituye el histórico de 46 taps y 7 hojas.',
        historical: { taps: 46, sheets: 7, inputs: 7, source: 'docs/historial/evidencias/foundation/phase-3.5b-evidence/effort-persona-a.json' },
        taps: effort.taps,
        sheetsOpenedDuringFlow: effort.log.filter((line) => line.includes('sheet')).length,
        inputs: effort.inputs,
        dialogsAtEnd: effort.sheets,
        log: effort.log,
      },
      null,
      2,
    ),
  );
  expect(effort.taps).toBeLessThanOrEqual(40);
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  const accessProbe = await page.evaluate(async () => {
    const token = localStorage.getItem('mk_access_token');
    const response = await fetch('/api/v1/life/foundation/access', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    return { status: response.status, body: await response.text(), token: Boolean(token) };
  });
  writeFileSync(`${EVIDENCE}/access-probe.json`, JSON.stringify(accessProbe, null, 2));
  await expect(page.locator('[data-life-access="confirmed"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: 'Ver mi semana' }).first()).toBeVisible();
  await page.screenshot({ path: `${EVIDENCE}/15-home-390.png` });
});

test('C5 overload 176h shows excess without calling it free time', async ({ page }) => {
  mkdirSync(EVIDENCE, { recursive: true });
  await register(page, `inv.c5.over.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('00');
  await page.getByLabel('Me levanto, hora').selectOption('08');
  await page.getByRole('button', { name: 'Todos los días' }).click();
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Trabajo' }).click();
  await page.getByRole('button', { name: 'Tareas del hogar' }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('80');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await expect(page.getByRole('heading', { name: 'Así se reparte tu tiempo' })).toBeVisible();
  await expect(page.getByText('176 h').first()).toBeVisible();
  await expect(page.getByText(/8 h/).first()).toBeVisible();
  await expect(page.getByText('Tiempo libre')).toHaveCount(0);
  await page.screenshot({ path: `${EVIDENCE}/16-excess-176-390.png`, fullPage: true });
});
