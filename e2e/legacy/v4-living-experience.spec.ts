import { copyFileSync, mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const PASSWORD = 'LifeSlice2026!';
const OUT = 'artifacts/evidence/phase-v4-evidence';
const SHOTS = `${OUT}/shots`;

test.describe.configure({ mode: 'serial', timeout: 240_000 });

test('V4 Premium Living Experience: real /fundacion -> /panel -> /semana -> /explorar -> /proposito -> /planes -> /perfil with smooth video', async ({
  browser,
}) => {
  mkdirSync(SHOTS, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: `${OUT}/video-tmp`, size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  const video = page.video();

  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  const email = `v4.live.${Date.now()}@fixtures.mk.invalid`;

  // 1. Register real new member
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
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });

  // 2. Real V4 Fundación: Welcome -> Sleep -> Pick -> Smart Editors (with live motion!) -> Map -> Insight -> Review -> Done
  await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/01-fundacion-bienvenida-390.png` });

  await page.getByRole('button', { name: /Construir mi semana/ }).click();
  await expect(page.getByRole('heading', { name: /¿Cómo sueles dormir\?/ })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
  await expect(page.getByRole('heading', { name: /Tus horarios habituales/ })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/02-fundacion-descanso-390.png` });

  await page.getByRole('button', { name: /Guardar y continuar/ }).click();
  await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/ })).toBeVisible({ timeout: 15_000 });

  for (const label of ['Trabajo', 'Gimnasio', 'Comidas', 'Traslados']) {
    await page.getByRole('button', { name: new RegExp(`^${label}\\b`) }).first().click();
    await page.waitForTimeout(260);
  }
  await page.screenshot({ path: `${SHOTS}/03-fundacion-actividades-390.png` });

  await page.getByRole('button', { name: /Continuar con 4 actividades/ }).click();
  await page.waitForTimeout(450);

  // Configure Trabajo (explicitly choose Lunes a viernes + 09:00 to 18:00 — never pre-invented!)
  const fixedBtn = page.getByRole('button', { name: /Tengo un horario habitual|Horario habitual fijo|Horario fijo/ }).first();
  if (await fixedBtn.isVisible().catch(() => false)) {
    await fixedBtn.click();
    await page.waitForTimeout(350);
  }
  const lvPreset = page.getByRole('button', { name: 'Lunes a viernes' });
  if (await lvPreset.isVisible().catch(() => false)) await lvPreset.click();
  const startH = page.getByLabel('Empiezo, hora');
  if (await startH.isVisible().catch(() => false)) {
    await startH.selectOption('09');
    await page.getByLabel('Empiezo, minutos').selectOption('00');
    await page.getByLabel('Termino, hora').selectOption('18');
    await page.getByLabel('Termino, minutos').selectOption('00');
    await page.waitForTimeout(350);
  }
  await page.getByRole('button', { name: /Guardar y continuar/ }).click();
  await page.waitForTimeout(450);

  // Configure remaining queue (Gimnasio with live + stepper animation, Comidas, Traslados)
  for (let step = 0; step < 6; step += 1) {
    const mapBtn = page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ });
    if (await mapBtn.isVisible().catch(() => false)) break;

    const flexMode = page.getByRole('button', { name: /Prefiero indicar el tiempo total|Tiempo semanal aproximado|Solo duración semanal|Duración aproximada|Cada día/ }).first();
    if (await flexMode.isVisible().catch(() => false)) {
      await flexMode.click();
      await page.waitForTimeout(350);
    }

    const plusBtn = page.getByRole('button', { name: 'Más veces' });
    if (await plusBtn.isVisible().catch(() => false)) {
      await plusBtn.click();
      await page.waitForTimeout(380);
      await plusBtn.click();
      await page.waitForTimeout(480);
      await page.screenshot({ path: `${SHOTS}/04-fundacion-gimnasio-motion-390.png` });
      await page.getByRole('button', { name: 'Menos veces' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: 'Menos veces' }).click();
      await page.waitForTimeout(380);
    }

    const saveBtn = page.getByRole('button', { name: /Guardar y continuar/ });
    if (await saveBtn.isVisible().catch(() => false)) {
      if (await saveBtn.isDisabled().catch(() => false)) {
        const durPill = page.getByRole('button', { name: /^(1 h|30 min|45 min|5 h|6 h|1 h 30 min)$/ }).first();
        if (await durPill.isVisible().catch(() => false)) {
          await durPill.click();
          await page.waitForTimeout(250);
        }
        const dayBtn = page.getByRole('button', { name: 'Lunes a viernes' });
        if ((await saveBtn.isDisabled().catch(() => false)) && (await dayBtn.isVisible().catch(() => false))) {
          await dayBtn.click();
          await page.waitForTimeout(250);
        }
      }
      await saveBtn.click();
      await page.waitForTimeout(450);
    }
  }

  // Map -> Insight (interactive SegmentedDonut!)
  await expect(page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
  await expect(page.getByRole('heading', { name: /Una mirada a tus 168 horas/ })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/05-fundacion-analisis-donut-390.png` });

  // Review -> Confirm against real Postgres -> Final Reveal «Tu semana es el comienzo.»
  await page.getByRole('button', { name: /Revisar mi rutina/ }).click();
  await expect(page.getByRole('button', { name: /Confirmar esta rutina/ })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: /Confirmar esta rutina/ }).click();
  await expect(page.getByRole('heading', { name: /Tu semana es el comienzo/ })).toBeVisible({ timeout: 25_000 });
  await page.waitForTimeout(850);
  await page.screenshot({ path: `${SHOTS}/06-fundacion-finalizacion-390.png`, fullPage: true });

  // 3. Enter Real /panel (V4 Premium Inicio!)
  await page.getByRole('button', { name: /Entrar a Maximus Kratos/ }).click();
  await page.waitForURL(/\/(panel|semana)/, { timeout: 25_000 });
  if (!page.url().includes('/panel')) {
    await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  }
  await expect(page.getByRole('heading', { name: /Tu día en perspectiva/ })).toBeVisible({ timeout: 25_000 });
  await page.waitForTimeout(600);

  // Prepare the week directly from real /panel!
  const prepBtn = page.getByRole('button', { name: /Usar mi rutina/ });
  if (await prepBtn.isVisible().catch(() => false)) {
    await prepBtn.click();
    await expect(prepBtn).toHaveCount(0, { timeout: 20_000 });
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: `${SHOTS}/07-inicio-real-390-full.png`, fullPage: true });

  // 4. Real /semana + SessionEditor overlap warning
  await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/08-semana-real-390.png` });

  // Open a pending Gimnasio session and test overlap alert at 09:00 (collides with real Trabajo!)
  const gymRow = page.getByRole('button', { name: /Gimnasio/ }).first();
  if (await gymRow.isVisible().catch(() => false)) {
    await gymRow.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    const pickHour = dialog.getByRole('button', { name: 'Elegir hora' });
    if (await pickHour.isVisible().catch(() => false)) await pickHour.click();
    await dialog.getByRole('button', { name: '09:00' }).click();
    await page.waitForTimeout(450);
    await expect(dialog.getByText(/Coincide con otra actividad/)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `${SHOTS}/09-editor-solape-real-390.png` });
    await dialog.getByRole('button', { name: '20:00' }).click();
    await page.waitForTimeout(300);
    await dialog.getByRole('button', { name: 'Guardar horario' }).click();
    await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  }

  // 5. Real Integral MK Surfaces: /explorar (Mi vida & 4 ámbitos), /proposito (Mi dirección), /planes (Mis planes), /perfil (Perfil Maestro)
  await page.goto(`${WEB}/explorar`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Compréndete mejor/ })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/10-mi-vida-ambitos-390.png`, fullPage: true });

  await page.goto(`${WEB}/proposito`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /¿Qué quieres transformar\?/ })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/11-mi-direccion-390.png`, fullPage: true });

  await page.goto(`${WEB}/planes`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Construye cambios con propósito/ })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/12-mis-planes-390.png`, fullPage: true });

  await page.goto(`${WEB}/perfil`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/13-perfil-maestro-390.png` });

  // 6. Desktop 1440px captures of real /panel, /semana, /explorar
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${WEB}/panel`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Tu día en perspectiva/ })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/14-inicio-real-1440.png` });

  await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'load' });
  await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
  const gridBtn = page.getByRole('button', { name: 'Cuadrícula' });
  if (await gridBtn.isVisible().catch(() => false)) await gridBtn.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/15-semana-real-1440.png` });

  await page.goto(`${WEB}/explorar`, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: /Compréndete mejor/ })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${SHOTS}/16-mi-vida-1440.png` });

  expect(consoleErrors).toEqual([]);

  await page.close();
  if (video) {
    const src = await video.path();
    copyFileSync(src, `${OUT}/recorrido-v4-real.webm`);
  }
  await context.close();
});
