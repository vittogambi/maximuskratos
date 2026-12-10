import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3046';
const API = process.env.MK_BROWSER_API ?? 'http://127.0.0.1:4046';
test.skip(!BASE.includes(':3046'), 'M12.6 corre contra el candidato productivo aislado en el puerto 3046.');

const ROOT_OUT = 'tmp/mk-master/M12.6';
const SHOTS = `${ROOT_OUT}/capturas`;
const VIDEOS = `${ROOT_OUT}/videos`;

const VIEWPORTS: readonly { width: number; height: number; tag: string }[] = [
  { width: 320, height: 640, tag: '320x640' },
  { width: 360, height: 800, tag: '360x800' },
  { width: 390, height: 844, tag: '390x844' },
  { width: 430, height: 932, tag: '430x932' },
  { width: 768, height: 1024, tag: '768x1024' },
  { width: 1024, height: 768, tag: '1024x768' },
  { width: 1280, height: 800, tag: '1280x800' },
  { width: 1440, height: 900, tag: '1440x900' },
];

async function register(page: Page, prefix: string): Promise<string> {
  const email = `m121.${prefix}.${Date.now()}.${Math.floor(Math.random() * 10000)}@fixtures.mk.invalid`;
  await page.goto(`${BASE}/register`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill('M121bienvenida1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/bienvenida/, { timeout: 60_000 });
  return email;
}

async function verifyWelcomeChrome(page: Page, expectedScene: 1 | 2 | 3 | 4, contextLabel: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Horizontal overflow on ${contextLabel}: ${overflow.scrollWidth} > ${overflow.innerWidth}`,
  ).toBeLessThanOrEqual(overflow.innerWidth + 1);

  const segments = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('header ol li'));
    return items.map((li) => {
      const r = li.getBoundingClientRect();
      return {
        state: li.getAttribute('data-state'),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });
  });

  expect(segments.length, `Expected 4 progress segments on ${contextLabel}`).toBe(4);
  for (const seg of segments) {
    expect(seg.width, `Collapsed segment width on ${contextLabel}`).toBeGreaterThanOrEqual(14);
    expect(seg.height, `Collapsed segment height on ${contextLabel}`).toBeGreaterThanOrEqual(2);
  }
  expect(segments.filter((s) => s.state === 'current').length).toBe(1);
  expect(segments.filter((s) => s.state === 'done').length).toBe(expectedScene - 1);
  expect(segments.filter((s) => s.state === 'upcoming').length).toBe(4 - expectedScene);

  // Skip button visible & >= 44px touch target
  const skipBtn = page.getByRole('button', { name: 'Omitir introducción' });
  await expect(skipBtn).toBeVisible();
  const skipBox = await skipBtn.boundingBox();
  expect(skipBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  if (expectedScene > 1) {
    const backBtn = page.getByRole('button', { name: 'Atrás' });
    await expect(backBtn).toBeVisible();
    const backBox = await backBtn.boundingBox();
    expect(backBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

async function withVideoPage<T>(
  browser: import('@playwright/test').Browser,
  browserName: string,
  targetFilename: string,
  fn: (page: Page) => Promise<T>,
): Promise<T> {
  const file = browserName === 'webkit' ? `webkit-${targetFilename}` : targetFilename;
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: VIDEOS, size: { width: 1280, height: 800 } },
  });
  const page = await ctx.newPage();
  try {
    return await fn(page);
  } finally {
    const video = page.video();
    await ctx.close();
    if (video) {
      const src = await video.path();
      await copyFile(src, path.join(VIDEOS, file));
    }
  }
}

test.beforeAll(async () => {
  await mkdir(SHOTS, { recursive: true });
  await mkdir(VIDEOS, { recursive: true });
});

test.describe('M12.6 — Capturas estabilizadas, 8 viewports y accesibilidad', () => {
  test('4 escenas + Inicio vacío en los 8 viewports (Chromium y WebKit)', async ({ page, browserName }) => {
    test.setTimeout(180_000);
    await register(page, `matrix-${browserName}`);

    // Scene 1
    await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
    await page.waitForTimeout(1050);

    // Verify axe on 1280x800 first
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(200);
    await verifyWelcomeChrome(page, 1, `${browserName} scene 1 1280x800`);
    const axe1 = await new AxeBuilder({ page }).analyze();
    expect(axe1.violations, JSON.stringify(axe1.violations, null, 2)).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      await verifyWelcomeChrome(page, 1, `${browserName} scene 1 ${vp.tag}`);
      await page.screenshot({
        path: `${SHOTS}/${browserName}-01-identidad-${vp.tag}.png`,
        fullPage: true,
      });
    }

    // Scene 2
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
    await expect(page.getByRole('heading', { name: 'El cambio necesita estructura.' })).toBeVisible();
    await page.waitForTimeout(950);
    await verifyWelcomeChrome(page, 2, `${browserName} scene 2 1280x800`);

    // Check interactive phase switch + BottomSheet modal
    await page.getByRole('button', { name: 'Ejecuta', exact: true }).click();
    await page.getByRole('button', { name: 'Ver el método en acción' }).click();
    await expect(page.getByRole('heading', { name: 'El método en acción' })).toBeVisible();
    await page.waitForTimeout(280);
    if (browserName === 'chromium') {
      await page.screenshot({ path: `${SHOTS}/chromium-02-metodo-sheet-1280x800.png`, fullPage: false });
    }
    await page.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('heading', { name: 'El método en acción' })).toBeHidden();
    await expect(page.getByText('Comprende tu realidad.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Descubre', exact: true })).toHaveCount(0);
    await expect(page.getByText('Lleva tus decisiones a acciones concretas.')).toBeVisible();

    const axe2 = await new AxeBuilder({ page }).analyze();
    expect(axe2.violations, JSON.stringify(axe2.violations, null, 2)).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      await verifyWelcomeChrome(page, 2, `${browserName} scene 2 ${vp.tag}`);
      await page.screenshot({
        path: `${SHOTS}/${browserName}-02-metodo-${vp.tag}.png`,
        fullPage: true,
      });
    }

    // Scene 3
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Arquitectura del sentido.' })).toBeVisible();
    await page.waitForTimeout(750);
    await verifyWelcomeChrome(page, 3, `${browserName} scene 3 1280x800`);

    const axe3 = await new AxeBuilder({ page }).analyze();
    expect(axe3.violations, JSON.stringify(axe3.violations, null, 2)).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      await verifyWelcomeChrome(page, 3, `${browserName} scene 3 ${vp.tag}`);
      await page.screenshot({
        path: `${SHOTS}/${browserName}-03-integral-${vp.tag}.png`,
        fullPage: true,
      });
    }

    // Scene 4 (unselected -> keyboard select -> selected)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: '¿Qué quieres comenzar a construir?' })).toBeVisible();
    await page.waitForTimeout(350);

    // Must NOT preselect any option while state is empty
    const checkedCount = await page.locator('input[name="welcome-intent"]:checked').count();
    expect(checkedCount).toBe(0);
    await expect(page.getByRole('button', { name: 'Elige una opción para continuar' })).toBeDisabled();

    if (browserName === 'chromium') {
      await page.screenshot({ path: `${SHOTS}/chromium-04-eleccion-vacia-1280x800.png`, fullPage: true });
    }

    // Select via click & verify CTA turns active with exact destination label
    await page.getByText('Ordenar mi semana', { exact: true }).click();
    const activeCta = page.getByRole('button', { name: 'Ordenar mi semana' });
    await expect(activeCta).toBeEnabled();

    // Test keyboard arrow navigation changes radio + CTA label (focus radio explicitly for Safari/WebKit)
    await page.locator('input[name="welcome-intent"][value="organize"]').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('button', { name: 'Crear un plan' })).toBeEnabled();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('button', { name: 'Ordenar mi semana' })).toBeEnabled();

    for (const value of ['change', 'know', 'direction', 'organize'] as const) {
      await page.locator(`label:has(input[value="${value}"])`).click();
      await expect(page.locator('input[name="welcome-intent"]:checked')).toHaveCount(1);
      await expect(page.locator(`[data-selected="true"]`)).toHaveCount(1);
    }
    await expect(page.locator('input[value="organize"]')).toBeChecked();
    await expect(page.getByRole('button', { name: 'Ordenar mi semana' })).toBeEnabled();

    if (browserName === 'chromium') {
      const choices = [
        { value: 'organize', id: 'organizar' },
        { value: 'change', id: 'mejorar' },
        { value: 'know', id: 'conocerme' },
        { value: 'direction', id: 'direccion' },
      ] as const;
      for (const vp of [{ width: 1280, height: 800, tag: '1280x800' }, { width: 390, height: 844, tag: '390x844' }]) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const choice of choices) {
          await page.locator(`label:has(input[value="${choice.value}"])`).click();
          await page.screenshot({
            path: `${SHOTS}/chromium-04-eleccion-${choice.id}-${vp.tag}.png`,
            fullPage: false,
          });
        }
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByText('Ordenar mi semana', { exact: true }).click();
      await page.locator('input[name="welcome-intent"][value="change"]').focus();
      await page.screenshot({ path: `${SHOTS}/chromium-04-eleccion-foco-1280x800.png`, fullPage: false });
      await page.locator('input[name="welcome-intent"][value="organize"]').focus();
    }

    const axe4 = await new AxeBuilder({ page }).analyze();
    expect(axe4.violations, JSON.stringify(axe4.violations, null, 2)).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      await verifyWelcomeChrome(page, 4, `${browserName} scene 4 ${vp.tag}`);
      await page.screenshot({
        path: `${SHOTS}/${browserName}-04-eleccion-${vp.tag}.png`,
        fullPage: true,
      });
    }

    // Skip/explore into fresh Inicio and capture across all 8 viewports
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Explorar por mi cuenta' }).click();
    await page.waitForURL(/\/panel/, { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana.' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Explorar mi IKIGAI/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Definir mi dirección/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Conoce Maximus Kratos' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tus ámbitos' })).toHaveCount(0);

    const axeHome = await new AxeBuilder({ page }).analyze();
    expect(axeHome.violations, JSON.stringify(axeHome.violations, null, 2)).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      const ov = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
      }));
      expect(ov.sw, `Inicio overflow at ${vp.tag}`).toBeLessThanOrEqual(ov.iw + 1);
      await page.screenshot({
        path: `${SHOTS}/${browserName}-05-inicio-vacio-${vp.tag}.png`,
        fullPage: false,
      });
    }
  });

  test('reduced motion en móvil 390x844', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await register(page, `reduced-${browserName}`);
    await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
    // Immediate visibility without waiting for long animations
    const litOpacity = await page.evaluate(() => {
      const img = document.querySelector('img[src*="statue-beam-lit"]');
      return img ? Number(getComputedStyle(img).opacity) : 0;
    });
    expect(litOpacity).toBeCloseTo(1, 1);
    await verifyWelcomeChrome(page, 1, `${browserName} reduced 390x844`);
    await page.screenshot({ path: `${SHOTS}/${browserName}-01-identidad-390x844-reduced.png`, fullPage: true });
  });
});

test.describe('M12.6 — Videos y 4 caminos reales con retorno a Inicio (§12)', () => {
  test('Video 0: recorrido completo de la bienvenida (4 escenas + repaso)', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'Los videos principales se graban en Chromium.');
    test.setTimeout(90_000);
    await withVideoPage(browser, browserName, '00-bienvenida-completa.webm', async (page) => {
      await register(page, 'video-full');
      await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
      await page.waitForTimeout(1300);

      await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
      await expect(page.getByRole('heading', { name: 'El cambio necesita estructura.' })).toBeVisible();
      await page.waitForTimeout(1200);
      await page.getByRole('button', { name: 'Registra', exact: true }).click();
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: 'Ejecuta', exact: true }).click();
      await page.waitForTimeout(700);

      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByRole('heading', { name: 'Arquitectura del sentido.' })).toBeVisible();
      await page.waitForTimeout(1200);

      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByRole('heading', { name: '¿Qué quieres comenzar a construir?' })).toBeVisible();
      await page.waitForTimeout(500);
      await page.getByText('Ordenar mi semana', { exact: true }).click();
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: 'Explorar por mi cuenta' }).click();
      await page.waitForURL(/\/panel/, { timeout: 60_000 });
      await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana.' })).toBeVisible();
      await page.waitForTimeout(900);
    });
  });

  test('Camino A: Organizar mi semana -> organizar y confirmar -> retorno a Inicio', async ({ browser, browserName }) => {
    test.setTimeout(120_000);
    await withVideoPage(browser, browserName, '01-camino-organizar-semana.webm', async (page) => {
      await register(page, 'camino-a');
      await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByText('Ordenar mi semana', { exact: true }).click();
      await page.getByRole('button', { name: 'Ordenar mi semana' }).click();
      await page.waitForURL(/\/semana\/organizar/, { timeout: 60_000 });

      await expect(page.getByRole('button', { name: 'Añadir compromiso' })).toBeVisible({ timeout: 20_000 });
      await page.getByRole('button', { name: 'Añadir compromiso' }).click();
      await page.getByRole('button', { name: 'Guardar compromiso' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByText('Tareas y responsabilidades', { exact: true }).click();
      await page.getByLabel('Qué quieres conseguir').fill('Cerrar pendientes antes de las 19:00');
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Añadir acción' }).click();
      await page.getByLabel('¿Qué vas a hacer?').fill('Revisar prioridades del día');
      await page.getByLabel('¿Cuándo cuenta como hecha?').fill('Lista de 3 tareas elegidas');
      await page.getByText('Cada semana, varias veces').click();
      await page.getByRole('button', { name: 'Revisar y confirmar' }).click();
      await expect(page).toHaveURL(/paso=4/);
      await page.getByText('Mentalidad', { exact: true }).click();
      await page.getByRole('button', { name: 'Confirmar semana' }).click();
      await page.waitForURL(/\/semana$/, { timeout: 30_000 });

      await page.goto(`${BASE}/panel`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana.' })).toHaveCount(0);
      await expect(page.getByText(/Semana|Revisar prioridades del día|Hoy/i).first()).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/camino-a-inicio-organizado.png`, fullPage: true });
    });
  });

  test('Camino B: Mejorar algo concreto -> guardar borrador -> Inicio -> retomar sin duplicar', async ({ browser, browserName }) => {
    test.setTimeout(120_000);
    await withVideoPage(browser, browserName, '02-camino-mejorar-plan.webm', async (page) => {
      await register(page, 'camino-b');
      await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByText('Construir un cambio', { exact: true }).click();
      await page.getByRole('button', { name: 'Crear un plan' }).click();
      await page.waitForURL(/\/disenar/, { timeout: 60_000 });

      await page.getByRole('radio', { name: /Mentalidad/ }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.waitForURL(/territorio=MENTALIDAD/);
      const changeText = 'Cerrar el trabajo a las 19:00 tres tardes por semana';
      await page.getByLabel('El cambio que buscas').fill(changeText);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.waitForURL(/\/disenar\/[^/?]+\?paso=2/);
      const firstPlanId = page.url().match(/\/disenar\/([^/?#]+)/)?.[1];
      expect(firstPlanId).toBeTruthy();

      await page.goto(`${BASE}/panel`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana.' })).toHaveCount(0);
      const resumeLink = page.locator(`a[href*="/disenar/${firstPlanId}"]`).first();
      await expect(resumeLink).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/camino-b-inicio-borrador.png`, fullPage: true });

      await resumeLink.click();
      await page.waitForURL(new RegExp(`/disenar/${firstPlanId}`));
      const plansCount = await page.evaluate(async (api) => {
        const token = window.localStorage.getItem('mk_access_token');
        const res = await fetch(`${api}/api/v1/journey/dashboard`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        return (data.matrix ?? []).reduce((sum: number, r: { planCount?: number }) => sum + (r.planCount ?? 0), 0);
      }, API);
      expect(plansCount).toBe(1);
    });
  });

  test('Camino C: Conocerme mejor -> responder preguntas -> Inicio -> continuar desde el punto real', async ({ browser, browserName }) => {
    test.setTimeout(120_000);
    await withVideoPage(browser, browserName, '03-camino-conocerme-mejor.webm', async (page) => {
      await register(page, 'camino-c');
      await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByText('Conocerme mejor', { exact: true }).click();
      await page.getByRole('button', { name: 'Elegir un ámbito' }).click();
      await page.waitForURL(/\/explorar/, { timeout: 60_000 });
      await expect(page.getByRole('heading', { name: 'Elige un ámbito' })).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/camino-c-explorar.png`, fullPage: true });

      await page.getByRole('link', { name: /Mentalidad/ }).click();
      await page.waitForURL(/\/ambito\/MENTALIDAD/, { timeout: 30_000 });

      const beginTerritory = page.getByRole('button', { name: /Responder|Comenzar|Empezar|Explorar/ }).first();
      await expect(beginTerritory).toBeVisible({ timeout: 20_000 });
      await beginTerritory.click();

      // Module intro gate inside the questionnaire player ("Comenzar")
      const moduleBegin = page.getByRole('button', { name: /^Comenzar$/ }).first();
      if (await moduleBegin.isVisible({ timeout: 10_000 }).catch(() => false)) {
        await moduleBegin.click();
      }

      for (let i = 0; i < 2; i += 1) {
        const option = page.locator('input[type="radio"], button[role="radio"]').first();
        await expect(option).toBeVisible({ timeout: 20_000 });
        await option.click({ force: true });
        const nextBtn = page.getByRole('button', { name: /^(Siguiente|Continuar)$/ }).first();
        if (await nextBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await nextBtn.click();
        }
        await page.waitForTimeout(450);
      }

      // Exit via real UI ("Guardar y salir") and verify Inicio recognizes partial exploration
      const exitBtn = page.getByRole('button', { name: /Guardar y salir/ }).first();
      if (await exitBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
        await exitBtn.click();
      }
      const onPanel = page.waitForURL(/\/panel/, { timeout: 30_000 });
      await page.goto(`${BASE}/panel`, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
      await onPanel;
      await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana.' })).toHaveCount(0);
      const continueExploration = page.getByRole('link', { name: /Continuar en Mentalidad/ });
      await expect(continueExploration).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/camino-c-inicio-diagnostico-parcial.png`, fullPage: false });
      await continueExploration.click();
      await page.waitForURL(/\/ambito\/MENTALIDAD/, { timeout: 30_000 });
    });
  });

  test('Camino D: Encontrar mi dirección -> guardar dirección -> retorno a Inicio', async ({ browser, browserName }) => {
    test.setTimeout(120_000);
    await withVideoPage(browser, browserName, '04-camino-encontrar-direccion.webm', async (page) => {
      await register(page, 'camino-d');
      await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByText('Definir mi dirección', { exact: true }).click();
      await page.getByRole('button', { name: 'Ir a mi dirección' }).click();
      await page.waitForURL(/\/proposito/, { timeout: 60_000 });

      const clearDirectionBtn = page.getByRole('button', { name: /Tengo clara mi dirección|Escribir mi dirección/ }).first();
      await expect(clearDirectionBtn).toBeVisible({ timeout: 20_000 });
      await clearDirectionBtn.click();
      const myDirection = 'Construir foco sereno en mi trabajo para disfrutar las tardes con mi familia.';
      await page.locator('#direction-statement').fill(myDirection);
      const saveBtn = page.getByRole('button', { name: /Guardar mi (propósito|dirección)/ }).first();
      await saveBtn.click();
      await expect(page.getByText(/Guardamos tu (propósito|dirección)/)).toBeVisible({ timeout: 15_000 });

      await page.goto(`${BASE}/panel`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText(/Construir foco sereno en mi trabajo/)).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('link', { name: /Explorar mi IKIGAI/ })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/camino-d-inicio-direccion.png`, fullPage: true });
    });
  });
});

test.describe('M12.6 — Regresiones e integridad (§14)', () => {
  test('regresiones completas: cuenta antigua, recarga, logout, repaso, deep link, PATCH 500, cero entidades creadas y sw.js', async ({ page, browserName }) => {
    test.setTimeout(120_000);

    // 1. Register new account, advance to scene 3, reload -> stays on scene 3
    const email = await register(page, 'reg');
    await page.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
    await expect(page.getByRole('heading', { name: 'El cambio necesita estructura.' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Arquitectura del sentido.' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Arquitectura del sentido.' })).toBeVisible();

    // 2. Complete welcome via 'change' intent -> verify ZERO domain entities created & onboardingStep untouched
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByText('Construir un cambio', { exact: true }).click();
    await page.getByRole('button', { name: 'Crear un plan' }).click();
    await page.waitForURL(/\/disenar/, { timeout: 60_000 });

    const integrity = await page.evaluate(async (api) => {
      const token = window.localStorage.getItem('mk_access_token');
      const [meRes, dashRes, weekRes] = await Promise.all([
        fetch(`${api}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${api}/api/v1/journey/dashboard`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${api}/api/v1/week-plan/entry`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const me = await meRes.json();
      const dash = await dashRes.json();
      const week = await weekRes.json();
      return {
        welcome: me.welcome,
        onboardingStep: me.onboardingStep,
        planCount: (dash.matrix ?? []).reduce((s: number, r: { planCount?: number }) => s + (r.planCount ?? 0), 0),
        settledCount: (dash.matrix ?? []).reduce((s: number, r: { discover?: { settled?: number } }) => s + (r.discover?.settled ?? 0), 0),
        direction: dash.cycle?.directionStatement ?? null,
        weekDraft: Boolean(week.entry?.draftOpen),
        weekConfirmed: Boolean(week.entry?.currentWeekOrganized),
      };
    }, API);

    expect(integrity.welcome?.status).toBe('completed');
    expect(integrity.welcome?.intent).toBe('change');
    expect(integrity.planCount).toBe(0);
    expect(integrity.settledCount).toBe(0);
    expect(integrity.direction).toBeNull();
    expect(integrity.weekDraft).toBe(false);
    expect(integrity.weekConfirmed).toBe(false);

    // 3. Voluntary replay does NOT revert terminal status on skip
    await page.goto(`${BASE}/bienvenida?repaso=1`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
    await page.waitForURL(/\/panel/, { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Convierte un cambio en un plan.' })).toBeVisible();
    // El repaso no borra la intención guardada: Inicio sigue proponiendo el plan.
    await expect(page.getByRole('link', { name: 'Crear un plan' })).toBeVisible();

    // 4. Logout & re-login -> does NOT force welcome again
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.context().clearCookies();
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill('M121bienvenida1');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(/\/panel/, { timeout: 60_000 });
    await expect(page).not.toHaveURL(/\/bienvenida/);

    // 5. Switch to old seeded account -> never forced into welcome
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.context().clearCookies();
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill('demo.user1@maximus-kratos.local');
    await page.locator('input[type="password"]').fill('DemoUser123!');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(/\/panel/, { timeout: 60_000 });
    await expect(page).not.toHaveURL(/\/bienvenida/);

    // 6. Deep link /register?next=/cuenta does not force /bienvenida
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.context().clearCookies();
    const deepEmail = `m121.deep.${Date.now()}@fixtures.mk.invalid`;
    await page.goto(`${BASE}/register?next=${encodeURIComponent('/cuenta')}`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill(deepEmail);
    await page.locator('input[type="password"]').fill('M121bienvenida1');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.waitForURL(/\/cuenta/, { timeout: 60_000 });
    await expect(page.getByRole('link', { name: 'Conoce Maximus Kratos' })).toBeVisible();

    // 7. PATCH 500 fallback: skip still reaches /panel without redirect loop
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.context().clearCookies();
    await page.route('**/api/v1/auth/me/welcome', (route) => {
      if (route.request().method() === 'PATCH') {
        return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Simulated error' }) });
      }
      return route.continue();
    });
    await register(page, 'patch500');
    await page.getByRole('button', { name: 'Omitir introducción' }).click();
    await page.waitForURL(/\/panel/, { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana.' })).toBeVisible();
    await page.unroute('**/api/v1/auth/me/welcome');

    // 8. Verify sw.js contains zero private API/member caching (fetch strictly limited to /icons/)
    const swText = await readFile('apps/web/public/sw.js', 'utf8');
    expect(swText).toContain('NEVER caches authenticated HTML, /api/* responses');
    expect(swText).toContain("if (!url.pathname.startsWith('/icons/')) return;");
  });
});

test.describe('M12.6 — Benchmark frío y caliente (§16)', () => {
  test('medición reproducible frío vs caliente', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'El benchmark usa la emulación CDP de CPU y red, disponible en Chromium.');
    test.setTimeout(120_000);

    // Prepare a real user via API register (so we can measure real cold document navigation to /bienvenida)
    const email = `m121.bench.${Date.now()}@fixtures.mk.invalid`;
    const regRes = await fetch(`${API}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'M121bienvenida1' }),
    });
    expect(regRes.ok).toBe(true);
    const regData = await regRes.json() as { accessToken: string; user: { id: string } };

    // COLD context: brand new browser context (empty cache), inject accessToken before navigation
    const coldCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const coldPage = await coldCtx.newPage();
    await coldPage.addInitScript((token) => {
      window.localStorage.setItem('mk_access_token', token);
      (window as unknown as { __mkLcp?: number; __mkCls?: number }).__mkLcp = 0;
      (window as unknown as { __mkCls?: number }).__mkCls = 0;
      try {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) (window as unknown as { __mkLcp?: number }).__mkLcp = last.startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
            if (!entry.hadRecentInput) {
              (window as unknown as { __mkCls?: number }).__mkCls =
                ((window as unknown as { __mkCls?: number }).__mkCls ?? 0) + (entry.value ?? 0);
            }
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    }, regData.accessToken);

    let sessionResolvedAt = 0;
    coldPage.on('response', (res) => {
      if (res.url().includes('/api/v1/auth/me') && sessionResolvedAt === 0) {
        sessionResolvedAt = Date.now();
      }
    });

    const coldNavStart = Date.now();
    await coldPage.goto(`${BASE}/bienvenida`, { waitUntil: 'load' });
    await expect(coldPage.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
    const coldUsefulMs = Date.now() - coldNavStart;
    const coldSessionMs = sessionResolvedAt > 0 ? sessionResolvedAt - coldNavStart : coldUsefulMs;
    await coldPage.waitForTimeout(1050);

    const coldPerf = await coldPage.evaluate(() => {
      const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const jsBytes = resources
        .filter((r) => r.initiatorType === 'script' || r.name.endsWith('.js'))
        .reduce((acc, r) => acc + (r.transferSize || r.encodedBodySize || 0), 0);
      const imgBytes = resources
        .filter((r) => r.initiatorType === 'img' || /\.(webp|avif|png|svg|jpg)/.test(r.name))
        .reduce((acc, r) => acc + (r.transferSize || r.encodedBodySize || 0), 0);
      return {
        lcpMs: Math.round((window as unknown as { __mkLcp?: number }).__mkLcp ?? 0),
        cls: Number(((window as unknown as { __mkCls?: number }).__mkCls ?? 0).toFixed(4)),
        jsBytes,
        imgBytes,
      };
    });

    // Scene switch latency, selection response, navigation to first tool
    const tSceneStart = Date.now();
    await coldPage.getByRole('button', { name: 'Descubrir Maximus Kratos' }).click();
    await expect(coldPage.getByRole('heading', { name: 'El cambio necesita estructura.' })).toBeVisible();
    const sceneSwitchMs = Date.now() - tSceneStart;

    await coldPage.getByRole('button', { name: 'Continuar' }).click();
    await expect(coldPage.getByRole('heading', { name: 'Arquitectura del sentido.' })).toBeVisible();
    await coldPage.getByRole('button', { name: 'Continuar' }).click();
    await expect(coldPage.getByRole('heading', { name: '¿Qué quieres comenzar a construir?' })).toBeVisible();

    const tPickStart = Date.now();
    await coldPage.getByText('Ordenar mi semana', { exact: true }).click();
    await expect(coldPage.getByRole('button', { name: 'Ordenar mi semana' })).toBeEnabled();
    const selectionResponseMs = Date.now() - tPickStart;

    const tToolStart = Date.now();
    await coldPage.getByRole('button', { name: 'Ordenar mi semana' }).click();
    await coldPage.waitForURL(/\/semana\/organizar/, { timeout: 60_000 });
    await expect(coldPage.getByRole('heading', { name: /semana/i }).first()).toBeVisible();
    const navToFirstToolMs = Date.now() - tToolStart;

    // WARM reload inside same context (HTTP cache primed)
    let warmSessionAt = 0;
    coldPage.on('response', (res) => {
      if (res.url().includes('/api/v1/auth/me') && warmSessionAt === 0) {
        warmSessionAt = Date.now();
      }
    });
    const warmStart = Date.now();
    await coldPage.goto(`${BASE}/bienvenida?repaso=1`, { waitUntil: 'load' });
    await expect(coldPage.getByRole('heading', { name: /Gobierna tu vida/ })).toBeVisible();
    const warmUsefulMs = Date.now() - warmStart;
    const warmSessionMs = warmSessionAt > 0 ? warmSessionAt - warmStart : warmUsefulMs;
    await coldPage.waitForTimeout(400);
    const warmPerf = await coldPage.evaluate(() => ({
      lcpMs: Math.round((window as unknown as { __mkLcp?: number }).__mkLcp ?? 0),
      cls: Number(((window as unknown as { __mkCls?: number }).__mkCls ?? 0).toFixed(4)),
    }));

    await coldCtx.close();

    const benchmark = {
      measuredAt: new Date().toISOString(),
      target: BASE,
      api: API,
      environment: 'Local isolated production build (.next-m124 + dist-m124) on Chromium 1280x800 (not physical device)',
      coldNavigation: {
        sessionResolveMs: coldSessionMs,
        usefulContentMs: coldUsefulMs,
        navigationLcpMs: coldPerf.lcpMs,
        cls: coldPerf.cls,
        jsTransferBytes: coldPerf.jsBytes,
        imageTransferBytes: coldPerf.imgBytes,
      },
      warmNavigation: {
        sessionResolveMs: warmSessionMs,
        usefulContentMs: warmUsefulMs,
        navigationLcpMs: warmPerf.lcpMs,
        cls: warmPerf.cls,
      },
      interactions: {
        sceneSwitchMs,
        selectionResponseMs,
        navToFirstToolMs,
      },
    };

    await writeFile(`${ROOT_OUT}/benchmark.json`, JSON.stringify(benchmark, null, 2));
    expect(coldPerf.cls).toBeLessThan(0.1);
  });
});
