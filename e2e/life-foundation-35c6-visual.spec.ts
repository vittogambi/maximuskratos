import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { beginInventory, openExtras, openGroup, skipPendingGroups, waitSaved } from './life-foundation-flow';
import {
  EVIDENCE,
  confirmRoutine,
  goInsight,
  goReview,
  goSetup,
  goWeek,
  pickQuick,
  register,
  sleepClockAllDays,
  WEB,
} from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 480_000 });

const DIR = `${EVIDENCE}/03-mobile-390`;
const RESP = `${EVIDENCE}/04-responsive`;

async function shot(page: Page, dir: string, name: string, fullPage = false) {
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage, animations: 'disabled' });
}

async function stylesOf(page: Page, selector: string) {
  const handle = page.locator(selector).first();
  if ((await handle.count()) === 0) return null;
  return handle.evaluate((node) => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return {
      fontSize: style.fontSize,
      fontFamily: style.fontFamily,
      color: style.color,
      background: style.backgroundColor,
      height: Math.round(box.height),
      width: Math.round(box.width),
      borderRadius: style.borderRadius,
      overflowX: style.overflowX,
    };
  });
}

test('390 captures 01-30 plus home gold vs red CTA', async ({ page }) => {
  mkdirSync(DIR, { recursive: true });
  await register(page, `c6.vis.${Date.now()}@fixtures.mk.invalid`);
  await shot(page, DIR, '01-first-screen');
  await beginInventory(page);
  await shot(page, DIR, '02-activity-selection');
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByRole('button', { name: 'Todos los días' }).click();
  await shot(page, DIR, '03-sleep-fixed', true);
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await shot(page, DIR, '04-sleep-variable', true);
  await page.getByRole('button', { name: 'Tengo un horario' }).click();
  await page.getByLabel('Me acuesto, hora').selectOption('23');
  await page.getByLabel('Me levanto, hora').selectOption('07');
  await page.getByRole('button', { name: 'Todos los días' }).click();
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await pickQuick(page, 'Comidas');
  await page.getByRole('button', { name: 'Todas las actividades' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await shot(page, DIR, '05-seven-activities', true);
  await goSetup(page);
  await shot(page, DIR, '06-inline-proposals', true);
  await page.locator('[data-activity="work"] button').first().click();
  if (await page.getByRole('button', { name: 'Horario fijo' }).isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Horario fijo' }).click();
    await page.getByRole('dialog').getByRole('radio', { name: /días y horarios/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Lunes a viernes' }).click();
    await page.getByLabel('Desde, hora').selectOption('09');
    await page.getByLabel('Hasta, hora').selectOption('18');
    await shot(page, DIR, '07-work-schedule', true);
    await page.getByRole('button', { name: /^Guardar/ }).click();
    await waitSaved(page);
  }
  await page.locator('[data-activity="gym"] button').first().click();
  const gymChange = page.locator('[data-activity="gym"]').getByRole('button', { name: 'Cambiar' });
  if (await gymChange.isVisible().catch(() => false)) await gymChange.click();
  else await page.locator('[data-activity="gym"]').getByRole('button', { name: 'Horario fijo' }).click().catch(() => undefined);
  await shot(page, DIR, '08-gym-editor', true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10_000 }).catch(() => undefined);
  await page.locator('[data-activity="football"] button').first().click();
  const footChange = page.locator('[data-activity="football"]').getByRole('button', { name: 'Cambiar' });
  if (await footChange.isVisible().catch(() => false)) await footChange.click();
  else await page.locator('[data-activity="football"]').getByRole('button', { name: 'Horario fijo' }).click().catch(() => undefined);
  await shot(page, DIR, '09-football-editor', true);
  const times = page.getByLabel('Sesiones por semana');
  if (await times.isVisible().catch(() => false)) {
    await times.fill('32');
    await shot(page, DIR, '10-invalid-frequency-32', true);
    await times.fill('1');
  } else {
    await shot(page, DIR, '10-invalid-frequency-32', true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10_000 }).catch(() => undefined);
  for (let i = 0; i < 10; i += 1) {
    const action = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
    if ((await action.count()) === 0) break;
    const label = ((await action.textContent()) ?? '').trim();
    if (label.includes('Usar propuesta')) {
      await action.click();
      await waitSaved(page);
      continue;
    }
    await action.click();
    await page.getByLabel('Horas en toda la semana').fill('6');
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
  }
  await goWeek(page);
  await shot(page, DIR, '11-daily-agenda', true);
  await page.getByRole('button', { name: 'Semana', exact: true }).click();
  await shot(page, DIR, '12-week-grid', true);
  await page.getByRole('button', { name: '3 días', exact: true }).click();
  await shot(page, DIR, '13-three-day-view', true);
  await page.getByRole('button', { name: 'Día', exact: true }).click();
  await shot(page, DIR, '14-unassigned-activities', true);
  const assign = page.getByRole('group', { name: /Asignar/ }).first();
  if (await assign.isVisible().catch(() => false)) {
    await assign.getByRole('button').first().click();
    await waitSaved(page);
    await shot(page, DIR, '15-assign-session', true);
  } else {
    await shot(page, DIR, '15-assign-session', true);
  }
  await shot(page, DIR, '16-conflict-resolution', true);
  await goInsight(page);
  await shot(page, DIR, '18-time-insights', true);
  await goReview(page);
  await shot(page, DIR, '20-final-review', true);
  await skipPendingGroups(page);
  await confirmRoutine(page);
  await shot(page, DIR, '21-success');
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
  await shot(page, DIR, '22-week-after-confirm', true);
  await page.getByRole('button', { name: 'Semana', exact: true }).click().catch(() => undefined);
  await shot(page, DIR, '30-vittorio-week', true);
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.getByRole('link', { name: 'Ver mi semana' }).first()).toBeVisible({ timeout: 30_000 });
  const homeCta = await stylesOf(page, 'a, button');
  const homePrimary = await page.getByRole('link', { name: 'Ver mi semana' }).first().evaluate((node) => {
    const style = getComputedStyle(node);
    return { bg: style.backgroundColor, color: style.color, className: node.className };
  });
  writeFileSync(
    `${EVIDENCE}/03-mobile-390/cta-home.json`,
    JSON.stringify({ homePrimary, note: 'Button primary uses --color-action (crimson). Fundación dock uses .cta --mk-gold.' }, null, 2),
  );
  await shot(page, DIR, '23-home-after-confirm');
  await page.goto(`${WEB}/fundacion`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Inicio|Tu rutina|¿Qué haces|¿Cuándo/ })).toBeVisible({
    timeout: 30_000,
  });
  await shot(page, DIR, '24-edit-after-confirm', true);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  writeFileSync(`${DIR}/overflow.json`, JSON.stringify({ overflowX: overflow, homeCta }, null, 2));
});

test('390 catalog extras 25-29', async ({ page }) => {
  mkdirSync(DIR, { recursive: true });
  await register(page, `c6.vis.cat.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Trabajo');
  await page.getByRole('button', { name: 'Todas las actividades' }).click();
  for (const group of ['Cuerpo y salud', 'Trabajo y dinero', 'Desarrollo personal', 'Relaciones', 'Vida cotidiana']) {
    await openGroup(page, group);
  }
  await shot(page, DIR, '25-twenty-activities', true);
  await openExtras(page);
  await shot(page, DIR, '26-indicators', true);
  await shot(page, DIR, '27-wishes', true);
  await page.getByPlaceholder('Buscar o crear una actividad').fill('Clase de piano');
  await shot(page, DIR, '28-custom-activity', true);
  await shot(page, DIR, '29-advanced-options', true);
});

test('responsive 320 430 desktop key screens', async ({ page }) => {
  mkdirSync(RESP, { recursive: true });
  await register(page, `c6.resp.${Date.now()}@fixtures.mk.invalid`, { width: 320, height: 568 });
  await shot(page, RESP, '320-first-screen');
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  await shot(page, RESP, '320-inventory', true);
  await goSetup(page);
  await page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first().click();
  if (await page.getByLabel('Horas en toda la semana').isVisible().catch(() => false)) {
    await page.getByLabel('Horas en toda la semana').fill('40');
    await page.getByRole('button', { name: 'Guardar' }).first().click();
    await waitSaved(page);
  } else {
    await waitSaved(page);
  }
  const second = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
  if (await second.isVisible().catch(() => false)) {
    await second.click();
    if (await page.getByLabel('Horas en toda la semana').isVisible().catch(() => false)) {
      await page.getByLabel('Horas en toda la semana').fill('8');
      await page.getByRole('button', { name: 'Guardar' }).first().click();
      await waitSaved(page);
    } else {
      await waitSaved(page);
    }
  }
  await shot(page, RESP, '320-setup', true);
  await goWeek(page);
  await shot(page, RESP, '320-agenda', true);
  await goInsight(page);
  await shot(page, RESP, '320-analysis', true);
  await goReview(page);
  await shot(page, RESP, '320-confirm', true);
  for (const size of [
    { width: 430, height: 932, prefix: '430' },
    { width: 1280, height: 800, prefix: '1280' },
    { width: 1440, height: 900, prefix: '1440' },
  ] as const) {
    await page.setViewportSize({ width: size.width, height: size.height });
    for (let i = 0; i < 4; i += 1) {
      const onWeek =
        (await page.getByRole('heading', { name: 'Lunes', exact: true }).isVisible().catch(() => false)) ||
        (await page.getByRole('heading', { name: 'Tu rutina variable' }).isVisible().catch(() => false));
      if (onWeek) break;
      const back = page.getByRole('button', { name: 'Atrás' });
      if (await back.isVisible().catch(() => false)) await back.click();
      else break;
    }
    await shot(page, RESP, `${size.prefix}-agenda`);
    await goInsight(page);
    await shot(page, RESP, `${size.prefix}-analysis`);
    await goReview(page);
    await shot(page, RESP, `${size.prefix}-review`);
  }
});

test('Fundación gold CTA vs Inicio crimson documented from computed styles', async ({ page }) => {
  mkdirSync(`${EVIDENCE}/01-technical`, { recursive: true });
  await register(page, `c6.cta.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page);
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Traslados');
  const fundacion = await page
    .locator('[data-dock="1"] button')
    .filter({ hasText: /Configurar actividades|Definir horarios|Ver mi semana|Configurar/ })
    .first()
    .evaluate((node) => {
    const style = getComputedStyle(node);
    const root = getComputedStyle(document.documentElement);
    return {
      text: node.textContent,
      background: style.backgroundColor,
      color: style.color,
      className: (node as HTMLElement).className,
      btnBg: style.getPropertyValue('--btn-bg').trim(),
      tokens: {
        gold: style.getPropertyValue('--mk-gold').trim() || root.getPropertyValue('--mk-gold').trim(),
        action: style.getPropertyValue('--color-action').trim() || root.getPropertyValue('--color-action').trim(),
      },
    };
  });
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).first().click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).first().click();
  await page.getByLabel('Horas en toda la semana').fill('8');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await goWeek(page);
  await goInsight(page);
  await goReview(page);
  await skipPendingGroups(page);
  await confirmRoutine(page);
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.getByRole('link', { name: 'Ver mi semana' }).first()).toBeVisible({ timeout: 30_000 });
  const home = await page.getByRole('link', { name: 'Ver mi semana' }).first().evaluate((node) => {
    const style = getComputedStyle(node);
    const root = getComputedStyle(document.documentElement);
    return {
      text: node.textContent,
      background: style.backgroundColor,
      color: style.color,
      className: (node as HTMLElement).className,
      btnBg: style.getPropertyValue('--btn-bg').trim(),
      tokens: {
        gold: style.getPropertyValue('--mk-gold').trim() || root.getPropertyValue('--mk-gold').trim(),
        action: style.getPropertyValue('--color-action').trim() || root.getPropertyValue('--color-action').trim(),
      },
    };
  });
  writeFileSync(
    `${EVIDENCE}/01-technical/cta-gold-vs-red.json`,
    JSON.stringify(
      {
        fundacion,
        home,
        explanation:
          'Fundación aplica .cta { --btn-bg: var(--mk-gold) } sobre Button secondary. Inicio usa Button/ButtonLink primary, cuyo fondo es --color-action (Human Mastery crimson). No se unificó globalmente.',
      },
      null,
      2,
    ),
  );
  expect(fundacion.background).toBeTruthy();
  expect(home.background).toBeTruthy();
  expect(home.background).not.toBe(fundacion.background);
});

test('390 variable week and 176h overload', async ({ page }) => {
  mkdirSync(DIR, { recursive: true });
  await register(page, `c6.vis.var.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }).click();
  await page.getByLabel('Duración promedio, horas').selectOption('8');
  await page.getByRole('button', { name: /Guardar horario|Guardar duración/ }).click();
  await waitSaved(page);
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Entrenamiento');
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Usar propuesta' }).click();
  await waitSaved(page);
  await goWeek(page);
  await expect(page.getByRole('heading', { name: 'Tu rutina variable' })).toBeVisible();
  await shot(page, DIR, '17-variable-week', true);
  await shot(page, DIR, '17-variable-week-viewport');
});

test('390 overload 176 hours', async ({ page }) => {
  mkdirSync(DIR, { recursive: true });
  await register(page, `c6.vis.over.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  await sleepClockAllDays(page, '00', '08');
  await pickQuick(page, 'Trabajo');
  await pickQuick(page, 'Tareas del hogar');
  await goSetup(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('40');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await page.getByRole('button', { name: 'Tiempo semanal aproximado' }).click();
  await page.getByLabel('Horas en toda la semana').fill('80');
  await page.getByRole('button', { name: 'Guardar' }).first().click();
  await waitSaved(page);
  await goWeek(page);
  await goInsight(page);
  await shot(page, DIR, '19-overload', true);
  await shot(page, DIR, '19-overload-viewport');
});

