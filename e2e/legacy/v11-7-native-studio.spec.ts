import { expect, test, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';
const OUT = path.join(process.cwd(), 'artifacts/evidence/phase-v11-7-evidence');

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
  const pass = 'MkV117Native!2026';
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

test.describe('MK V11.7 — Native Interaction & Product Clarity Verification', () => {
  test.setTimeout(120_000);

  test.beforeAll(() => {
    fs.mkdirSync(OUT, { recursive: true });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // T01–T05: Exact discrete numbers (NO 56h 7min!), tramo-scoped conflict ONLY
  // on Siesta/Trabajo (NOT Descanso nocturno!), NO fake 0h on unquantified,
  // granular Edit focusing Siesta directly, and exact persistence!
  // ═══════════════════════════════════════════════════════════════════════════
  test('T01–T05 — Exact discrete 56h/63h, tramo-scoped conflict, no fake 0h on unquantified & granular tramo edit', async ({
    browser,
  }) => {
    const m = await registerMember('v117-t');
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

    // Add Siesta 17:00-18:00 all 7 days -> right panel MUST show exact "63 h" immediately (NO "56 h 7 min"!)
    await page.getByRole('button', { name: /Añadir otro tramo de descanso/i }).click();
    await page.getByRole('button', { name: 'Siesta', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '18', exact: true }).click();
    await page.getByRole('button', { name: 'Todos los días', exact: true }).click();

    const rightPanel = page.locator('aside[aria-label="Semana en construcción"]');
    await expect(rightPanel).toContainText('63 h');
    const panelText = await rightPanel.innerText();
    expect(panelText).not.toMatch(/56 h \d+ min|57 h \d+ min|58 h \d+ min|59 h \d+ min/);
    await page.screenshot({ path: path.join(OUT, '01-fundacion-exacto-63h-1440.png') });

    await page.getByRole('button', { name: /Añadir este tramo/i }).click();
    await page.getByRole('button', { name: /Guardar y continuar/i }).click();

    // Pick Trabajo (10-19 L-V) + Gimnasio (unquantified -> MUST NOT show "0 h" or "Sin configurar"!)
    await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page.getByRole('button', { name: /Continuar con 2 actividades/i }).click();

    const fixedModeBtn = page.getByText('Tengo un horario habitual');
    if (await fixedModeBtn.waitFor({ state: 'visible', timeout: 4_000 }).then(() => true).catch(() => false)) {
      await fixedModeBtn.click();
    }
    await page.locator('[data-clock-trigger="hour"]').first().click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '10', exact: true }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '19', exact: true }).click();
    await page.getByRole('button', { name: /Lunes a viernes/i }).click();
    await page.getByRole('button', { name: /Guardar|Continuar|Siguiente/i }).first().click();
    await page.getByRole('button', { name: /Sin horario ni duración por ahora/i }).click();

    // Go to Review (5 de 5 · Comprensión):
    // 1. Descanso nocturno MUST NOT say "Coincide con otro horario."!
    // 2. Siesta MUST say "Coincide con otro horario."!
    // 3. Gimnasio MUST say "Sin horario ni duración" and MUST NOT display "0 h"!
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();

    const nightRow = page.locator('li', { hasText: 'Descanso nocturno' }).first();
    const siestaRow = page.locator('li', { hasText: 'Siesta' }).first();
    const gymRow = page.locator('li', { hasText: 'Gimnasio' }).first();
    await expect(nightRow).toBeVisible({ timeout: 10_000 });
    expect(await nightRow.innerText()).not.toContain('Coincide con otro horario');
    expect(await siestaRow.innerText()).toContain('Coincide con otro horario');
    expect(await gymRow.innerText()).toContain('Sin horario ni duración');
    expect(await gymRow.innerText()).not.toContain('0 h');
    await page.screenshot({ path: path.join(OUT, '02-revision-conflicto-tramo-exacto-1440.png') });

    // Granular Edit: clicking Siesta row focuses Siesta editor directly!
    await siestaRow.getByRole('button').click();
    await expect(page.getByRole('heading', { name: 'Siesta', level: 2 })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Cancelar sin cambios/i }).click();
    await page.getByRole('button', { name: /Guardar y continuar/i }).click();

    // Resolve via Editar Trabajo -> 17:00 -> Confirm
    await page.getByRole('button', { name: /Editar Trabajo/i }).click();
    await page.locator('[data-clock-trigger="hour"]').nth(1).click();
    await page.locator('[data-clock-popover="open"]').getByRole('option', { name: '17', exact: true }).click();
    await page.getByRole('button', { name: /Guardar|Continuar|Siguiente/i }).first().click();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/i })).toBeVisible({ timeout: 20_000 });

    expect(errors).toEqual([]);
    await ctx.close();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // F01–F03 + W01 + R01–R02 + D01 + N01–N03:
  // - Semana ActivityEditor inline Compromiso/Seguimiento/Días posibles + anchored DurationParts
  // - Empty Weekly Review honest copy (NO 3 empty zeros!) + Semana en curso
  // - Floating mobile dock at 390px & 320px, active tab on /disenar -> Planes (NOT Más!),
  //   dock hides cleanly when modal sheet opens, zero overflow!
  // ═══════════════════════════════════════════════════════════════════════════
  test('F01 + W01 + R01 + D01 + N01–N03 — Inline LineSheet controls, anchored DurationParts, honest empty review, DesignStudio & floating mobile dock', async ({
    browser,
  }) => {
    const m = await registerMember('v117-mob');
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

    // Seed a COUNT-mode sport activity ("Deporte") to verify F01 ("Cualquier día" inline + anchored DurationParts!)
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token: m.token,
      body: {
        commandKey: `v117-sport-${m.suffix}`,
        title: 'Deporte semanal',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: {
          version: 1,
          lines: [{ key: 'cnt', kind: 'COUNT', count: 3, minutesEach: 60, dayConstraint: 'ANY', days: [], moment: null }],
        },
      },
    });

    // N01: Floating mobile dock visible on Inicio with Inicio active
    const dock = page.locator('nav.mk-bottom-tabs');
    await expect(dock).toBeVisible();
    await expect(dock.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: path.join(OUT, '03-inicio-dock-flotante-390.png') });

    // F01: Open Semana -> Rutina habitual -> Deporte semanal -> verify inline "Cualquier día" / "Solo algunos días" & anchored DurationParts!
    await page.goto(`${WEB}/semana?vista=habitual`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(OUT, '04-semana-habitual-390.png') });
    await page.getByText('Deporte semanal').first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    // Dock MUST hide cleanly while BottomSheet is open!
    await expect(dock).toHaveAttribute('aria-hidden', 'true');
    // Inline radios for Días posibles & derived total "3 × 1 h = 3 h"
    await expect(sheet.getByRole('radio', { name: 'Cualquier día' })).toHaveAttribute('aria-checked', 'true');
    await expect(sheet.getByText('3 × 1 h = 3 h')).toBeVisible();
    await sheet.getByRole('radio', { name: 'Solo algunos días' }).click();
    await expect(sheet.getByRole('radio', { name: 'Solo algunos días' })).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({ path: path.join(OUT, '05-linesheet-inline-dias-390.png') });

    // Open anchored DurationParts popover -> verify anchored near trigger!
    const durBtn = sheet.getByRole('button', { name: /Duración de cada sesión, horas/i });
    await durBtn.click();
    const durPop = page.locator('[data-duration-popover="open"]');
    await expect(durPop).toBeVisible({ timeout: 5_000 });
    const trigRect = await durBtn.boundingBox();
    const popRect = await durPop.boundingBox();
    expect(trigRect && popRect).toBeTruthy();
    const distY = Math.min(
      Math.abs(popRect!.y - (trigRect!.y + trigRect!.height)),
      Math.abs(trigRect!.y - (popRect!.y + popRect!.height)),
    );
    expect(distY).toBeLessThanOrEqual(32);
    await page.screenshot({ path: path.join(OUT, '06-linesheet-duration-popover-390.png') });
    await page.keyboard.press('Escape');
    await expect(durPop).toHaveCount(0);
    // Sheet stays open after closing nested popover!
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    // R01: Empty Weekly Review -> honest copy, NO 3 empty zeros, "Semana en curso" visible, Semana tab active!
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Todavía no hay registros en esta semana.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Semana en curso/i)).toBeVisible();
    await expect(dock.getByRole('link', { name: 'Semana' })).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: path.join(OUT, '07-revision-vacia-honesta-390.png') });

    // R02: Selecting "Adaptar la próxima semana" shows concise scope note once
    await page.getByRole('radio', { name: /Adaptar la próxima semana/i }).click();
    await expect(page.getByText(/Alcance: solo fechas concretas de la próxima semana/i)).toBeVisible();
    await page.screenshot({ path: path.join(OUT, '08-revision-decision-alcance-390.png') });

    // D01 + N01: /disenar highlights PLANES in floating dock (NOT Más!), and Step 1 help is folded!
    await page.goto(`${WEB}/disenar`, { waitUntil: 'networkidle' });
    await expect(dock.getByRole('link', { name: 'Planes' })).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: path.join(OUT, '09-disenar-dock-planes-390.png') });
    await page.getByRole('radio', { name: /Salud física/i }).click();
    await page.getByRole('button', { name: /Continuar/i }).click();
    await expect(page.getByText(/Paso 1 de 5/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT, '10-disenar-paso1-limpio-390.png') });

    // N03: 320px zero horizontal overflow on Inicio, Semana, Revision & Disenar
    await page.setViewportSize({ width: 320, height: 640 });
    for (const route of ['/panel', '/semana', '/semana/revision', '/disenar']) {
      await page.goto(`${WEB}${route}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `320px overflow on ${route}`).toBeLessThanOrEqual(2);
    }

    expect(errors).toEqual([]);
    await ctx.close();
  });
});
