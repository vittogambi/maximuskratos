import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  beginInventory,
  chooseOrganizeMode,
  closeSheet,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
  waitSaved,
} from './life-foundation-flow';
import { EVIDENCE, pickQuick, register } from './life-foundation-35c6-helpers';

test.describe.configure({ timeout: 180_000 });
test.use({ viewport: { width: 390, height: 844 } });

type Effort = {
  taps: number;
  sheets: number;
  inputs: number;
  selections: number;
  scrolls: number;
  decisions: number;
  steps: number;
  activities: number;
  clockHours: number | null;
  flexHours: number | null;
  automatedMs: number;
  log: string[];
  notes: string;
};

function tracker(): Effort {
  return {
    taps: 0,
    sheets: 0,
    inputs: 0,
    selections: 0,
    scrolls: 0,
    decisions: 0,
    steps: 0,
    activities: 0,
    clockHours: null,
    flexHours: null,
    automatedMs: 0,
    log: [],
    notes: 'Cuenta clics de Playwright sobre controles de la app. Los select nativos cuentan como input, no como taps internos de OS.',
  };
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
  effort.selections += 1;
  effort.log.push(`select:${label}=${value}`);
  await locator.selectOption(value);
}

async function weeklyHours(page: Page, effort: Effort, hours: string) {
  const approx = page.getByRole('button', { name: 'Tiempo semanal aproximado' });
  if ((await approx.count()) > 0) {
    await tap(effort, approx.first(), 'Tiempo semanal aproximado');
  }
  const field = page.getByLabel('Horas en toda la semana');
  await expect(field).toBeVisible();
  await fill(effort, field, hours, 'horas semanales');
  const save = page.getByRole('button', { name: 'Guardar' }).first();
  await expect(save).toBeEnabled();
  await tap(effort, save, 'Guardar horas');
  await waitSaved(page);
}

async function openEditor(page: Page, catalogKey: string) {
  const row = page.locator(`[data-activity="${catalogKey}"]`);
  const inRow = async (name: string) => row.getByRole('button', { name }).isVisible().catch(() => false);
  if (await inRow('Horario fijo')) await row.getByRole('button', { name: 'Horario fijo' }).click();
  else if (await inRow('Cambiar')) await row.getByRole('button', { name: 'Cambiar' }).click();
  else if (await inRow('Abrir editor')) await row.getByRole('button', { name: 'Abrir editor' }).click();
  else {
    await row.locator('button').first().click();
    if (await inRow('Horario fijo')) await row.getByRole('button', { name: 'Horario fijo' }).click();
    else if (await inRow('Cambiar')) await row.getByRole('button', { name: 'Cambiar' }).click();
    else if (await inRow('Abrir editor')) await row.getByRole('button', { name: 'Abrir editor' }).click();
  }
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('recorrido A: reproduce the 27-tap quick path', async ({ page }) => {
  const started = Date.now();
  const effort = tracker();
  mkdirSync(`${EVIDENCE}/07-effort`, { recursive: true });
  await register(page, `c6.eff.a.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  effort.taps += 1;
  effort.log.push('tap:Organizar mi semana');
  await tap(effort, page.getByRole('button', { name: 'Tengo un horario' }), 'Tengo un horario');
  await select(effort, page.getByLabel('Me acuesto, hora'), '23', 'me acuesto');
  await select(effort, page.getByLabel('Me levanto, hora'), '07', 'me levanto');
  await tap(effort, page.getByRole('button', { name: 'Todos los días' }), 'Todos los días');
  await tap(effort, page.getByRole('button', { name: /Guardar horario|Guardar duración/ }), 'Guardar sueño');
  await waitSaved(page);
  await tap(effort, page.getByRole('button', { name: /Trabajo, no seleccionada/ }), 'Trabajo');
  await tap(effort, page.getByRole('button', { name: /Traslados, no seleccionada/ }), 'Traslados');
  await tap(effort, page.getByRole('button', { name: /Comidas, no seleccionada/ }), 'Comidas');
  await tap(effort, page.getByRole('button', { name: 'Todas las actividades' }), 'Todas las actividades');
  await openGroup(page, 'Cuerpo y salud');
  effort.taps += 1;
  effort.log.push('tap:Cuerpo y salud');
  await tap(effort, page.getByRole('button', { name: /Gimnasio, no seleccionada/ }), 'Gimnasio');
  await openGroup(page, 'Vida cotidiana');
  effort.taps += 1;
  effort.log.push('tap:Vida cotidiana');
  await tap(effort, page.getByRole('button', { name: /Cocinar, no seleccionada/ }), 'Cocinar');
  await openGroup(page, 'Relaciones');
  effort.taps += 1;
  effort.log.push('tap:Relaciones');
  await tap(effort, page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }), 'Tiempo en familia');
  await tap(effort, page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }), 'Definir horarios');
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first()).toBeVisible();
  const hourQueue = ['40', '8', '6'];
  for (let i = 0; i < 10; i += 1) {
    const action = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
    if ((await action.count()) === 0) break;
    await expect(action).toBeVisible();
    const label = ((await action.textContent()) ?? '').trim();
    if (label.includes('Usar propuesta')) {
      effort.decisions += 1;
      await tap(effort, action, 'Usar propuesta');
      await waitSaved(page);
      continue;
    }
    if (hourQueue.length === 0) throw new Error(`setup stuck after ${effort.log.join(' | ')}`);
    effort.decisions += 1;
    await weeklyHours(page, effort, hourQueue.shift() as string);
  }
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled({ timeout: 20_000 });
  await tap(effort, page.getByRole('button', { name: 'Ver mi semana' }), 'Ver mi semana');
  await tap(effort, page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }), 'Ver tiempo');
  await tap(effort, page.getByRole('button', { name: 'Revisar mi rutina' }), 'Revisar');
  await skipPendingGroups(page);
  await tap(effort, page.getByRole('button', { name: 'Confirmar mi rutina' }), 'Confirmar');
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({ timeout: 30_000 });
  effort.steps = 7;
  effort.activities = 7;
  effort.clockHours = 8 * 7;
  effort.flexHours = 40 + 8 + 6;
  effort.automatedMs = Date.now() - started;
  writeFileSync(`${EVIDENCE}/07-effort/recorrido-a.json`, JSON.stringify(effort, null, 2));
  expect(effort.taps).toBeLessThanOrEqual(40);
});

test('recorrido B: 3.5B historical CLOCK recipe on current product', async ({ page }) => {
  const started = Date.now();
  const effort = tracker();
  mkdirSync(`${EVIDENCE}/07-effort`, { recursive: true });
  await register(page, `c6.eff.b.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  effort.taps += 1;
  effort.log.push('tap:Organizar mi semana');
  await tap(effort, page.getByRole('button', { name: 'Prefiero indicar cuánto duermo' }), 'Varía según el día');
  await select(effort, page.getByLabel('Duración promedio, horas'), '7', 'descanso horas');
  await select(effort, page.getByLabel('Duración promedio, minutos'), '30', 'descanso minutos');
  await tap(effort, page.getByRole('button', { name: /Guardar horario|Guardar duración/ }), 'Guardar sueño');
  await waitSaved(page);
  await openGroup(page, 'Trabajo y dinero');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Trabajar, no seleccionada/ }), 'Trabajar');
  await openGroup(page, 'Vida cotidiana');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Trasladarme, no seleccionada/ }), 'Trasladarme');
  await tap(effort, page.getByRole('button', { name: /Cocinar, no seleccionada/ }), 'Cocinar');
  await openGroup(page, 'Cuerpo y salud');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Gimnasio, no seleccionada/ }), 'Gimnasio');
  await tap(effort, page.getByRole('button', { name: /Alimentarme, no seleccionada/ }), 'Alimentarme');
  await openGroup(page, 'Relaciones');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }), 'Tiempo en familia');
  await tap(effort, page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }), 'Definir horarios');
  await expect(page.getByRole('heading', { name: '¿Cuándo haces estas actividades?' })).toBeVisible();
  await openEditor(page, 'work');
  effort.taps += 2;
  effort.sheets += 1;
  effort.log.push('sheet:Trabajar');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  effort.taps += 1;
  await pickWeekdays(page);
  effort.taps += 1;
  await select(effort, page.getByLabel('Desde, hora'), '09', 'desde trabajo');
  await select(effort, page.getByLabel('Hasta, hora'), '17', 'hasta trabajo');
  await expect(page.getByRole('dialog').getByRole('button', { name: /Guardar actividad/ })).toBeEnabled();
  await closeSheet(page);
  await expect(page.getByRole('button', { name: /Trabajar Lunes a viernes/ })).toBeVisible();
  effort.taps += 1;
  await waitSaved(page);
  await openEditor(page, 'commute');
  effort.taps += 2;
  effort.sheets += 1;
  effort.log.push('sheet:Trasladarme');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  effort.taps += 1;
  await pickWeekdays(page);
  effort.taps += 1;
  await select(effort, page.getByLabel('Desde, hora'), '08', 'desde traslado');
  await select(effort, page.getByLabel('Hasta, hora'), '09', 'hasta traslado');
  await closeSheet(page);
  effort.taps += 1;
  await waitSaved(page);
  await openEditor(page, 'cook');
  effort.taps += 2;
  effort.sheets += 1;
  effort.log.push('sheet:Cocinar');
  await chooseOrganizeMode(page, 'Sé qué días la hago');
  effort.taps += 1;
  await page.getByRole('dialog').getByRole('button', { name: 'Todos los días' }).click();
  effort.taps += 1;
  await select(effort, page.getByLabel('Duración cada día elegido, minutos'), '30', 'cocinar minutos');
  await closeSheet(page);
  effort.taps += 1;
  await waitSaved(page);
  const gymProposal = page.locator('[data-activity="gym"]').getByRole('button', { name: 'Usar propuesta' });
  if (await gymProposal.isVisible().catch(() => false)) {
    await tap(effort, gymProposal, 'Usar propuesta Gimnasio');
  } else {
    await openEditor(page, 'gym');
    effort.taps += 2;
    effort.sheets += 1;
    await closeSheet(page);
    effort.taps += 1;
  }
  await waitSaved(page);
  const eatProposal = page.locator('[data-activity="eat"]').getByRole('button', { name: 'Usar propuesta' });
  if (await eatProposal.isVisible().catch(() => false)) {
    await tap(effort, eatProposal, 'Usar propuesta Alimentarme');
  } else {
    await openEditor(page, 'eat');
    effort.taps += 2;
    effort.sheets += 1;
    await closeSheet(page);
    effort.taps += 1;
  }
  await waitSaved(page);
  await page.locator('[data-activity="family"] button').first().click();
  effort.taps += 1;
  await weeklyHours(page, effort, '8');
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toBeEnabled({ timeout: 20_000 });
  await tap(effort, page.getByRole('button', { name: 'Ver mi semana' }), 'Ver mi semana');
  await tap(effort, page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }), 'Ver tiempo');
  await tap(effort, page.getByRole('button', { name: 'Revisar mi rutina' }), 'Revisar');
  await skipPendingGroups(page);
  await tap(effort, page.getByRole('button', { name: 'Confirmar mi rutina' }), 'Confirmar');
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({ timeout: 30_000 });
  effort.activities = 7;
  effort.clockHours = 8 * 5 + 1 * 5;
  effort.flexHours = 7.5 * 7 + 0.5 * 7 + 3 + 7 + 8;
  effort.notes =
    'Receta 3.5B sobre el producto actual. El sueño flexible se cierra en el inventario (Varía según el día) porque Tengo un horario sin guardar deja un CLOCK pendiente y openCard ya no abre un heading Dormir. Trabajo y traslados conservan CLOCK lunes a viernes. Cocinar dura 30 min cada día. Gimnasio y Alimentarme confirman la propuesta de catálogo. Familia: 8 h semanales. Cuenta clics de Playwright, no taps internos de controles nativos.';
  effort.automatedMs = Date.now() - started;
  writeFileSync(`${EVIDENCE}/07-effort/recorrido-b.json`, JSON.stringify(effort, null, 2));
});

test('recorrido C: mixed CLOCK and flexible realistic week', async ({ page }) => {
  const started = Date.now();
  const effort = tracker();
  mkdirSync(`${EVIDENCE}/07-effort`, { recursive: true });
  await register(page, `c6.eff.c.${Date.now()}@fixtures.mk.invalid`);
  await beginInventory(page);
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: 'Tengo un horario' }), 'Tengo un horario');
  await select(effort, page.getByLabel('Me acuesto, hora'), '23', 'me acuesto');
  await select(effort, page.getByLabel('Me levanto, hora'), '07', 'me levanto');
  await tap(effort, page.getByRole('button', { name: 'Todos los días' }), 'Todos los días');
  await tap(effort, page.getByRole('button', { name: /Guardar horario|Guardar duración/ }), 'Guardar sueño');
  await waitSaved(page);
  await tap(effort, page.getByRole('button', { name: /Trabajo, no seleccionada/ }), 'Trabajo');
  await tap(effort, page.getByRole('button', { name: /Traslados, no seleccionada/ }), 'Traslados');
  await tap(effort, page.getByRole('button', { name: /Comidas, no seleccionada/ }), 'Comidas');
  await tap(effort, page.getByRole('button', { name: 'Todas las actividades' }), 'catálogo');
  await openGroup(page, 'Cuerpo y salud');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Gimnasio, no seleccionada/ }), 'Gimnasio');
  await openGroup(page, 'Vida cotidiana');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Cocinar, no seleccionada/ }), 'Cocinar');
  await openGroup(page, 'Relaciones');
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }), 'familia');
  await tap(effort, page.getByRole('button', { name: /Configurar actividades|Definir horarios/ }), 'setup');
  await page.locator('[data-activity="work"] button').first().click();
  effort.taps += 1;
  await tap(effort, page.getByRole('button', { name: 'Horario fijo' }), 'Horario fijo');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  effort.taps += 1;
  await pickWeekdays(page);
  effort.taps += 1;
  await select(effort, page.getByLabel('Desde, hora'), '09', 'desde');
  await select(effort, page.getByLabel('Hasta, hora'), '18', 'hasta');
  await closeSheet(page);
  effort.taps += 1;
  await waitSaved(page);
  const hourQueue = ['5', '7', '4'];
  for (let i = 0; i < 12; i += 1) {
    const action = page.getByRole('button', { name: /Usar propuesta|Tiempo semanal aproximado/ }).first();
    if ((await action.count()) === 0) break;
    const label = ((await action.textContent()) ?? '').trim();
    if (label.includes('Usar propuesta')) {
      await tap(effort, action, 'Usar propuesta');
      await waitSaved(page);
      continue;
    }
    await tap(effort, action, 'Tiempo semanal');
    await fill(effort, page.getByLabel('Horas en toda la semana'), hourQueue.shift() ?? '4', 'horas');
    await tap(effort, page.getByRole('button', { name: 'Guardar' }).first(), 'Guardar');
    await waitSaved(page);
  }
  await tap(effort, page.getByRole('button', { name: 'Ver mi semana' }), 'semana');
  await tap(effort, page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }), 'tiempo');
  await tap(effort, page.getByRole('button', { name: 'Revisar mi rutina' }), 'revisar');
  await skipPendingGroups(page);
  await tap(effort, page.getByRole('button', { name: 'Confirmar mi rutina' }), 'confirmar');
  await expect(page.getByRole('heading', { name: /Tu rutina está lista|Rutina confirmada/ })).toBeVisible({ timeout: 30_000 });
  effort.activities = 7;
  effort.clockHours = 8 * 7 + 9 * 5;
  effort.flexHours = 3 + 5 + 7 + 4;
  effort.automatedMs = Date.now() - started;
  writeFileSync(`${EVIDENCE}/07-effort/recorrido-c.json`, JSON.stringify(effort, null, 2));
});
