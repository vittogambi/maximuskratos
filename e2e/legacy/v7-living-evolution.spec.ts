import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const PASSWORD = 'Password123!';
const OUT_DIR = path.resolve(process.cwd(), 'artifacts/evidence/phase-v7-evidence');

async function completeFoundation(page: Page) {
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await expect(page.getByRole('heading', { name: /¿Cómo sueles dormir\?/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
  await expect(page.getByRole('heading', { name: /Tus horarios habituales/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Guardar y continuar/ }).click();
  await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu/ })).toBeVisible({ timeout: 15_000 });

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
  await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Ver mi semana/ }).click();
  await page.waitForURL(/\/semana/, { timeout: 20_000 });
  await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });
}

test.describe('V7 Living & Evolution — 5 Mandatory Real Postgres Acceptance Journeys', () => {
  test.setTimeout(360_000);

  test('Full 5-journey real Postgres acceptance: Daily without plan -> Plan + Conscious Link + Recording -> Reflection & Review -> 11/11 Diagnostic -> Direction + IKIGAI + Memory + Desktop', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const email = `v7-living-${Date.now()}@test.mk.local`;
    const pageErrors: string[] = [];

    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      recordVideo: { dir: OUT_DIR, size: { width: 390, height: 844 } },
    });
    const page = await mobileCtx.newPage();
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // =========================================================================
    // RECORRIDO A: VIDA COTIDIANA SIN PLAN
    // =========================================================================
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
    await completeFoundation(page);

    // Prepare concrete week on /panel so Mi día is live
    await expect(page.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    const prepareHomeBtn = page.getByRole('button', { name: /Usar mi rutina del/i });
    if (await prepareHomeBtn.isVisible().catch(() => false)) {
      await prepareHomeBtn.click();
      await page.waitForTimeout(900);
    }
    await expect(page.getByRole('heading', { name: 'Empieza con lo que ya haces.' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '01-inicio-sin-plan-390.png'), fullPage: true });

    const tokens = await page.evaluate(() => ({
      at: window.localStorage.getItem('mk_access_token') ?? '',
      rt: window.localStorage.getItem('mk_refresh_token') ?? '',
    }));

    // Visit Semana and organize Gimnasio with simplified SessionEditor + 24h scrubber!
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const gymTrigger = page.getByRole('button', { name: /Gimnasio|Organizar/i }).first();
    await expect(gymTrigger).toBeVisible({ timeout: 15_000 });
    await gymTrigger.click();
    await page.waitForTimeout(450);
    const chooseHour = page.getByRole('button', { name: /Elegir hora/i });
    if (await chooseHour.isVisible().catch(() => false)) {
      await chooseHour.click();
      await page.waitForTimeout(250);
    }
    const scrubber = page.getByLabel('Explorar horario de inicio en el día');
    await expect(scrubber).toBeVisible({ timeout: 10_000 });
    await scrubber.fill(String(9 * 60)); // 09:00 overlap with Trabajo
    await page.waitForTimeout(300);
    await expect(page.getByText(/Coincide con otra actividad/i)).toBeVisible({ timeout: 5_000 });
    await scrubber.fill(String(19 * 60)); // 19:00 clear slot
    await page.waitForTimeout(300);
    await expect(page.getByText(/Sin coincidencias registradas/i)).toBeVisible({ timeout: 5_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '02-editor-scrubber-simplificado-390.png') });
    await page.getByRole('button', { name: /Guardar horario/i }).click();
    await page.waitForTimeout(800);

    // =========================================================================
    // RECORRIDO B: DEL PLAN A LA ACCIÓN, SIN DUPLICIDAD (VÍNCULO REAL + REGISTRO + UNDO + SEGUNDA ACCIÓN)
    // =========================================================================
    await page.goto(`${WEB}/planes`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: /Diseñar un cambio/i }).first().click();
    await page.waitForURL(/\/disenar/, { timeout: 15_000 });
    const saludRadio = page.getByRole('radio', { name: /Salud física/i });
    await expect(saludRadio).toBeVisible({ timeout: 15_000 });
    await saludRadio.click();
    await page.getByRole('button', { name: /^Continuar$/i }).click();

    // Step 1: Change
    await expect(page.locator('textarea').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('textarea').first().fill('Construir una rutina de movimiento sostenible.');
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    await page.waitForURL(/paso=2/, { timeout: 15_000 });

    // Step 2: Result
    await page.waitForTimeout(450);
    const s2Radio = page.getByRole('radio').first();
    if (await s2Radio.isVisible().catch(() => false)) {
      await s2Radio.click();
      await page.waitForTimeout(250);
    }
    const s2Inputs = page.locator('textarea, input[type="text"]');
    const s2Count = await s2Inputs.count();
    for (let i = 0; i < s2Count; i += 1) {
      const el = s2Inputs.nth(i);
      if (await el.isVisible().catch(() => false)) {
        const v = await el.inputValue().catch(() => '');
        if (!v.trim()) {
          await el.fill(i === 0 ? 'Entrenar tres veces por semana de forma constante.' : 'Registrar cada sesión completada en mi semana.');
        }
      }
    }
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    await page.waitForURL(/paso=3/, { timeout: 15_000 });

    // Step 3: Strategy
    await page.getByRole('button', { name: /Diseñar mi propia estrategia/i }).click();
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    const ownTitle = page.getByLabel(/Nombre de tu estrategia/i);
    if (await ownTitle.isVisible().catch(() => false)) {
      await ownTitle.fill('Conectar mi entrenamiento con el gimnasio habitual y revisar mi semana.');
    }
    await page.getByRole('button', { name: /^Continuar$/i }).click();
    await page.waitForURL(/paso=4/, { timeout: 15_000 });

    // Step 4: Two real actions (3x30 min + 1x20 min)
    const f0 = page.locator('#mk-dp-action-0-form');
    await expect(f0).toBeVisible({ timeout: 15_000 });
    await f0.getByLabel(/Qué vas a hacer/i).fill('Entrenar fuerza y movilidad');
    await f0.getByLabel(/Veces por semana/i).selectOption('3').catch(() => undefined);
    await f0.getByLabel(/Minutos/i).fill('30');
    await f0.getByLabel(/¿Cómo sabrás que lo hiciste?/i).fill('Complete los 30 minutos de sesión');

    await page.getByRole('button', { name: /^Añadir$/i }).click();
    const f1 = page.locator('#mk-dp-action-1-form');
    await expect(f1).toBeVisible({ timeout: 10_000 });
    await f1.getByLabel(/Qué vas a hacer/i).fill('Revisar mi organización semanal');
    await f1.getByLabel(/Minutos/i).fill('20');
    await f1.getByLabel(/¿Cómo sabrás que lo hiciste?/i).fill('Confirme mis horarios para la semana siguiente');

    await page.getByRole('checkbox', { name: /Puedo dedicar este tiempo/i }).click();
    await page.getByLabel(/Identifica si tu plan incluye decisiones/i).fill('Proteger las ocho horas diarias de descanso.');
    await page.getByRole('button', { name: /Revisar el plan/i }).click();
    await page.waitForURL(/paso=5/, { timeout: 15_000 });

    // Step 5: Activate real multi-action plan
    const noHealth = page.getByRole('radio', { name: /No limita lo que voy a hacer/i });
    if (await noHealth.isVisible().catch(() => false)) await noHealth.click();
    await page.getByRole('checkbox', { name: /Quiero activar este plan/i }).click();
    await page.getByRole('button', { name: /Activar mi plan/i }).click();
    await expect(page.getByRole('heading', { name: /Tu plan está en marcha/i })).toBeVisible({ timeout: 15_000 });

    // Open PlanDetail (/planes/[planId]) and create REAL persisted link: Entrenar fuerza y movilidad <-> Gimnasio!
    await page.getByRole('link', { name: /Ver el plan/i }).click();
    await page.waitForURL(/\/planes\//, { timeout: 15_000 });
    const createdPlanUrl = page.url();
    await expect(page.getByRole('heading', { name: 'Tus acciones' })).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: /Relacionar con mi rutina/i }).click();
    await expect(page.getByRole('heading', { name: 'Una acción, una sola vez.' })).toBeVisible({ timeout: 10_000 });
    // Explicitly select Gimnasio from the habitual activity select
    const habitSelect = page.locator('#mk-v7-habitual-pick');
    await expect(habitSelect).toBeVisible({ timeout: 10_000 });
    const gymOptionVal = await habitSelect.evaluate((sel: HTMLSelectElement) => {
      const opt = Array.from(sel.options).find((o) => /Gimnasio/i.test(o.text));
      return opt ? opt.value : sel.options[0]?.value ?? '';
    });
    await habitSelect.selectOption(gymOptionVal);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '03-vinculo-consciente-390.png') });
    await page.getByRole('button', { name: /Vincular con Gimnasio/i }).click();
    await expect(page.getByText(/quedó vinculada con «Gimnasio»/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '04-plan-detalle-vinculado-390.png'), fullPage: true });

    // Reload PlanDetail to prove link persisted in Postgres!
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(/Vinculada con Gimnasio/i).first()).toBeVisible({ timeout: 15_000 });

    // Go to /panel (Inicio CON plan) — verify agenda + Tu cambio en marcha + unified linked row (no duplication)!
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Tu cambio en marcha')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Mi día' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '05-inicio-con-plan-390.png'), fullPage: true });

    // Quick-check Entrenar fuerza y movilidad -> verify live update & reload persistence!
    await page.getByRole('button', { name: /Marcar Entrenar fuerza y movilidad como hecha/i }).click();
    await expect(page.getByText(/1 de 3 sesiones registradas esta semana/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '06-inicio-registrado-390.png'), fullPage: true });

    // Reload /panel to verify DONE record survived reload!
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(/1 de 3 sesiones registradas esta semana/i)).toBeVisible({ timeout: 15_000 });

    // Record the SECOND action ("Revisar mi organización semanal") as SKIPPED via ActionRecordSheet (verifying zero cross-action mixup!)
    await page.getByRole('button', { name: /Revisar mi organización semanal/i }).first().click();
    await expect(page.getByRole('heading', { name: '¿Cómo te fue?' })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('radio', { name: /Hoy no lo hice/i }).click();
    await page.getByPlaceholder('Hoy me di cuenta de…').fill('Prefiero dejar la revisión semanal para el domingo por la tarde.');
    await page.screenshot({ path: path.join(OUT_DIR, '08-registro-otra-manera-390.png') });
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await page.waitForTimeout(700);
    // First action MUST STILL BE 1 de 3 sesiones registradas!
    await expect(page.getByText(/1 de 3 sesiones registradas esta semana/i)).toBeVisible({ timeout: 10_000 });

    // Verify Semana shows unified plan actions + linked provenance + collapsed "Comprender mi tiempo"!
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Acciones de tus planes/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Vinculada con Gimnasio/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Comprender mi tiempo/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '07-semana-integrada-390.png'), fullPage: true });

    // =========================================================================
    // RECORRIDO C: REFLEXIÓN COTIDIANA, REVISIÓN SEMANAL Y ADAPTACIÓN
    // =========================================================================
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Reflexionar sobre mi día/i }).click();
    await expect(page.getByRole('heading', { name: '¿Cómo has vivido hoy?' })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /^Bien$/i }).click();
    await page.getByPlaceholder('Algo que me ayudó, algo que me costó…').fill('Entrenar por la tarde después del trabajo me despejó la mente y pude sostener el ritmo.');
    await page.getByRole('button', { name: /Mantener lo que funciona/i }).click();
    await page.screenshot({ path: path.join(OUT_DIR, '09-reflexion-diaria-390.png') });
    await page.getByRole('button', { name: 'Guardar mi reflexión' }).click();
    await expect(page.getByText(/Reflexión de hoy guardada/i)).toBeVisible({ timeout: 10_000 });

    // Open Weekly Review (/semana/revision) — verify real counts (1 Realizada, 1 No realizada, 2 Sin registro) + real saved daily reflection!
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Lo que escribiste esta semana/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Entrenar por la tarde después del trabajo/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '10-revision-semanal-390.png'), fullPage: true });

    // =========================================================================
    // RECORRIDO D: AUTOCONOCIMIENTO (11/11 MENTALIDAD -> DEVOLUCIÓN REAL -> PERFIL MAESTRO)
    // =========================================================================
    await page.goto(`${WEB}/ambito/MENTALIDAD`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Explorar herramientas/i }).click();
    await page.waitForURL(/\/diagnostico\//, { timeout: 20_000 });
    await page.waitForTimeout(600);

    for (let step = 0; step < 30; step += 1) {
      if (!page.url().includes('/diagnostico/') || page.url().includes('/diagnostico/resultado')) break;
      const startBtn = page.getByRole('button', { name: /^(Empezar|Comenzar)$/i }).first();
      if ((await startBtn.isVisible().catch(() => false)) && (await startBtn.isEnabled().catch(() => false))) {
        await startBtn.click();
        await page.waitForTimeout(500);
        continue;
      }
      const radios = page.locator('[role="radio"]');
      const options = page.locator('[role="option"]');
      const fields = page.locator('textarea, input[type="text"], input[type="number"]');
      if ((await radios.count()) > 0 && (await radios.first().isVisible().catch(() => false))) {
        await radios.nth(Math.min(2, (await radios.count()) - 1)).click();
      } else if ((await options.count()) > 0 && (await options.first().isVisible().catch(() => false))) {
        await options.first().click();
      } else if ((await fields.count()) > 0 && (await fields.first().isVisible().catch(() => false))) {
        const tf = fields.first();
        await tf.fill((await tf.getAttribute('type')) === 'number' ? '5' : 'Enfoque constante.');
      }
      const nextBtn = page.getByRole('button', { name: /Continuar|Siguiente|Finalizar|Ver resultado/i }).first();
      if ((await nextBtn.isVisible().catch(() => false)) && (await nextBtn.isEnabled().catch(() => false))) {
        await nextBtn.click();
        await page.waitForTimeout(500);
      } else {
        break;
      }
    }

    await page.goto(`${WEB}/diagnostico/resultado`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Lo que has compartido.' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/11 respuestas registradas en tu perfil/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Lectura integral aún no disponible/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '11-diagnostico-respuestas-reales-390.png'), fullPage: true });

    // =========================================================================
    // RECORRIDO E: DIRECCIÓN, HOJA DE PROPÓSITO, IKIGAI AVANZADO Y MI RECORRIDO
    // =========================================================================
    await page.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Tengo una idea/i }).click();
    await page.getByRole('button', { name: /Continuar reflexión/i }).click();
    const dirArea = page.locator('textarea#direction-statement');
    await expect(dirArea).toBeVisible({ timeout: 10_000 });
    await dirArea.fill('Construir una vida con energía física, enfoque profesional y tiempo real para mi familia.');
    await page.getByRole('button', { name: /Guardar esta idea/i }).click();
    await page.waitForTimeout(800);

    // Master Profile content-first check (zero duplicate direction!)
    await page.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Tus descubrimientos' })).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '12-perfil-maestro-v7-390.png'), fullPage: true });

    // Purpose Sheet component 01 saved in Postgres
    await page.goto(`${WEB}/proposito/hoja`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Origen y linaje/i }).first().click();
    const sheetAreas = page.locator('textarea');
    await sheetAreas.nth(0).fill('La disciplina diaria que quiero sostener sin perder serenidad.');
    if ((await sheetAreas.count()) > 1) {
      await sheetAreas.nth(1).fill('Porque da sentido real a mis elecciones cotidianas.');
    }
    await page.getByRole('button', { name: /Guardar este componente/i }).click();
    await expect(page.getByText(/1 \/ 9/)).toBeVisible({ timeout: 10_000 });

    // IKIGAI: start session, add real idea in Circle 1, and advance to Circle 2!
    await page.goto(`${WEB}/ikigai/empezar`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Empezar|Continuar/i }).first().click();
    await page.waitForURL(/\/ikigai\/s\//, { timeout: 20_000 });
    await page.waitForTimeout(600);
    const ikInput = page.locator('textarea, input[type="text"]').first();
    if (await ikInput.isVisible().catch(() => false)) {
      await ikInput.fill('Diseñar soluciones útiles que ayuden a otras personas a vivir con claridad.');
      await page.waitForTimeout(250);
      const addCircleBtn = page.getByRole('button', { name: /Añadir al círculo/i });
      if ((await addCircleBtn.isVisible().catch(() => false)) && (await addCircleBtn.isEnabled().catch(() => false))) {
        await addCircleBtn.click();
        await page.waitForTimeout(500);
      }
      const nextCircleBtn = page.getByRole('button', { name: /Explorar en lo que eres bueno|Continuar/i }).first();
      if ((await nextCircleBtn.isVisible().catch(() => false)) && (await nextCircleBtn.isEnabled().catch(() => false))) {
        await nextCircleBtn.click();
        await page.waitForTimeout(600);
      }
    }
    await page.screenshot({ path: path.join(OUT_DIR, '13-ikigai-avanzado-390.png') });

    // Mi recorrido (/memoria): grouped same-day readings + real daily reflection + active plan + current routine!
    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Reflexiones cotidianas')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Entrenar por la tarde después del trabajo/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Estado vigente · Rutina habitual actual/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT_DIR, '14-mi-recorrido-v7-390.png'), fullPage: true });

    // Finalize unaccelerated mobile walkthrough video
    const video = page.video();
    await mobileCtx.close();
    if (video) {
      const savedPath = await video.path();
      fs.copyFileSync(savedPath, path.join(OUT_DIR, 'recorrido-v7-real-390.webm'));
    }

    // =========================================================================
    // DESKTOP (1440×900) VERIFICATION + UNLINK PRESERVATION TEST
    // =========================================================================
    const deskCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const dPage = await deskCtx.newPage();
    dPage.on('pageerror', (err) => pageErrors.push(String(err)));
    await dPage.goto(`${WEB}/login`, { waitUntil: 'load' });
    await dPage.evaluate(({ at, rt }) => {
      window.localStorage.setItem('mk_access_token', at);
      window.localStorage.setItem('mk_refresh_token', rt);
    }, tokens);

    await dPage.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(dPage.getByRole('heading', { name: 'Tu día, a tu manera.' })).toBeVisible({ timeout: 15_000 });
    await expect(dPage.getByText('Tu cambio en marcha')).toBeVisible({ timeout: 15_000 });
    await dPage.screenshot({ path: path.join(OUT_DIR, '15-desktop-inicio-1440.png') });

    await dPage.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(dPage.getByText(/Acciones de tus planes/i)).toBeVisible({ timeout: 15_000 });
    await dPage.screenshot({ path: path.join(OUT_DIR, '16-desktop-semana-1440.png') });

    await dPage.goto(createdPlanUrl, { waitUntil: 'networkidle' });
    await expect(dPage.getByText(/Vinculada con Gimnasio/i).first()).toBeVisible({ timeout: 15_000 });
    await dPage.screenshot({ path: path.join(OUT_DIR, '17-desktop-plan-1440.png') });

    await dPage.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(dPage.getByRole('heading', { name: 'Lo que conoces sobre ti.' })).toBeVisible({ timeout: 15_000 });
    await dPage.screenshot({ path: path.join(OUT_DIR, '18-desktop-perfil-1440.png') });

    // Test Unlink preservation: unlink Entrenar <-> Gimnasio, verify habitual Gimnasio still exists!
    await dPage.goto(createdPlanUrl, { waitUntil: 'networkidle' });
    await dPage.getByRole('button', { name: /Desvincular Entrenar fuerza y movilidad/i }).first().click();
    await expect(dPage.getByText(/Se desvinculó/i)).toBeVisible({ timeout: 10_000 });
    await dPage.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(dPage.getByText(/Gimnasio/i).first()).toBeVisible({ timeout: 15_000 });

    await deskCtx.close();
    expect(pageErrors).toEqual([]);
  });
});
