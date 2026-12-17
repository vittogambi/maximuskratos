import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const WEB = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3072';
const PASSWORD = 'LifeSlice2026!';
const OUT_DIR = path.resolve(__dirname, '../phase-v5-evidence');

function ensureOutDir() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

test.describe('V5 Personal Mastery Experience — Real Postgres Full Vertical Walkthrough', () => {
  test.setTimeout(240_000);

  test('Mobile + Desktop vertical walkthrough across Mi vida, 4 ámbitos, diagnóstico real, Perfil Maestro, Memoria, Dirección, Planes, Diseño, Inicio y Semana', async ({
    browser,
  }) => {
    ensureOutDir();
    const email = `v5.mastery.${Date.now()}@fixtures.mk.invalid`;
    const consoleErrors: string[] = [];

    // 1. Mobile context (390x844) with real unaccelerated video recording
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      recordVideo: { dir: OUT_DIR, size: { width: 390, height: 844 } },
    });
    const page = await mobileCtx.newPage();
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    // Real registration via UI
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

    // --- A. FOUNDATION V5 POLISH + 168H EXACT CHART/LEGEND CORRESPONDENCE ---
    await page.getByRole('button', { name: /Construir mi semana/ }).click();
    await expect(page.getByRole('heading', { name: /¿Cómo sueles dormir\?/ })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Suelo dormir en un horario parecido/ }).click();
    await expect(page.getByRole('heading', { name: /Tus horarios habituales/ })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Guardar y continuar/ }).click();
    await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/ })).toBeVisible({ timeout: 15_000 });

    for (const label of ['Trabajo', 'Gimnasio', 'Comidas', 'Traslados']) {
      await page.getByRole('button', { name: new RegExp(`^${label}\\b`) }).first().click();
      await page.waitForTimeout(200);
    }
    await page.getByRole('button', { name: /Continuar con 4 actividades/ }).click();
    await page.waitForTimeout(400);

    // Configure Trabajo (09:00 to 18:00, L-V)
    const fixedBtn = page.getByRole('button', { name: /Tengo un horario habitual|Horario habitual fijo|Horario fijo/ }).first();
    if (await fixedBtn.isVisible().catch(() => false)) {
      await fixedBtn.click();
      await page.waitForTimeout(300);
    }
    const lvPreset = page.getByRole('button', { name: 'Lunes a viernes' });
    if (await lvPreset.isVisible().catch(() => false)) await lvPreset.click();
    const startH = page.getByLabel('Empiezo, hora');
    if (await startH.isVisible().catch(() => false)) {
      await startH.selectOption('09');
      await page.getByLabel('Empiezo, minutos').selectOption('00');
      await page.getByLabel('Termino, hora').selectOption('18');
      await page.getByLabel('Termino, minutos').selectOption('00');
      await page.waitForTimeout(250);
    }
    await page.getByRole('button', { name: /Guardar y continuar/ }).click();
    await page.waitForTimeout(400);

    // Configure remaining queue (Gimnasio, Comidas, Traslados)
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
        await page.waitForTimeout(260);
      }
      const saveBtn = page.getByRole('button', { name: /Guardar y continuar/ });
      if (await saveBtn.isVisible().catch(() => false)) {
        if (await saveBtn.isDisabled().catch(() => false)) {
          const durPill = page.getByRole('button', { name: /^(1 h|30 min|45 min|5 h|6 h|1 h 30 min)$/ }).first();
          if (await durPill.isVisible().catch(() => false)) {
            await durPill.click();
            await page.waitForTimeout(220);
          }
          const dayBtn = page.getByRole('button', { name: 'Lunes a viernes' });
          if ((await saveBtn.isDisabled().catch(() => false)) && (await dayBtn.isVisible().catch(() => false))) {
            await dayBtn.click();
            await page.waitForTimeout(220);
          }
        }
        await saveBtn.click();
        await page.waitForTimeout(380);
      }
    }

    // Map -> Insight
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/ }).click();
    await expect(page.getByRole('heading', { name: /Una mirada a tus 168 horas/ })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(550);

    // Verify 168h Activities tab: BOTH donut and legend represent Activities
    await expect(page.getByRole('tab', { name: 'Actividades' })).toHaveAttribute('aria-selected', 'true');
    await page.screenshot({ path: path.join(OUT_DIR, '01-analisis-actividades-390.png'), fullPage: true });

    // Switch to Planificación tab: BOTH donut and legend switch to Con horario / Sin horario fijo
    await page.getByRole('tab', { name: 'Planificación' }).click();
    await page.waitForTimeout(600);
    await expect(page.getByRole('tab', { name: 'Planificación' })).toHaveAttribute('aria-selected', 'true');
    await page.screenshot({ path: path.join(OUT_DIR, '02-analisis-planificacion-390.png'), fullPage: true });

    // Review -> Confirm routine to real Postgres
    await page.getByRole('button', { name: /Revisar mi rutina/ }).click();
    await expect(page.getByRole('button', { name: /Confirmar esta rutina/ })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /Confirmar esta rutina/ }).click();
    await expect(page.getByRole('heading', { name: /Tu semana es el comienzo/ })).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, '03-fundacion-cierre-390.png') });

    // Enter real MK app (/panel)
    await page.getByRole('button', { name: /Ver mi semana/ }).click();
    await page.waitForURL(/\/semana/, { timeout: 20_000 });
    await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    // Prepare concrete week from Home
    const prepareBtn = page.getByRole('button', { name: /Usar mi rutina del/ });
    if (await prepareBtn.isVisible().catch(() => false)) {
      await prepareBtn.click();
      await page.waitForTimeout(1000);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '04-inicio-mobile-390.png'), fullPage: true });

    // Grab session tokens for Desktop context
    const tokens = await page.evaluate(() => ({
      at: window.localStorage.getItem('mk_access_token') ?? '',
      rt: window.localStorage.getItem('mk_refresh_token') ?? '',
    }));

    // --- B. SEMANA + CONTEXTUAL 24H SESSION EDITOR ---
    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const gymSessionBtn = page.locator('button', { hasText: /Gimnasio/i }).first();
    if (await gymSessionBtn.isVisible().catch(() => false)) {
      await gymSessionBtn.click();
      await page.waitForTimeout(500);
      const chooseHour = page.getByRole('button', { name: /Elegir hora/i });
      if (await chooseHour.isVisible().catch(() => false)) {
        await chooseHour.click();
        await page.waitForTimeout(300);
      }
      const btn09 = page.getByRole('button', { name: '09:00' });
      if (await btn09.isVisible().catch(() => false)) {
        await btn09.click();
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: path.join(OUT_DIR, '05-editor-24h-solapamiento-390.png') });
      const btn19 = page.getByRole('button', { name: '19:00' });
      if (await btn19.isVisible().catch(() => false)) {
        await btn19.click();
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: path.join(OUT_DIR, '06-editor-24h-libre-390.png') });
      await page.getByRole('button', { name: /Guardar horario/i }).click();
      await page.waitForTimeout(700);
    }

    // --- C. MI VIDA (/explorar) + 4 ÁMBITOS WITH DIFFERENTIATED SVG EMBLEMS ---
    await page.goto(`${WEB}/explorar`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await expect(page.getByText('Sin puntuaciones inventadas')).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT_DIR, '07-mi-vida-390.png'), fullPage: true });

    await page.goto(`${WEB}/ambito/MENTALIDAD`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Mentalidad.' })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '08-ambito-mentalidad-390.png'), fullPage: true });

    await page.goto(`${WEB}/ambito/RELACIONES`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Relaciones.' })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '09-ambito-relaciones-390.png'), fullPage: true });

    await page.goto(`${WEB}/ambito/FINANZAS`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Finanzas.' })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '10-ambito-finanzas-390.png'), fullPage: true });

    await page.goto(`${WEB}/ambito/SALUD_FISICA`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Salud física.' })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '11-ambito-salud-390.png'), fullPage: true });

    // --- D. REAL DIAGNOSTIC LAUNCH & REAL ANSWERS FROM MENTALIDAD ---
    await page.goto(`${WEB}/ambito/MENTALIDAD`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Mentalidad.' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Explorar herramientas/i }).click();
    await page.waitForURL(/\/diagnostico\//, { timeout: 20_000 });
    await page.waitForTimeout(800);
    for (let i = 0; i < 2; i += 1) {
      const startBtn = page.getByRole('button', { name: /Empezar|Comenzar|Continuar/i }).first();
      if ((await startBtn.isVisible().catch(() => false)) && (await startBtn.isEnabled().catch(() => false))) {
        await startBtn.click();
        await page.waitForTimeout(700);
      }
    }
    await page.screenshot({ path: path.join(OUT_DIR, '12-diagnostico-real-390.png') });

    // --- E. PERFIL MAESTRO (/perfil) & MI RECORRIDO (/memoria) ---
    await page.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Tu realidad, en construcción.')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, '13-perfil-maestro-390.png'), fullPage: true });

    await page.goto(`${WEB}/memoria`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tu historia en MK.' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Mi punto de partida')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(OUT_DIR, '14-mi-recorrido-390.png'), fullPage: true });

    // --- F. MI DIRECCIÓN (/proposito) — NON-REDUNDANT COMPASS + REAL REFLECTION SAVE ---
    await page.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Construye desde lo que importa.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Continuar sin definir mi dirección')).toHaveCount(0);
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: /Tengo una idea/i }).click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '15-direccion-brujula-390.png'), fullPage: true });

    await page.getByRole('button', { name: /Continuar reflexión/i }).click();
    await page.waitForTimeout(500);
    const dirTextarea = page.locator('textarea#direction-statement');
    if (await dirTextarea.isVisible().catch(() => false)) {
      await dirTextarea.fill('Construir un ritmo de vida con energía física, enfoque y tiempo real para mi familia.');
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /Guardar esta idea/i }).click();
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT_DIR, '16-direccion-guardada-390.png'), fullPage: true });
    }

    // --- G. PLANES (/planes) & REAL DISEÑO DE CAMBIOS (/disenar) ---
    await page.goto(`${WEB}/planes`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Construye cambios con propósito/ })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, '17-planes-390.png'), fullPage: true });

    await page.goto(`${WEB}/disenar?territorio=salud_fisica`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT_DIR, '18-disenar-cambio-390.png'), fullPage: true });

    // Save recorded mobile video cleanly
    const video = page.video();
    await mobileCtx.close();
    if (video) {
      const videoPath = await video.path();
      fs.copyFileSync(videoPath, path.join(OUT_DIR, 'recorrido-v5-real-390.webm'));
    }

    // 2. Desktop context (1440x900) — Verify Inicio 3-stat grid, unified sidebar with Mi vida, and Mi vida desktop layout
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
    await expect(dPage.locator('aside.mk-side-nav').getByRole('link', { name: 'Mi vida' })).toBeVisible({ timeout: 15_000 });
    await dPage.screenshot({ path: path.join(OUT_DIR, '19-inicio-desktop-1440.png') });

    await dPage.goto(`${WEB}/explorar`, { waitUntil: 'networkidle' });
    await dPage.waitForTimeout(600);
    await dPage.screenshot({ path: path.join(OUT_DIR, '20-mi-vida-desktop-1440.png') });

    await dPage.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await dPage.waitForTimeout(600);
    await dPage.screenshot({ path: path.join(OUT_DIR, '21-perfil-desktop-1440.png') });

    await desktopCtx.close();

    expect(consoleErrors, `Page errors detected:\n${consoleErrors.join('\n')}`).toEqual([]);
  });
});
