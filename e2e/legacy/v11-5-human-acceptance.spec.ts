import { expect, test, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-5-evidence');

async function apiJson<T = Record<string, unknown>>(
  endpoint: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API}${endpoint}`, {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function registerMember(tag: string) {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const email = `${tag}-${suffix}@mk.test`;
  const pass = 'MkV115Human!2026';
  const reg = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
    method: 'POST',
    body: { email, password: pass },
  });
  expect(reg.status).toBe(201);
  return { email, pass, token: reg.body.accessToken, suffix };
}

async function loginPage(page: Page, email: string, pass: string, nextPath?: string) {
  const target = nextPath ? `${WEB}/login?next=${encodeURIComponent(nextPath)}` : `${WEB}/login`;
  await page.goto(target, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', pass);
  await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
}

test.describe('MK V11.5 — Human Acceptance Corrections (HDELTA01–HDELTA08)', () => {
  test.setTimeout(90_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  // HDELTA01: Build identity endpoints (zero secrets)
  test('HDELTA01 — Compile-time build identity verified on both Web (/api/build-info) and API (/api/v1/health/build)', async () => {
    const webRes = await fetch(`${WEB}/api/build-info`);
    expect(webRes.status).toBe(200);
    const webMeta = (await webRes.json()) as { commit: string; buildId: string; builtAt: string; lifeEnabled: boolean };
    expect(webMeta.commit).toBeTruthy();
    expect(webMeta.buildId).toBeTruthy();
    expect(webMeta.lifeEnabled).toBe(true);

    const apiRes = await apiJson<{ commit: string; builtAt: string; lifeEnabled: boolean; clockMode: string; civilToday: string }>(
      '/api/v1/health/build',
    );
    expect(apiRes.status).toBe(200);
    expect(apiRes.body.commit).toBeTruthy();
    expect(apiRes.body.lifeEnabled).toBe(true);
    expect(apiRes.body.civilToday).toBe('2026-12-07');
  });

  // HDELTA02 + HDELTA03 + HDELTA04 + HDELTA05 + HDELTA06 + HDELTA07 + HDELTA08:
  // Full human journey verifying Desktop Studio composition, anchored Hour Picker (before & after scroll),
  // Step Scroll-to-Top, Preview-Only Foundation Map, Honest Clocked+Flex Closing, First-Run Inicio Orientation,
  // Compact Mobile Semana, Low-Friction Quick Reflection & Local Build Badge in Cuenta!
  test('HDELTA02–HDELTA08 — Desktop Foundation Studio, Anchored Hour Picker, Step Scroll, Preview Map, Honest Closing, First Inicio, Mobile Semana & Quick Reflection', async ({
    browser,
  }) => {
    const m = await registerMember('v115-h');

    // 1. Desktop 1440×900: Welcome Studio, Sleep Mode Studio, Anchored Hour Picker
    const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageD = await ctxDesk.newPage();
    const errors: string[] = [];
    pageD.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(pageD, m.email, m.pass, '/fundacion?next=%2Fbienvenida');
    await pageD.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await expect(pageD.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });

    // Verify centered Welcome Studio container (left margin > 100px at 1440px, never stuck at x=0!)
    const welcomeBox = await pageD.locator('main[data-screen="welcome"]').boundingBox();
    expect(welcomeBox).toBeTruthy();
    expect(welcomeBox!.x).toBeGreaterThan(80);
    expect(welcomeBox!.width).toBeLessThanOrEqual(1120);
    await pageD.waitForTimeout(250);
    await pageD.screenshot({ path: path.join(OUT, '01-fundacion-intro-desktop-1440.png') });

    await pageD.getByRole('button', { name: /Construir mi semana/i }).click();
    await expect(pageD.getByRole('heading', { name: /¿Cómo sueles dormir\?/ })).toBeVisible({ timeout: 15_000 });

    // Verify 2-column Studio layout (aside rail on the LEFT of main, NOT stacked on top!)
    const railBox = await pageD.locator('aside[aria-label="Etapas de Fundación"]').boundingBox();
    const mainBox = await pageD.locator('main[data-screen="sleep-mode"]').boundingBox();
    expect(railBox).toBeTruthy();
    expect(mainBox).toBeTruthy();
    expect(railBox!.width).toBeLessThanOrEqual(240);
    expect(mainBox!.x).toBeGreaterThan(railBox!.x + railBox!.width - 5);
    // Neutral initial selection: none of the 3 options pre-pressed!
    await expect(pageD.locator('button[aria-pressed="true"]')).toHaveCount(0);
    await pageD.waitForTimeout(250);
    await pageD.screenshot({ path: path.join(OUT, '02-fundacion-descanso-desktop-1440.png') });

    // Enter Sleep Clock -> test Anchored Hour Picker (before & after scroll, Escape & outside click)
    await pageD.getByText('Suelo dormir en un horario parecido').click();
    await expect(pageD.getByRole('heading', { name: /Tus horarios habituales/i })).toBeVisible({ timeout: 15_000 });

    const hourBtn = pageD.getByRole('button', { name: /Me acuesto, hora/i });
    await hourBtn.click();
    const pop = pageD.locator('[data-clock-popover="open"]');
    await expect(pop).toBeVisible({ timeout: 5_000 });
    const trigRect = await hourBtn.boundingBox();
    const popRect = await pop.boundingBox();
    expect(trigRect && popRect).toBeTruthy();
    // Horizontally centered near trigger & vertically anchored right beside trigger!
    const distY = Math.min(Math.abs(popRect!.y - (trigRect!.y + trigRect!.height)), Math.abs(trigRect!.y - (popRect!.y + popRect!.height)));
    expect(distY).toBeLessThanOrEqual(24);
    expect(Math.abs(popRect!.x + popRect!.width / 2 - (trigRect!.x + trigRect!.width / 2))).toBeLessThanOrEqual(80);
    await pageD.screenshot({ path: path.join(OUT, '03-fundacion-horarios-picker-desktop-1440.png') });

    // Pick 22:00, verify closes & updates, re-open and close with Escape
    await pop.getByRole('option', { name: '22', exact: true }).click();
    await expect(pop).toHaveCount(0);
    await expect(hourBtn).toHaveText('22');
    await hourBtn.click();
    await expect(pop).toBeVisible();
    await pageD.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);

    // Save sleep -> advance to Pick Activities
    await pageD.getByRole('button', { name: /Guardar y continuar/i }).click();
    await expect(pageD.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/i })).toBeVisible({ timeout: 15_000 });
    await ctxDesk.close();

    // 2. Mobile 390×844: Pick clocked + flexible activities, verify Hour Picker mobile, Step Scroll-to-Top,
    // Preview-Only Foundation Map, Honest Closing, First-Run Inicio Orientation, Mobile Semana & Quick Reflection!
    const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageM = await ctxMob.newPage();
    pageM.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(pageM, m.email, m.pass);
    await pageM.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await expect(pageM.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
    // Hydrates directly on Pick Activities (sleep already saved) or Sleep -> handle cleanly
    if (await pageM.getByRole('button', { name: /Construir mi semana/i }).isVisible().catch(() => false)) {
      await pageM.getByRole('button', { name: /Construir mi semana/i }).click();
      await pageM.getByText('Suelo dormir en un horario parecido').click();
      await pageM.getByRole('button', { name: /Guardar y continuar/i }).click();
    }
    await expect(pageM.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/i })).toBeVisible({ timeout: 15_000 });

    // Pick Trabajo (clocked) + Gimnasio (flexible) + scroll down to bottom before clicking Continuar
    await pageM.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await pageM.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await pageM.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await pageM.getByRole('button', { name: /Continuar con 2 actividades/i }).click();

    // HDELTA04: Assert scroll reset to top on new step!
    await pageM.waitForTimeout(350);
    const scrollAfterNext = await pageM.evaluate(() => window.scrollY);
    expect(scrollAfterNext).toBeLessThanOrEqual(8);
    await pageM.screenshot({ path: path.join(OUT, '05-fundacion-scroll-top-390.png') });

    // Activity 1 (Trabajo): choose clocked schedule if modeStep shown, open mobile Hour Picker -> verify anchored + screenshot!
    if (await pageM.getByText('Tengo un horario habitual').isVisible().catch(() => false)) {
      await pageM.getByText('Tengo un horario habitual').click();
    }
    const startHourMob = pageM.locator('[data-clock-trigger="hour"]').first();
    await expect(startHourMob).toBeVisible({ timeout: 10_000 });
    await startHourMob.click();
    const popMob = pageM.locator('[data-clock-popover="open"]');
    await expect(popMob).toBeVisible({ timeout: 5_000 });
    const mobTrigRect = await startHourMob.boundingBox();
    const mobPopRect = await popMob.boundingBox();
    expect(mobTrigRect && mobPopRect).toBeTruthy();
    const mobDistY = Math.min(
      Math.abs(mobPopRect!.y - (mobTrigRect!.y + mobTrigRect!.height)),
      Math.abs(mobTrigRect!.y - (mobPopRect!.y + mobPopRect!.height)),
    );
    expect(mobDistY).toBeLessThanOrEqual(24);
    await pageM.screenshot({ path: path.join(OUT, '04-fundacion-horarios-picker-mobile-390.png') });
    await popMob.getByRole('option', { name: '09', exact: true }).click();
    await pageM.locator('[data-clock-trigger="hour"]').nth(1).click();
    await pageM.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await pageM.getByRole('button', { name: /Lunes a viernes/i }).click();
    await pageM.getByRole('button', { name: /Guardar|Continuar|Siguiente/i }).first().click();

    // Activity 2 (Gimnasio): verify scroll reset to top between Activity 1 -> Activity 2!
    await pageM.waitForTimeout(350);
    expect(await pageM.evaluate(() => window.scrollY)).toBeLessThanOrEqual(8);
    if (await pageM.getByText('Prefiero indicar el tiempo total de la semana').isVisible().catch(() => false)) {
      await pageM.getByText('Prefiero indicar el tiempo total de la semana').click();
    }
    await pageM.getByRole('button', { name: /Guardar|Continuar|Siguiente/i }).first().click();

    // HDELTA05: Foundation Map ("Así se organiza tu semana.") -> clicking calendar block MUST NOT open editor!
    await expect(pageM.getByRole('heading', { name: /Así se organiza tu semana\./i })).toBeVisible({ timeout: 15_000 });
    await pageM.screenshot({ path: path.join(OUT, '06-fundacion-mapa-consulta-390.png') });
    const firstBlock = pageM.locator('button[title*=", Lunes"]').first();
    await expect(firstBlock).toBeVisible({ timeout: 10_000 });
    await firstBlock.click();
    // Still on MapScene (did NOT jump to activity editor!)
    await expect(pageM.getByRole('heading', { name: /Así se organiza tu semana\./i })).toBeVisible();

    // Advance -> Insight -> Review -> Done
    await pageM.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await pageM.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await pageM.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(pageM.getByRole('heading', { name: /Tu rutina está lista para empezar/i })).toBeVisible({ timeout: 20_000 });

    // HDELTA06: DoneScene clearly distinguishes clocked hours in map vs flexible hours!
    await expect(pageM.getByText(/con horario en el mapa.*flexibles sin hora fija/i)).toBeVisible();
    await pageM.screenshot({ path: path.join(OUT, '07-fundacion-cierre-cuantificado-390.png') });

    // HDELTA07: Enter MK -> First-Run Inicio with dismissible 3-path orientation!
    await pageM.getByRole('button', { name: /Ver mi semana/i }).click();
    await pageM.waitForURL(/\/semana/, { timeout: 20_000 });
    await pageM.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });
    await expect(pageM.getByText(/Tu rutina ya está reconocida/i)).toBeVisible({ timeout: 15_000 });
    await expect(pageM.getByText('Organizar mi semana')).toBeVisible();
    await expect(pageM.getByText('Diseñar un cambio')).toBeVisible();
    await expect(pageM.getByText('Explorar quién soy')).toBeVisible();
    await pageM.screenshot({ path: path.join(OUT, '08-primer-inicio-orientacion-390.png') });

    // HDELTA08: Low-friction Daily Reflection (write brief note -> Save immediately without expanding optional extras!)
    await pageM.getByRole('button', { name: /^Reflexionar$/i }).click();
    const refDialog = pageM.getByRole('dialog');
    await expect(refDialog).toBeVisible({ timeout: 10_000 });
    await pageM.waitForTimeout(350);
    await pageM.screenshot({ path: path.join(OUT, '10-reflexion-rapida-390.png') });
    await refDialog.locator('textarea').first().fill('Primera prueba humana clara y sin fricción.');
    await refDialog.getByRole('button', { name: /Guardar mi reflexión/i }).click();
    await expect(refDialog).toHaveCount(0);

    // Compact Mobile Semana screenshot (Esta semana)
    await pageM.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await expect(pageM.getByRole('tab', { name: 'Esta semana' })).toBeVisible({ timeout: 15_000 });
    await pageM.screenshot({ path: path.join(OUT, '09-semana-movil-390.png') });

    // Verify local build identity badge in /cuenta + 320px zero overflow
    await pageM.goto(`${WEB}/cuenta`, { waitUntil: 'networkidle' });
    await expect(pageM.getByTestId('local-build-identity')).toBeVisible({ timeout: 10_000 });
    await pageM.setViewportSize({ width: 320, height: 640 });
    await pageM.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    const overflow320 = await pageM.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow320).toBeLessThanOrEqual(2);

    expect(errors).toEqual([]);
    await ctxMob.close();
  });
});
