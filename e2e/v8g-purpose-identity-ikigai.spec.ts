import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v8g-evidence');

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

test.describe('MK V8-G — Purpose, Identity, Living IKIGAI & Personal Synthesis (Real Postgres)', () => {
  test.setTimeout(300_000);

  test('Full vertical acceptance: G0 fixes, G1 Direction, G2 Purpose Studio (2 components + read-first + re-edit), G3 full IKIGAI to persisted synthesis + reload, G4 Synthesis Context, G5 Design bridge, G6 Profile & Memory', async ({
    browser,
  }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const suffix = Date.now().toString(36);
    const pass = 'MkV8gTestPass!2026';
    const email = `v8g-${suffix}@mk.test`;

    const reg = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email, password: pass },
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken;

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // ─── 1. Login & complete Foundation (irregular rest + 2 unquantified activities) ───
    await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', pass);
    await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await page.waitForURL(/\/fundacion/, { timeout: 20_000 });

    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
    await page.getByText('Mi descanso es irregular').click();
    await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page.getByRole('button', { name: /continuar|siguiente/i }).first().click();
    for (let i = 0; i < 2; i += 1) {
      const btn = page.getByRole('button', { name: /Sin horario ni duración por ahora/i });
      await btn.waitFor({ state: 'visible', timeout: 10_000 });
      await btn.click();
    }
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });

    // Save a real daily reflection for G4 synthesis context & G0.2 Vivida verification
    await apiJson('/api/v1/life/reflections', {
      method: 'POST',
      token,
      body: {
        day: '2026-12-07',
        feeling: 'GOOD',
        note: 'Entrenar por la tarde me ayuda a despejarme y llegar con calma a casa.',
        linkedTerritory: 'SALUD_FISICA',
      },
    });

    // ─── 2. G0 verification: Home single representation, Vivida clean dates, Territory active nav ───
    await page.goto(`${WEB}/panel`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Lo que forma parte de tu vida')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /^Registrar (Trabajo|Trabajar)/i }).first().click();
    await expect(page.getByRole('button', { name: /Guardar lo que hice/i })).toBeVisible({ timeout: 8_000 });
    await page.getByRole('button', { name: /Guardar lo que hice/i }).click();
    await expect(page.getByRole('button', { name: /Guardar lo que hice/i })).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText('Registrada hoy').first()).toBeVisible({ timeout: 10_000 });
    // G0.1: Trabajo appears ONCE (not duplicated in Tu día habitual + Lo que forma parte de tu vida)
    await expect(page.getByText('Tu día habitual')).toHaveCount(0);

    await page.goto(`${WEB}/semana?vista=reloj`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Vivida' }).click();
    await expect(page.getByText(/Cargando experiencias/)).toBeHidden({ timeout: 10_000 });
    // G0.2: No raw YYYY-MM-DD in Vivida cards
    await expect(page.getByText('2026-12-07')).toHaveCount(0);
    await expect(page.getByText(/Entrenar por la tarde me ayuda/)).toBeVisible();

    // G0.5: On /ambito/salud_fisica, Inicio tab must NOT be active
    await page.goto(`${WEB}/ambito/salud_fisica`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Salud física.', exact: true })).toBeVisible({ timeout: 15_000 });
    const inicioLink = page.locator('nav a[href="/panel"]').first();
    expect(await inicioLink.getAttribute('aria-current')).not.toBe('page');

    // ─── 3. G1: /proposito without direction -> save provisional direction ───
    await page.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Hacia dónde quieres construir tu vida/i })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '01-direction-empty-390.png'), fullPage: true });

    await page.getByRole('button', { name: /Tengo una idea/i }).click();
    await page.getByRole('button', { name: /Continuar reflexión/i }).click();
    const dirStatement = 'Construir una vida con energía física, enfoque profesional y tiempo real para mi familia.';
    await page.fill('#direction-statement', dirStatement);
    await page.getByRole('button', { name: /Guardar mi dirección|Guardar/i }).first().click();

    await expect(page.getByText('MI DIRECCIÓN PROVISIONAL')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(`«${dirStatement}»`)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '02-direction-saved-390.png'), fullPage: true });

    // ─── 4. G2: Purpose Studio (/proposito/hoja) — map, 2 components, read-first view, re-edit ───
    await page.goto(`${WEB}/proposito/hoja`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Reconoce quién eres.' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '03-purpose-map-390.png'), fullPage: true });

    // Open Component 01 (Origen y linaje)
    await page.getByRole('button', { name: /01.*Origen/i }).click();
    await expect(page.getByRole('button', { name: 'Guardar mi reflexión' })).toBeVisible({ timeout: 10_000 });
    const comp1Areas = page.locator('textarea');
    await comp1Areas.nth(0).fill('La disciplina silenciosa que heredé de mi familia forma parte de quien soy.');
    await comp1Areas.nth(1).fill('Me recuerda que la constancia vale más que el impulso pasajero.');
    await page.screenshot({ path: path.join(OUT, '04-purpose-edit-390.png'), fullPage: true });
    await page.getByRole('button', { name: 'Guardar mi reflexión' }).click();

    // Must transition to Editorial Read-First View after save!
    await expect(page.getByRole('button', { name: 'Editar mi reflexión' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/La disciplina silenciosa que heredé/)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '05-purpose-read-390.png'), fullPage: true });

    // Re-edit Component 01 to verify edit cycle
    await page.getByRole('button', { name: 'Editar mi reflexión' }).click();
    await page.locator('textarea').nth(0).fill('La disciplina silenciosa y el cuidado de los míos forman parte de mi raíz.');
    await page.getByRole('button', { name: 'Guardar mi reflexión' }).click();
    await expect(page.getByRole('button', { name: 'Editar mi reflexión' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/el cuidado de los míos/)).toBeVisible();

    // Back to map and work Component 02 (Visión)
    await page.getByRole('button', { name: /Mi hoja de propósito/i }).click();
    await expect(page.getByText('Una reflexión que ya has construido')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /02.*Visión/i }).click();
    await page.locator('textarea').nth(0).fill('Una vida serena, saludable y con trabajo significativo.');
    await page.locator('textarea').nth(1).fill('Porque orienta a qué digo sí y a qué digo no cada semana.');
    await page.getByRole('button', { name: 'Guardar mi reflexión' }).click();
    await expect(page.getByRole('button', { name: 'Editar mi reflexión' })).toBeVisible({ timeout: 15_000 });

    // Desktop view of Purpose Studio (1440×900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, '06-purpose-desktop-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });

    // ─── 5. G3: Complete REAL IKIGAI flow from /ikigai/empezar -> 4 circles -> connect -> contrast -> persisted synthesis -> reload ───
    await page.goto(`${WEB}/ikigai/empezar`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Descubre conexiones.' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '07-ikigai-start-390.png'), fullPage: true });
    await page.getByRole('button', { name: /^Empezar$/ }).click();
    await page.waitForURL(/\/ikigai\/s\//, { timeout: 20_000 });

    const ideasByStep = [
      ['Entrenar fuerza y movilidad', 'Enseñar con claridad'],
      ['Diseñar sistemas simples', 'Escuchar y sintetizar'],
      ['Acompañar a personas a ordenar su vida'],
      ['Consultoría y producto digital'],
    ];

    for (let s = 0; s < ideasByStep.length; s += 1) {
      const input = page.getByPlaceholder('Escribe una idea');
      await input.waitFor({ state: 'visible', timeout: 15_000 });
      for (const idea of ideasByStep[s]) {
        await input.fill(idea);
        await page.getByRole('button', { name: 'Añadir al círculo' }).click();
        await expect(page.getByText(idea).first()).toBeVisible({ timeout: 8_000 });
      }
      if (s === 0) {
        await page.screenshot({ path: path.join(OUT, '08-ikigai-ideas-390.png'), fullPage: true });
      }
      // Wait briefly for autosave and advance to next step
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /^(Explorar |Ver mi mapa completo)/i }).first().click();
    }

    // Relate / Hypothesis step (HIPOTESIS)
    await page.waitForTimeout(500);
    // Open two lenses or click idea pieces directly in the connect list/map
    const ideaButtons = [
      'Entrenar fuerza y movilidad',
      'Diseñar sistemas simples',
      'Acompañar a personas a ordenar su vida',
    ];
    for (const label of ideaButtons) {
      const btn = page.getByRole('button', { name: new RegExp(label, 'i') }).first();
      if (await btn.isVisible({ timeout: 2_500 }).catch(() => false)) {
        await btn.click();
      }
    }

    // On mobile 390px, open the two circles if pieces aren't directly visible yet
    const shapeBtn = page.getByRole('button', { name: /Darles forma/i }).first();
    if (!(await shapeBtn.isVisible({ timeout: 1_500 }).catch(() => false))) {
      // Expand first two circle accordions/buttons
      const lensBtns = page.locator('[aria-label*="Abrir círculo"]');
      const lensCount = await lensBtns.count();
      for (let li = 0; li < Math.min(2, lensCount); li += 1) {
        await lensBtns.nth(li).click();
        await page.waitForTimeout(200);
        const sheetIdea = page.getByRole('button', { name: /Entrenar fuerza|Diseñar sistemas|Acompañar a personas|Consultoría/i }).first();
        if (await sheetIdea.isVisible({ timeout: 2_000 }).catch(() => false)) {
          await sheetIdea.click();
        }
        const closeSheet = page.getByRole('button', { name: /Cerrar|Listo/i }).first();
        if (await closeSheet.isVisible({ timeout: 1_000 }).catch(() => false)) {
          await closeSheet.click();
        }
      }
    }

    if (await shapeBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await shapeBtn.click();
    }
    const hypInput = page.locator('#hyp-text');
    await expect(hypInput).toBeVisible({ timeout: 8_000 });
    await hypInput.fill('Crear herramientas claras para ayudar a personas a ordenar su vida y cuidar su energía.');
    await page.screenshot({ path: path.join(OUT, '09-ikigai-connect-390.png'), fullPage: true });
    await page.getByRole('button', { name: 'Guardar posibilidad' }).click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Explorar esta posibilidad' }).click();

    // Walk through CONTRASTE screens (if any) until /resultado
    for (let c = 0; c < 14; c += 1) {
      if (page.url().includes('/resultado')) break;
      await page.waitForTimeout(350);
      // Select first available choice option on each contrast criterion if visible
      const radioOpts = page.locator('[role="radio"]');
      const radioCount = await radioOpts.count();
      if (radioCount > 0) {
        await radioOpts.first().click();
        await page.waitForTimeout(150);
      }
      const actionBtn = page.getByRole('button', { name: /Guardar mi mapa|Continuar|Ver mi mapa/i }).last();
      if (await actionBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
        if (await actionBtn.isEnabled()) {
          await actionBtn.click();
        }
      }
    }

    await page.waitForURL(/\/ikigai\/s\/[^/]+\/resultado/, { timeout: 25_000 });
    await expect(page.getByRole('heading', { name: /Lo que empieza a tomar sentido|Esto es lo que recogiste/i })).toBeVisible({
      timeout: 15_000,
    });

    // Reload to verify real server persistence of IKIGAI synthesis!
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /Lo que empieza a tomar sentido|Esto es lo que recogiste/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.screenshot({ path: path.join(OUT, '10-ikigai-synthesis-390.png'), fullPage: true });

    // ─── 6. G4: Personal Synthesis Context in /proposito?desde=ikigai (desktop 1440×900) ───
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${WEB}/proposito?desde=ikigai`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Dale forma a lo que importa')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Desde mi hoja de propósito').first()).toBeVisible();
    await expect(page.getByText('Desde mis reflexiones').first()).toBeVisible();
    await expect(page.getByText('Desde mi IKIGAI').first()).toBeVisible();
    // Existing direction must NOT have been auto-overwritten!
    await expect(page.locator('#direction-statement')).toHaveValue(dirStatement);
    await page.screenshot({ path: path.join(OUT, '11-direction-synthesis-context-1440.png'), fullPage: true });

    // ─── 7. G6: Perfil Maestro + Mi recorrido show real integrated data without contradicting direction ───
    await page.goto(`${WEB}/perfil`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Lo que conoces sobre ti.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(dirStatement)).toBeVisible();
    await expect(page.getByText(/2 de 9 perspectivas con reflexión/)).toBeVisible();
    await expect(page.getByText('Explora lo que quieres construir')).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT, '12-profile-integrated-1440.png'), fullPage: true });

    // ─── 8. G5: Conscious bridge to /disenar without auto-creating plans or altering routine/direction ───
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Diseñar un cambio' }).click();
    await page.waitForURL(/\/disenar/, { timeout: 25_000, waitUntil: 'commit' });
    await expect(page.getByRole('heading', { name: /Diseña tu plan/i })).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, '13-design-bridge-390.png'), fullPage: true });

    // Confirm direction & routine template were NOT mutated automatically!
    const dirCheck = await apiJson<{ statement: string }>('/api/v1/journey/direction', { token });
    expect(dirCheck.body.statement).toBe(dirStatement);
    const plansCheck = await apiJson<{ plans?: unknown[] }>('/api/v1/journey/plans', { token });
    expect(Array.isArray(plansCheck.body.plans) ? plansCheck.body.plans.length : 0).toBe(0);

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    await ctx.close();
  });
});
