import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const BASE = process.env.MK_BROWSER_WEB ?? 'http://127.0.0.1:3010';
const API = process.env.MK_BROWSER_API ?? 'http://127.0.0.1:4010';
const audit = /@?(127\.0\.0\.1|localhost):(3010)/.test(BASE);
test.skip(!audit, 'Set MK_BROWSER_WEB=http://127.0.0.1:3010 to run admin audit suite.');

const OUT_DIR = resolve(process.cwd(), 'docs/ui/evidence/beta-03');
mkdirSync(OUT_DIR, { recursive: true });

const PASS = 'Recorrido2026';
const ADMIN_EMAIL = 'beta03.admin@fixtures.mk.invalid';
const SUPER_EMAIL = 'beta03.superadmin@fixtures.mk.invalid';
const NEW_MEMBER_EMAIL = 'beta03.nuevo@fixtures.mk.invalid';
const ACTIVE_MEMBER_EMAIL = 'beta03.activo@fixtures.mk.invalid';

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

test.describe('BETA-03D: Operational Admin visual & functional verification', () => {
  test('captures all 18 operational admin views in Chromium (1440, 390, 320) with real API', async ({
    browser,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Full 18-shot desktop+mobile sweep runs in Chromium.');

    const consoleErrors: string[] = [];
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir: resolve(OUT_DIR, 'clips'), size: { width: 1280, height: 720 } },
    });
    const page = await desktopCtx.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Verify USER is rejected from /admin
    await login(page, NEW_MEMBER_EMAIL, /\/(panel|fundacion|bienvenida)/);
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await expect(page).not.toHaveURL(/\/admin(\/|$)/);

    // 2. Login as ADMIN and verify Resumen desktop
    await login(page, ADMIN_EMAIL, /\/admin/);
    await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible({ timeout: 30_000 });
    await expectNoOverflow(page, 'resumen 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '01-admin-resumen-desktop.png'), fullPage: true });

    // 3. Miembros desktop + search/filter
    await page.getByRole('link', { name: 'Miembros' }).first().click();
    await page.waitForURL(/\/admin\/users/, { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { name: 'Miembros', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('link', { name: 'Ver ficha' }).first()).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'miembros 1440');
    await page.screenshot({ path: resolve(OUT_DIR, '03-admin-miembros-desktop.png'), fullPage: true });

    await page.getByPlaceholder('Buscar por nombre o correo').fill(ACTIVE_MEMBER_EMAIL);
    await expect(page).toHaveURL(/q=beta03\.activo/, { timeout: 10_000 });
    await expect(page.getByText(ACTIVE_MEMBER_EMAIL)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '05-admin-miembros-filtrados.png'), fullPage: true });

    // 4. Open Ficha of active member & walk all 6 tabs
    await page.getByRole('link', { name: 'Ver ficha' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users\/.+\/recorrido/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: ACTIVE_MEMBER_EMAIL })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '06-ficha-resumen.png'), fullPage: true });

    await page.getByRole('tab', { name: 'Rutina y semana' }).click();
    await expect(page.getByText('Rutina habitual (solo lectura)')).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '07-ficha-rutina-semana.png'), fullPage: true });

    await page.getByRole('tab', { name: 'Planes' }).click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.screenshot({ path: resolve(OUT_DIR, '08-ficha-planes.png'), fullPage: true });

    await page.getByRole('tab', { name: 'Autoconocimiento' }).click();
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.screenshot({ path: resolve(OUT_DIR, '09-ficha-autoconocimiento.png'), fullPage: true });

    await page.getByRole('tab', { name: 'Recorrido' }).click();
    await expect(page.getByText('Hitos registrados')).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '10-ficha-recorrido.png'), fullPage: true });

    // 5. Soporte: create note, reload to confirm persistence, open reset confirmation sheet
    await page.getByRole('tab', { name: 'Soporte' }).click();
    await expect(page.getByRole('heading', { name: 'Notas internas' })).toBeVisible({ timeout: 15_000 });
    const noteText = `Nota QA BETA-03D ${Date.now()}`;
    await page.getByPlaceholder('Describe la consulta o el seguimiento pendiente.').fill(noteText);
    await page.getByRole('button', { name: 'Guardar nota' }).click();
    await expect(page.getByText('Nota interna guardada.')).toBeVisible({ timeout: 15_000 });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText(noteText)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '11-ficha-soporte.png'), fullPage: true });

    await page.getByRole('button', { name: 'Enviar enlace de recuperación' }).click();
    await expect(page.getByRole('button', { name: 'Confirmar envío' })).toBeVisible();
    await page.screenshot({ path: resolve(OUT_DIR, '13-recuperacion-confirmacion.png'), fullPage: true });
    await page.getByRole('button', { name: 'Confirmar envío' }).click();
    await expect(page.locator('[role="status"], [role="alert"]').last()).toBeVisible({ timeout: 15_000 });

    // 6. Alertas, Contactos, Catálogo (read-only for ADMIN)
    await page.goto(`${BASE}/admin/alertas`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: resolve(OUT_DIR, '14-admin-alertas.png'), fullPage: true });

    await page.goto(`${BASE}/admin/leads`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Contactos', exact: true })).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '15-admin-contactos.png'), fullPage: true });

    await page.goto(`${BASE}/admin/planes`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Solo lectura').first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '16-admin-catalogo-readonly.png'), fullPage: true });

    // 7. Ficha de miembro recién registrado
    await page.goto(`${BASE}/admin/users?q=${encodeURIComponent(NEW_MEMBER_EMAIL)}`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Ver ficha' }).first().click();
    await page.waitForURL(/\/admin\/users\/.+\/recorrido/, { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { name: NEW_MEMBER_EMAIL })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '17-ficha-miembro-nuevo.png'), fullPage: true });

    // 8. Error recuperable (simulate 500 only for this explicit error-state shot)
    await page.route(`${API}/api/v1/admin/stats`, (route) => route.fulfill({ status: 500, body: '{}' }));
    await page.route('**/api/v1/admin/stats', (route) => route.fulfill({ status: 500, body: '{}' }));
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'No pudimos cargar esta información' })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: resolve(OUT_DIR, '18-admin-error-recuperable.png'), fullPage: true });

    await desktopCtx.close();

    // 9. Mobile 390 px captures + 320 px overflow check
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mobileCtx.newPage();
    await login(mPage, ADMIN_EMAIL, /\/admin/);
    await expect(mPage.getByRole('heading', { name: 'Resumen' })).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(mPage, 'resumen 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '02-admin-resumen-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/users`, { waitUntil: 'networkidle' });
    await expectNoOverflow(mPage, 'miembros 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '04-admin-miembros-mobile.png'), fullPage: true });

    await mPage.goto(`${BASE}/admin/users?q=${encodeURIComponent(ACTIVE_MEMBER_EMAIL)}`, { waitUntil: 'networkidle' });
    await expect(mPage.getByRole('link', { name: 'Ver ficha' }).first()).toBeVisible({ timeout: 20_000 });
    await mPage.getByRole('link', { name: 'Ver ficha' }).first().click();
    await expect(mPage).toHaveURL(/\/admin\/users\/.+\/recorrido/, { timeout: 20_000 });
    await mPage.getByRole('tab', { name: 'Soporte' }).click();
    await expect(mPage.getByRole('heading', { name: 'Notas internas' })).toBeVisible({ timeout: 15_000 });
    await expectNoOverflow(mPage, 'soporte 390');
    await mPage.screenshot({ path: resolve(OUT_DIR, '12-ficha-soporte-mobile.png'), fullPage: true });

    // 320 px compact overflow check
    await mPage.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/admin', '/admin/users', '/admin/leads', '/admin/planes']) {
      await mPage.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await expectNoOverflow(mPage, `${path} 320`);
    }

    await mobileCtx.close();

    // Verify SUPER_ADMIN can edit catalog
    const saCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const saPage = await saCtx.newPage();
    await login(saPage, SUPER_EMAIL, /\/admin/);
    await saPage.goto(`${BASE}/admin/planes`, { waitUntil: 'networkidle' });
    await expect(saPage.getByRole('button', { name: 'Guardar' })).toBeVisible({ timeout: 15_000 });
    await saCtx.close();

    expect(consoleErrors.filter((e) => !e.includes('500') && !e.includes('401'))).toEqual([]);
  });

  test('verifies mobile 390 px in WebKit without overflow', async ({ page, browserName }) => {
    test.skip(browserName !== 'webkit', 'WebKit mobile pass.');
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, ADMIN_EMAIL, /\/admin/);
    await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Últimos miembros registrados')).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'webkit resumen 390');

    await page.getByRole('link', { name: 'Miembros' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Miembros', exact: true })).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'webkit miembros 390');

    await page.getByRole('link', { name: 'Contactos' }).first().click();
    await expect(page).toHaveURL(/\/admin\/leads/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Contactos', exact: true })).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'webkit contactos 390');

    await page.getByRole('button', { name: 'Más' }).click();
    await page.getByRole('link', { name: 'Catálogo' }).click();
    await expect(page).toHaveURL(/\/admin\/planes/, { timeout: 20_000 });
    await expect(page.getByText('Solo lectura').first()).toBeVisible({ timeout: 20_000 });
    await expectNoOverflow(page, 'webkit catalogo 390');
  });
});
