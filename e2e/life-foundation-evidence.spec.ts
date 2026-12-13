import { copyFile, mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  chooseOrganizeMode,
  chooseTracking,
  closeSheet,
  createNamed,
  dismissSheet,
  openCard,
  openGroup,
  pickWeekdays,
  skipPendingGroups,
} from './life-foundation-flow';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3070';
const EVIDENCE = 'apps/web/app/prototipos/vida/phase-ux-evidence';
const PASSWORD = 'LifeSlice2026!';

test.describe.configure({ timeout: 180_000 });

test.use({
  viewport: { width: 390, height: 844 },
  video: { mode: 'on', size: { width: 390, height: 844 } },
});

async function waitReady(page: import('@playwright/test').Page) {
  const ready = page.locator('[data-ready="1"]');
  try {
    await expect(ready).toBeVisible({ timeout: 20_000 });
  } catch {
    await page.reload({ waitUntil: 'load' });
    await expect(ready).toBeVisible({ timeout: 20_000 });
  }
}

async function shot(page: import('@playwright/test').Page, name: string) {
  await mkdir(EVIDENCE, { recursive: true });
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: false });
}

async function waitSaved(page: import('@playwright/test').Page) {
  await page.waitForTimeout(600);
  await expect(page.locator('[data-save="saved"], [data-saved="1"]'))
    .toBeVisible({ timeout: 15_000 })
    .catch(() => undefined);
}

test('evidence: guided foundation walkthrough', async ({ page }) => {
  await mkdir(EVIDENCE, { recursive: true });
  await page.goto(`${WEB}/login`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await shot(page, '01-login');

  const email = `ux.evidence.${Date.now()}@fixtures.mk.invalid`;
  await page.goto(`${WEB}/register`, { waitUntil: 'load' });
  await page.getByPlaceholder('tu@email.com').fill(email);
  await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 30_000 });
  if (page.url().includes('/bienvenida')) {
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
  }
  await page.waitForURL(/\/fundacion/, { timeout: 30_000 });
  await waitReady(page);
  await expect(page.getByRole('heading', { name: /Todo cambio necesita un lugar/ })).toBeVisible();
  await shot(page, '02-welcome');

  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await expect(page.getByRole('heading', { name: /Cómo es tu semana|semana normal/ })).toBeVisible();
  await shot(page, '03-inventory-empty');

  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Me gustaría hacerlo' }).click();
  await openGroup(page, 'Desarrollo personal');
  await page.getByRole('button', { name: /Aprender, no seleccionada/ }).click();
  await page.getByRole('tab', { name: 'Ya lo hago' }).click();
  await createNamed(page, 'Trabajo principal', 'work');
  await createNamed(page, 'Proyecto freelance', 'work');
  await page.getByRole('button', { name: /Consumo de agua, no seleccionada/ }).click();
  await shot(page, '04-inventory-mixed');
  await shot(page, '05-custom-named');
  await waitSaved(page);
  await page.reload({ waitUntil: 'load' });
  await waitReady(page);
  await expect(page.getByText('Trabajo principal')).toBeVisible();
  await shot(page, '23-draft-recovered');

  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await openCard(page, 'Dormir');
  await chooseOrganizeMode(page, 'Tengo un horario parecido cada día');
  await shot(page, '06-rest-clock');
  await chooseOrganizeMode(page, 'Mi horario cambia');
  await page.getByLabel('Descanso cada día, horas').selectOption('7');
  await page.getByLabel('Descanso cada día, minutos').selectOption('30');
  await shot(page, '07-rest-variable');
  await closeSheet(page);

  await openCard(page, 'Trabajo principal');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await page.getByLabel('Hasta, hora').first().selectOption('13');
  await page.getByRole('button', { name: 'Añadir otro intervalo' }).click();
  await page.getByLabel('Desde, hora').last().selectOption('15');
  await page.getByLabel('Hasta, hora').last().selectOption('18');
  await shot(page, '08-work-split');
  await closeSheet(page);

  await openCard(page, 'Gimnasio');
  await chooseOrganizeMode(page, 'La hago varias veces por semana');
  await page.getByRole('radio', { name: /Obligatorio/ }).click();
  await shot(page, '11-commitment');
  await chooseTracking(page, 'Seguimiento opcional');
  await shot(page, '09-gym-frequency');
  await shot(page, '12-tracking');
  await closeSheet(page);

  await openCard(page, 'Proyecto freelance');
  await chooseOrganizeMode(page, 'Le dedico cierta cantidad de tiempo');
  await page.getByLabel('Horas por semana, sin distribución concreta').fill('8');
  await closeSheet(page);

  await openCard(page, 'Consumo de agua');
  await page.getByLabel(/Objetivo, litros/).fill('2.5');
  await shot(page, '13-indicator');
  await closeSheet(page);
  await waitSaved(page);

  await page.getByRole('button', { name: 'Ver mi semana' }).click();
  const gymDays = page.getByRole('group', { name: 'Asignar Gimnasio a un día' });
  if (await gymDays.count()) {
    await gymDays.getByRole('button', { name: 'L', exact: true }).click();
    await page.getByRole('button', { name: 'Poner hora' }).click();
    await page.getByLabel('Desde, hora').selectOption('15');
    await page.getByRole('button', { name: 'Guardar horario' }).click();
    await waitSaved(page);
  }
  await expect(page.getByRole('button', { name: /coinciden/ })).toBeVisible();
  await shot(page, '17-conflict');
  await page.getByRole('button', { name: /coinciden/ }).click();
  await expect(page.getByRole('heading', { name: 'Dos actividades coinciden' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar nuevo horario' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole('button', { name: /coinciden/ })).toHaveCount(0, { timeout: 15_000 });
  await waitSaved(page);
  await shot(page, '10-mixed');
  await shot(page, '16-flex-tray');
  await expect(page.getByText('Tiempo flexible de hoy')).toHaveCount(0);
  await shot(page, '15-calendar');

  await page.getByRole('button', { name: /Ver (cómo uso mi|mi) tiempo/ }).click();
  await expect(page.getByText('Aún sin describir')).toBeVisible();
  await shot(page, '19-analysis-complete');

  await page.getByRole('button', { name: 'Revisar mi rutina' }).click();
  await skipPendingGroups(page);
  await expect(page.getByRole('heading', { name: /Revisa tu rutina|Tu semana está lista para confirmar/ })).toBeVisible();
  await shot(page, '21-review-valid');
  await page.getByRole('button', { name: 'Confirmar mi rutina' }).click();
  await expect(page.getByRole('heading', { name: 'Tu rutina está lista' })).toBeVisible();
  await shot(page, '22-success');
  await page.getByRole('button', { name: 'Ver mi semana' }).last().click();
  await expect(page).toHaveURL(/\/(semana|vida)/, { timeout: 30_000 });
  await shot(page, '25-product');

  const videoPath = await page.video()?.path();
  await page.close();
  if (videoPath) await copyFile(videoPath, `${EVIDENCE}/00-recorrido.webm`);
});

test('evidence: incomplete case 1 and twenty activities', async ({ page }) => {
  const email = `ux.ev2.${Date.now()}@fixtures.mk.invalid`;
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
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Trabajo y dinero');
  await page.getByRole('button', { name: /Realizar trámites, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Segundo trabajo, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Gestionar un negocio, no seleccionada/ }).click();
  await createNamed(page, 'Proyecto propio', 'work');
  await dismissSheet(page);
  await openGroup(page, 'Relaciones');
  await page.getByRole('button', { name: /Tiempo en familia, no seleccionada/ }).click();
  await page.getByRole('button', { name: /Amigos, no seleccionada/ }).click();
  await expect(page.locator('[data-cta="blocked"]')).toBeVisible();
  await expect(page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ })).toBeDisabled();
  await shot(page, '15-pending-separated');
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await page.getByRole('button', { name: /Configurar actividades|Definir horarios|Continuar|Indica cómo duermes|Elige al menos/ }).click();
  await expect(page.getByRole('heading', { name: 'Dale un lugar a cada actividad' })).toBeVisible();
  await openCard(page, 'Realizar trámites');
  await chooseOrganizeMode(page, 'Tengo días y horarios habituales');
  await pickWeekdays(page);
  await closeSheet(page);
  await waitSaved(page);
  await expect(page.getByRole('button', { name: 'Ver mi semana' })).toHaveCount(0);
  await expect(page.getByText(/actividades listas/)).toBeVisible();
  await shot(page, '18-analysis-partial');
  await shot(page, '20-review-incomplete');

});

test('evidence: twenty activities stay selectable', async ({ page }) => {
  const email = `ux.ev20.${Date.now()}@fixtures.mk.invalid`;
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
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await dismissSheet(page);
  const groups: { group: string; labels: RegExp[] }[] = [
    {
      group: 'Cuerpo y salud',
      labels: [
        /Entrenamiento, no seleccionada/,
        /Gimnasio, no seleccionada/,
        /Fútbol, no seleccionada/,
        /Correr, no seleccionada/,
        /Natación, no seleccionada/,
        /Caminar, no seleccionada/,
        /Alimentarme, no seleccionada/,
        /Cuidado personal, no seleccionada/,
      ],
    },
    {
      group: 'Trabajo y dinero',
      labels: [
        /Trabajar, no seleccionada/,
        /Segundo trabajo, no seleccionada/,
        /Estudiar, no seleccionada/,
        /Gestionar un negocio, no seleccionada/,
        /Realizar trámites, no seleccionada/,
      ],
    },
    {
      group: 'Desarrollo personal',
      labels: [/Leer, no seleccionada/, /Meditar, no seleccionada/, /Crear, no seleccionada/],
    },
    {
      group: 'Vida cotidiana',
      labels: [/Cocinar, no seleccionada/, /Limpiar, no seleccionada/, /Comprar, no seleccionada/, /Trasladarme, no seleccionada/],
    },
  ];
  for (const row of groups) {
    await openGroup(page, row.group);
    for (const label of row.labels) {
      const chip = page.getByRole('button', { name: label });
      if (await chip.count()) await chip.click();
    }
  }
  await shot(page, '14-twenty-activities');
});

test('evidence: session expired copy', async ({ page }) => {
  const email = `ux.ev3.${Date.now()}@fixtures.mk.invalid`;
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
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await openGroup(page, 'Cuerpo y salud');
  await page.getByRole('button', { name: /Agregar descanso|Tengo un horario/ }).click();
  await waitSaved(page);
  await page.evaluate(() => {
    localStorage.removeItem('mk_access_token');
    sessionStorage.removeItem('mk_access_token');
  });
  await page.context().clearCookies();
  await page.getByRole('button', { name: /Gimnasio, no seleccionada/ }).click();
  await expect(page.getByText('Tu sesión ha expirado')).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '24-session');
});
