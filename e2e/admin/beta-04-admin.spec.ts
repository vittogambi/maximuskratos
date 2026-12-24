import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const audit = /@?(127\.0\.0\.1|localhost):(3010)/.test(BASE);
test.skip(!audit, 'Set MK_BROWSER_WEB=http://127.0.0.1:3010 to run BETA-04 admin suite.');

const OUT_DIR = resolve(process.cwd(), 'docs/ui/evidence/beta-04');
mkdirSync(OUT_DIR, { recursive: true });

const PASS = 'Recorrido2026';
const ADMIN_EMAIL = 'beta04.admin@fixtures.mk.invalid';
const SUPER_EMAIL = 'beta04.superadmin@fixtures.mk.invalid';
const MEMBER_EMAIL = 'beta04.activo@fixtures.mk.invalid';
const CANDIDATE_EMAIL = 'beta04.candidato@fixtures.mk.invalid';

async function login(page: Page, email: string, expectedUrl: RegExp) {
  await page.context().clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 30_000 });
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[autocomplete="current-password"]').fill(PASS);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(expectedUrl, { timeout: 45_000 });
  await page.waitForLoadState('networkidle').catch(() => {});
}

async function expectNoOverflow(page: Page, label: string) {
  const diff = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(diff, `Horizontal overflow on ${label}`).toBeLessThanOrEqual(2);
}

test.describe('BETA-04D: Complete Admin & Superadmin visual and functional verification', () => {
  test('captures all 18 BETA-04 views in Chromium (1440, 768, 390, 320)', async ({
    browser,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Full 18-shot sweep runs in Chromium.');

    const consoleErrors: string[] = [];
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Login as SUPER_ADMIN -> Resumen desktop (with Operación + Administración sidebar)
    await login(page, SUPER_EMAIL, /\/admin/);
    await expect(page.getByRole('heading', { name: 'Resumen', exact: true })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Administración', { exact: true })).toBeVisible();
    await expectNoOverflow(page, 'resumen 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '01-resumen-desktop.png'), fullPage: true });

    // 2. Miembros desktop
    await page.getByRole('link', { name: 'Miembros' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users/, { timeout: 20_000 });
    await expect(page.getByRole('link', { name: 'Ver ficha' }).first()).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'miembros 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '03-miembros-desktop.png'), fullPage: true });

    // 3. Ficha resumen + soporte
    await page.getByPlaceholder('Buscar por nombre o correo').fill(MEMBER_EMAIL);
    await expect(page).toHaveURL(/q=beta04\.activo/, { timeout: 10_000 });
    await expect(page.getByText(MEMBER_EMAIL)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('link', { name: 'Ver ficha' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users\/.+\/recorrido/, { timeout: 25_000 });
    await expect(page.getByText(MEMBER_EMAIL).first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '05-ficha-resumen.png'), fullPage: true });

    await page.getByRole('tab', { name: 'Soporte' }).click();
    await expect(page.getByRole('heading', { name: 'Notas internas' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '06-ficha-soporte.png'), fullPage: true });

    // 4. Operadores: list, promote confirmation sheet, revoke confirmation sheet
    await page.getByRole('link', { name: 'Operadores' }).first().click();
    await expect(page).toHaveURL(/\/admin\/operadores/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Operadores', exact: true })).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'operadores 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '08-operadores.png'), fullPage: true });

    // Promote candidate confirmation
    await page.getByPlaceholder('Buscar cuenta por correo').fill(CANDIDATE_EMAIL);
    await expect(page.getByText(CANDIDATE_EMAIL)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Conceder acceso' }).first().click();
    await expect(page.getByRole('heading', { name: 'Conceder acceso de administrador' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conceder acceso' }).last()).toBeVisible();
    await page.waitForTimeout(280);
    await page.screenshot({ path: resolve(OUT_DIR, '10-promover-operador.png'), fullPage: true });
    await page.getByRole('button', { name: 'Conceder acceso' }).last().click();
    await expect(page.getByText(`Acceso administrativo concedido a ${CANDIDATE_EMAIL}.`)).toBeVisible({
      timeout: 15_000,
    });

    // Revoke confirmation
    await page.getByPlaceholder('Buscar operador por correo').fill(CANDIDATE_EMAIL);
    const candRow = page.locator('tr', { hasText: CANDIDATE_EMAIL }).first();
    await expect(candRow.getByRole('button', { name: 'Retirar acceso' })).toBeVisible({ timeout: 15_000 });
    await candRow.getByRole('button', { name: 'Retirar acceso' }).click();
    await expect(page.getByRole('button', { name: 'Confirmar retiro' })).toBeVisible();
    await page.waitForTimeout(280);
    await page.screenshot({ path: resolve(OUT_DIR, '11-retirar-operador.png'), fullPage: true });
    await page.getByRole('button', { name: 'Confirmar retiro' }).click();
    await expect(page.getByText(`Acceso administrativo retirado a ${CANDIDATE_EMAIL}.`)).toBeVisible({
      timeout: 15_000,
    });

    // 5. Auditoría + detail drawer
    await page.getByRole('link', { name: 'Auditoría' }).first().click();
    await expect(page).toHaveURL(/\/admin\/auditoria/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Auditoría', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Ver detalle' }).first()).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'auditoria 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '12-auditoria.png'), fullPage: true });

    await page.getByRole('button', { name: 'Ver detalle' }).first().click();
    await expect(page.getByText('Identificador de solicitud')).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '13-auditoria-detalle.png'), fullPage: true });
    await page.getByRole('button', { name: 'Cerrar' }).last().click();

    // 6. Sistema
    await page.getByRole('link', { name: 'Sistema' }).first().click();
    await expect(page).toHaveURL(/\/admin\/sistema/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Sistema', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Servicios principales')).toBeVisible({ timeout: 15_000 });
    await expectNoOverflow(page, 'sistema 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '15-sistema.png'), fullPage: true });

    // 7. Catálogo (SUPER_ADMIN edit + create sheet)
    await page.getByRole('link', { name: 'Catálogo' }).first().click();
    await expect(page).toHaveURL(/\/admin\/planes/, { timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Nuevo plan' })).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'catalogo 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '17-catalogo.png'), fullPage: true });

    await page.getByRole('button', { name: 'Nuevo plan' }).click();
    await expect(page.getByRole('button', { name: 'Crear plan' })).toBeVisible();
    await page.screenshot({ path: resolve(OUT_DIR, '18-catalogo-edicion.png'), fullPage: true });
    await page.getByRole('button', { name: 'Cancelar' }).click();

    // Tablet 768 px check
    await page.setViewportSize({ width: 768, height: 1024 });
    for (const path of ['/admin', '/admin/operadores', '/admin/auditoria', '/admin/sistema']) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await expectNoOverflow(page, `${path} 768`);
    }

    // Verify ADMIN is blocked from SUPER_ADMIN pages
    await login(page, ADMIN_EMAIL, /\/admin/);
    await page.goto(`${BASE}/admin/operadores`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Acceso restringido')).toBeVisible({ timeout: 15_000 });
    await page.goto(`${BASE}/admin/auditoria`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Acceso restringido')).toBeVisible({ timeout: 15_000 });
    await page.goto(`${BASE}/admin/sistema`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Acceso restringido')).toBeVisible({ timeout: 15_000 });

    await ctx.close();

    // 8. Mobile 390 px captures + 320 px overflow check
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    await login(mPage, SUPER_EMAIL, /\/admin/);
    await expect(mPage.getByRole('heading', { name: 'Resumen', exact: true })).toBeVisible({ timeout: 25_000 });
    await expectNoOverflow(mPage, 'resumen 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '02-resumen-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/users`, { waitUntil: 'networkidle' });
    await expectNoOverflow(mPage, 'miembros 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '04-miembros-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/users?q=${encodeURIComponent(MEMBER_EMAIL)}`, { waitUntil: 'networkidle' });
    await expect(mPage.getByRole('link', { name: 'Ver ficha' }).first()).toBeVisible({ timeout: 15_000 });
    await mPage.getByRole('link', { name: 'Ver ficha' }).first().click();
    await expect(mPage).toHaveURL(/\/admin\/users\/.+\/recorrido/, { timeout: 20_000 });
    await mPage.getByRole('tab', { name: 'Soporte' }).click();
    await expect(mPage.getByRole('heading', { name: 'Notas internas' })).toBeVisible({ timeout: 15_000 });
    await expectNoOverflow(mPage, 'soporte 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '07-ficha-soporte-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/operadores`, { waitUntil: 'networkidle' });
    await expectNoOverflow(mPage, 'operadores 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '09-operadores-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/auditoria`, { waitUntil: 'networkidle' });
    await expectNoOverflow(mPage, 'auditoria 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '14-auditoria-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/sistema`, { waitUntil: 'networkidle' });
    await expectNoOverflow(mPage, 'sistema 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '16-sistema-mobile.png'), fullPage: true });

    // 320 px compact overflow sweep
    await mPage.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/admin', '/admin/operadores', '/admin/auditoria', '/admin/sistema', '/admin/planes']) {
      await mPage.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await expectNoOverflow(mPage, `${path} 320`);
    }

    await mCtx.close();

    expect(consoleErrors.filter((e) => !e.includes('401') && !e.includes('403'))).toEqual([]);
  });

  test('verifies Superadmin mobile 390 px in WebKit without overflow', async ({ page, browserName }) => {
    test.skip(browserName !== 'webkit', 'WebKit mobile pass.');
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, SUPER_EMAIL, /\/admin/);
    await expect(page.getByRole('heading', { name: 'Resumen', exact: true })).toBeVisible({ timeout: 25_000 });
    await expectNoOverflow(page, 'webkit resumen 390');

    await page.getByRole('button', { name: 'Más' }).click();
    await page.getByRole('link', { name: 'Operadores' }).click();
    await expect(page).toHaveURL(/\/admin\/operadores/, { timeout: 20_000 });
    await expectNoOverflow(page, 'webkit operadores 390');

    await page.getByRole('button', { name: 'Más' }).click();
    await page.getByRole('link', { name: 'Auditoría' }).click();
    await expect(page).toHaveURL(/\/admin\/auditoria/, { timeout: 20_000 });
    await expectNoOverflow(page, 'webkit auditoria 390');

    await page.getByRole('button', { name: 'Más' }).click();
    await page.getByRole('link', { name: 'Sistema' }).click();
    await expect(page).toHaveURL(/\/admin\/sistema/, { timeout: 20_000 });
    await expectNoOverflow(page, 'webkit sistema 390');
  });
});
