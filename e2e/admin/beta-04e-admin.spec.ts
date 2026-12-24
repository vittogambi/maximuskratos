import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const API = process.env.MK_BROWSER_API ?? 'http://127.0.0.1:4010';
const audit = /@?(127\.0\.0\.1|localhost):(3010)/.test(BASE);
test.skip(!audit, 'Set MK_BROWSER_WEB=http://127.0.0.1:3010 to run BETA-04E admin checks.');

const OUT_DIR = resolve(process.cwd(), 'docs/ui/evidence/beta-04e');
mkdirSync(OUT_DIR, { recursive: true });

const PASS = 'Recorrido2026';
const SUPER_EMAIL = 'beta04e.superadmin@fixtures.mk.invalid';
const LONG_EMAIL = 'beta04e.nombre.muy.largo.para.columna@dominio-extremadamente-largo.fixtures.mk.invalid';
const SHORT_EMAIL = 'beta04e.corto@fixtures.mk.invalid';
const CANDIDATE_EMAIL = 'beta04e.candidato@fixtures.mk.invalid';

async function login(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(PASS);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/admin/, { timeout: 45_000 });
}

async function apiJson(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, init);
  return { status: res.status, body: await res.json() };
}

test.describe('BETA-04E: build identity and administrative polish', () => {
  test('web, API and Sistema share the running commit; Resumen, Sistema and promotion modal hold', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Focused BETA-04E checks run in Chromium.');

    const webRes = await fetch(`${BASE}/api/build-info`);
    const web = { status: webRes.status, body: await webRes.json() };
    const api = await apiJson('/api/v1/health/build');
    expect(web.status).toBe(200);
    expect(api.status).toBe(200);
    expect(web.body.commit).toBeTruthy();
    expect(api.body.commit).toBe(web.body.commit);

    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, SUPER_EMAIL);
    await expect(page.getByRole('heading', { name: 'Resumen', exact: true })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(LONG_EMAIL)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(SHORT_EMAIL)).toBeVisible();

    const overlap = await page.evaluate((email) => {
      const emailNode = [...document.querySelectorAll('span')].find((node) => node.textContent === email);
      const row = emailNode?.closest('tr');
      const badge = row?.querySelector('td:nth-child(2)');
      if (!emailNode || !badge) return { missing: true, overlap: true };
      const a = emailNode.getBoundingClientRect();
      const b = badge.getBoundingClientRect();
      return {
        missing: false,
        overlap: a.right > b.left + 1,
        emailRight: a.right,
        badgeLeft: b.left,
      };
    }, LONG_EMAIL);
    expect(overlap.missing).toBe(false);
    expect(overlap.overlap, JSON.stringify(overlap)).toBe(false);
    await page.screenshot({ path: resolve(OUT_DIR, '01-resumen-email-largo.png'), fullPage: true });

    await page.getByRole('link', { name: 'Sistema' }).click();
    await expect(page.getByRole('heading', { name: 'Sistema', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('paragraph').filter({ hasText: String(api.body.commit) })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Fundación y Semana').first()).toBeVisible();
    await expect(page.getByText('Avisos pendientes', { exact: true })).toBeVisible();
    await expect(page.getByText('Avisos fallidos', { exact: true })).toBeVisible();
    await expect(page.getByText('Life Slice')).toHaveCount(0);
    const active = page.locator('aside[aria-label="Navegación administrativa"] [aria-current="page"]');
    await expect(active).toHaveCount(1);
    await expect(active).toHaveText('Sistema');
    await page.screenshot({ path: resolve(OUT_DIR, '02-sistema.png'), fullPage: true });

    const sidebar = page.locator('aside[aria-label="Navegación administrativa"]');
    await sidebar.evaluate((node) => {
      const inner = node.querySelector('div');
      if (inner) inner.scrollTop = inner.scrollHeight;
    });
    await page.screenshot({ path: resolve(OUT_DIR, '03-sidebar-scroll.png') });

    await page.getByRole('link', { name: 'Operadores' }).click();
    await page.getByPlaceholder('Buscar cuenta por correo').fill(CANDIDATE_EMAIL);
    await expect(page.getByText(CANDIDATE_EMAIL)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Conceder acceso' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Conceder acceso de administrador' })).toBeVisible();
    await expect(dialog.getByText(CANDIDATE_EMAIL)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Conceder acceso' })).toBeVisible();
    await expect(dialog).toHaveCSS('opacity', '1');
    await page.screenshot({ path: resolve(OUT_DIR, '04-promover-operador.png') });
    await page.keyboard.press('Tab');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await page.setViewportSize({ width: 1440, height: 640 });
    await page.goto(`${BASE}/admin/sistema`, { waitUntil: 'networkidle' });
    const nav = page.locator('aside[aria-label="Navegación administrativa"] .admin-sidebar__nav');
    await nav.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(page.getByRole('link', { name: 'Sistema' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    await page.screenshot({ path: resolve(OUT_DIR, '03-sidebar-scroll.png') });
  });
});
