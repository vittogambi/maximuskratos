import { expect, test } from '@playwright/test';

const WEB = process.env.MK_BROWSER_WEB || 'http://127.0.0.1:3072';
const API = process.env.MK_BROWSER_API || 'http://127.0.0.1:4072';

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

test.describe('MK V11.2 — RC07 WebKit & Accessibility Smoke', () => {
  test.setTimeout(120_000);

  test('RC07 — WebKit navigation, calendar, editor modal Escape, diagnostic form, weekly review, 320px overflow & reduced motion', async ({
    browser,
  }) => {
    const suffix = Date.now().toString(36);
    const email = `rc07-wk-${suffix}@mk.test`;
    const pass = 'MkV112WebKit!2026';
    const reg = await apiJson<{ accessToken: string }>('/api/v1/auth/register', {
      method: 'POST',
      body: { email, password: pass },
    });
    expect(reg.status).toBe(201);
    const token = reg.body.accessToken;

    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));

    // Login & Foundation
    await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', pass);
    await page.getByRole('button', { name: /entrar|iniciar sesión/i }).click();
    await page.waitForURL(/\/fundacion/, { timeout: 25_000 });
    await expect(page.locator('[data-ready="1"]')).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: /Construir mi semana|comenzar/i }).first().click();
    await page.getByText('Mi descanso es irregular').click();
    await page.getByRole('button', { name: /Trabajo|Trabajar/i }).first().click();
    await page.getByRole('button', { name: /Gimnasio|Ejercicio|Deporte/i }).first().click();
    await page.getByRole('button', { name: /continuar|siguiente/i }).first().click();
    for (let i = 0; i < 2; i += 1) {
      await page.getByRole('button', { name: /Sin horario ni duración por ahora/i }).click();
    }
    await page.getByRole('button', { name: /Ver mi tiempo en perspectiva/i }).click();
    await page.getByRole('button', { name: /Revisar mi rutina/i }).click();
    await page.getByRole('button', { name: /Confirmar esta rutina/i }).click();
    await expect(page.getByRole('heading', { name: /Tu rutina está lista para empezar/ })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /Ver mi semana/i }).click();
    await page.waitForURL(/\/semana/, { timeout: 20_000 });
    await page.goto(`${WEB}/panel`, { waitUntil: 'domcontentloaded' });

    // Seed habitual clocked activity & open week
    await apiJson('/api/v1/life/weeks/open', {
      method: 'POST',
      token,
      body: { weekStart: '2026-12-07', commandKey: `wk-open-${suffix}` },
    });
    await apiJson('/api/v1/life/activities', {
      method: 'POST',
      token,
      body: {
        commandKey: `wk-gym-${suffix}`,
        title: 'Gimnasio WebKit',
        typeKey: 'sport',
        commitment: 'DESIRED',
        tracking: 'OPTIONAL',
        incorporation: 'INCORPORATED',
        schedule: { version: 1, lines: [{ key: 'gym', kind: 'CLOCK', days: [1, 3, 5], start: '19:00', end: '20:00', spansNextDay: false }] },
      },
    });

    // Semana + Editor dialog open & Escape close
    await page.goto(`${WEB}/semana?vista=esta-semana`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Gimnasio WebKit').first()).toBeVisible({ timeout: 20_000 });
    await page.getByText('Gimnasio WebKit').first().click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Diagnostic form
    await page.goto(`${WEB}/diagnostico`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 6; i += 1) {
      if (await page.getByText(/Pregunta 1 de/i).isVisible().catch(() => false)) break;
      const startBtn = page.getByRole('button', { name: /Comenzar cuestionario|Comenzar|Empezar|Continuar/i }).first();
      if (await startBtn.isVisible({ timeout: 4_000 }).catch(() => false)) {
        await startBtn.click();
        await page.waitForTimeout(700);
      } else {
        await page.waitForTimeout(500);
      }
    }
    await expect(page.getByText(/Pregunta 1 de 5/i)).toBeVisible({ timeout: 15_000 });

    // Weekly review
    await page.goto(`${WEB}/semana/revision`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/01 · Lo que ocurrió/i)).toBeVisible({ timeout: 15_000 });

    // 320px no horizontal overflow on Inicio & Cuenta
    await page.setViewportSize({ width: 320, height: 640 });
    for (const route of ['/panel', '/cuenta']) {
      await page.goto(`${WEB}${route}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `320px horizontal overflow on ${route}`).toBeLessThanOrEqual(2);
    }

    expect(errors).toEqual([]);
    await ctx.close();
  });
});
