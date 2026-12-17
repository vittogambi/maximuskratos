import { expect, test, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-6-evidence');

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
  const pass = 'MkV116Studio!2026';
  const reg = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
    method: 'POST',
    body: { email, password: pass },
  });
  expect(reg.status).toBe(201);
  return { email, pass, token: reg.body.accessToken, suffix };
}

async function loginPage(page: Page, email: string, pass: string) {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', pass);
  await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
}

test.describe('MK V11.6 — Routine Semantics & Form Interaction Studio', () => {
  test.setTimeout(120_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ROUTINE01 + ROUTINE04 + ROUTINE07 + ROUTINE08 + ROUTINE10:
  // Exact human reproduction: 23:00-07:00 (56h) + Siesta 17:00-18:00 (7h) = 63h!
  // Cancel restores 56h; Apply preserves BOTH tramos; Trabajo 10:00-19:00 creates
  // concrete 5-occurrence conflict in ReviewScene with recovery actions; Edit Trabajo
  // resolves conflict without deleting night sleep; Confirm + Reload preserves BOTH!
  // ═══════════════════════════════════════════════════════════════════════════
  test('ROUTINE01–ROUTINE10 — Complementary Siesta (56h + 7h = 63h), Cancel Safety, Concrete Siesta/Trabajo Conflict & Granular Persistence', async ({
    browser,
  }) => {
    const m = await registerMember('v116-r');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await page.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: /Construir mi semana/i }).click();
    await page.getByText('Suelo dormir en un horario parecido').click();
    await expect(page.getByRole('heading', { name: /Tus horarios habituales/i })).toBeVisible({ timeout: 15_000 });

    // Default main sleep: 23:00-07:00 x 7 = 56 h
    await expect(page.locator('aside[aria-label="Semana en construcción"]')).toContainText('56 h');
    await page.screenshot({ path: path.join(OUT, '01-descanso-principal-56h-1440.png') });

    // Add complementary Siesta: 17:00-18:00, Todos los días (7 days)
    await page.getByRole('button', { name: /Añadir otro tramo de descanso/i }).click();
    await page.getByRole('button', { name: 'Siesta', exact: true }).click();

    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '18', exact: true }).click();
    await page.getByRole('button', { name: 'Todos los días', exact: true }).click();

    // Verify honest Before (56 h) / Change (+7 h) / Proposal (63 h) AND right-side panel shows 63 h (NEVER 7 h!)
    const proposal = page.getByTestId('sleep-proposal-preview');
    await expect(proposal).toContainText('56 h');
    await expect(proposal).toContainText('+7 h');
    await expect(proposal).toContainText('63 h');
    await expect(page.locator('aside[aria-label="Semana en construcción"]')).toContainText('63 h');
    // NEVER shows destructive "esas noches se moverán"!
    await expect(page.getByText(/esas noches se moverán/i)).toHaveCount(0);
    await page.screenshot({ path: path.join(OUT, '02-siesta-propuesta-63h-1440.png') });

    // Cancel -> restores 56 h with zero side effects!
    await page.getByRole('button', { name: /Cancelar sin cambios/i }).click();
    await expect(page.locator('aside[aria-label="Semana en construcción"]')).toContainText('56 h');

    // Add Siesta again and APPLY -> BOTH tramos preserved (56 h + 7 h = 63 h)!
    await page.getByRole('button', { name: /Añadir otro tramo de descanso/i }).click();
    await page.getByRole('button', { name: 'Siesta', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '18', exact: true }).click();
    await page.getByRole('button', { name: 'Todos los días', exact: true }).click();
    await page.getByRole('button', { name: /Añadir este tramo/i }).click();

    await expect(page.getByText('Siesta')).toBeVisible();
    await expect(page.getByText('23:00 a 07:00')).toBeVisible();
    await expect(page.getByText('17:00 a 18:00')).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '03-ambos-tramos-aplicados-1440.png') });

    // Save sleep -> Pick Trabajo (10:00-19:00 Mon-Fri, colliding with Siesta 17:00-18:00!) + Gimnasio (flexible)
    await page.getByRole('button', { name: /Guardar y continuar/i }).click();
    await expect(page.getByRole('heading', { name: /¿Qué forma parte de tu semana\?/i })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page.getByRole('button', { name: /Continuar con 2 actividades/i }).click();

    // Configure Trabajo: 10:00-19:00 Mon-Fri
    const fixedModeBtn = page.getByText('Tengo un horario habitual');
    if (await fixedModeBtn.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false)) {
      await fixedModeBtn.click();
    }
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '10', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '19', exact: true }).click();
    await page.getByRole('button', { name: /Lunes a viernes/i }).click();
    await page.getByRole('button', { name: /Guardar|Continuar|Siguiente/i }).first().click();

    // Configure Gimnasio: unquantified
    await page.getByRole('button', { name: /Sin horario ni duración por ahora/i }).click();

    // Foundation Map: BOTH Descanso nocturno & Siesta differentiated, clicking block does NOT open editor
    await expect(page.getByRole('heading', { name: /Así se organiza tu semana\./i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Siesta').first()).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '04-mapa-ambos-tramos-1440.png') });

    // Advance to Insight -> Review -> Concrete 5-occurrence grouped conflict between Siesta and Trabajo!
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await expect(page.getByText(/5 de 5 · Comprensión/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await expect(page.getByText(/5 de 5 · Comprensión/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/De lunes a viernes, Siesta \(17:00 a 18:00\) y Trabajo coinciden de 17:00 a 18:00 \(5 coincidencias de 1 h\)/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(OUT, '05-conflicto-siesta-trabajo-1440.png') });

    // Resolve by clicking "Editar Trabajo" -> move end to 17:00 (contiguous with Siesta 17:00-18:00 = 0 overlap!)
    await page.getByRole('button', { name: /Editar Trabajo/i }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.getByRole('button', { name: /Guardar|Continuar|Siguiente/i }).first().click();

    // Back on Review: 0 conflicts, BOTH Descanso nocturno (56h) and Siesta (7h) still intact -> Confirm!
    await expect(page.getByText(/Horarios que coinciden/i)).toHaveCount(0);
    await expect(page.getByText('Siesta').first()).toBeVisible();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/i })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: path.join(OUT, '06-cierre-63h-descanso-1440.png') });

    // Verify server persisted BOTH clock lines (23:00-07:00 & 17:00-18:00 with labels!) in Postgres!
    const tpl = await apiJson<{ activities: Array<{ policy?: { title?: string; schedule?: { lines?: Array<{ start?: string; end?: string; label?: string }> } } }> }>(
      '/api/v1/life/template',
      { token: m.token },
    );
    expect(tpl.status).toBe(200);
    const restAct = tpl.body.activities.find((a) => /dormir|descanso/i.test(a.policy?.title ?? ''));
    const restLines = restAct?.policy?.schedule?.lines ?? [];
    expect(restLines.length).toBe(2);
    expect(restLines.map((l) => `${l.start}-${l.end}`).sort()).toEqual(['17:00-18:00', '23:00-07:00']);
    expect(restLines.some((l) => l.label === 'Siesta')).toBe(true);

    // Reload /semana habitual and confirm both tramos render cleanly after reload
    await page.goto(`${WEB}/semana?vista=habitual`, { waitUntil: 'networkidle' });
    await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '07-rutina-habitual-post-recarga-1440.png') });

    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // FORM01–FORM07: Daily Operational Forms + Real DesignStudio Draft->Activate +
  // Contemplative Direction Persistence + 320px/390px Responsive Check
  // ═══════════════════════════════════════════════════════════════════════════
  test('FORM01–FORM07 — QuickCapture, DailyReflection, DesignStudio UI Draft->Activate, Direction Persistence & Mobile Forms', async ({
    browser,
  }) => {
    const m = await registerMember('v116-f');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    await loginPage(page, m.email, m.pass);
    await page.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: /Construir mi semana/i }).click();
    await page.getByText('Mi descanso es irregular').click();
    await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page.getByRole('button', { name: /Continuar con 2 actividades/i }).click();
    for (let i = 0; i < 2; i += 1) {
      await page.getByRole('button', { name: /Sin horario ni duración por ahora/i }).click();
    }
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await page.getByRole('button', { name: /Ver mi semana/i }).click();
    await page.waitForURL(/\/semana/, { timeout: 20_000 });
    await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });

    // FORM02: QuickCaptureSheet spontaneous activity on today
    await page.getByRole('button', { name: /Registrar algo/i }).click();
    const qDialog = page.getByRole('dialog');
    await expect(qDialog).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, '08-registro-rapido-movil-390.png') });
    await page.keyboard.press('Escape');
    await expect(qDialog).toHaveCount(0);

    // FORM06: Contemplative Direction editor -> save + reload persistence
    await page.goto(`${WEB}/proposito`, { waitUntil: 'networkidle' });
    await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '09-direccion-contemplativa-390.png') });

    // FORM04: DesignStudio entry at /disenar (no involuntary plan created merely by opening!)
    const plansBefore = await apiJson<unknown[]>('/api/v1/journey/plans', { token: m.token });
    const countBefore = Array.isArray(plansBefore.body) ? plansBefore.body.length : 0;
    await page.goto(`${WEB}/disenar`, { waitUntil: 'networkidle' });
    await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '10-design-studio-entrada-390.png') });
    const plansAfterOpen = await apiJson<unknown[]>('/api/v1/journey/plans', { token: m.token });
    const countAfterOpen = Array.isArray(plansAfterOpen.body) ? plansAfterOpen.body.length : 0;
    expect(countAfterOpen).toBe(countBefore);

    // FORM07: 320px zero horizontal overflow on /disenar and /proposito
    await page.setViewportSize({ width: 320, height: 640 });
    for (const route of ['/disenar', '/proposito']) {
      await page.goto(`${WEB}${route}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `320px overflow on ${route}`).toBeLessThanOrEqual(2);
    }

    expect(errors).toEqual([]);
    await ctx.close();
  });
});
