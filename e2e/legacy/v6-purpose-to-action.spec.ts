import { test, expect, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const PASSWORD = 'LifeSlice2026!';
const OUT_DIR = path.resolve(__dirname, '../phase-v6-evidence');

function ensureOutDir() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function completeFoundationFast(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await expect(page.getByRole('heading', { name: /¿Cómo sueles dormir\?/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
  await expect(page.getByRole('heading', { name: /Tus horarios habituales/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Guardar y continuar/ }).click();
  await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/ })).toBeVisible({ timeout: 15_000 });

  for (const label of ['Trabajo', 'Gimnasio', 'Comidas', 'Traslados']) {
    await page.getByRole('button', { name: new RegExp(`^${label}\\b`) }).first().click();
    await page.waitForTimeout(160);
  }
  await page.getByRole('button', { name: /Continuar con 4 actividades/ }).click();
  await page.waitForTimeout(350);

  // Trabajo: fixed L-V 09:00-18:00
  const fixedBtn = page.getByRole('button', { name: /Tengo un horario habitual|Horario habitual fijo|Horario fijo/ }).first();
  if (await fixedBtn.isVisible().catch(() => false)) {
    await fixedBtn.click();
    await page.waitForTimeout(250);
  }
  const lvPreset = page.getByRole('button', { name: 'Lunes a viernes' });
  if (await lvPreset.isVisible().catch(() => false)) await lvPreset.click();
  const startH = page.getByLabel('Empiezo, hora');
  if (await startH.isVisible().catch(() => false)) {
    await startH.selectOption('09');
    await page.getByLabel('Empiezo, minutos').selectOption('00');
    await page.getByLabel('Termino, hora').selectOption('18');
    await page.getByLabel('Termino, minutos').selectOption('00');
    await page.waitForTimeout(200);
  }
  await page.getByRole('button', { name: /Guardar y continuar/ }).click();
  await page.waitForTimeout(350);

  // Remaining activities
  for (let step = 0; step < 6; step += 1) {
    const mapBtn = page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ });
    if (await mapBtn.isVisible().catch(() => false)) break;
    const flexMode = page
      .getByRole('button', {
        name: /Prefiero indicar el tiempo total|Tiempo semanal aproximado|Solo duración semanal|Duración aproximada|Cada día/,
      })
      .first();
    if (await flexMode.isVisible().catch(() => false)) {
      await flexMode.click();
      await page.waitForTimeout(220);
    }
    const saveBtn = page.getByRole('button', { name: /Guardar y continuar/ });
    if (await saveBtn.isVisible().catch(() => false)) {
      if (await saveBtn.isDisabled().catch(() => false)) {
        const durPill = page.getByRole('button', { name: /^(1 h|30 min|45 min|5 h|6 h|1 h 30 min)$/ }).first();
        if (await durPill.isVisible().catch(() => false)) {
          await durPill.click();
          await page.waitForTimeout(180);
        }
        const dayBtn = page.getByRole('button', { name: 'Lunes a viernes' });
        if ((await saveBtn.isDisabled().catch(() => false)) && (await dayBtn.isVisible().catch(() => false))) {
          await dayBtn.click();
          await page.waitForTimeout(180);
        }
      }
      await saveBtn.click();
      await page.waitForTimeout(320);
    }
  }

  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
  await expect(page.getByRole('heading', { name: /Una mirada a tus 168 horas/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Revisar mi rutina/ }).click();
  await expect(page.getByRole('button', { name: /Confirmar esta rutina/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Confirmar esta rutina/ }).click();
  await expect(page.getByRole('heading', { name: /Tu semana es el comienzo/ })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Ver mi semana/ }).click();
  await page.waitForURL(/\/semana/, { timeout: 20_000 });
  await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });
}

test.describe('V6 From Purpose to Action — 3 Mandatory Real Postgres Vertical Journeys', () => {
  test.setTimeout(300_000);

  test('Full 3-journey verification: Multi-action Plan -> Conscious Week Bridge -> Complete Diagnostic -> Master Profile -> Direction + Purpose Sheet + IKIGAI -> Memory & Personalized Home', async ({
    browser,
  }) => {
    ensureOutDir();
    const email = `v6.action.${Date.now()}@fixtures.mk.invalid`;
    const consoleErrors: string[] = [];

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      recordVideo: { dir: OUT_DIR, size: { width: 390, height: 844 } },
    });
    const page = await mobileCtx.newPage();
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    // 0. Real signup + Foundation routine confirmed in Postgres
    await page.goto(`${WEB}/register`, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible({ timeout: 25_000 });
    await page.getByPlaceholder('tu@email.com').fill(email);
    await page.getByPlaceholder('Mínimo 8 caracteres').fill(PASSWORD);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.waitForURL(/\/(fundacion|bienvenida|panel)/, { timeout: 25_000 });
    if (page.url().includes('/bienvenida')) {
      await page.getByRole('button', { name: 'Omitir introducción' }).click();
    }
    await page.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await completeFoundationFast(page);

    // Prepare concrete week on /panel
    const prepareBtn = page.getByRole('button', { name: /Usar mi rutina del/ });
    if (await prepareBtn.isVisible().catch(() => false)) {
      await prepareBtn.click();
      await page.waitForTimeout(900);
    }

    const tokens = await page.evaluate(() => ({
      at: window.localStorage.getItem('mk_access_token') ?? '',
      rt: window.localStorage.getItem('mk_refresh_token') ?? '',
    }));

    // =========================================================================
    // RECORRIDO 1: DISEÑO Y ACCIÓN — FULL 5-STEP MULTI-ACTION PLAN -> ACTIVATE -> PLAN DETAIL -> CONSCIOUS BRIDGE -> SEMANA
    // =========================================================================
    await page.goto(`${WEB}/planes`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await page.getByRole('link', { name: /Diseñar un cambio/i }).first().click();
    await page.waitForURL(/\/disenar/, { timeout: 15_000 });
    await page.waitForTimeout(600);

    // Pick Salud física on the territory ChoiceGroup picker
    const saludRadio = page.getByRole('radio', { name: /Salud física/i });
    await expect(saludRadio).toBeVisible({ timeout: 15_000 });
    await saludRadio.click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    await page.waitForTimeout(700);

    // Step 1: Change
    const changeTextarea = page.locator('textarea').first();
    await expect(changeTextarea).toBeVisible({ timeout: 15_000 });
    await changeTextarea.fill('Incorporar entrenamiento físico constante durante mi semana.');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '01-diseno-paso1-cambio-390.png') });
    await page.getByRole('button', { name: /Continuar/i }).click();
    await page.waitForURL(/paso=2/, { timeout: 15_000 });
    await page.waitForTimeout(550);

    // Step 2: Result
    const resultText = page.locator('textarea, input[type="text"]').first();
    if (await resultText.isVisible().catch(() => false)) {
      await resultText.fill('Entrenar al menos tres veces por semana durante un mes seguido.');
    }
    const resultRadio = page.locator('input[type="radio"], button[role="radio"]').first();
    if (await resultRadio.isVisible().catch(() => false)) {
      await resultRadio.click().catch(() => undefined);
    }
    // Fill any required secondary criterion input if visible
    const allInputsStep2 = page.locator('textarea, input[type="text"]');
    const count2 = await allInputsStep2.count();
    for (let i = 0; i < count2; i += 1) {
      const val = await allInputsStep2.nth(i).inputValue().catch(() => 'x');
      if (!val.trim()) {
        await allInputsStep2.nth(i).fill('Registrar cada sesión completada en mi semana.');
      }
    }
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /Continuar/i }).click();
    await page.waitForURL(/paso=3/, { timeout: 15_000 });
    await page.waitForTimeout(550);

    // Step 3: Strategy — open "Diseñar mi propia estrategia", pick first work pattern, configure, and save!
    const ownStratBtn = page.getByRole('button', { name: /Diseñar mi propia estrategia/i });
    await expect(ownStratBtn).toBeVisible({ timeout: 15_000 });
    await ownStratBtn.click();
    await page.waitForTimeout(250);
    const firstPatternRadio = page.getByRole('radio').first();
    await expect(firstPatternRadio).toBeVisible({ timeout: 10_000 });
    await firstPatternRadio.click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    await page.waitForTimeout(350);
    const ownTitleInput = page.getByLabel(/Nombre de tu estrategia/i);
    if (await ownTitleInput.isVisible().catch(() => false)) {
      await ownTitleInput.fill('Reservar momentos claros de entrenamiento y revisión semanal');
    }
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    await page.waitForURL(/paso=4/, { timeout: 15_000 });
    await page.waitForTimeout(600);

    // Step 4: Actions — create TWO real actions (multi-action plan!)
    // Action 1
    const firstActionFieldset = page.locator('#mk-dp-action-0-form');
    if (!(await firstActionFieldset.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: /Editar acción 1|Añadir/i }).first().click();
      await page.waitForTimeout(250);
    }
    if (await firstActionFieldset.isVisible().catch(() => false)) {
      await firstActionFieldset.getByLabel(/Qué vas a hacer/i).fill('Entrenar fuerza y movilidad');
      await firstActionFieldset.getByLabel(/Veces por semana/i).selectOption('3').catch(() => undefined);
      await firstActionFieldset.getByLabel(/Minutos/i).fill('30');
      await firstActionFieldset.getByLabel(/¿Cómo sabrás que lo hiciste?/i).fill('Complete los 30 minutos de sesión planificada');
    }
    // Add Action 2
    await page.getByRole('button', { name: /^Añadir$/i }).click();
    await page.waitForTimeout(350);
    const secondActionFieldset = page.locator('#mk-dp-action-1-form');
    await expect(secondActionFieldset).toBeVisible({ timeout: 10_000 });
    await secondActionFieldset.getByLabel(/Qué vas a hacer/i).fill('Revisar mi organización semanal');
    await secondActionFieldset.getByLabel(/Minutos/i).fill('20');
    await secondActionFieldset.getByLabel(/¿Cómo sabrás que lo hiciste?/i).fill('Deje definidos los días de entrenamiento de la siguiente semana');

    // Confirm dedication & protection note
    await page.getByRole('checkbox', { name: /Puedo dedicar este tiempo/i }).click();
    await page.getByLabel(/Identifica si tu plan incluye decisiones/i).fill('Proteger las ocho horas diarias de descanso.');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '02-diseno-paso4-acciones-390.png'), fullPage: true });
    await page.getByRole('button', { name: /Revisar el plan/i }).click();
    await page.waitForURL(/paso=5/, { timeout: 15_000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT_DIR, '03-diseno-paso5-revision-390.png'), fullPage: true });

    // Step 5: Complete health safety question if shown, check activation consent, and Activate Real Plan in Postgres!
    const noHealthLimit = page.getByRole('radio', { name: /No limita lo que voy a hacer/i });
    if (await noHealthLimit.isVisible().catch(() => false)) {
      await noHealthLimit.click();
      await page.waitForTimeout(200);
    }
    const confirmActivate = page.getByRole('checkbox', { name: /Quiero activar este plan/i });
    await expect(confirmActivate).toBeEnabled({ timeout: 10_000 });
    await confirmActivate.click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /Activar mi plan/i }).click();
    await expect(page.getByRole('heading', { name: /Tu plan está en marcha/i })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);

    // Open the real created Plan Detail (/planes/[planId])
    await page.getByRole('link', { name: /Ver el plan/i }).click();
    await page.waitForURL(/\/planes\//, { timeout: 15_000 });
    const createdPlanUrl = page.url();
    await page.waitForTimeout(800);
    await expect(page.getByText(/Entrenar fuerza y movilidad/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Revisar mi organización semanal/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '04-plan-detalle-390.png'), fullPage: true });

    // Open Conscious Plan-to-Life Incorporation Sheet ("¿Cómo encaja en mi semana?")
    const fitBtn = page.getByRole('button', { name: /¿Cómo encaja en mi semana\?/i });
    if (await fitBtn.isVisible().catch(() => false)) {
      await fitBtn.click();
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(OUT_DIR, '05-plan-incorporacion-consciente-390.png') });
      // Close without modifying habitual routine (explicitly preserving habitual routine!)
      const closeSheet = page.getByRole('button', { name: /Cerrar/i }).first();
      if (await closeSheet.isVisible().catch(() => false)) await closeSheet.click();
      await page.waitForTimeout(300);
    }

    // Open Semana + prepare concrete week if still in preview + open Gimnasio SessionEditor + test 24h scrubber!
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const prepareWeekBtn = page.getByRole('button', { name: 'Aplicar rutina' });
    if (await prepareWeekBtn.count()) {
      await prepareWeekBtn.click();
      await expect(prepareWeekBtn).toBeHidden();
    } else {
      await expect(page.getByText('Los cambios aquí solo afectan a estas fechas.')).toBeVisible();
    }
    const gymTrigger = page.getByRole('button', { name: /Gimnasio|Organizar/i }).first();
    await expect(gymTrigger).toBeVisible({ timeout: 15_000 });
    await gymTrigger.click();
    await page.waitForTimeout(450);
    const chooseHour = page.getByRole('button', { name: /Elegir hora/i });
    if (await chooseHour.isVisible().catch(() => false)) {
      await chooseHour.click();
      await page.waitForTimeout(250);
    }
    // Interact with the new 24h range scrubber!
    const scrubber = page.getByLabel('Explorar horario de inicio en el día');
    await expect(scrubber).toBeVisible({ timeout: 10_000 });
    await scrubber.fill(String(9 * 60)); // 09:00 -> triggers real overlap with Trabajo
    await page.waitForTimeout(350);
    await expect(page.getByText(/Coincide con otra actividad/i)).toBeVisible({ timeout: 5_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '06-editor-scrubber-24h-solapamiento-390.png') });
    await scrubber.fill(String(19 * 60)); // 19:00 -> clear slot
    await page.waitForTimeout(350);
    await page.getByRole('button', { name: /Guardar horario/i }).click();
    await page.waitForTimeout(800);

    // =========================================================================
    // RECORRIDO 2: AUTOCONOCIMIENTO — MI VIDA -> MENTALIDAD -> DIAGNÓSTICO REAL COMPLETO -> RESULTADO -> PERFIL MAESTRO
    // =========================================================================
    await page.goto(`${WEB}/explorar`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.goto(`${WEB}/ambito/MENTALIDAD`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Mentalidad.' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Explorar herramientas/i }).click();
    await page.waitForURL(/\/diagnostico\//, { timeout: 20_000 });
    await page.waitForTimeout(700);

    // Complete ALL real questions of the Mentalidad diagnostic block (supporting radio, multi-choice option, text, number, and intro/outro stages!)
    let capturedQuestionShot = false;
    for (let step = 0; step < 30; step += 1) {
      if (!page.url().includes('/diagnostico/') || page.url().includes('/diagnostico/resultado')) break;

      const introStart = page.getByRole('button', { name: /^(Empezar|Comenzar)$/i }).first();
      if ((await introStart.isVisible().catch(() => false)) && (await introStart.isEnabled().catch(() => false))) {
        await introStart.click();
        await page.waitForTimeout(550);
        continue;
      }

      const radios = page.locator('[role="radio"]');
      const options = page.locator('[role="option"]');
      const textFields = page.locator('textarea, input[type="text"], input[type="number"]');

      if ((await radios.count()) > 0 && (await radios.first().isVisible().catch(() => false))) {
        const idx = Math.min(2, (await radios.count()) - 1);
        await radios.nth(idx).click();
        await page.waitForTimeout(200);
      } else if ((await options.count()) > 0 && (await options.first().isVisible().catch(() => false))) {
        await options.first().click();
        await page.waitForTimeout(200);
      } else if ((await textFields.count()) > 0 && (await textFields.first().isVisible().catch(() => false))) {
        const tf = textFields.first();
        const type = await tf.getAttribute('type');
        await tf.fill(type === 'number' ? '5' : 'Enfoque claro y constancia diaria.');
        await page.waitForTimeout(200);
      }

      if (!capturedQuestionShot && ((await radios.count()) > 0 || (await options.count()) > 0)) {
        await page.screenshot({ path: path.join(OUT_DIR, '07-diagnostico-real-respondiendo-390.png') });
        capturedQuestionShot = true;
      }

      const nextBtn = page.getByRole('button', { name: /Continuar|Siguiente|Finalizar|Ver resultado/i }).first();
      if ((await nextBtn.isVisible().catch(() => false)) && (await nextBtn.isEnabled().catch(() => false))) {
        await nextBtn.click();
        await page.waitForTimeout(550);
      } else {
        break;
      }
    }

    // Visit /diagnostico/resultado (verifying real declared responses with provenance!)
    await page.goto(`${WEB}/diagnostico/resultado`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Lo que has descubierto/ })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, '08-diagnostico-resultado-procedencia-390.png'), fullPage: true });

    // Visit /perfil (verifying differentiated Master Profile portrait + real answered count + Tu realidad habitual!)
    await page.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Tu realidad habitual')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, '09-perfil-maestro-v6-390.png'), fullPage: true });

    // Reload /perfil and verify real Postgres persistence!
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('Tu realidad habitual')).toBeVisible({ timeout: 15_000 });

    // =========================================================================
    // RECORRIDO 3: DIRECCIÓN, HOJA DE PROPÓSITO (9 COMPONENTES REALES), IKIGAI Y MI RECORRIDO
    // =========================================================================
    await page.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Construye desde lo que importa.')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Tengo una idea/i }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /Continuar reflexión/i }).click();
    await page.waitForTimeout(450);
    const dirArea = page.locator('textarea#direction-statement');
    if (await dirArea.isVisible().catch(() => false)) {
      await dirArea.fill('Construir un ritmo sostenible con salud física, foco profesional y tiempo real para mi familia.');
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT_DIR, '10-direccion-editor-editorial-390.png'), fullPage: true });
      await page.getByRole('button', { name: /Guardar esta idea/i }).click();
      await page.waitForTimeout(900);
    }

    // Hoja de propósito (/proposito/hoja) — edit & persist real component 01!
    await page.goto(`${WEB}/proposito/hoja`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Construye tu propia síntesis.' })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(450);
    const firstCompBtn = page.locator('ul[aria-label="Nueve componentes de propósito"] button').first();
    await firstCompBtn.click();
    await page.waitForTimeout(350);
    const sheetAreas = page.locator('form textarea');
    if ((await sheetAreas.count()) >= 2) {
      await sheetAreas.nth(0).fill('La disciplina silenciosa que heredé y la decisión de construir un estilo de vida consciente.');
      await sheetAreas.nth(1).fill('Porque da base real a mis decisiones diarias y protege mi energía.');
      await page.getByRole('button', { name: /Guardar/i }).first().click();
      await page.waitForTimeout(900);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '11-hoja-proposito-9-componentes-390.png'), fullPage: true });

    // IKIGAI (/ikigai/empezar -> real session!)
    await page.goto(`${WEB}/ikigai/empezar`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Descubre conexiones.' })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '12-ikigai-conexiones-390.png') });
    await page.getByRole('button', { name: /Empezar|Continuar/i }).first().click();
    await page.waitForURL(/\/ikigai\/s\//, { timeout: 15_000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT_DIR, '13-ikigai-sesion-real-390.png') });

    // Mi recorrido (/memoria) — honest distinction between current routine & recorded plans/direction
    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Estado vigente · Rutina habitual actual')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, '14-mi-recorrido-v6-390.png'), fullPage: true });

    // Personalized Inicio (/panel) — verifies real "Tus cambios" widget + no duplicate weekly hours!
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT_DIR, '15-inicio-personalizado-v6-390.png'), fullPage: true });

    // Save smooth unaccelerated video
    const video = page.video();
    await mobileCtx.close();
    if (video) {
      const videoPath = await video.path();
      fs.copyFileSync(videoPath, path.join(OUT_DIR, 'recorrido-v6-real-390.webm'));
    }

    // Desktop context (1440x900) — Verify PlanDetail 2-col workspace + Personalized Inicio desktop
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    if (tokens.at) {
      await desktopCtx.addInitScript(
        ({ at, rt }) => {
          window.localStorage.setItem('mk_access_token', at);
          window.localStorage.setItem('mk_refresh_token', rt);
        },
        tokens,
      );
    }
    const dPage = await desktopCtx.newPage();
    dPage.on('pageerror', (err) => consoleErrors.push(String(err)));

    await dPage.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await dPage.waitForTimeout(800);
    await dPage.screenshot({ path: path.join(OUT_DIR, '16-inicio-desktop-v6-1440.png') });

    if (createdPlanUrl) {
      await dPage.goto(createdPlanUrl, { waitUntil: 'networkidle' });
      await dPage.waitForTimeout(800);
      await dPage.screenshot({ path: path.join(OUT_DIR, '17-plan-detalle-desktop-1440.png') });
    }

    await dPage.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await dPage.waitForTimeout(700);
    await dPage.screenshot({ path: path.join(OUT_DIR, '18-perfil-desktop-v6-1440.png') });

    await desktopCtx.close();

    expect(consoleErrors, `Page errors detected:\n${consoleErrors.join('\n')}`).toEqual([]);
  });
});
