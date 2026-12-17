import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.MK_BROWSER_WEB ?? '';
test.skip(!BASE.includes(':3032'), 'M12 corre contra el candidato aislado en el puerto 3032.');

const OUT = 'tmp/mk-master/M12/capturas';

test.use({ video: 'on' });

async function register(page: Page, email: string) {
  await page.goto('/register');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill('M12bienvenida1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/bienvenida/, { timeout: 60_000 });
}

test.beforeAll(async () => {
  await mkdir(OUT, { recursive: true });
});

test('registro, cuatro escenas y organizar la semana', async ({ page }) => {
  const email = `m12.e2e.organizar.${Date.now()}@example.com`;
  await register(page, email);
  await expect(page.getByRole('heading', { name: /Conócete/ })).toBeVisible();
  await page.screenshot({ path: `${OUT}/01-identidad-desktop.png`, fullPage: true });
  const identity = await new AxeBuilder({ page }).analyze();
  expect(identity.violations, JSON.stringify(identity.violations, null, 2)).toEqual([]);

  await page.getByRole('button', { name: 'Comenzar mi recorrido' }).click();
  await expect(page.getByRole('heading', { name: 'Tres formas de entrar' })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/02-metodo-desktop.png`, fullPage: true });
  const method = await new AxeBuilder({ page }).analyze();
  expect(method.violations).toEqual([]);

  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Una mirada integral' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/03-integral-desktop.png`, fullPage: true });
  const life = await new AxeBuilder({ page }).analyze();
  expect(life.violations).toEqual([]);

  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: '¿Qué te gustaría trabajar primero?' })).toBeVisible();
  await page.getByText('Organizar mi vida cotidiana', { exact: true }).click();
  await page.screenshot({ path: `${OUT}/04-eleccion-desktop.png`, fullPage: true });
  const choice = await new AxeBuilder({ page }).analyze();
  expect(choice.violations).toEqual([]);
  await page.getByRole('button', { name: 'Organizar mi semana' }).click();
  await page.waitForURL(/\/semana\/organizar/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Dale estructura a tu semana' })).toBeVisible();
  await expect(page.getByText(/Un compromiso anota lo que ya ocupa tu semana/)).toBeVisible();
});

test('omitir entra a Inicio sin matriz vacía', async ({ page }) => {
  const email = `m12.e2e.omitir.${Date.now()}@example.com`;
  await register(page, email);
  await page.getByRole('button', { name: 'Omitir introducción' }).click();
  await page.waitForURL(/\/panel/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Tu punto de partida' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Organizar mi semana' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tus ámbitos' })).toHaveCount(0);
  await page.screenshot({ path: `${OUT}/05-inicio-vacio-desktop.png`, fullPage: true });
});

test('recarga a mitad y una cuenta anterior no entra sola', async ({ page }) => {
  const email = `m12.e2e.recarga.${Date.now()}@example.com`;
  await register(page, email);
  await page.getByRole('button', { name: 'Comenzar mi recorrido' }).click();
  await expect(page.getByRole('heading', { name: 'Tres formas de entrar' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tres formas de entrar' })).toBeVisible();

  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.context().clearCookies();
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('demo.user1@maximus-kratos.local');
  await page.locator('input[type="password"]').fill('DemoUser123!');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/panel/, { timeout: 60_000 });
  await expect(page).not.toHaveURL(/\/bienvenida/);
});

test('enlace profundo no fuerza la bienvenida', async ({ page }) => {
  const email = `m12.e2e.deep.${Date.now()}@example.com`;
  await page.goto(`/register?next=${encodeURIComponent('/cuenta')}`);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill('M12bienvenida1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.waitForURL(/\/cuenta/, { timeout: 60_000 });
  await expect(page.getByRole('link', { name: 'Conoce Maximus Kratos' })).toBeVisible();
});

test('anchos de referencia de la primera escena', async ({ page }) => {
  const email = `m12.e2e.anchos.${Date.now()}@example.com`;
  await register(page, email);
  const widths = [320, 360, 390, 430, 768, 1024, 1280, 1440];
  for (const width of widths) {
    const height = width < 768 ? 800 : width === 768 ? 1024 : 900;
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('button', { name: 'Comenzar mi recorrido' })).toBeVisible();
    await page.screenshot({ path: `${OUT}/identidad-${width}.png`, fullPage: true });
  }
});

test.describe('móvil y reduced motion', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('escena 1 en 390 y sin movimiento', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const email = `m12.e2e.mobile.${Date.now()}@example.com`;
    await register(page, email);
    await expect(page.getByRole('button', { name: 'Comenzar mi recorrido' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Omitir introducción' })).toBeVisible();
    await page.screenshot({ path: `${OUT}/01-identidad-390-reduced.png`, fullPage: true });
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations).toEqual([]);
  });
});
