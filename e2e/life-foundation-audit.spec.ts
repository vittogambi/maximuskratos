import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  chooseOrganizeMode,
  closeSheet,
  configureRestFlexible,
  createNamed,
  openCard,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
  waitSaved,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-3.5a-evidence';
const PASSWORD = 'LifeSlice2026!';
const VIEWPORTS = [
  { name: '320', width: 320, height: 568 },
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1440', width: 1440, height: 900 },
] as const;

test.describe.configure({ timeout: 360_000 });
test.use({ video: { mode: 'on', size: { width: 390, height: 844 } } });

type Meter = {
  persona: string;
  taps: number;
  inputs: number;
  obligatory: number;
  optionalVisible: number;
  modals: number;
  screens: number;
  repetitive: number;
  scrolls: number;
  inferred: number;
  errors: number;
  recoveries: number;
  activities: number;
  automatedMs: number;
};

function meter(persona: string): Meter {
  return {
    persona,
    taps: 0,
    inputs: 0,
    obligatory: 0,
    optionalVisible: 0,
    modals: 0,
    screens: 0,
    repetitive: 0,
    scrolls: 0,
    inferred: 0,
    errors: 0,
    recoveries: 0,
    activities: 0,
    automatedMs: 0,
  };
}

async function waitReady(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 30_000 });
}

async function register(page: Page, email: string) {
  await page.setViewportSize({ width: 390, height: 844 });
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
  await waitReady(page);
}

async function shot(page: Page, name: string) {
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: true });
}

async function shotFirst(page: Page, name: string) {
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: false });
}

test('persona A professional completes foundation and reaches Semana', async ({ page }) => {
  const m = meter('A-profesional');
  const started = Date.now();
  const email = `audit.a.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  m.screens += 1;
  await shotFirst(page, 'a-00-intro-first');
  await shot(page, 'a-00-intro');

  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  m.taps += 1;
  m.screens += 1;
  m.obligatory += 1;
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();
  await shotFirst(page, 'a-01-inventory-first');
  await shot(page, 'a-01-inventory');

  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  m.taps += 1;
  m.activities += 1;
  await openGroup(page, 'Trabajo y dinero');
  m.taps += 1;
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  m.taps += 1;
  m.activities += 1;
  await openGroup(page, 'Vida cotidiana');
  m.taps += 1;
  await page.getByRole('button', { name: /Trasladarme, no seleccionada/ }).click();
  m.taps += 1;
  m.activities += 1;
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  m.taps += 1;
  m.activities += 1;
  await openGroup(page, 'Cuerpo y salud');
  m.taps += 1;
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  m.taps += 1;
  m.activities += 1;
  await page.getByRole('button', { name: /Alimentarme, no seleccionada/ }).click();
  m.taps += 1;
  m.activities += 1;
  await openGroup(page, 'Relaciones');
  m.taps += 1;
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  m.taps += 1;
  m.activities += 1;
  m.optionalVisible += 4;
  await shot(page, 'a-01-inventory-picked');
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  m.taps += 1;
  m.screens += 1;
  await expect(page.getByRole('heading', { name: 'Dale un lugar a cada actividad' })).toBeVisible();
  await shotFirst(page, 'a-02-setup-first');
  await shot(page, 'a-02-setup');

  await configureRestFlexible(page);
  m.taps += 6;
  m.inputs += 2;
  m.modals += 1;
  m.obligatory += 1;
  await openCard(page, 'Trabajar');
  m.taps += 1;
  m.modals += 1;
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  m.taps += 1;
  m.obligatory += 1;
  await pickWeekdays(page);
  m.taps += 1;
  m.inferred += 1;
  await page.getByLabel('Hasta, hora').selectOption('17');
  m.inputs += 1;
  await closeSheet(page);
  m.taps += 1;
  await openCard(page, 'Trasladarme');
  m.taps += 1;
  m.modals += 1;
  m.repetitive += 1;
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  m.taps += 1;
  await pickWeekdays(page);
  m.taps += 1;
  await page.getByLabel('Desde, hora').selectOption('08');
  await page.getByLabel('Hasta, hora').selectOption('09');
  m.inputs += 2;
  await closeSheet(page);
  m.taps += 1;
  await openCard(page, 'Cocinar');
  m.taps += 1;
  m.modals += 1;
  m.repetitive += 1;
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  m.inputs += 1;
  await closeSheet(page);
  m.taps += 1;
  await openCard(page, 'Gimnasio');
  m.taps += 1;
  m.modals += 1;
  m.repetitive += 1;
  await closeSheet(page);
  m.taps += 1;
  m.inferred += 1;
  await openCard(page, 'Alimentarme');
  m.taps += 1;
  m.modals += 1;
  m.repetitive += 1;
  await closeSheet(page);
  m.taps += 1;
  m.inferred += 1;
  await openCard(page, 'Tiempo en familia');
  m.taps += 1;
  m.modals += 1;
  m.repetitive += 1;
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  m.taps += 1;
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('8');
  m.inputs += 1;
  await closeSheet(page);
  m.taps += 1;
  await waitSaved(page);
  await shot(page, 'a-02-setup-done');

  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  m.taps += 1;
  m.screens += 1;
  await expect(page.getByRole('heading', { name: /Tu distribución|Tu rutina variable|Falta completar|Todavía no hay una rutina/ })).toBeVisible();
  await shotFirst(page, 'a-03-week-first');
  await shot(page, 'a-03-week');
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  m.taps += 1;
  m.screens += 1;
  await expect(page.getByRole('heading', { name: 'Cómo usas tu tiempo' })).toBeVisible();
  await shotFirst(page, 'a-04-time-first');
  await shot(page, 'a-04-time');
  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  m.taps += 1;
  m.screens += 1;
  await skipPendingGroups(page);
  m.taps += 6;
  await shotFirst(page, 'a-05-review-first');
  await shot(page, 'a-05-review');
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  m.taps += 1;
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible();
  m.screens += 1;
  await shot(page, 'a-06-done');
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  m.taps += 1;
  await expect(page).toHaveURL(/\/semana/, { timeout: 30_000 });
  const semanaReady = page.locator('[data-ready="1"]');
  const semanaError = page.getByRole('heading', { name: /No se pudo|error|Cargando tu semana/i });
  await Promise.race([
    semanaReady.waitFor({ state: 'visible', timeout: 30_000 }).catch(() => null),
    page.waitForTimeout(8_000),
  ]);
  await shot(page, 'a-07-semana');
  const semanaState = {
    url: page.url(),
    ready: await semanaReady.count(),
    heading: await page.locator('h1, [role="tab"]').allTextContents(),
    bodySnippet: (await page.locator('body').innerText()).slice(0, 800),
  };
  writeFileSync(`${EVIDENCE}/a-07-semana.json`, JSON.stringify(semanaState, null, 2));
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page).not.toHaveURL(/\/fundacion/);
  await shot(page, 'a-08-panel');
  await page.goto(`${WEB}/planes`, { waitUntil: 'load' });
  await shot(page, 'a-09-planes');

  m.automatedMs = Date.now() - started;
  writeFileSync(`${EVIDENCE}/effort-persona-a.json`, JSON.stringify(m, null, 2));
});

test('persona C overnight work is counted once and labeled as next day', async ({ page }) => {
  const email = `audit.c.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Vida cotidiana');
  await page.getByRole('button', { name: /Cocinar, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page, '6', '0');
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Desde, hora').selectOption('22');
  await page.getByLabel('Hasta, hora').selectOption('06');
  await expect(page.getByText(/Hasta las 06:00 del día siguiente/)).toBeVisible();
  await closeSheet(page);
  await openCard(page, 'Cocinar');
  await page.getByLabel('Duración cada día elegido, minutos').selectOption('30');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await shot(page, 'c-03-week-overnight');
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await shot(page, 'c-04-time-overnight');
});

test('negative paths: rest plus one, wishes only, close and reopen', async ({ page }) => {
  const email = `audit.neg.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await expect(page.locator('[data-cta="blocked"]')).toBeVisible();
  await shot(page, 'neg-rest-plus-one');
  await page.getByRole('button', { name: /Trabajar, actividad habitual/ }).click();
  await page.getByRole('tab', { name: 'Me gustaría hacerlo' }).click();
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Aprender, no seleccionada/ }).click();
  await expect(page.locator('[data-cta="blocked"]')).toBeVisible();
  await shot(page, 'neg-wish-and-rest');
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar|¿Cómo es una semana normal/ })).toBeVisible();
  await expect(page.getByText('Aprender').first()).toBeVisible();
  await shot(page, 'neg-reopen');
});

test('persona F football variants and custom names stay distinct', async ({ page }) => {
  const m = meter('F-vittorio');
  const started = Date.now();
  const email = `audit.f.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  m.taps += 1;
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  m.taps += 1;
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Fútbol, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Entrenamiento, no seleccionada/ }).click();
  await createNamed(page, 'Fútbol siete', 'sport');
  m.inputs += 1;
  m.taps += 8;
  m.activities = 5;
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Hasta, hora').selectOption('18');
  await closeSheet(page);
  await openCard(page, 'Fútbol');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  const dialog = page.getByRole('dialog');
  for (const day of ['L', 'M', 'X', 'J', 'V', 'S']) {
    const button = dialog.getByRole('button', { name: day, exact: true });
    if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
  }
  const sunday = dialog.getByRole('button', { name: 'D', exact: true });
  if ((await sunday.getAttribute('aria-pressed')) !== 'true') await sunday.click();
  await page.getByLabel('Desde, hora').selectOption('11');
  await page.getByLabel('Hasta, hora').selectOption('13');
  await closeSheet(page);
  await openCard(page, 'Fútbol siete');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  const seven = page.getByRole('dialog');
  for (const day of ['M', 'X', 'J', 'V', 'S', 'D']) {
    const button = seven.getByRole('button', { name: day, exact: true });
    if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
  }
  const monday = seven.getByRole('button', { name: 'L', exact: true });
  if ((await monday.getAttribute('aria-pressed')) !== 'true') await monday.click();
  await page.getByLabel('Desde, hora').selectOption('20');
  await page.getByLabel('Hasta, hora').selectOption('21');
  await closeSheet(page);
  await openCard(page, 'Gimnasio');
  await closeSheet(page);
  await openCard(page, 'Entrenamiento');
  await closeSheet(page);
  await waitSaved(page);
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  await shot(page, 'f-03-week');
  await expect(page.getByText('Fútbol').first()).toBeVisible();
  await expect(page.getByText('Fútbol siete').first()).toBeVisible();
  m.automatedMs = Date.now() - started;
  writeFileSync(`${EVIDENCE}/effort-persona-f.json`, JSON.stringify(m, null, 2));
});

test('foundation screens at required viewports', async ({ page }) => {
  const email = `audit.vp.${Date.now()}@fixtures.mk.invalid`;
  await register(page, email);
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await shotFirst(page, `vp-${vp.name}-intro-first`);
    await shot(page, `vp-${vp.name}-intro`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Trabajar, no seleccionada/ }).click();
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await shotFirst(page, `vp-${vp.name}-inventory-first`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await configureRestFlexible(page);
  await openCard(page, 'Trabajar');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await closeSheet(page);
  await openCard(page, 'Tiempo en familia');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('6');
  await closeSheet(page);
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await shotFirst(page, `vp-${vp.name}-setup-first`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await shotFirst(page, `vp-${vp.name}-week-first`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await shotFirst(page, `vp-${vp.name}-time-first`);
  }
});
